// Teste do servidor do celular: `npm test`. Sobe numa porta livre, sem Electron.
const assert = require('assert');
const fs = require('fs');
const os = require('os');
const path = require('path');
const { criar, novoEstado } = require('./remoto');

(async () => {
  const pasta = fs.mkdtempSync(path.join(os.tmpdir(), 'czap-mobile-'));
  fs.writeFileSync(path.join(pasta, 'index.html'), '<h1>ok</h1>');
  const estado = novoEstado();
  let salvou = 0, recebido = null, abas = [{ id: 'a', nome: 'Teste', estado: 'pronto' }];
  const extra = fs.mkdtempSync(path.join(os.tmpdir(), 'czap-extra-'));
  fs.writeFileSync(path.join(extra, 'logo.svg'), '<svg/>');
  const r = criar({ estado, salvar: () => salvou++, abas: () => abas, comando: async (c) => { recebido = c; }, pasta, pastaExtra: extra });
  const porta = await r.iniciar(0);
  const base = `http://127.0.0.1:${porta}`;
  const h = { 'x-token': estado.token, 'content-type': 'application/json' };
  const post = (p, corpo, headers = h) => fetch(base + p, { method: 'POST', headers, body: JSON.stringify(corpo) });

  assert.strictEqual((await fetch(base + '/')).status, 200, 'pagina deve abrir sem token');
  assert.strictEqual((await fetch(base + '/app.js')).status, 404, 'arquivo que nao existe');
  assert.strictEqual((await fetch(base + '/logo.svg')).status, 200, 'logo vem da pasta extra');
  assert.strictEqual((await fetch(base + '/climb-selo.js')).status, 404, 'selo ausente na pasta extra');
  assert.strictEqual((await fetch(base + '/../main.js')).status, 404, 'nada fora da lista');
  assert.strictEqual((await fetch(base + '/api/estado')).status, 401, 'api sem token');
  assert.strictEqual((await fetch(base + '/api/estado', { headers: { 'x-token': 'errado' } })).status, 401, 'token errado');
  assert.deepStrictEqual((await (await fetch(base + '/api/estado', { headers: h })).json()).abas, abas);
  assert.strictEqual((await (await fetch(base + '/api/estado', { headers: h })).json()).uso, null, 'uso vazio por padrao');
  assert.strictEqual((await (await fetch(base + '/api/chave', { headers: h })).json()).publica, estado.vapid.publica);

  assert.strictEqual((await post('/api/comando', { tipo: 'enviar', id: 'a', texto: 'oi' })).status, 200);
  assert.deepStrictEqual(recebido, { tipo: 'enviar', id: 'a', texto: 'oi' });
  assert.strictEqual((await post('/api/comando', { tipo: 'apagar' })).status, 400, 'tipo desconhecido');
  assert.strictEqual((await post('/api/comando', { tipo: 'enviar', texto: 'x'.repeat(9000) })).status, 400, 'texto enorme');
  assert.strictEqual((await post('/api/comando', { tipo: 'enviar' }, { 'content-type': 'application/json' })).status, 401);

  assert.strictEqual((await post('/api/comando', { tipo: 'avisar', id: 'a', ligado: false })).status, 200);
  assert.strictEqual((await post('/api/comando', { tipo: 'avisar', id: 'a', ligado: 'sim' })).status, 400, 'ligado precisa ser booleano');
  assert.strictEqual((await post('/api/comando', { tipo: 'escolher', id: 'a', resposta: 'Azul' })).status, 200);
  assert.strictEqual((await post('/api/comando', { tipo: 'escolher', id: 'a', resposta: { x: 1 } })).status, 400, 'resposta precisa ser texto');
  assert.strictEqual((await post('/api/push', { endpoint: 'http://ruim' })).status, 400, 'push so https');
  assert.strictEqual((await post('/api/push', { endpoint: 'https://push.example/1', keys: {} })).status, 200);
  await post('/api/push', { endpoint: 'https://push.example/1', keys: {} });
  assert.strictEqual(estado.assinaturas.length, 1, 'mesma assinatura nao duplica');
  await post('/api/push/remover', { endpoint: 'https://push.example/1' });
  assert.strictEqual(estado.assinaturas.length, 0, 'desligar avisos remove a assinatura');
  await post('/api/push', { endpoint: 'https://push.example/1', keys: {} });
  assert.ok(salvou >= 1, 'deve salvar a assinatura');

  // Eventos: chega o estado inicial e, depois, a mudanca.
  const ev = await fetch(base + '/api/eventos', { headers: h });
  const leitor = ev.body.getReader();
  const le = async () => new TextDecoder().decode((await leitor.read()).value);
  assert.ok((await le()).includes('"Teste"'));
  abas = [{ id: 'a', nome: 'Teste', estado: 'trabalhando' }];
  r.mudou();
  assert.ok((await le()).includes('trabalhando'));
  await leitor.cancel();

  r.parar();
  fs.rmSync(pasta, { recursive: true, force: true });
  console.log('remoto.test.js: tudo certo');
})().catch((e) => { console.error(e); process.exit(1); });
