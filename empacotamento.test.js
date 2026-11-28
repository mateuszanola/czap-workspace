// Garante que todo arquivo local usado pelo programa esta na lista do instalador (package.json, build.files).
// Um arquivo esquecido so aparece depois de instalado: "Cannot find module".
const assert = require('assert');
const fs = require('fs');
const files = require('./package.json').build.files;
const raiz = ['main.js', 'preload.js', 'statusline.js', 'mcp-email.js', 'mcp-whatsapp.js', 'mcp-avisos.js'];
const vistos = new Set();
(function varrer(arq) {
  if (vistos.has(arq)) return;
  vistos.add(arq);
  assert.ok(files.includes(arq) || files.some((g) => g.endsWith('/**') && arq.startsWith(g.slice(0, -2))), `${arq} nao esta em build.files do package.json`);
  for (const m of fs.readFileSync(arq, 'utf8').matchAll(/require\('\.\/([\w-]+)'\)/g)) varrer(`${m[1]}.js`);
})(raiz[0]);
raiz.slice(1).forEach((r) => (function v(arq) { if (!vistos.has(arq)) { vistos.add(arq); assert.ok(files.includes(arq), `${arq} fora de build.files`); for (const m of fs.readFileSync(arq, 'utf8').matchAll(/require\('\.\/([\w-]+)'\)/g)) v(`${m[1]}.js`); } })(r));
console.log('empacotamento.test.js: tudo certo');
