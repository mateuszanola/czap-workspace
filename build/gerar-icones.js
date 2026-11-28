// Gera os icones do CZAP Workspace a partir da logo vetorial (renderer/logo.svg): monograma "CZ" em quadrado escuro.
// Uso: node_modules/.bin/electron build/gerar-icones.js
// Saidas: build/icon.png e build/icon.ico (instalador e .exe), renderer/icone.png (janela), mobile/icone*.png e apple-touch.png (celular),
// android/.../ic_launcher_foreground.png (icone adaptativo do app Android).
const { app, BrowserWindow, nativeImage } = require('electron');
const fs = require('fs');
const path = require('path');

const raiz = path.join(__dirname, '..');
const pecas = [...fs.readFileSync(path.join(raiz, 'renderer', 'logo.svg'), 'utf8').matchAll(/<path fill="([^"]+)" d="([^"]+)"\/>/g)].slice(0, 3); // C e as duas barras do Z
const LARG = 82.1, ALT = 44; // caixa do monograma, em unidades da logo

function svg({ cheio, escala, semFundo }) {
  const w = 1024 * escala, s = w / LARG, x = (1024 - w) / 2, y = (1024 - ALT * s) / 2;
  const marca = pecas.map(([, f, d], i) => `<path fill="${i === 0 ? '#f4f5f1' : f}" d="${d}"/>`.replace(/^<path fill="[^"]+"/, (m) => m)).join('');
  const fundo = semFundo ? '' : cheio ? '<rect width="1024" height="1024" fill="url(#g)"/>' : '<rect width="1024" height="1024" rx="228" fill="url(#g)"/>';
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 1024 1024" width="1024" height="1024"><defs><linearGradient id="g" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#2a2f34"/><stop offset="1" stop-color="#1d2125"/></linearGradient></defs>${fundo}<g transform="translate(${x} ${y}) scale(${s})">${marca}</g></svg>`;
}

async function renderizar(janela, opcoes) {
  await janela.loadURL(`data:text/html;charset=utf-8,${encodeURIComponent(`<style>html,body{margin:0;background:transparent}</style>${svg(opcoes)}`)}`);
  await new Promise((r) => setTimeout(r, 300));
  return janela.webContents.capturePage();
}
const redim = (img, n) => img.resize({ width: n, height: n, quality: 'best' }).toPNG();

// .ico com PNGs dentro (aceito pelo Windows desde o Vista)
function ico(pngs) {
  const cab = Buffer.alloc(6); cab.writeUInt16LE(1, 2); cab.writeUInt16LE(pngs.length, 4);
  let desloc = 6 + 16 * pngs.length;
  const entradas = pngs.map(({ n, png }) => { const e = Buffer.alloc(16); e[0] = n === 256 ? 0 : n; e[1] = n === 256 ? 0 : n; e.writeUInt16LE(1, 4); e.writeUInt16LE(32, 6); e.writeUInt32LE(png.length, 8); e.writeUInt32LE(desloc, 12); desloc += png.length; return e; });
  return Buffer.concat([cab, ...entradas, ...pngs.map((p) => p.png)]);
}

app.whenReady().then(async () => {
  app.setPath('userData', fs.mkdtempSync(path.join(require('os').tmpdir(), 'czap-icones-')));
  const j = new BrowserWindow({ width: 1024, height: 1024, show: false, transparent: true, frame: false, backgroundColor: '#00000000', webPreferences: { offscreen: false }, paintWhenInitiallyHidden: true });
  j.setContentSize(1024, 1024);
  const normal = await renderizar(j, { cheio: false, escala: 0.66 });
  const seguro = await renderizar(j, { cheio: true, escala: 0.5 }); // maskable: o desenho cabe na zona segura (centro de 80%)
  const primeiroPlano = await renderizar(j, { semFundo: true, escala: 0.5 }); // Android: camada da frente do icone adaptativo (o fundo e a cor #1D2125)
  const grava = (rel, buf) => { fs.mkdirSync(path.dirname(path.join(raiz, rel)), { recursive: true }); fs.writeFileSync(path.join(raiz, rel), buf); console.log('ok', rel); };
  grava('build/icon.png', redim(normal, 512));
  grava('build/icon.ico', ico([16, 24, 32, 48, 64, 128, 256].map((n) => ({ n, png: redim(normal, n) }))));
  grava('renderer/icone.png', redim(normal, 256));
  grava('mobile/icone.png', redim(normal, 512));
  grava('mobile/icone-192.png', redim(normal, 192));
  grava('mobile/icone-maskable.png', redim(seguro, 512));
  grava('mobile/apple-touch.png', redim(seguro, 180));
  grava('android/app/src/main/res/drawable-nodpi/ic_launcher_foreground.png', redim(primeiroPlano, 432));
  app.quit();
});
