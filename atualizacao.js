// Avisa quando ha uma versao nova (Releases do GitHub) e atualiza com um clique. So no programa instalado, no Windows.
const { app, dialog } = require('electron');
const fs = require('fs');
const path = require('path');

// Registro em dados/atualizacao.log: se uma atualizacao falhar, da para ver o motivo.
const ARQ = path.join(app.getPath('userData'), 'dados', 'atualizacao.log');
function registrar(...partes) {
  try {
    fs.mkdirSync(path.dirname(ARQ), { recursive: true });
    if (fs.existsSync(ARQ) && fs.statSync(ARQ).size > 200 * 1024) fs.writeFileSync(ARQ, ''); // nao cresce sem fim
    fs.appendFileSync(ARQ, `${new Date().toISOString()} ${partes.map((p) => (p instanceof Error ? p.stack || p.message : typeof p === 'string' ? p : JSON.stringify(p))).join(' ')}\n`);
  } catch { /* sem log */ }
}

// antes() roda logo antes de fechar para instalar (o main usa para nao deixar nada aberto segurando os arquivos)
function iniciar(janela, antes = () => {}) {
  registrar(`iniciando: versao ${app.getVersion()}, exe ${process.execPath}`);
  if (!app.isPackaged || process.platform !== 'win32') return;
  let au;
  try { au = require('electron-updater').autoUpdater; } catch (e) { registrar('electron-updater indisponivel', e); return; }
  au.autoDownload = false;
  au.autoInstallOnAppQuit = false;
  au.logger = { info: (...a) => registrar('info', ...a), warn: (...a) => registrar('warn', ...a), error: (...a) => registrar('erro', ...a), debug: () => {} };
  let perguntou = '';
  au.on('update-available', async (info) => {
    registrar(`versao nova ${info.version} (esta e a ${app.getVersion()})`);
    if (perguntou === info.version) return; // so uma pergunta por versao em cada abertura
    perguntou = info.version;
    const { response } = await dialog.showMessageBox(janela(), {
      type: 'info', title: 'Atualização do CZAP A.I Workspace', message: `Há uma versão nova do CZAP A.I Workspace (${info.version}).`,
      detail: `Você está na versão ${app.getVersion()}. Atualizar leva cerca de um minuto; suas conversas e conexões ficam como estão.`,
      buttons: ['Atualizar agora', 'Depois'], defaultId: 0, cancelId: 1, noLink: true,
    });
    if (response === 0) au.downloadUpdate().catch((e) => registrar('erro ao baixar', e));
  });
  au.on('update-not-available', (info) => registrar(`sem versao nova (disponivel ${info?.version}, instalada ${app.getVersion()})`));
  au.on('download-progress', (p) => janela()?.setProgressBar(p.percent / 100));
  au.on('update-downloaded', (info) => {
    registrar(`baixada ${info.version}; fechando para instalar`);
    janela()?.setProgressBar(-1);
    antes();
    au.quitAndInstall(false, true); // fecha, instala e reabre
  });
  au.on('error', (e) => { registrar('erro', e); janela()?.setProgressBar(-1); }); // sem internet ou sem Release: segue sem avisar
  const buscar = () => au.checkForUpdates().catch((e) => registrar('erro ao procurar', e));
  buscar();
  setInterval(buscar, 6 * 60 * 60 * 1000); // quem deixa o programa aberto o dia todo tambem e avisado
}
module.exports = { iniciar };
