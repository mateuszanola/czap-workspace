const { app, BrowserWindow, ipcMain, dialog, clipboard, shell, Menu, screen } = require('electron');
const fs = require('fs');
const os = require('os');
const path = require('path');
const pty = require('node-pty');
const { spawn } = require('child_process');
const nucleo = require('./nucleo');

// Teste automatico (smoke.js): pasta de dados isolada, comando falso, sai sozinho.
const SMOKE = process.env.CZAP_SMOKE;
if (SMOKE) app.setPath('userData', process.env.CZAP_SMOKE_USERDATA);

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
const PADRAO = { pastaMae: '', modelo: 'sonnet', fonte: 15, apagarConversasAoFechar: true, atalhos: ATALHOS_PADRAO };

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

function abrirPty(wc, { id, modelo, cols, rows }) {
  const cfg = lerConfig();
  if (!cfg.pastaMae || !fs.existsSync(cfg.pastaMae)) throw new Error('A pasta de trabalho não foi encontrada. Escolha outra em Configurações.');
  const { arquivo, args } = nucleo.montarComando(process.platform, modelo, INSTRUCOES, process.env.CZAP_CMD, process.env.SHELL);
  const env = { ...process.env, TERM: 'xterm-256color', COLORTERM: 'truecolor', DISABLE_NON_ESSENTIAL_MODEL_CALLS: '1' };
  delete env.ELECTRON_RUN_AS_NODE;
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
  salvarConfig(c);
  for (const w of BrowserWindow.getAllWindows()) w.webContents.send('config:mudou', c);
});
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
const manter = /^(config\\.json|Singleton.*|lockfile)$/;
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

// ---- Janelas ----
function criarJanela() {
  const area = screen.getPrimaryDisplay().workAreaSize;
  const win = new BrowserWindow({
    width: Math.min(1280, area.width), height: Math.min(820, area.height), minWidth: 960, minHeight: 560,
    title: 'CZAP Workspace', backgroundColor: '#d5d8d3', show: false,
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
    const abertas = [...ptys.values()].filter((p) => p.wc === win.webContents).length;
    if (!abertas || saindo || SMOKE) return;
    const r = dialog.showMessageBoxSync(win, {
      type: 'question', buttons: ['Fechar', 'Cancelar'], defaultId: 1, cancelId: 1,
      title: 'CZAP Workspace', message: 'Fechar a janela?',
      detail: abertas === 1 ? 'A conversa aberta será encerrada.' : `As ${abertas} conversas abertas serão encerradas.`,
    });
    if (r === 1) e.preventDefault();
  });
  win.on('closed', () => matar((p) => p.wc.isDestroyed()));
  return win;
}

// Um so programa aberto: clicar no atalho de novo abre outra janela nele.
const unico = SMOKE || app.requestSingleInstanceLock();
if (!unico) app.quit();
app.on('second-instance', () => criarJanela());

let saindo = false;
app.on('before-quit', (e) => {
  if (saindo || !unico) return;
  saindo = true;
  e.preventDefault();
  matar();
  // Espera os processos soltarem os arquivos, limpa e sai.
  setTimeout(() => { limparAoFechar(); limparDepoisDeSair(); app.exit(0); }, 1200);
});
app.on('window-all-closed', () => app.quit());

app.whenReady().then(() => {
  if (!unico) return;
  // Sobras da ultima vez (arquivos que estavam presos ao fechar).
  nucleo.apagar(grupos().app);
  if (process.platform !== 'darwin') Menu.setApplicationMenu(null);
  const win = criarJanela();

  if (SMOKE) {
    const esperar = (ms) => new Promise((r) => setTimeout(r, ms));
    const js = (c) => win.webContents.executeJavaScript(c);
    const print = async (sufixo) => fs.writeFileSync(SMOKE.replace(/\.png$/, `${sufixo}.png`), (await win.webContents.capturePage()).toPNG());
    (async () => {
      await esperar(4000);
      await js("enviar('PING_123')"); // mesmo caminho dos atalhos e botoes
      await esperar(2000);
      await print('');
      const ok = saidaSmoke.includes('CZAP_OK') && saidaSmoke.includes('GOT_PING_123');
      console.log(ok ? 'SMOKE_PTY_OK' : `SMOKE_PTY_FALHOU: ${JSON.stringify(saidaSmoke.slice(0, 300))}`);
      await js("document.querySelector('#btn-config').click()");
      await esperar(600);
      await print('-config');
      await js("document.querySelector('#cfg-cancelar').click(); document.querySelector('#btn-limpeza').click()");
      await esperar(1200);
      await print('-limpeza');
      await js("document.querySelector('#lp-cancelar').click()");
      win.setContentSize(1024, 680);
      await esperar(900);
      await print('-estreito');
      app.quit();
    })();
  }
});
