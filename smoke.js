// Teste de ponta a ponta: abre o app de verdade, roda um terminal com comando falso,
// tira um print, fecha e confere a limpeza. Nunca toca no ~/.claude real nem chama o Claude.
// Uso: node smoke.js                      (modo desenvolvimento)
//      node smoke.js "caminho\\do\\app.exe" (app empacotado)
const assert = require('assert');
const { spawnSync } = require('child_process');
const fs = require('fs');
const os = require('os');
const path = require('path');

const raiz = fs.mkdtempSync(path.join(os.tmpdir(), 'czap-smoke-'));
const userData = path.join(raiz, 'userData');
const claude = path.join(raiz, '.claude');
const trabalho = path.join(raiz, 'Trabalhos');
const png = path.join(__dirname, 'smoke.png');
const criar = (p) => { fs.mkdirSync(path.dirname(p), { recursive: true }); fs.writeFileSync(p, 'x'); };

fs.mkdirSync(trabalho, { recursive: true });
fs.mkdirSync(userData, { recursive: true });
fs.writeFileSync(path.join(userData, 'config.json'), JSON.stringify({ pastaMae: trabalho, modoConversa: 'terminal', apagarConversasAoFechar: true, ultimaVersaoVista: require('./package.json').version })); // o terminal e testado primeiro; o chat, depois, no mesmo app
const skill = path.join(claude, 'skills', 'skm-powertools-helper', 'SKILL.md');
const memoria = path.join(claude, 'projects', 'x', 'memory', 'MEMORY.md');
const temp = path.join(claude, 'shell-snapshots', 's.sh');
const conversa = path.join(claude, 'projects', 'x', 'abc.jsonl');
[skill, memoria, temp, conversa].forEach(criar);
fs.rmSync(png, { force: true });

const win = process.platform === 'win32';
const exe = process.argv[2] || require('electron');
const args = process.argv[2] ? [] : ['.'];
const r = spawnSync(exe, args, {
  cwd: __dirname, encoding: 'utf8', timeout: 60000,
  env: {
    ...process.env,
    CZAP_SMOKE: png,
    CZAP_CHAT_CMD: win ? `& '${process.execPath}' '${path.join(__dirname, 'fake-claude.js')}'` : `'${process.execPath}' '${path.join(__dirname, 'fake-claude.js')}'`,
    CZAP_SMOKE_USERDATA: userData,
    CLAUDE_CONFIG_DIR: claude,
    CZAP_CMD: win
      ? "Write-Output CZAP_OK; $x = Read-Host; Write-Output ('GOT_' + $x); Write-Output 'Do you want to create memorial_revisado.docx?'; Write-Output '  1. Yes'; Write-Output '  2. No'; Start-Sleep 30"
      : "echo CZAP_OK; read x; echo GOT_$x; printf 'Do you want to create memorial_revisado.docx?\\n  1. Yes\\n  2. No\\n'; sleep 30",
  },
});
console.log(r.stdout, r.stderr);

assert.ok(r.stdout.includes('SMOKE_PTY_OK'), 'o terminal nao respondeu');
assert.ok(r.stdout.includes('SMOKE_CHAT_OK'), `o modo chat falhou: ${r.stdout.split('SMOKE_CHAT_FALHOU')[1]?.slice(0, 300)}`);
assert.ok(!r.stdout.includes('RENDERER_ERRO'), `erro de JavaScript na tela: ${r.stdout.split('RENDERER_ERRO')[1]?.slice(0, 300)}`);
for (const p of ['', '-entrada', '-entrada2', '-voo', '-chat-permissao', '-chat-pergunta', '-chat', '-enviar', '-config', '-limpeza', '-conexoes', '-ajuda']) assert.ok(fs.statSync(png.replace(/\.png$/, `${p}.png`)).size > 5000, `print${p} vazio`);
assert.ok(fs.existsSync(skill), 'apagou skill');
assert.ok(fs.existsSync(memoria), 'apagou memoria');
assert.ok(fs.existsSync(path.join(userData, 'config.json')), 'apagou configuracao');
assert.ok(!fs.existsSync(temp), 'nao apagou temporario do Claude');
assert.ok(!fs.existsSync(conversa), 'nao apagou historico de conversa');
// O ajudante de limpeza roda depois que o app fecha: espera ate 15 s.
const sobras = () => fs.readdirSync(userData).filter((f) => !/^(config\.json|dados|Local State|Singleton.*|lockfile)$/.test(f));
const fim = Date.now() + 15000;
while (sobras().length && Date.now() < fim) spawnSync(process.execPath, ['-e', 'setTimeout(()=>{},500)']);
assert.deepStrictEqual(sobras(), [], 'cache do app nao foi apagado depois de fechar');

fs.rmSync(raiz, { recursive: true, force: true, maxRetries: 3 });
console.log('SMOKE: tudo certo. Print em', png);
