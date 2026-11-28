const { app, BrowserWindow, ipcMain, dialog, clipboard, shell, Menu, screen, webContents, safeStorage, powerMonitor } = require('electron');
const fs = require('fs');
const os = require('os');
const path = require('path');
const pty = require('node-pty');
const { spawn, execFile } = require('child_process');
const QRCode = require('qrcode');
const nucleo = require('./nucleo');
const remoto = require('./remoto');
const { enderecosDe } = remoto;
const conexoes = require('./conexoes');
const usoAoVivo = require('./usoaovivo');
const { SessaoChat } = require('./chat');
const pol = require('./politica');
const email = require('./email');
const { resumoDeEnvios, criar: criarWa } = require('./whatsapp');

// Teste automatico (smoke.js): pasta de dados isolada, comando falso, sai sozinho.
const SMOKE = process.env.CZAP_SMOKE;
// A pasta de dados guarda o nome antigo do programa de proposito: trocar o nome nao pode apagar conexoes, senha e conversas.
app.setPath('userData', process.env.CZAP_SMOKE_USERDATA || path.join(app.getPath('appData'), 'CZAP Workspace'));

// Nada de cache em disco.
app.commandLine.appendSwitch('disable-http-cache');
app.commandLine.appendSwitch('disable-gpu-shader-disk-cache');

const CLAUDE_DIR = process.env.CLAUDE_CONFIG_DIR || path.join(os.homedir(), '.claude');
const CONFIG = path.join(app.getPath('userData'), 'config.json');
const INSTRUCOES = path.join(app.isPackaged ? process.resourcesPath : path.join(__dirname, 'resources'), 'instrucoes.md');

const ATALHOS_PADRAO = [
  { rotulo: 'Analisar relatório SKM', prompt: 'Use a skill skm-powertools-helper para analisar o relatório {arquivo}. Liste violações de tensão, sobrecarga de cabos e transformadores e níveis de curto-circuito ou arc flash fora do aceitável. Responda em português simples, com uma tabela resumida no final.' },
  { rotulo: 'Gerar memorial descritivo', prompt: 'Use a skill skm-powertools-helper para gerar um memorial descritivo técnico a partir de {arquivo}, citando as normas aplicáveis (NBR 5410, NBR 14039, NFPA 70E, IEEE 1584). Salve como um arquivo novo, sem alterar o original.' },
  { rotulo: 'Extrair dados de datasheet', prompt: 'Extraia os parâmetros técnicos do datasheet {arquivo} (relé, disjuntor, transformador ou cabo) e monte uma planilha Excel no formato tabular usado pelo SKM PowerTools. Salve como arquivo novo.' },
  { rotulo: 'Revisar planilha', prompt: 'Abra a planilha {arquivo}, explique de forma simples o que ela contém e aponte erros, fórmulas quebradas ou valores fora do padrão. Não altere o arquivo original.' },
  { rotulo: 'Explicar um arquivo', prompt: 'Me explique de forma simples o que é e o que contém o arquivo {arquivo}.' },
];
const PADRAO = { pastaMae: '', modelo: 'sonnet', provedor: 'claude', modeloProvedor: { codex: '', gemini: '' }, modoConversa: 'chat', permissao: 'manual', usoAoVivo: false, fonte: 15, apagarConversasAoFechar: false, atalhos: ATALHOS_PADRAO };

function lerConfig() {
  try { return { ...PADRAO, ...JSON.parse(fs.readFileSync(CONFIG, 'utf8')) }; } catch { return { ...PADRAO }; }
}
function salvarConfig(c) {
  fs.mkdirSync(path.dirname(CONFIG), { recursive: true });
  fs.writeFileSync(CONFIG, JSON.stringify(c, null, 2));
}

// ---- Terminais (cada aba = um processo do Claude) ----
const ptys = new Map(); // id -> { proc, wc }
let saidaSmoke = '';

// Uso da conta: o Claude informa os limites (sessao e semana) na linha de status; statusline.js guarda em ARQ_USO.
const ARQ_USO = path.join(app.getPath('userData'), 'dados', 'uso.json');
const ARQ_SETTINGS = path.join(app.getPath('userData'), 'dados', 'claude-settings.json');
const ARQ_SETTINGS_CHAT = path.join(app.getPath('userData'), 'dados', 'claude-settings-chat.json');
function configurarClaude(permitir = [], { semStatus = false } = {}) {
  const barras = (p) => p.replace(/\\/g, '/'); // barras normais funcionam no cmd, PowerShell e bash
  const comando = `"${barras(process.execPath)}" "${barras(path.join(__dirname, 'statusline.js'))}"`;
  fs.mkdirSync(path.dirname(ARQ_SETTINGS), { recursive: true });
  // permitir = ferramentas de so leitura (e-mail e WhatsApp) que nao precisam de confirmacao; enviar e baixar sempre perguntam.
  const alvo = semStatus ? ARQ_SETTINGS_CHAT : ARQ_SETTINGS; // arquivo proprio: o Claude observa o arquivo e um statusLine de outra aba nao pode aparecer no chat
  fs.writeFileSync(alvo, JSON.stringify({ ...(!semStatus && { statusLine: { type: 'command', command: comando, refreshInterval: 30 } }), permissions: { ...(permitir.length && { allow: permitir }), deny: ['PushNotification', 'Bash(printenv:*)', 'Bash(env:*)', 'Bash(curl http://127.0.0.1:*)', 'Bash(curl http://localhost:*)'] } })); // PushNotification (do Claude Code) exige o "Remote Control"; o aviso do workspace e a ferramenta avisar_celular
  return alvo;
}
// Plano da assinatura: pergunta ao proprio `claude auth status --json` (comando local, sem modelo e sem gastar tokens).
// O CLI escolhido esta instalado? (so roda `<cli> --version`, nada de rede)
ipcMain.handle('provedor:verificar', (_e, provedor) => new Promise((ok) => {
  const p = Object.hasOwn(nucleo.PROVEDORES, provedor) ? nucleo.PROVEDORES[provedor] : null;
  if (!p) return ok({ instalado: false });
  const cmd = `${p.bin} --version`;
  const { arquivo: arq, args } = nucleo.empacotar(process.platform, cmd, process.env.SHELL);
  execFile(arq, args, { timeout: 20000, windowsHide: true }, (err, out) => ok({ instalado: !err, versao: String(out || '').trim().split('\n')[0].slice(0, 60), instalar: p.instalar }));
}));
// Plano/login de cada CLI, perguntado ao proprio programa (comando local: sem modelo e sem gastar tokens).
const planos = { claude: '', codex: '', gemini: '' };
function perguntarPlano(prov) {
  const cmd = { claude: 'claude auth status --json', codex: 'codex login status' }[prov];
  if (!cmd) return; // o Gemini nao tem comando de status
  const { arquivo: arq, args } = nucleo.empacotar(process.platform, cmd, process.env.SHELL);
  execFile(arq, args, { timeout: 20000, windowsHide: true }, (_err, out, errOut) => {
    let novo = '';
    try { novo = prov === 'claude' ? nucleo.nomePlano(JSON.parse(out)) : nucleo.planoDoTexto(prov, `${out || ''}\n${errOut || ''}`); } catch { /* sem o CLI ou sem login */ }
    if (novo !== planos[prov]) { planos[prov] = novo; avisarTelas('plano:mudou'); celular?.mudou(); }
  });
}
const atualizarPlano = () => Object.keys(planos).forEach(perguntarPlano);
ipcMain.handle('plano:ler', () => ({ ...planos }));
const lerUsoDisco = () => { try { return JSON.parse(fs.readFileSync(ARQ_USO, 'utf8')); } catch { return null; } };
let usoCache = null; // o servidor do celular consulta isto a cada tela nova: nada de ler disco toda vez
const lerUso = () => usoCache;
ipcMain.handle('uso:ler', () => usoCache);
// Duas fontes (linha de status e consulta ao vivo): vale a leitura mais recente.
function aplicarUso(novo) {
  if (!novo || (usoCache && (novo.atualizadoEm || 0) < (usoCache.atualizadoEm || 0))) return;
  usoCache = novo;
  for (const w of BrowserWindow.getAllWindows()) if (!w.isDestroyed()) w.webContents.send('uso:mudou', novo);
  celular?.mudou();
}
function vigiarUso() {
  fs.mkdirSync(path.dirname(ARQ_USO), { recursive: true });
  usoCache = lerUsoDisco();
  fs.watchFile(ARQ_USO, { interval: 2000 }, () => aplicarUso(lerUsoDisco()));
}

// Uso ao vivo (opcional, Configuracoes): le o token do login do Claude so em memoria e consulta a Anthropic a cada 2 min.
let timerUsoVivo = null, usoVivoNegado = false;
async function atualizarUsoAoVivo() {
  if (!lerConfig().usoAoVivo || usoVivoNegado) return;
  try {
    const token = await usoAoVivo.lerToken({ claudeDir: CLAUDE_DIR });
    if (!token) return; // sem login legivel ou expirado: o Claude renova quando for usado
    const u = await usoAoVivo.consultar(token);
    if (u.negado) { usoVivoNegado = true; return; } // 401: nao insiste; volta a tentar quando religar a opcao
    aplicarUso(u);
  } catch { /* sem rede: segue com o numero da linha de status */ }
}
function ligarUsoAoVivo() {
  clearInterval(timerUsoVivo);
  usoVivoNegado = false;
  if (!lerConfig().usoAoVivo || SMOKE) return;
  atualizarUsoAoVivo();
  timerUsoVivo = setInterval(atualizarUsoAoVivo, 2 * 60 * 1000);
}

// Se o workspace foi aberto de dentro de outra sessao do Claude, nao herdar os marcadores dela (desligariam o historico e vazariam o token dela).
function limparMarcadores(env) {
  for (const k of ['CLAUDECODE', 'CLAUDE_PID', 'CLAUDE_CODE_CHILD_SESSION', 'CLAUDE_CODE_CHILD_NOTES_DIR', 'CLAUDE_CODE_MESSAGING_SOCKET', 'CLAUDE_CODE_MESSAGING_TOKEN', 'CLAUDE_CODE_SESSION_ID', 'CLAUDE_CODE_SESSION_ATTENDED', 'CLAUDE_CODE_ENTRYPOINT', 'CLAUDE_CODE_EXECPATH']) delete env[k];
}

function abrirPty(wc, { id, modelo, cols, rows, provedor = 'claude', acao = 'abrir' }) {
  const cfg = lerConfig();
  if (!cfg.pastaMae || !fs.existsSync(cfg.pastaMae)) throw new Error('A pasta de trabalho não foi encontrada. Escolha outra em Configurações.');
  if (!Object.hasOwn(nucleo.PROVEDORES, provedor)) provedor = 'claude';
  // Conexoes (e-mail, WhatsApp), uso da conta e modo Auto so existem no Claude; os outros CLIs abrem "puros".
  const claudeAbrindo = provedor === 'claude' && acao === 'abrir';
  const cx = claudeAbrindo ? prepararClaude(cfg.pastaMae) : { instrucoes: INSTRUCOES, permitir: [], extras: [] };
  const extras = claudeAbrindo ? ['--settings', configurarClaude(cx.permitir), ...cx.extras] : [];
  const cmd = nucleo.montarComando(process.platform, modelo, cx.instrucoes, process.env.CZAP_CMD, process.env.SHELL, extras, provedor, acao);
  if (!cmd) throw new Error('Este CLI não tem comando de sair da conta.');
  const { arquivo, args } = cmd;
  // ELECTRON_RUN_AS_NODE vale so para o statusline.js (o Claude chama o proprio programa como se fosse Node).
  const env = { ...process.env, TERM: 'xterm-256color', COLORTERM: 'truecolor', COLORFGBG: '0;15', /* letra preta sobre fundo claro: o Claude escolhe o tema claro */ DISABLE_NON_ESSENTIAL_MODEL_CALLS: '1',
    ...(claudeAbrindo && { ELECTRON_RUN_AS_NODE: '1', CZAP_USO: ARQ_USO, CZAP_EMAIL_SENHA: senhaEmail(), CZAP_WA_TOKEN: integracoes().whatsapp?.token || '', CZAP_CEL_TOKEN: integracoes().celular?.token || '' }) };
  if (!claudeAbrindo) delete env.ELECTRON_RUN_AS_NODE;
  limparMarcadores(env);
  const proc = pty.spawn(arquivo, args, { name: 'xterm-256color', cols, rows, cwd: cfg.pastaMae, env });
  ptys.set(id, { proc, wc });
  proc.onData((d) => {
    if (SMOKE) saidaSmoke += d;
    if (!wc.isDestroyed()) wc.send('pty:dados', id, d);
  });
  proc.onExit(({ exitCode }) => {
    ptys.delete(id);
    if (!wc.isDestroyed()) wc.send('pty:saiu', id, exitCode);
  });
}

function matarChats(filtro = () => true) { for (const [id, c] of chats) if (filtro(c)) { c.sessao.fechar(); chats.delete(id); } }
function matar(filtro = () => true) {
  for (const [id, p] of ptys) if (filtro(p)) { try { p.proc.kill(); } catch {} ptys.delete(id); }
}

ipcMain.handle('pty:abrir', (e, opts) => abrirPty(e.sender, opts));
ipcMain.on('pty:escrever', (_e, id, d) => ptys.get(id)?.proc.write(d));
ipcMain.on('pty:redimensionar', (_e, id, cols, rows) => { try { ptys.get(id)?.proc.resize(cols, rows); } catch {} });
ipcMain.on('pty:fechar', (_e, id) => matar((p) => p === ptys.get(id)));

// ---- Configuracao, arquivos, area de transferencia ----
ipcMain.handle('config:ler', () => lerConfig());
ipcMain.handle('config:salvar', (_e, c) => {
  const usoAntes = lerConfig().usoAoVivo;
  salvarConfig(c);
  if (!!c.usoAoVivo !== !!usoAntes) ligarUsoAoVivo(); // so quando a opcao muda (Ctrl +/- salva a cada tecla)
  for (const w of BrowserWindow.getAllWindows()) w.webContents.send('config:mudou', c);
});
ipcMain.handle('app:versao', () => app.getVersion());
ipcMain.handle('config:atalhosPadrao', () => ATALHOS_PADRAO);
ipcMain.handle('pasta:escolher', async (e) => {
  const r = await dialog.showOpenDialog(BrowserWindow.fromWebContents(e.sender), { title: 'Escolha a pasta de trabalho', properties: ['openDirectory'] });
  return r.canceled ? null : r.filePaths[0];
});
ipcMain.handle('arquivo:escolher', async (e) => {
  const r = await dialog.showOpenDialog(BrowserWindow.fromWebContents(e.sender), { title: 'Escolha o arquivo', defaultPath: lerConfig().pastaMae || undefined, properties: ['openFile'] });
  return r.canceled ? null : r.filePaths[0];
});
ipcMain.handle('pasta:abrir', () => shell.openPath(lerConfig().pastaMae));
ipcMain.handle('clip:ler', () => clipboard.readText());
ipcMain.on('clip:escrever', (_e, t) => clipboard.writeText(t));
ipcMain.on('janela:nova', () => criarJanela());
// Pisca a janela na barra de tarefas quando o Claude precisa dela e ela esta em outro programa.
ipcMain.on('janela:chamar', (e) => {
  const w = BrowserWindow.fromWebContents(e.sender);
  if (w && !w.isFocused()) w.flashFrame(true);
});

// ---- Limpeza ----
function grupos() { return nucleo.alvos(CLAUDE_DIR, app.getPath('userData')); }
ipcMain.handle('limpeza:medir', () => {
  const g = grupos();
  return Object.fromEntries(Object.entries(g).map(([k, v]) => [k, v.reduce((s, p) => s + nucleo.tamanho(p), 0)]));
});
ipcMain.handle('limpeza:executar', async (_e, quais) => {
  // Fecha todas as conversas antes, para nao apagar arquivos em uso.
  for (const [id, p] of ptys) if (!p.wc.isDestroyed()) p.wc.send('pty:saiu', id, 0);
  matar();
  matarChats();
  await new Promise((r) => setTimeout(r, 1000));
  const g = grupos();
  return nucleo.apagar(quais.flatMap((k) => g[k] || []));
});

function limparAoFechar() {
  const g = grupos();
  nucleo.apagar([...g.app, ...g.temporarios, ...(lerConfig().apagarConversasAoFechar ? g.conversas : [])]);
}

// O que o Chromium deixa preso ate o processo morrer: um ajudante independente
// apaga logo depois que o programa fecha (tenta por ate ~10 s).
// ponytail: se reabrir o app nesses 10 s, o ajudante pode apagar cache recem-criado; o Chromium recria sozinho.
const SCRIPT_LIMPEZA = `
const fs = require('fs'), path = require('path'), d = process.argv[1];
const manter = /^(config\\.json|dados|Local State|Singleton.*|lockfile)$/;
let n = 0;
const t = setInterval(() => {
  let resta = 0;
  for (const f of fs.readdirSync(d)) {
    if (manter.test(f)) continue;
    try { fs.rmSync(path.join(d, f), { recursive: true, force: true }); } catch { resta++; }
  }
  if (!resta || ++n >= 10) clearInterval(t);
}, 1000);`;
function limparDepoisDeSair() {
  try {
    spawn(process.execPath, ['-e', SCRIPT_LIMPEZA, app.getPath('userData')], {
      detached: true, stdio: 'ignore', windowsHide: true, env: { ...process.env, ELECTRON_RUN_AS_NODE: '1' },
    }).unref();
  } catch { /* fica para a proxima abertura */ }
}

// ---- Conexoes: celular, WhatsApp, e-mail ----
// Tudo em userData/dados, pasta que a limpeza nunca apaga (sessao do WhatsApp, senha, avisos do celular).
const ARQ_INTEG = path.join(app.getPath('userData'), 'dados', 'integracoes.json');
let integ = null;
function integracoes() {
  if (!integ) {
    try { integ = JSON.parse(fs.readFileSync(ARQ_INTEG, 'utf8')); } catch { integ = {}; }
    integ.celular ??= { ativo: false, porta: 8787, host: '', ...remoto.novoEstado() };
  }
  return integ;
}
function salvarInteg() {
  fs.mkdirSync(path.dirname(ARQ_INTEG), { recursive: true });
  fs.writeFileSync(`${ARQ_INTEG}.tmp`, JSON.stringify(integ, null, 2), { mode: 0o600 });
  fs.renameSync(`${ARQ_INTEG}.tmp`, ARQ_INTEG); // atomico: queda no meio nao perde clientes, senha nem vinculo
}

// Celular: o site (mobile/) fica em 127.0.0.1; o Tailscale o publica com HTTPS so para os aparelhos da conta.
let celular = null;
const snaps = new Map(); // id da janela -> conversas dela (enviado pela tela)
const todasAbas = () => [...snaps.values()].flat();

async function ligarCelular() {
  celular?.parar();
  celular = null;
  const c = integracoes().celular;
  if (!c.ativo) return null;
  // Wi-Fi e Tailscale so valem se ligados em Conexões; sem nenhum dos dois, o servidor fica so neste computador.
  celular = remoto.criar({ estado: c, salvar: salvarInteg, abas: todasAbas, uso: () => ({ ...lerUso(), plano: planos.claude }), comando: comandoCelular, aoAparelhos: () => avisarTelas('celular:aparelhos'), log: (t) => console.error(t), pasta: path.join(__dirname, 'mobile'), pastaExtra: path.join(__dirname, 'renderer'), redes: () => ({ wifi: c.wifi === true, ts: c.ts === true }) });
  try { await celular.iniciar(c.porta, c.wifi === true || c.ts === true ? '0.0.0.0' : '127.0.0.1'); return null; } catch (e) { celular = null; return e.code === 'EADDRINUSE' ? `A porta ${c.porta} já está em uso.` : String(e.message); }
}

async function comandoCelular(c) {
  const dono = c.tipo === 'nova' ? BrowserWindow.getAllWindows()[0]?.webContents
    : [...snaps].map(([wcId, abas]) => abas.some((a) => a.id === c.id) && webContents.fromId(wcId)).find(Boolean);
  if (!dono || dono.isDestroyed()) throw new Error('Conversa não encontrada.');
  dono.send('celular:cmd', c);
}

const TS = process.platform === 'win32' ? ['tailscale', 'C:\\Program Files\\Tailscale\\tailscale.exe']
  : ['tailscale', '/Applications/Tailscale.app/Contents/MacOS/Tailscale'];
function tailscale(args) {
  return new Promise((ok, erro) => {
    const tentar = (i) => execFile(TS[i], args, { timeout: 20000, windowsHide: true }, (err, out, errOut) => {
      if (err && err.code === 'ENOENT' && i + 1 < TS.length) return tentar(i + 1);
      if (err && err.code === 'ENOENT') return erro(new Error('O Tailscale não está instalado neste computador.'));
      ok(`${out || ''}${errOut || ''}`.trim());
    });
    tentar(0);
  });
}

ipcMain.on('celular:snapshot', (e, abas) => { snaps.set(e.sender.id, Array.isArray(abas) ? abas : []); celular?.mudou(); });
ipcMain.on('celular:avisar', (_e, a) => {
  // So avisa o celular quando ninguem esta usando o workspace: janela em foco E computador em uso nos ultimos 45 s.
  // (so "em foco" nao basta: quem pede a tarefa pelo celular deixa a janela em foco no computador parado)
  if (!celular || (BrowserWindow.getAllWindows().some((w) => w.isFocused()) && powerMonitor.getSystemIdleTime() < 45)) return;
  celular.notificar({ titulo: String(a.titulo).slice(0, 80), corpo: String(a.corpo || '').slice(0, 160), tag: String(a.tag || '') });
});
ipcMain.handle('celular:info', async () => {
  const c = integracoes().celular;
  let host = c.host;
  if (!host) { // tenta descobrir o nome do PC na rede do Tailscale
    try { host = (JSON.parse(await tailscale(['status', '--json'])).Self?.DNSName || '').replace(/\.$/, ''); } catch { /* sem Tailscale */ }
  }
  const url = host ? `https://${host}/?t=${c.token}` : '';
  // QR do app Android: enderecos do PC (Wi-Fi e/ou Tailscale) + codigo. O app tenta um por um.
  const ends = enderecosDe(os.networkInterfaces());
  const urls = [...(c.wifi === true ? ends.wifi : []), ...(c.ts === true ? ends.ts : [])].map((ip) => `http://${ip}:${c.porta}`);
  const qrAndroid = urls.length ? await QRCode.toDataURL(JSON.stringify({ v: 1, urls, t: c.token }), { margin: 1, width: 240 }) : '';
  return { ativo: c.ativo, ligado: !!celular, porta: c.porta, wifi: c.wifi === true, ts: c.ts === true, tsEncontrado: ends.ts.length > 0, enderecos: urls, qrAndroid,
    host, url, qr: url ? await QRCode.toDataURL(url, { margin: 1, width: 240 }) : '', aparelhos: c.assinaturas.length };
});
ipcMain.handle('celular:aparelhos', () => celular?.aparelhos() || { push: 0, app: 0 });
ipcMain.handle('celular:testar', async () => {
  if (!celular) return 'O acesso pelo celular está desligado.';
  const { push, app } = celular.aparelhos();
  if (!push && !app) return 'Nenhum celular com avisos ligados. No app do celular, toque em ⚙ e ligue Receber avisos.';
  const r = await celular.notificar({ titulo: 'CZAP A.I Workspace', corpo: 'Aviso de teste: se você viu isto, os avisos estão funcionando.', tag: 'teste' });
  if (!push) return 'Enviei ao app Android conectado (ele mostra os avisos de tarefa sozinho).';
  return r.falhas.length ? `Enviado a ${r.enviados} de ${push} celular(es). Falhou: ${r.falhas.map((f) => `${f.status || 'sem resposta'} ${f.motivo}`).join('; ')}` : `Enviado a ${r.enviados} celular(es). Se não chegou, abra o app do celular pelo ícone da Tela de Início e confira Ajustes, Notificações.`;
});
ipcMain.handle('celular:ativo', () => !!integracoes().celular.ativo);
ipcMain.handle('celular:redes', async (_e, r) => { const c = integracoes().celular; c.wifi = !!r?.wifi; c.ts = !!r?.ts; salvarInteg(); return { erro: await ligarCelular() }; });
ipcMain.handle('celular:ativar', async (_e, ativo) => {
  const c0 = integracoes().celular;
  if (ativo) { c0.wifi ??= true; c0.ts ??= true; } // ao ligar pela primeira vez: Wi-Fi e Tailscale juntos (so enderecos privados)
  c0.ativo = !!ativo;
  salvarInteg();
  return { erro: await ligarCelular() };
});
ipcMain.handle('celular:host', (_e, host) => { integracoes().celular.host = String(host).trim().replace(/^https?:\/\//, '').replace(/\/.*$/, ''); salvarInteg(); });
// Gera outro codigo e desconecta os aparelhos de antes.
ipcMain.handle('celular:renovar', async () => {
  Object.assign(integracoes().celular, { token: remoto.novoToken(), assinaturas: [] });
  salvarInteg();
  await ligarCelular();
});
ipcMain.handle('celular:preparar', async () => {
  try { return await tailscale(['serve', '--bg', String(integracoes().celular.porta)]); } catch (e) { return e.message; }
});


// ---- Clientes, e-mail e WhatsApp ----
const DADOS = path.dirname(ARQ_INTEG);
const WA_DIR = path.join(DADOS, 'whatsapp');
const avisarTelas = (canal) => { for (const w of BrowserWindow.getAllWindows()) if (!w.isDestroyed()) w.webContents.send(canal); };

// Gera os arquivos que o Claude le (servidores MCP, permissoes, instrucoes com a lista de clientes).
function prepararClaude(pastaMae) {
  const base = fs.existsSync(INSTRUCOES) ? fs.readFileSync(INSTRUCOES, 'utf8') : '';
  const r = conexoes.preparar({ dados: DADOS, exe: process.execPath, raiz: __dirname, pastaMae, integ: integracoes(), instrucoesBase: base });
  return r.extras.length ? r : { ...r, instrucoes: INSTRUCOES }; // sem conexoes: o arquivo original, como sempre
}
const atualizarConexoes = () => { try { prepararClaude(lerConfig().pastaMae || os.homedir()); } catch { /* sem pasta ainda */ } };

// Senha do e-mail: guardada criptografada pelo Windows (DPAPI); nunca em texto puro.
function senhaEmail() {
  const c = integracoes().email?.senhaCripto;
  try { return c ? safeStorage.decryptString(Buffer.from(c, 'base64')) : ''; }
  catch (e) { console.error('senha do e-mail ilegivel (digite de novo em Conexões):', e.message); return ''; }
}

ipcMain.handle('clientes:ler', () => integracoes().clientes || []);
ipcMain.handle('clientes:salvar', (_e, lista) => {
  const vistos = new Set(), limpa = [];
  for (const c of Array.isArray(lista) ? lista : []) {
    const nome = String(c.nome || '').trim().slice(0, 80);
    if (!nome) continue;
    const whatsapp = String(c.whatsapp || '').trim(), mail = String(c.email || '').trim().toLowerCase(), grupo = String(c.grupo || '').trim().slice(0, 80);
    if (whatsapp && !/^\d{10,13}$/.test(pol.numero(whatsapp))) throw new Error(`O número de ${nome} não parece certo. Use DDD + número, por exemplo (11) 98765-4321.`);
    if (mail && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(mail)) throw new Error(`O e-mail de ${nome} não parece certo.`);
    const chave = whatsapp && pol.numero(whatsapp).slice(-8);
    if (chave && vistos.has(chave)) throw new Error(`O número de ${nome} já está cadastrado em outro cliente.`);
    if (chave) vistos.add(chave);
    limpa.push({ nome, whatsapp, email: mail, grupo, conversou: c.conversou === true });
  }
  integracoes().clientes = limpa;
  salvarInteg();
  atualizarConexoes();
  return limpa;
});

ipcMain.handle('email:ler', () => {
  const e = integracoes().email || {};
  return { usuario: e.usuario || '', imap: e.imap || email.LOCAWEB.imap, smtp: e.smtp || email.LOCAWEB.smtp, leitura: e.leitura || 'clientes', envio: e.envio || 'desligado', senhaDefinida: !!e.senhaCripto && !!senhaEmail(), senhaIlegivel: !!e.senhaCripto && !senhaEmail() };
});
// Confere o e-mail e a senha digitados ANTES de guardar e diz o que esta errado (o cliente nem sempre lembra a senha).
ipcMain.handle('email:entrar', async (_e, d) => {
  const atual = integracoes().email || {};
  const usuario = String(d.usuario || '').trim(), senha = String(d.senha || '') || (atual.senhaCripto ? senhaEmail() : '');
  if (!usuario || !senha) return { ok: false, texto: 'Digite o e-mail e a senha.' };
  const porta = (n, padrao) => (Number.isInteger(+n) && +n > 0 && +n < 65536 ? +n : padrao);
  const imap = { host: String(d.imap?.host || '').trim() || email.LOCAWEB.imap.host, port: porta(d.imap?.port, 993) };
  const smtp = { host: String(d.smtp?.host || '').trim() || email.LOCAWEB.smtp.host, port: porta(d.smtp?.port, 465) };
  const r = await email.diagnosticar({ usuario, senha, imap, smtp });
  if (r.leitura) return { ok: false, texto: `Não entrou: ${r.leitura}` };
  salvarEmail({ ...d, usuario, senha, imap, smtp });
  return { ok: true, texto: r.envio ? `Entrou e já consigo ler os e-mails. Para enviar: ${r.envio}` : 'Entrou: leitura e envio funcionando.' };
});
ipcMain.handle('email:salvar', (_e, d) => salvarEmail(d));
function salvarEmail(d) {
  if (!safeStorage.isEncryptionAvailable()) throw new Error('Este computador não permite guardar a senha com segurança.');
  const atual = integracoes().email || {};
  const porta = (n, padrao) => (Number.isInteger(+n) && +n > 0 && +n < 65536 ? +n : padrao);
  integracoes().email = {
    usuario: String(d.usuario || '').trim(),
    imap: { host: String(d.imap?.host || '').trim(), port: porta(d.imap?.port, 993) },
    smtp: { host: String(d.smtp?.host || '').trim(), port: porta(d.smtp?.port, 465) },
    leitura: d.leitura === 'tudo' ? 'tudo' : 'clientes',
    envio: d.envio === 'ligado' ? 'ligado' : 'desligado',
    senhaCripto: d.senha ? safeStorage.encryptString(String(d.senha)).toString('base64') : atual.senhaCripto || '',
  };
  salvarInteg();
  atualizarConexoes();
}
ipcMain.handle('email:remover', () => { delete integracoes().email; salvarInteg(); atualizarConexoes(); });

// WhatsApp: a ponte (whatsapp-bridge, do whatsapp-mcp) roda aqui, so em 127.0.0.1, protegida por token.
let ponte = null;
const wa = { status: 'desligado', qr: '', erro: '' };
function exeDaPonte() {
  const win = process.platform === 'win32';
  const dir = app.isPackaged ? process.resourcesPath : win ? path.join(__dirname, 'resources') : path.join(__dirname, 'whatsapp-bridge');
  return path.join(dir, win ? 'whatsapp-bridge.exe' : 'whatsapp-bridge-dev');
}
// Para a ponte e espera ela sair de verdade (ate 3 s): no Windows os arquivos do banco ficam presos ate la.
function pararPonte() {
  const p = ponte;
  ponte = null;
  if (!p || p.exitCode !== null) return Promise.resolve();
  return new Promise((ok) => {
    const t = setTimeout(ok, 3000);
    p.once('exit', () => { clearTimeout(t); ok(); });
    try { p.kill(); } catch { clearTimeout(t); ok(); }
  });
}
// Marcadores da ponte levam um nonce so deste inicio: texto de mensagem de cliente nao consegue forjar QR nem status.
let waNonce = '';
const prefixoQr = () => `CZAP_QR:${waNonce}:`;
async function linhaDaPonte(l) {
  const w = integracoes().whatsapp;
  if (waNonce && l.startsWith(prefixoQr())) { wa.status = 'qr'; wa.qr = await QRCode.toDataURL(l.slice(prefixoQr().length), { margin: 1, width: 240 }); }
  else if (!waNonce) return;
  else if (l === `CZAP_STATUS:vinculado:${waNonce}`) { wa.status = 'conectado'; wa.qr = ''; w.vinculadoEm ??= Date.now(); salvarInteg(); atualizarConexoes(); }
  else if (l === `CZAP_STATUS:conectado:${waNonce}`) { wa.status = 'conectado'; wa.qr = ''; }
  else if (l === `CZAP_STATUS:desconectado:${waNonce}`) { wa.status = 'desconectado'; }
  else if (/^\d\d:\d\d:\d\d\.\d+.*Timeout waiting for QR/.test(l)) // linha do log da ponte, que sempre comeca com a hora (mensagem de cliente comeca com "[")
    wa.erro = 'O código expirou. Desligue e ligue de novo para gerar outro.';
  else return;
  avisarTelas('wa:mudou');
}
async function ligarPonte() {
  await pararPonte();
  Object.assign(wa, { status: 'desligado', qr: '', erro: '' });
  const w = integracoes().whatsapp;
  if (!w?.ativo) return avisarTelas('wa:mudou');
  const exe = exeDaPonte();
  if (!fs.existsSync(exe)) { Object.assign(wa, { status: 'erro', erro: 'A ponte do WhatsApp não está instalada neste computador (rode npm run build:whatsapp).' }); return avisarTelas('wa:mudou'); }
  fs.mkdirSync(WA_DIR, { recursive: true });
  wa.status = 'iniciando';
  waNonce = remoto.novoToken();
  const p = spawn(exe, [], { cwd: WA_DIR, windowsHide: true, env: { ...process.env, WA_PORT: String(w.porta), WA_TOKEN: w.token, WA_NONCE: waNonce } });
  ponte = p; // o stdin fica aberto: se o workspace morrer, a ponte percebe e sai sozinha
  p.stderr.resume();
  let resto = '';
  p.stdout.on('data', (d) => { const linhas = (resto + d).split(/\r?\n/); resto = linhas.pop(); linhas.forEach(linhaDaPonte); });
  p.on('error', (e) => { Object.assign(wa, { status: 'erro', erro: e.message }); avisarTelas('wa:mudou'); });
  p.on('exit', () => {
    if (ponte !== p) return; // foi parada de proposito
    ponte = null;
    if (wa.status !== 'desconectado') { wa.status = 'erro'; wa.erro ||= 'A ponte do WhatsApp parou.'; }
    avisarTelas('wa:mudou');
  });
  avisarTelas('wa:mudou');
}
ipcMain.handle('wa:info', () => {
  const w = integracoes().whatsapp || {};
  return { ativo: !!w.ativo, status: wa.status, qr: wa.qr, erro: wa.erro, leitura: w.leitura || 'clientes', envio: w.envio || 'desligado',
    resumo: resumoDeEnvios(path.join(WA_DIR, 'envios.json'), w.vinculadoEm), novo: !!w.vinculadoEm && Date.now() - w.vinculadoEm < 7 * 864e5 };
});
ipcMain.handle('wa:diagnostico', () => {
  const w = integracoes().whatsapp || {};
  try { return { ok: true, ...criarWa({ db: path.join(WA_DIR, 'store', 'messages.db'), porta: w.porta, token: w.token, clientes: integracoes().clientes || [], leitura: w.leitura || 'clientes', envio: w.envio || 'desligado' }).diagnostico() }; }
  catch (e) { return { ok: false, erro: 'Ainda não há mensagens guardadas. Conecte o WhatsApp e espere o histórico chegar.' }; }
});
ipcMain.handle('wa:ativar', (_e, ativo) => {
  const w = (integracoes().whatsapp ??= { porta: 18081, leitura: 'clientes', envio: 'desligado', token: remoto.novoToken() });
  w.ativo = !!ativo;
  salvarInteg();
  atualizarConexoes();
  ligarPonte();
});
ipcMain.handle('wa:config', (_e, c) => {
  const w = integracoes().whatsapp;
  if (!w) return;
  w.leitura = c.leitura === 'tudo' ? 'tudo' : 'clientes';
  w.envio = c.envio === 'ligado' ? 'ligado' : 'desligado';
  salvarInteg();
  atualizarConexoes();
});
// Apaga a sessao e as mensagens guardadas, para ligar outro numero (ou so sair).
ipcMain.handle('wa:desvincular', async () => {
  await pararPonte();
  fs.rmSync(path.join(WA_DIR, 'store'), { recursive: true, force: true, maxRetries: 5, retryDelay: 300 });
  const w = integracoes().whatsapp;
  if (w) { w.ativo = false; delete w.vinculadoEm; salvarInteg(); }
  atualizarConexoes();
  ligarPonte();
});


// ---- Conversas em modo chat (Claude no modo estruturado, sem terminal) ----
const chats = new Map(); // id -> { sessao, wc }
function abrirChat(wc, { id, modelo, retomar, permissao }) {
  const cfg = lerConfig();
  if (!cfg.pastaMae || !fs.existsSync(cfg.pastaMae)) throw new Error('A pasta de trabalho não foi encontrada. Escolha outra em Configurações.');
  const cx = prepararClaude(cfg.pastaMae);
  const extras = ['--settings', configurarClaude(cx.permitir, { semStatus: true }), '--permission-mode', nucleo.PERMISSOES.includes(permissao) ? permissao : 'manual', ...cx.extras]; // no chat a linha de status nao roda (o uso vem dos eventos)
  const cmd = nucleo.comandoChat(process.platform, modelo, cx.instrucoes, process.env.CZAP_CHAT_CMD, process.env.SHELL, extras, retomar);
  const env = { ...process.env, DISABLE_NON_ESSENTIAL_MODEL_CALLS: '1', CZAP_EMAIL_SENHA: senhaEmail(), CZAP_WA_TOKEN: integracoes().whatsapp?.token || '', CZAP_CEL_TOKEN: integracoes().celular?.token || '' };
  limparMarcadores(env);
  const sessao = new SessaoChat({ arquivo: cmd.arquivo, args: cmd.args, cwd: cfg.pastaMae, env });
  sessao.on('evento', (e) => {
    if (e.t === 'uso') { const b = usoCache || {}; aplicarUso({ sessao: e.sessao || b.sessao || null, semana: e.semana || b.semana || null, atualizadoEm: Date.now(), fonte: 'chat' }); }
    if (!wc.isDestroyed()) wc.send('chat:evento', id, e);
  });
  sessao.on('saiu', (code, erro) => { chats.delete(id); if (!wc.isDestroyed()) wc.send('chat:saiu', id, code, erro); });
  chats.set(id, { sessao, wc });
  sessao.iniciar();
}
const sessaoDe = (id) => chats.get(id)?.sessao;
ipcMain.handle('chat:abrir', (e, o) => abrirChat(e.sender, { id: String(o.id), modelo: o.modelo, retomar: o.retomar, permissao: o.permissao }));
ipcMain.on('chat:enviar', (_e, id, texto) => { if (typeof texto === 'string' && texto.length < 100000) sessaoDe(id)?.enviar(texto); });
// extra = { answers: { pergunta: "opcao" } } so para perguntas do Claude; qualquer outra forma e descartada
const respostasValidas = (x) => (x && typeof x === 'object' && x.answers && typeof x.answers === 'object' && Object.keys(x.answers).length <= 8
  && Object.entries(x.answers).every(([k, v]) => typeof k === 'string' && k.length < 500 && typeof v === 'string' && v.length < 500) ? { answers: { ...x.answers } } : undefined);
ipcMain.on('chat:responder', (_e, id, pedido, permitir, extra) => sessaoDe(id)?.responder(String(pedido), !!permitir, respostasValidas(extra)));
ipcMain.on('chat:interromper', (_e, id) => sessaoDe(id)?.interromper());
ipcMain.on('chat:permissao', (_e, id, modo) => { if (nucleo.PERMISSOES.includes(modo)) sessaoDe(id)?.trocarPermissao(modo); });
ipcMain.on('chat:modelo', (_e, id, modelo) => { if (nucleo.MODELOS.includes(modelo)) sessaoDe(id)?.trocarModelo(modelo); });
ipcMain.on('chat:fechar', (_e, id) => { const c = chats.get(id); chats.delete(id); c?.sessao.fechar(); });
// Conversas antigas desta pasta (para "Retomar anterior"): titulo = primeira mensagem do usuario.
ipcMain.handle('chat:sessoes', () => {
  const pasta = lerConfig().pastaMae;
  if (!pasta) return [];
  const dir = path.join(CLAUDE_DIR, 'projects', pasta.replace(/[^A-Za-z0-9]/g, '-'));
  let arqs = [];
  try { arqs = fs.readdirSync(dir).filter((f) => f.endsWith('.jsonl')).map((f) => ({ f, t: fs.statSync(path.join(dir, f)).mtimeMs })).sort((a, b) => b.t - a.t).slice(0, 15); } catch { return []; }
  return arqs.map(({ f, t }) => {
    let titulo = '(sem título)';
    try {
      const fd = fs.openSync(path.join(dir, f), 'r'); // so os primeiros 64 KB (a conversa pode ter centenas de MB)
      const pedaco = Buffer.alloc(65536);
      const lidos = fs.readSync(fd, pedaco, 0, 65536, 0);
      fs.closeSync(fd);
      const buf = pedaco.subarray(0, lidos).toString('utf8');
      for (const l of buf.split('\n')) {
        let o; try { o = JSON.parse(l); } catch { continue; }
        const c = o.type === 'user' ? o.message?.content : null;
        const txt = typeof c === 'string' ? c : Array.isArray(c) ? c.find((x) => x.type === 'text')?.text : '';
        if (txt && !txt.startsWith('<')) { titulo = txt.replace(/\s+/g, ' ').slice(0, 70); break; }
      }
    } catch { /* arquivo ilegivel */ }
    return { id: f.replace(/\.jsonl$/, ''), titulo, quando: t };
  });
});

// Mensagens de uma conversa gravada (para reabrir as abas com o que ja foi dito). null = nao existe.
ipcMain.handle('chat:historico', (_e, sid) => {
  const pasta = lerConfig().pastaMae;
  if (!pasta || !/^[\w-]{8,64}$/.test(String(sid))) return null;
  const arq = path.join(CLAUDE_DIR, 'projects', pasta.replace(/[^A-Za-z0-9]/g, '-'), `${sid}.jsonl`);
  try {
    const tam = fs.statSync(arq).size, n = Math.min(tam, 4 << 20), buf = Buffer.alloc(n), fd = fs.openSync(arq, 'r'); // so o final (a conversa pode ser enorme)
    fs.readSync(fd, buf, 0, n, tam - n); fs.closeSync(fd);
    const txt = buf.toString('utf8');
    return nucleo.historicoDeJsonl(tam > n ? txt.slice(txt.indexOf('\n') + 1) : txt);
  } catch { return null; }
});

// ---- Janelas ----
function criarJanela() {
  const area = screen.getPrimaryDisplay().workAreaSize;
  const win = new BrowserWindow({
    width: Math.min(1280, area.width), height: Math.min(820, area.height), minWidth: 960, minHeight: 560,
    title: 'CZAP A.I Workspace', backgroundColor: '#d5d8d3', show: false,
    icon: path.join(__dirname, 'renderer', 'icone.png'), // icone da janela e da barra de tarefas
    webPreferences: {
      preload: path.join(__dirname, 'preload.js'),
      contextIsolation: true, sandbox: true, nodeIntegration: false,
      partition: 'czap', // sessao so em memoria: nada gravado em disco
    },
  });
  win.loadFile(path.join(__dirname, 'renderer', 'index.html'));
  win.once('ready-to-show', () => win.show());
  win.on('focus', () => win.flashFrame(false));
  win.webContents.setWindowOpenHandler(({ url }) => { shell.openExternal(url); return { action: 'deny' }; });
  win.webContents.on('will-navigate', (e) => e.preventDefault());
  win.on('close', (e) => {
    const abertas = [...ptys.values()].filter((p) => p.wc === win.webContents).length + [...chats.values()].filter((c) => c.wc === win.webContents).length;
    if (!abertas || saindo || SMOKE) return;
    const r = dialog.showMessageBoxSync(win, {
      type: 'question', buttons: ['Fechar', 'Cancelar'], defaultId: 1, cancelId: 1,
      title: 'CZAP A.I Workspace', message: 'Fechar a janela?',
      detail: abertas === 1 ? 'A conversa aberta será encerrada.' : `As ${abertas} conversas abertas serão encerradas.`,
    });
    if (r === 1) e.preventDefault();
  });
  const wcId = win.webContents.id;
  win.on('closed', () => { snaps.delete(wcId); celular?.mudou(); matar((p) => p.wc.isDestroyed()); matarChats((c) => c.wc.isDestroyed()); });
  return win;
}

// Um so programa aberto: clicar no atalho de novo abre outra janela nele.
const unico = SMOKE || app.requestSingleInstanceLock();
if (!unico) app.quit();
app.on('second-instance', () => criarJanela());

let saindo = false;
let atualizando = false;
app.on('before-quit', (e) => {
  if (saindo || !unico) return;
  saindo = true;
  e.preventDefault();
  matar();
  matarChats();
  celular?.parar();
  pararPonte();
  // Espera os processos soltarem os arquivos, limpa e sai.
  // Ao atualizar, nada pode ficar aberto segurando o .exe (o ajudante de limpeza e o proprio exe): o instalador nao consegue trocar o arquivo.
  setTimeout(() => { limparAoFechar(); if (!atualizando) limparDepoisDeSair(); app.exit(0); }, atualizando ? 600 : 1200);
});
app.on('window-all-closed', () => app.quit());

app.whenReady().then(() => {
  if (!unico) return;
  // Sobras da ultima vez (arquivos que estavam presos ao fechar).
  nucleo.apagar(grupos().app);
  if (process.platform !== 'darwin') Menu.setApplicationMenu(null);
  else app.dock?.setIcon(path.join(__dirname, 'renderer', 'icone.png')); // (desenvolvimento no macOS)
  const win = criarJanela();
  if (!SMOKE) ligarCelular();
  vigiarUso();
  // O que abre processos (plano, uso ao vivo, ponte do WhatsApp) espera a animacao de entrada terminar: nao disputa CPU com ela.
  setTimeout(() => {
    if (!SMOKE) { atualizarPlano(); setInterval(atualizarPlano, 10 * 60 * 1000); }
    ligarUsoAoVivo();
    if (!SMOKE) { ligarPonte(); require('./atualizacao').iniciar(() => BrowserWindow.getAllWindows().find((w) => !w.isDestroyed()), () => { atualizando = true; }); }
  }, SMOKE ? 0 : 4000);

  if (SMOKE) {
    win.webContents.on('console-message', (_e, nivel, texto) => { if (nivel >= 2) console.log('RENDERER_ERRO:', texto); }); // erro de JavaScript na tela reprova o smoke
    win.webContents.on('render-process-gone', () => console.log('RENDERER_ERRO: o processo da tela caiu'));
    const esperar = (ms) => new Promise((r) => setTimeout(r, ms));
    const js = (c) => win.webContents.executeJavaScript(c);
    const print = async (sufixo) => fs.writeFileSync(SMOKE.replace(/\.png$/, `${sufixo}.png`), (await win.webContents.capturePage()).toPNG());
    (async () => {
      await js("window.__q = []; (function f(t) { window.__q.push(t); if (window.__q.length < 400) requestAnimationFrame(f); })(performance.now()); 0"); // mede a fluidez da entrada
      await esperar(700);
      await print('-entrada'); // comeco da animacao de entrada
      await esperar(1000);
      await print('-entrada2'); // logo completa, com o brilho passando
      await esperar(750);
      await print('-voo'); // logo voando para o topo
      await esperar(1550);
      console.log('QUADROS:', await js("(() => { const q = window.__q.filter((t) => t < window.__q[0] + 3800), d = q.slice(1).map((x, i) => x - q[i]).sort((a, b) => a - b); return JSON.stringify({ quadros: q.length, mediana_ms: Math.round(d[d.length >> 1]), p95_ms: Math.round(d[Math.floor(d.length * .95)]), maiores_ms: d.slice(-6).map(Math.round) }); })()"));
      await js("enviar('PING_123')"); // mesmo caminho dos atalhos e botoes
      await esperar(2000);
      await print('');
      const ok = saidaSmoke.includes('CZAP_OK') && saidaSmoke.includes('GOT_PING_123');
      console.log(ok ? 'SMOKE_PTY_OK' : `SMOKE_PTY_FALHOU: ${JSON.stringify(saidaSmoke.slice(0, 300))}`);
      if (process.env.CZAP_CHAT_CMD) { // modo chat contra o Claude de mentira (fake-claude.js): mensagem, passo, permissao e resposta
        await js("cfg.modoConversa = 'chat'; novaAba(); 0"); // (o 0 evita devolver a aba, que nao pode ser clonada)
        await esperar(1500);
        await js("enviar('Oi, tudo bem?')");
        await esperar(1200);
        await js("enviar('crie o arquivo memorial')");
        await esperar(1200);
        await print('-chat-permissao');
        await js("document.querySelector('#faixa-sim').click()");
        await esperar(1500);
        await js("enviar('faça uma pergunta')");
        await esperar(1200);
        await print('-chat-pergunta');
        await js("document.querySelectorAll('.painel-chat:not([hidden]) .escolha-op')[1].click()"); // escolhe "Azul"
        await esperar(1500);
        await print('-chat');
        const txt = await js("(document.querySelector('.painel-chat:not([hidden]) .chat') || {}).innerText || ''");
        console.log(txt.includes('Entendi: Oi, tudo bem?') && txt.includes('Criando memorial.docx') && txt.includes('Criei o memorial.') && txt.includes('Você escolheu Azul.') ? 'SMOKE_CHAT_OK' : `SMOKE_CHAT_FALHOU: ${JSON.stringify(txt.slice(0, 400))}`);
      }
      await js("document.querySelector('#btn-enviar-cliente').click()");
      await esperar(900);
      await print('-enviar');
      await js("document.querySelector('#dlg-enviar [data-fechar]').click()");
      await js("document.querySelector('#btn-config').click()");
      await esperar(600);
      await print('-config');
      await js("document.querySelector('#cfg-limpar').click()");
      await esperar(1200);
      await print('-limpeza');
      await js("document.querySelector('#lp-cancelar').click(); document.querySelector('#btn-conexoes').click()");
      await esperar(900);
      await print('-conexoes');
      await js("document.querySelector('#dlg-conexoes [data-fechar]').click(); document.querySelector('#btn-ajuda').click()");
      await esperar(500);
      await js("const q = document.querySelector('#ajuda-q'); q.value = 'whatsapp'; q.dispatchEvent(new Event('input'))");
      await esperar(500);
      await print('-ajuda');
      await js("document.querySelector('#dlg-ajuda [data-fechar]').click()");
      if (process.env.CZAP_SMOKE_CEL) { // opcional: liga o acesso pelo celular e tira print do QR do app Android
        await js("document.querySelector('#dlg-ajuda [data-fechar]')?.click(); czap.celular.ativar(true); 0");
        await esperar(800);
        await js("document.querySelector('#btn-conexoes').click()");
        await esperar(1500);
        await print('-celular');
        await js("czap.celular.ativar(false); 0");
      }
      if (process.env.CZAP_SMOKE_WA) { // opcional (precisa de rede): liga a ponte do WhatsApp e tira print do QR
        await js("czap.whatsapp.ativar(true)");
        await esperar(7000);
        await js("document.querySelector('#btn-conexoes').click()");
        await esperar(800);
        await js("document.querySelector('#sec-whatsapp').scrollIntoView()");
        await esperar(400);
        await print('-whatsapp');
        await js("czap.whatsapp.desvincular()");
      }
      win.setContentSize(1024, 680);
      await esperar(900);
      await print('-estreito');
      app.quit();
    })();
  }
});
