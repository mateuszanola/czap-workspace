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
  path.join(userData, 'dados', 'integracoes.json'),
  path.join(userData, 'dados', 'whatsapp', 'store.db'),
  path.join(userData, 'SingletonLock'),
  path.join(userData, 'lockfile'),
];
// O que deve ser apagado
const temp = [path.join(claude, 'shell-snapshots', 's.sh'), path.join(claude, 'todos', 't.json'), path.join(claude, 'file-history', 'a', 'b')];
const conversas = [path.join(claude, 'history.jsonl'), path.join(claude, 'projects', 'C--Trabalhos', 'abc.jsonl'), path.join(claude, 'projects', 'C--Trabalhos', 'abc', 'tool-results', 'r.txt')];
const cacheApp = [path.join(userData, 'GPUCache', 'data_0')];
const chaveSenha = path.join(userData, 'Local State'); // chave da senha do e-mail: tem que ficar
[...manter, ...temp, ...conversas, ...cacheApp, chaveSenha].forEach((p) => criar(p));

const a = alvos(claude, userData);
assert.ok(apagar(a.app) > 0);
assert.ok(apagar(a.temporarios) > 0);
assert.ok(apagar(a.conversas) > 0);

for (const p of [...manter, chaveSenha]) assert.ok(fs.existsSync(p), `nao podia apagar: ${p}`);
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
assert.ok(montarComando('win32', 'haiku', 'x', null, null, ['--settings', "C:\\a b\\s'.json"]).args.at(-1).includes("--model haiku '--settings' 'C:\\a b\\s''.json' --append"));
assert.ok(montarComando('darwin', 'haiku', '/a/b.md', null, '/bin/bash').args.at(-1).includes('--model haiku'));

const { nomePlano } = require('./nucleo');
assert.strictEqual(nomePlano({ loggedIn: true, subscriptionType: 'max', planTier: 'max_20x', email: 'x@y.z' }), 'Max 20x');
assert.strictEqual(nomePlano({ loggedIn: true, subscriptionType: 'max', planTier: 'max_5x' }), 'Max 5x');
assert.strictEqual(nomePlano({ loggedIn: true, subscriptionType: 'pro' }), 'Pro');
assert.strictEqual(nomePlano({ loggedIn: true, subscriptionType: 'team' }), 'Team');
assert.strictEqual(nomePlano({ loggedIn: false }), 'Sem login');
assert.strictEqual(nomePlano({ loggedIn: true, authMethod: 'api_key' }), 'Chave de API (cobrança por uso)');
assert.strictEqual(nomePlano(null), '');

// Outros CLIs: comando, login e protecao contra texto estranho no nome do modelo
const { PROVEDORES } = require('./nucleo');
assert.deepStrictEqual(Object.keys(PROVEDORES), ['claude', 'codex', 'gemini']);
assert.strictEqual(montarComando('win32', 'gpt-5-codex', 'x', null, null, [], 'codex').args.at(-1), '& codex --model gpt-5-codex');
assert.strictEqual(montarComando('darwin', '', 'x', null, '/bin/bash', [], 'gemini').args.at(-1), 'gemini', 'sem modelo = padrao do CLI');
assert.strictEqual(montarComando('darwin', 'x; rm -rf /', 'x', null, '/bin/bash', [], 'codex').args.at(-1), 'codex', 'modelo com texto perigoso e ignorado');
assert.strictEqual(montarComando('win32', '', 'x', null, null, [], 'codex', 'login').args.at(-1), 'codex login');
assert.strictEqual(montarComando('darwin', '', 'x', null, '/bin/bash', [], 'claude', 'login').args.at(-1), 'claude auth login');
assert.strictEqual(montarComando('darwin', '', 'x', null, '/bin/bash', [], 'gemini', 'logout'), null, 'gemini nao tem logout');
assert.strictEqual(montarComando('darwin', '', 'x', null, '/bin/bash', [], 'inexistente').args.at(-1).startsWith('claude --model'), true, 'provedor desconhecido cai no Claude');

const { planoDoTexto } = require('./nucleo');
assert.strictEqual(planoDoTexto('codex', 'Logged in using ChatGPT'), 'ChatGPT');
assert.strictEqual(planoDoTexto('codex', 'Logged in using an API key - sk-***'), 'Chave de API (cobrança por uso)');
assert.strictEqual(planoDoTexto('codex', 'Not logged in'), 'Sem login');
assert.strictEqual(planoDoTexto('codex', 'texto desconhecido'), '');
assert.strictEqual(planoDoTexto('gemini', 'qualquer coisa'), '', 'gemini nao tem comando de status');

// Modo chat: argumentos do claude estruturado
const { comandoChat } = require('./nucleo');
const cc = comandoChat('darwin', 'haiku', "/a/b'c.md", null, '/bin/bash', ['--settings', '/x y/s.json'], 'abcd1234-ef56');
assert.ok(cc.args.at(-1).startsWith("claude '-p' '--input-format' 'stream-json' '--output-format' 'stream-json' '--verbose' '--include-partial-messages' '--permission-prompt-tool' 'stdio' '--model' 'haiku' '--settings' '/x y/s.json' '--append-system-prompt-file' '/a/b'\\''c.md'"));
assert.ok(cc.args.at(-1).endsWith("'--resume' 'abcd1234-ef56'"));
assert.ok(!comandoChat('darwin', 'opus', 'x', null, '/bin/bash', [], 'a; rm -rf /').args.at(-1).includes('--resume'), 'id de retomada estranho e ignorado');
assert.ok(comandoChat('win32', 'rm -rf', 'C:\\a\\d’Avila.md', null, null).args.at(-1).includes("'--model' 'sonnet'"));
assert.ok(comandoChat('win32', 'sonnet', 'C:\\a\\d’Avila.md', null, null).args.at(-1).includes("'C:\\a\\d’’Avila.md'"), 'aspa tipografica dobrada no PowerShell');
assert.strictEqual(comandoChat('darwin', 'x', 'x', 'node fake.js', '/bin/bash').args.at(-1), 'node fake.js', 'comando de teste');

fs.rmSync(raiz, { recursive: true, force: true });
console.log('nucleo: todos os testes passaram');

// historico de uma conversa gravada + modos de permissao
{
  const { historicoDeJsonl, PERMISSOES } = require('./nucleo');
  const j = [
    { type: 'user', message: { content: 'Oi, faça o memorial' } },
    { type: 'user', isMeta: true, message: { content: 'interno' } },
    { type: 'user', message: { content: '<command-name>/x</command-name>' } },
    { type: 'assistant', message: { content: [{ type: 'text', text: 'Claro.' }, { type: 'tool_use', name: 'Write' }] } },
    { type: 'user', message: { content: [{ type: 'tool_result', content: 'ok' }] } },
    { type: 'assistant', message: { content: [{ type: 'text', text: 'Feito.' }] } },
  ].map((o) => JSON.stringify(o)).join('\n') + '\nlinha quebrada';
  assert.deepStrictEqual(historicoDeJsonl(j), [{ p: 'u', t: 'Oi, faça o memorial' }, { p: 'c', t: 'Claro.' }, { p: 'c', t: 'Feito.' }]);
  assert.strictEqual(historicoDeJsonl(j, 1).length, 1);
  assert.deepStrictEqual(PERMISSOES, ['manual', 'acceptEdits', 'auto', 'plan']);
  console.log('nucleo: historico e permissoes ok');
}
