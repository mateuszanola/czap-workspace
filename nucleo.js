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

const MANTER_APP = /^(config\.json|Singleton.*|lockfile)$/;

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
    // config.json = preferencias; Singleton*/lockfile = trava de "um programa aberto so".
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
function montarComando(plataforma, modelo, instrucoes, override, shellUnix) {
  if (!MODELOS.includes(modelo)) modelo = 'sonnet';
  if (plataforma === 'win32') {
    const cmd = override || `& claude --model ${modelo} --append-system-prompt-file '${instrucoes.replace(/'/g, "''")}'`;
    return { arquivo: 'powershell.exe', args: ['-NoLogo', '-NoProfile', '-ExecutionPolicy', 'Bypass', '-Command', cmd] };
  }
  const cmd = override || `claude --model ${modelo} --append-system-prompt-file '${instrucoes.replace(/'/g, "'\\''")}'`;
  return { arquivo: shellUnix || '/bin/zsh', args: ['-l', '-c', cmd] };
}

module.exports = { MODELOS, TEMP_CLAUDE, alvos, tamanho, apagar, montarComando };
