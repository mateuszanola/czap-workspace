// Teste da limpeza e do comando: `npm test`. Usa so pastas temporarias falsas.
const assert = require('assert');
const fs = require('fs');
const os = require('os');
const path = require('path');
const { alvos, apagar, montarComando } = require('./nucleo');

const raiz = fs.mkdtempSync(path.join(os.tmpdir(), 'czap-teste-'));
const claude = path.join(raiz, '.claude');
const userData = path.join(raiz, 'userData');
const criar = (p, txt = 'x') => { fs.mkdirSync(path.dirname(p), { recursive: true }); fs.writeFileSync(p, txt); };

// O que precisa sobreviver
const manter = [
  path.join(claude, 'skills', 'skm-powertools-helper', 'SKILL.md'),
  path.join(claude, 'settings.json'),
  path.join(claude, '.credentials.json'),
  path.join(claude, 'CLAUDE.md'),
  path.join(claude, 'plugins', 'cache', 'x.json'),
  path.join(claude, 'projects', 'C--Trabalhos', 'memory', 'MEMORY.md'),
  path.join(userData, 'config.json'),
  path.join(userData, 'SingletonLock'),
  path.join(userData, 'lockfile'),
];
// O que deve ser apagado
const temp = [path.join(claude, 'shell-snapshots', 's.sh'), path.join(claude, 'todos', 't.json'), path.join(claude, 'file-history', 'a', 'b')];
const conversas = [path.join(claude, 'history.jsonl'), path.join(claude, 'projects', 'C--Trabalhos', 'abc.jsonl'), path.join(claude, 'projects', 'C--Trabalhos', 'abc', 'tool-results', 'r.txt')];
const cacheApp = [path.join(userData, 'GPUCache', 'data_0'), path.join(userData, 'Local State')];
[...manter, ...temp, ...conversas, ...cacheApp].forEach((p) => criar(p));

const a = alvos(claude, userData);
assert.ok(apagar(a.app) > 0);
assert.ok(apagar(a.temporarios) > 0);
assert.ok(apagar(a.conversas) > 0);

for (const p of manter) assert.ok(fs.existsSync(p), `nao podia apagar: ${p}`);
for (const p of [...temp, ...conversas, ...cacheApp]) assert.ok(!fs.existsSync(p), `devia apagar: ${p}`);

// Pastas que nao existem nao quebram nada
assert.strictEqual(apagar(alvos(path.join(raiz, 'nada'), path.join(raiz, 'nada2')).temporarios), 0);

// Comando no Windows: modelo validado e aspas escapadas
const w = montarComando('win32', 'opus', "C:\\Program Files\\CZAP\\resources\\instru'coes.md");
assert.strictEqual(w.arquivo, 'powershell.exe');
assert.ok(w.args.at(-1).startsWith('& claude --model opus --append-system-prompt-file '));
assert.ok(w.args.at(-1).endsWith("'C:\\Program Files\\CZAP\\resources\\instru''coes.md'"));
assert.ok(montarComando('win32', 'rm -rf /', 'x').args.at(-1).includes('--model sonnet'));
assert.strictEqual(montarComando('win32', 'haiku', 'x', 'Write-Output OK').args.at(-1), 'Write-Output OK');
assert.ok(montarComando('darwin', 'haiku', '/a/b.md', null, '/bin/bash').args.at(-1).includes('--model haiku'));

fs.rmSync(raiz, { recursive: true, force: true });
console.log('nucleo: todos os testes passaram');
