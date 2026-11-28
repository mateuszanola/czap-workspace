// Logica pura do app (sem Electron), para poder ser testada com `npm test`.
const fs = require('fs');
const path = require('path');

const MODELOS = ['haiku', 'sonnet', 'opus'];

// Pastas de arquivos temporarios do Claude Code dentro de ~/.claude.
// Lista fechada de proposito: skills, settings, credenciais, plugins e memoria NUNCA sao tocados.
const TEMP_CLAUDE = [
  'shell-snapshots', 'debug', 'paste-cache', 'image-cache', 'session-env',
  'todos', 'statsig', 'telemetry', 'tmp', 'file-history',
];

// "Local State" guarda a chave que protege a senha do e-mail (safeStorage): apagar isso deixa a senha guardada ilegivel na proxima abertura.
const MANTER_APP = /^(config\.json|dados|Local State|Singleton.*|lockfile)$/;

function listar(dir) {
  try { return fs.readdirSync(dir); } catch { return []; }
}

// Caminhos de cada grupo de limpeza.
function alvos(claudeDir, userData) {
  const conversas = [path.join(claudeDir, 'history.jsonl')];
  const projetos = path.join(claudeDir, 'projects');
  for (const p of listar(projetos)) {
    for (const item of listar(path.join(projetos, p))) {
      if (item !== 'memory') conversas.push(path.join(projetos, p, item));
    }
  }
  return {
    // config.json = preferencias; dados = celular, WhatsApp e e-mail conectados; Singleton*/lockfile = trava de "um programa aberto so".
    app: listar(userData).filter((f) => !MANTER_APP.test(f)).map((f) => path.join(userData, f)),
    temporarios: TEMP_CLAUDE.map((d) => path.join(claudeDir, d)),
    conversas,
  };
}

function tamanho(p) {
  let st;
  try { st = fs.lstatSync(p); } catch { return 0; }
  if (!st.isDirectory()) return st.size;
  return listar(p).reduce((soma, f) => soma + tamanho(path.join(p, f)), 0);
}

// Apaga cada caminho; arquivos presos (em uso) sao ignorados. Retorna bytes liberados.
function apagar(caminhos) {
  let liberado = 0;
  for (const p of caminhos) {
    const t = tamanho(p);
    try {
      fs.rmSync(p, { recursive: true, force: true, maxRetries: 2 });
      liberado += t;
    } catch { /* em uso: fica para a proxima limpeza */ }
  }
  return liberado;
}

// Monta o processo que roda o Claude. `override` troca o comando (usado no teste automatico).
// CLIs de IA que o workspace sabe abrir. Cada um guarda o proprio login, entao trocar de provedor = outro login.
const PROVEDORES = {
  claude: { nome: 'Claude', bin: 'claude', login: 'claude auth login', logout: 'claude auth logout', instalar: 'Instale o Claude Code (claude.com/claude-code).' },
  codex: { nome: 'GPT (Codex)', bin: 'codex', login: 'codex login', logout: 'codex logout', modeloFlag: '--model', instalar: 'Instale com: npm install -g @openai/codex' },
  gemini: { nome: 'Gemini', bin: 'gemini', login: 'gemini', logout: '', modeloFlag: '--model', instalar: 'Instale com: npm install -g @google/gemini-cli' },
};

// Aspas para cada shell (dobra aspas tipograficas no PowerShell, que as trata como aspa simples)
const aspasPs = (s) => `'${String(s).replace(/['\u2018\u2019\u201A\u201B]/g, (c) => c + c)}'`;
const aspasSh = (s) => `'${String(s).replace(/'/g, "'\\''")}'`;

// Empacota um comando para o shell do sistema (PowerShell no Windows, shell de login no resto).
function empacotar(plataforma, cmd, shellUnix) {
  if (plataforma === 'win32') return { arquivo: 'powershell.exe', args: ['-NoLogo', '-NoProfile', '-ExecutionPolicy', 'Bypass', '-Command', cmd] };
  return { arquivo: shellUnix || '/bin/zsh', args: ['-l', '-c', cmd] };
}

// `extras` = argumentos a mais para o claude (ex.: ['--settings', caminho]), cada um entre aspas.
// `provedor` escolhe o CLI; `acao` = 'abrir' (conversa), 'login' ou 'logout'. Retorna null se a acao nao existe.
function montarComando(plataforma, modelo, instrucoes, override, shellUnix, extras = [], provedor = 'claude', acao = 'abrir') {
  const prov = Object.hasOwn(PROVEDORES, provedor) ? PROVEDORES[provedor] : PROVEDORES.claude;
  if (override) return empacotar(plataforma, override, shellUnix);
  if (acao === 'login' || acao === 'logout') return prov[acao] ? empacotar(plataforma, prov[acao], shellUnix) : null;
  if (prov !== PROVEDORES.claude) {
    // modelo vem de texto livre: so letras, numeros, ponto, hifen, dois-pontos e barra
    const m = /^\w[\w.\-:/]*$/.test(modelo || '') ? ` ${prov.modeloFlag} ${modelo}` : '';
    return empacotar(plataforma, `${plataforma === 'win32' ? '& ' : ''}${prov.bin}${m}`, shellUnix);
  }
  if (!MODELOS.includes(modelo)) modelo = 'sonnet';
  if (plataforma === 'win32') {
    const mais = extras.map((e) => ` ${aspasPs(e)}`).join('');
    return empacotar(plataforma, `& claude --model ${modelo}${mais} --append-system-prompt-file ${aspasPs(instrucoes)}`);
  }
  const maisu = extras.map((e) => ` ${aspasSh(e)}`).join('');
  return empacotar(plataforma, `claude --model ${modelo}${maisu} --append-system-prompt-file ${aspasSh(instrucoes)}`, shellUnix);
}

const PERMISSOES = ['manual', 'acceptEdits', 'auto', 'plan']; // modos de permissao do Claude (`--permission-mode`)

// Claude em modo chat: o mesmo claude, no modo estruturado (JSON linha a linha), sem terminal.
// `retomar` = id de uma conversa antiga (so letras, numeros e hifen).
function comandoChat(plataforma, modelo, instrucoes, override, shellUnix, extras = [], retomar = '') {
  if (override) return empacotar(plataforma, override, shellUnix);
  if (!MODELOS.includes(modelo)) modelo = 'sonnet';
  const q = plataforma === 'win32' ? aspasPs : aspasSh;
  const args = ['-p', '--input-format', 'stream-json', '--output-format', 'stream-json', '--verbose', '--include-partial-messages',
    '--permission-prompt-tool', 'stdio', '--model', modelo, ...extras, '--append-system-prompt-file', instrucoes];
  if (/^[\w-]{8,64}$/.test(retomar || '')) args.push('--resume', retomar);
  return empacotar(plataforma, `${plataforma === 'win32' ? '& ' : ''}claude ${args.map(q).join(' ')}`, shellUnix);
}

// Nome do plano a partir de `claude auth status --json` (so o plano, nunca e-mail ou organizacao).
function nomePlano(j) {
  if (!j || typeof j !== 'object') return '';
  if (j.loggedIn === false) return 'Sem login';
  const tipo = String(j.subscriptionType || '').toLowerCase();
  if (!tipo) return j.authMethod && j.authMethod !== 'claude.ai' ? 'Chave de API (cobrança por uso)' : '';
  const nivel = /(\d+)x/.exec(String(j.planTier || '').toLowerCase());
  const nomes = { pro: 'Pro', max: 'Max', team: 'Team', enterprise: 'Enterprise', free: 'Gratuito' };
  return tipo === 'max' && nivel ? `Max ${nivel[1]}x` : nomes[tipo] || tipo[0].toUpperCase() + tipo.slice(1);
}

// Plano/forma de login dos outros CLIs, a partir do texto de `codex login status`. (Formato nao verificado com o CLI real:
// se nao reconhecer, devolve vazio e a tela simplesmente nao mostra plano.)
function planoDoTexto(provedor, texto) {
  const t = String(texto || '');
  if (provedor === 'codex') {
    if (/not logged in|n[aã]o est[aá] logado/i.test(t)) return 'Sem login';
    if (/chatgpt/i.test(t)) return 'ChatGPT';
    if (/api key|chave de api/i.test(t)) return 'Chave de API (cobrança por uso)';
  }
  return '';
}

// Mensagens (so texto) de uma conversa gravada pelo Claude em .jsonl: [{ p: 'u' | 'c', t }], as ultimas `max`.
function historicoDeJsonl(texto, max = 80) {
  const r = [];
  for (const l of String(texto).split('\n')) {
    let o; try { o = JSON.parse(l); } catch { continue; }
    if (o.isMeta || o.isSidechain || o.isCompactSummary || !o.message) continue;
    const c = o.message.content;
    const partes = typeof c === 'string' ? [c] : Array.isArray(c) ? c.filter((x) => x?.type === 'text').map((x) => x.text) : [];
    if (o.type === 'user') { const t = partes.join('\n').trim(); if (t && !t.startsWith('<')) r.push({ p: 'u', t }); }
    else if (o.type === 'assistant') for (const t of partes) if (t?.trim()) r.push({ p: 'c', t: t.trim() });
  }
  return r.slice(-max);
}

module.exports = { historicoDeJsonl, PERMISSOES, comandoChat, planoDoTexto, empacotar, PROVEDORES, nomePlano, MODELOS, TEMP_CLAUDE, alvos, tamanho, apagar, montarComando };
