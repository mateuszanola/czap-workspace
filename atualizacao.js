// Avisa quando ha uma versao nova (Releases do GitHub) e atualiza com um clique. So no programa instalado, no Windows.
const { app, dialog } = require('electron');

function iniciar(janela) {
  if (!app.isPackaged || process.platform !== 'win32') return;
  let au;
  try { au = require('electron-updater').autoUpdater; } catch { return; }
  au.autoDownload = false;
  au.autoInstallOnAppQuit = false;
  let perguntou = '';
  au.on('update-available', async (info) => {
    if (perguntou === info.version) return; // so uma pergunta por versao em cada abertura
    perguntou = info.version;
    const { response } = await dialog.showMessageBox(janela(), {
      type: 'info', title: 'Atualização do CZAP A.I Workspace', message: `Há uma versão nova do CZAP A.I Workspace (${info.version}).`,
      detail: 'Atualizar leva cerca de um minuto. Suas conversas e conexões ficam como estão.',
      buttons: ['Atualizar agora', 'Depois'], defaultId: 0, cancelId: 1, noLink: true,
    });
    if (response === 0) au.downloadUpdate().catch(() => {});
  });
  au.on('download-progress', (p) => janela()?.setProgressBar(p.percent / 100));
  au.on('update-downloaded', () => { janela()?.setProgressBar(-1); au.quitAndInstall(false, true); }); // fecha, instala e reabre
  au.on('error', () => { janela()?.setProgressBar(-1); }); // sem internet ou sem Release: segue sem avisar
  const buscar = () => au.checkForUpdates().catch(() => {});
  buscar();
  setInterval(buscar, 6 * 60 * 60 * 1000); // quem deixa o programa aberto o dia todo tambem e avisado
}
module.exports = { iniciar };
