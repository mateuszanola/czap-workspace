// Testa as regras do WhatsApp com um banco falso e uma ponte falsa.
const assert = require('assert');
const fs = require('fs');
const os = require('os');
const path = require('path');
const { DatabaseSync } = require('node:sqlite');
const { criar } = require('./whatsapp');

const HORA_MS = 36e5;
(async () => {
  const raiz = fs.mkdtempSync(path.join(os.tmpdir(), 'czap-wa-'));
  const dbp = path.join(raiz, 'messages.db'), trab = path.join(raiz, 'trab');
  fs.mkdirSync(trab);
  fs.writeFileSync(path.join(trab, 'memorial.pdf'), 'x');
  const db = new DatabaseSync(dbp);
  db.exec(`CREATE TABLE chats (jid TEXT PRIMARY KEY, name TEXT, last_message_time TIMESTAMP);
    CREATE TABLE messages (id TEXT, chat_jid TEXT, sender TEXT, content TEXT, timestamp TIMESTAMP, is_from_me BOOLEAN, media_type TEXT, filename TEXT, url TEXT, media_key BLOB, file_sha256 BLOB, file_enc_sha256 BLOB, file_length INTEGER, PRIMARY KEY (id, chat_jid));
    INSERT INTO chats VALUES ('5511922223333@s.whatsapp.net','Epsilon','2025-01-01 10:00:00'),('5511955556666@s.whatsapp.net','Beta','2026-11-28 07:00:00'),('5511944443333@s.whatsapp.net','Delta','2026-11-28 06:00:00'),('5511987654321@s.whatsapp.net','Fulano Alfa','2026-11-28 10:00:00'),('5511911112222@s.whatsapp.net','Estranho','2026-11-28 09:00:00'),('208833@lid','Zeta','2026-11-28 09:30:00'),('120363@g.us','Obra Alfa 2026','2026-11-28 08:00:00'),('120364@g.us','Familia','2026-11-27 08:00:00');
    INSERT INTO messages (id,chat_jid,sender,content,timestamp,is_from_me,media_type,filename) VALUES
      ('m1','5511987654321@s.whatsapp.net','5511987654321','Oi, manda o memorial','2026-11-28 09:55:00',0,NULL,NULL),
      ('m2','5511987654321@s.whatsapp.net','5511987654321','','2026-11-28 09:56:00',0,'document','planta.pdf'),
      ('e1','5511922223333@s.whatsapp.net','5511922223333','Oi','2025-01-01 10:00:00',0,NULL,NULL),
      ('b1','5511955556666@s.whatsapp.net','eu','Ola, tudo bem?','2026-11-28 07:00:00',1,NULL,NULL),
      ('d1','5511944443333@s.whatsapp.net','5511944443333','Oi','2026-11-28 06:00:00',0,NULL,NULL),
      ('z1','208833@lid','208833','Bom dia, preciso do laudo','2026-11-28 09:30:00',0,NULL,NULL),
      ('m3','5511911112222@s.whatsapp.net','5511911112222','segredo','2026-11-28 09:00:00',0,NULL,NULL);`);
  db.close();
  // banco de sessao da ponte: codigo interno (@lid) -> telefone
  const ds = new DatabaseSync(path.join(raiz, 'whatsapp.db'));
  ds.exec("CREATE TABLE whatsmeow_lid_map (lid TEXT PRIMARY KEY, pn TEXT UNIQUE); INSERT INTO whatsmeow_lid_map VALUES ('208833','5511977778888');");
  ds.close();

  const chamadas = [];
  const ponte = async (url, init) => { chamadas.push({ url, ...JSON.parse(init.body), token: init.headers['x-token'] }); return { ok: true, status: 200, json: async () => ({ success: true, filename: 'planta.pdf', path: path.join(raiz, 'planta.pdf') }) }; };
  fs.writeFileSync(path.join(raiz, 'planta.pdf'), 'pdf');
  const base = { db: dbp, porta: 18080, token: 'tok', arquivoEnvios: path.join(raiz, 'envios.json'), clientes: [{ nome: 'Alfa Energia', whatsapp: '(11) 98765-4321', grupo: 'Obra Alfa 2026' }, { nome: 'Beta Ltda', whatsapp: '11955556666' }, { nome: 'Zeta SA', whatsapp: '11977778888' }, { nome: 'Gama SA', whatsapp: '11933334444' }, { nome: 'Delta Eng', whatsapp: '11944443333' }, { nome: 'Epsilon Ltda', whatsapp: '11922223333' }, { nome: 'Familia Obra', whatsapp: '', grupo: '120364@g.us' }], leitura: 'clientes', envio: 'ligado', pastaAnexos: path.join(trab, 'Anexos'), pastaTrabalho: trab };
  let t = Date.UTC(2026, 10, 28, 15, 0, 0);
  const relogio = { agora: () => t, esperar: async () => {} };
  const wa = criar(base, ponte, relogio);
  const avanca = (ms) => { t += ms; };

  // leitura: so cliente e grupo do cliente
  assert.deepStrictEqual(wa.listarChats().map((c) => c.nome), ['Alfa Energia', 'Zeta SA', 'Obra Alfa 2026', 'Beta Ltda', 'Delta Eng', 'Familia', 'Epsilon Ltda'], 'conversa direta e grupo do cliente');
  assert.ok(!JSON.stringify(wa.listarChats()).includes('Estranho'));
  assert.strictEqual(criar({ ...base, leitura: 'tudo' }, ponte, relogio).listarChats().length, 8, 'modo tudo');
  const msgs = wa.listarMensagens({ chat: 'Alfa Energia' });
  assert.deepStrictEqual(msgs.mensagens.map((m) => m.id), ['m1', 'm2'], 'em ordem de hora');
  assert.strictEqual(msgs.mensagens[0].de, 'Alfa Energia');
  assert.strictEqual(msgs.mensagens[1].arquivo, 'planta.pdf');
  assert.strictEqual(wa.listarMensagens({ chat: 'Alfa Energia', busca: 'memorial' }).mensagens.length, 1);
  assert.throws(() => wa.listarMensagens({ chat: 'Estranho' }), /cadastrado/, 'nao le quem nao e cliente');
  assert.throws(() => wa.listarMensagens({ chat: '5511911112222@s.whatsapp.net' }), /cadastrado/, 'nem pelo id');
  assert.throws(() => wa.listarMensagens({ chat: 'alfa' }), /Mais de um chat/);
  assert.ok(wa.listarMensagens({ chat: 'Obra' }).chat === '120363@g.us');

  // midia: copia para a pasta de anexos, token enviado
  const baixou = await wa.baixarMidia({ chat: 'Alfa Energia', mensagem: 'm2' });
  assert.ok(fs.existsSync(baixou.arquivo) && baixou.arquivo.startsWith(base.pastaAnexos));
  assert.strictEqual(chamadas.at(-1).token, 'tok');

  // envio: cadastro, ligado e pasta
  assert.deepStrictEqual(await wa.enviar({ cliente: 'Alfa', texto: 'Segue' }), { enviado: true, para: 'Alfa Energia' });
  assert.strictEqual(chamadas.at(-1).recipient, '5511987654321');
  await assert.rejects(wa.enviar({ cliente: 'Estranho', texto: 'x' }), /não é cliente cadastrado/);
  await assert.rejects(criar({ ...base, envio: 'desligado' }, ponte, relogio).enviar({ cliente: 'Alfa', texto: 'x' }), /desligado/);
  await assert.rejects(wa.enviar({ cliente: 'Alfa', texto: '' }), /Informe o texto/);

  // seguranca do numero
  const antes = chamadas.length;
  await assert.rejects(wa.enviar({ cliente: 'Beta', texto: 'Oi' }), /Não enviei por segurança do número: Beta Ltda nunca enviou mensagem/, 'so escrevi eu, ele nunca respondeu');
  await assert.rejects(wa.enviar({ cliente: 'Gama', texto: 'Oi' }), /nunca enviou mensagem/, 'sem conversa nenhuma');
  // cliente sem historico no banco: bloqueado; marcado como "ja conversa comigo": liberado (as demais regras valem)
  const waMarcado = criar({ ...base, clientes: base.clientes.map((c) => (c.nome === 'Gama SA' ? { ...c, conversou: true } : c)) }, ponte, relogio);
  await waMarcado.enviar({ cliente: 'Gama SA', texto: 'Bom dia, tudo bem? Segue a proposta atualizada conforme combinamos.' }).catch((e) => assert.ok(!/nunca enviou mensagem/.test(e.message), 'cliente marcado nao e bloqueado por falta de historico: ' + e.message));
  const dg = wa.diagnostico();
  assert.ok(dg.mensagens >= 7 && dg.mapaLid === 1, 'diagnostico conta mensagens e o mapa de contatos');
  assert.strictEqual(dg.clientes.find((c) => c.nome === 'Zeta SA').recebidas, 1, 'diagnostico acha a conversa do @lid');
  assert.strictEqual(dg.clientes.find((c) => c.nome === 'Gama SA').recebidas, 0);
  // contato identificado por @lid: a conversa aparece, o nome sai certo e ele conta como "ja escreveu"
  assert.ok(wa.listarChats({ busca: 'zeta' }).length === 1, 'chat @lid de cliente cadastrado deve aparecer');
  assert.strictEqual(wa.listarMensagens({ chat: 'Zeta' }).mensagens[0].de, 'Zeta SA');
  await wa.enviar({ cliente: 'Zeta SA', texto: 'Bom dia! Segue o laudo em anexo, qualquer dúvida me avise.' }).catch((e) => assert.ok(!/nunca enviou mensagem/.test(e.message), 'cliente com @lid que escreveu nao e "frio": ' + e.message));
  assert.strictEqual(chamadas.length, antes, 'bloqueado nao chega na ponte');
  await assert.rejects(wa.enviar({ cliente: 'Alfa', texto: 'Outra' }), /último envio foi há .* s/, 'intervalo minimo');
  avanca(31e3);
  await assert.rejects(wa.enviar({ cliente: 'Alfa', texto: 'segue' }), /mesma mensagem já foi enviada para Alfa/, 'repeticao (ignora maiusculas)');
  avanca(31e3);
  await assert.rejects(wa.enviar({ cliente: 'Delta', texto: '  SEGUE ' }), /já foi enviada para outro contato/, 'mesmo texto para outro contato');
  avanca(31e3);
  await wa.enviar({ cliente: 'Delta', texto: 'Bom dia, Delta' });
  await wa.enviarArquivo({ cliente: 'Alfa', arquivo: 'memorial.pdf', legenda: 'Memorial' }).then(() => assert.fail('devia esperar o intervalo'), (e) => assert.match(e.message, /último envio/));
  avanca(31e3);
  await wa.enviarArquivo({ cliente: 'Alfa', arquivo: 'memorial.pdf', legenda: 'Memorial' });
  assert.ok(chamadas.at(-1).media_path.endsWith('memorial.pdf'));
  avanca(31e3);
  await assert.rejects(wa.enviarArquivo({ cliente: 'Alfa', arquivo: '../planta.pdf' }), /fora da pasta/);
  // limite por contato/hora: Alfa ja recebeu 2; mais 8 passam, o 11o nao (intervalo respeitado)
  for (let i = 0; i < 8; i++) { avanca(31e3); await wa.enviar({ cliente: 'Alfa', texto: `mensagem ${i}` }); }
  avanca(31e3);
  await assert.rejects(wa.enviar({ cliente: 'Alfa', texto: 'mais uma' }), /já enviei 10 mensagens para Alfa Energia na última hora/);
  avanca(HORA_MS);
  await wa.enviar({ cliente: 'Alfa', texto: 'depois de uma hora' });
  assert.ok(wa.resumoEnvios().hoje >= 12 && wa.resumoEnvios().limiteDia === 80);
  assert.match(wa.resumoEnvios().ultimoBloqueio.motivo, /10 mensagens/);

  // numero novo (vinculado ha 1 dia): limites menores
  const novo = criar({ ...base, arquivoEnvios: path.join(raiz, 'novo.json'), vinculadoEm: t - 864e5 }, ponte, relogio);
  for (let i = 0; i < 3; i++) { avanca(31e3); await novo.enviar({ cliente: 'Alfa', texto: `n${i}` }); }
  avanca(31e3);
  await assert.rejects(novo.enviar({ cliente: 'Alfa', texto: 'n4' }), /3 mensagens.*menos de 7 dias/);
  assert.strictEqual(novo.resumoEnvios().limiteDia, 20);

  // falha da ponte nao conta como envio
  const falha = criar({ ...base, arquivoEnvios: path.join(raiz, 'f.json') }, async () => ({ ok: false, status: 500, json: async () => ({ success: false, message: 'sem conexao' }) }), relogio);
  await assert.rejects(falha.enviar({ cliente: 'Alfa', texto: 'x' }), /sem conexao/);
  assert.strictEqual(falha.resumoEnvios().hoje, 0);

  // grupo cadastrado pelo id (e nao pelo nome) aparece; o nome do grupo "Familia" sozinho nao liberaria outro grupo
  assert.ok(wa.listarChats().some((c) => c.chat === '120364@g.us'), 'grupo liberado pelo id');

  // conversa antiga (ha mais de 180 dias) conta como contato frio
  const velho = criar({ ...base, arquivoEnvios: path.join(raiz, 'velho.json') }, ponte, relogio);
  await assert.rejects(velho.enviar({ cliente: 'Epsilon', texto: 'Oi' }), /mais de 180 dias/);

  // duas chamadas ao mesmo tempo: so uma passa (a trava reserva antes de enviar)
  const par = criar({ ...base, arquivoEnvios: path.join(raiz, 'par.json') }, ponte, relogio);
  const [x, y] = await Promise.allSettled([par.enviar({ cliente: 'Alfa', texto: 'primeira' }), par.enviar({ cliente: 'Alfa', texto: 'segunda' })]);
  assert.deepStrictEqual([x.status, y.status].sort(), ['fulfilled', 'rejected']);
  assert.match((x.reason || y.reason).message, /último envio foi há/);
  assert.strictEqual(par.resumoEnvios().hoje, 1);

  // sem resposta da ponte (rede/tempo): a reserva fica e o Claude e avisado para nao repetir
  const mudo = criar({ ...base, arquivoEnvios: path.join(raiz, 'mudo.json') }, async () => { throw new Error('tempo esgotado'); }, relogio);
  await assert.rejects(mudo.enviar({ cliente: 'Alfa', texto: 'oi' }), /Não consegui confirmar.*Não envie de novo/);
  assert.strictEqual(mudo.resumoEnvios().hoje, 1, 'pode ter saido: continua contando');

  // mesma mensagem com variacoes pequenas para outro cliente (numeros, pontuacao) tambem barra
  const sim = criar({ ...base, arquivoEnvios: path.join(raiz, 'sim.json') }, ponte, relogio);
  await sim.enviar({ cliente: 'Alfa', texto: 'Bom dia, segue o memorial revisado do projeto conforme combinado ontem na reunião 12' });
  avanca(31e3);
  await assert.rejects(sim.enviar({ cliente: 'Delta', texto: 'Bom dia!! segue o memorial revisado do projeto, conforme combinado ontem na reunião 99' }), /outro contato/);

  fs.rmSync(raiz, { recursive: true, force: true });
  console.log('whatsapp.test.js: tudo certo');
})().catch((e) => { console.error(e); process.exit(1); });
