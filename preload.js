const { contextBridge, ipcRenderer, webUtils } = require('electron');

contextBridge.exposeInMainWorld('czap', {
  plataforma: process.platform,
  abrir: (opts) => ipcRenderer.invoke('pty:abrir', opts),
  escrever: (id, d) => ipcRenderer.send('pty:escrever', id, d),
  redimensionar: (id, c, r) => ipcRenderer.send('pty:redimensionar', id, c, r),
  fechar: (id) => ipcRenderer.send('pty:fechar', id),
  aoReceber: (fn) => ipcRenderer.on('pty:dados', (_e, id, d) => fn(id, d)),
  aoSair: (fn) => ipcRenderer.on('pty:saiu', (_e, id, code) => fn(id, code)),
  lerConfig: () => ipcRenderer.invoke('config:ler'),
  salvarConfig: (c) => ipcRenderer.invoke('config:salvar', c),
  atalhosPadrao: () => ipcRenderer.invoke('config:atalhosPadrao'),
  aoMudarConfig: (fn) => ipcRenderer.on('config:mudou', (_e, c) => fn(c)),
  escolherPasta: () => ipcRenderer.invoke('pasta:escolher'),
  escolherArquivo: () => ipcRenderer.invoke('arquivo:escolher'),
  abrirPasta: () => ipcRenderer.invoke('pasta:abrir'),
  caminhoDoArquivo: (f) => webUtils.getPathForFile(f),
  lerClip: () => ipcRenderer.invoke('clip:ler'),
  escreverClip: (t) => ipcRenderer.send('clip:escrever', t),
  novaJanela: () => ipcRenderer.send('janela:nova'),
  medirLimpeza: () => ipcRenderer.invoke('limpeza:medir'),
  limpar: (quais) => ipcRenderer.invoke('limpeza:executar', quais),
});
