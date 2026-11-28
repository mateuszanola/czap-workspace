// Compila a ponte do WhatsApp (whatsapp-bridge/, em Go, sem dependencia de C).
// `node build-whatsapp.js`        -> resources/whatsapp-bridge.exe (vai no instalador do Windows)
// `node build-whatsapp.js host`   -> whatsapp-bridge/whatsapp-bridge-dev (para testar neste computador)
const { spawnSync } = require('child_process');
const path = require('path');

const host = process.argv[2] === 'host';
const saida = host ? path.join(__dirname, 'whatsapp-bridge', 'whatsapp-bridge-dev') : path.join(__dirname, 'resources', 'whatsapp-bridge.exe');
const env = { ...process.env, CGO_ENABLED: '0', ...(host ? {} : { GOOS: 'windows', GOARCH: 'amd64' }) };
const r = spawnSync('go', ['build', '-ldflags=-s -w', '-o', saida, '.'], { cwd: path.join(__dirname, 'whatsapp-bridge'), env, stdio: 'inherit' });
if (r.status !== 0) { console.error('Falhou. Precisa do Go instalado (go.dev/dl).'); process.exit(r.status || 1); }
console.log('Pronto:', saida);
