// Teste do servidor do celular: `npm test`. Sobe numa porta livre, sem Electron.
const assert = require('assert');
const fs = require('fs');
const os = require('os');
const path = require('path');
const { criar, novoEstado, classificar, enderecosDe } = require('./remoto');

// quem pode conectar
assert.strictEqual(classificar('127.0.0.1'), 'local'); assert.strictEqual(classificar('::1'), 'local'); assert.strictEqual(classificar('::ffff:127.0.0.1'), 'local');
assert.strictEqual(classificar('192.168.0.20'), 'wifi'); assert.strictEqual(classificar('10.1.2.3'), 'wifi'); assert.strictEqual(classificar('172.20.0.5'), 'wifi'); assert.strictEqual(classificar('172.32.0.5'), 'fora');
assert.strictEqual(classificar('100.101.2.3'), 'ts'); assert.strictEqual(classificar('100.63.0.1'), 'fora'); assert.strictEqual(classificar('8.8.8.8'), 'fora'); assert.strictEqual(classificar('::ffff:8.8.8.8'), 'fora'); assert.strictEqual(classificar(undefined), 'fora');
assert.deepStrictEqual(enderecosDe({ en0: [{ family: 'IPv4', address: '192.168.0.20', internal: false }, { family: 'IPv6', address: 'fe80::1' }], lo0: [{ family: 'IPv4', address: '127.0.0.1', internal: true }], utun4: [{ family: 'IPv4', address: '100.101.2.3', internal: false }], ppp0: [{ family: 'IPv4', address: '8.8.8.8', internal: false }] }), { wifi: ['192.168.0.20'], ts: ['100.101.2.3'] });

(async () => {
  const pasta = fs.mkdtempSync(path.join(os.tmpdir(), 'czap-mobile-'));
  fs.writeFileSync(path.join(pasta, 'index.html'), '<h1>ok</h1>');
  const estado = novoEstado();
  let salvou = 0, recebido = null, abas = [{ id: 'a', nome: 'Teste', estado: 'pronto' }];
  const extra = fs.mkdtempSync(path.join(os.tmpdir(), 'czap-extra-'));
  fs.writeFileSync(path.join(extra, 'logo.svg'), '<svg/>');
  let mudouAp = 0;
  const r = criar({ estado, aoAparelhos: () => mudouAp++, salvar: () => salvou++, abas: () => abas, comando: async (c) => { recebido = c; }, pasta, pastaExtra: extra });
  const porta = await r.iniciar(0);
  const base = `http://127.0.0.1:${porta}`;
  const h = { 'x-token': estado.token, 'content-type': 'application/json' };
  const post = (p, corpo, headers = h) => fetch(base + p, { method: 'POST', headers, body: JSON.stringify(corpo) });

  assert.strictEqual((await fetch(base + '/')).status, 200, 'pagina deve abrir sem token');
  fs.writeFileSync(path.join(pasta, 'manifest.json'), JSON.stringify({ name: 'CZAP', start_url: '/' }));
  assert.strictEqual((await (await fetch(base + '/manifest.json')).json()).start_url, '/', 'manifesto sem codigo e o comum');
  assert.strictEqual((await (await fetch(base + `/manifest.json?t=${estado.token}`)).json()).start_url, `/?t=${estado.token}`, 'atalho do iPhone abre ja conectado');
  assert.strictEqual((await (await fetch(base + '/manifest.json?t=errado')).json()).start_url, '/', 'codigo errado nao vaza nada');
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
  assert.deepStrictEqual(r.aparelhos(), { push: 0, app: 0 });
  assert.ok(mudouAp >= 2, 'quem acompanha os aparelhos e avisado quando liga ou desliga');
  await post('/api/push', { endpoint: 'https://push.example/1', keys: {} });
  assert.ok(salvou >= 1, 'deve salvar a assinatura');
  assert.deepStrictEqual(r.aparelhos(), { push: 1, app: 0 });
  const antes = mudouAp;
  const evA = await fetch(base + '/api/eventos?origem=android', { headers: h }); const leitorA = evA.body.getReader(); await leitorA.read();
  assert.deepStrictEqual(r.aparelhos(), { push: 1, app: 1 }, 'app Android conectado conta como aparelho'); assert.ok(mudouAp > antes);
  await leitorA.cancel();

  // Eventos: chega o estado inicial e, depois, a mudanca.
  const ev = await fetch(base + '/api/eventos', { headers: h });
  const leitor = ev.body.getReader();
  const le = async () => new TextDecoder().decode((await leitor.read()).value);
  assert.ok((await le()).includes('"Teste"'));
  abas = [{ id: 'a', nome: 'Teste', estado: 'trabalhando' }];
  r.mudou();
  assert.ok((await le()).includes('trabalhando'));
  await leitor.cancel();

  // Claude pede um aviso ("me avise quando terminar"): sem celular com avisos, explica; com o app Android conectado, entrega
  const av = (corpo) => post('/api/avisar', corpo);
  await post('/api/push/remover', { endpoint: 'https://push.example/1' });
  assert.strictEqual((await (await av({ texto: 'oi' })).json()).ok, false, 'sem aparelho com avisos');
  assert.strictEqual((await av({})).status, 400, 'sem texto');
  const evB = await fetch(base + '/api/eventos?origem=android', { headers: h }); const leitorB = evB.body.getReader(); await leitorB.read();
  const resp = await (await av({ texto: 'Tarefa pronta', titulo: 'Claude' })).json();
  assert.ok(resp.ok && resp.app === 1, 'entregue ao app Android');
  assert.ok(new TextDecoder().decode((await leitorB.read()).value).includes('"aviso"'), 'o app recebe o aviso pelo canal de eventos');
  await leitorB.cancel();
  // freio: depois de 20 tentativas erradas, o endereco e bloqueado (mesmo com o token certo)
  await Promise.all(Array.from({ length: 22 }, () => fetch(base + '/api/estado', { headers: { 'x-token': 'errado' } })));
  assert.strictEqual((await fetch(base + '/api/estado', { headers: h })).status, 429, 'bloqueado por excesso de tentativas');

  r.parar();
  fs.rmSync(pasta, { recursive: true, force: true });
  console.log('remoto.test.js: tudo certo');
})().catch((e) => { console.error(e); process.exit(1); });
