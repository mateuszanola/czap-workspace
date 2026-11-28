// Testa a traducao de eventos e uma sessao completa contra o Claude de mentira (fake-claude.js).
const assert = require('assert');
const path = require('path');
const { traduzir, SessaoChat } = require('./chat');

// ---- traducao (formas reais observadas no Claude Code 2.1) ----
assert.deepStrictEqual(traduzir({ type: 'system', subtype: 'init', session_id: 's', model: 'claude-haiku-5-5' }), [{ t: 'pronto', sessao: 's', modelo: 'claude-haiku-5-5' }]);
assert.deepStrictEqual(traduzir({ type: 'stream_event', event: { type: 'content_block_delta', delta: { type: 'text_delta', text: 'oi' } }, api_message_id: 'm', parent_tool_use_id: null }), [{ t: 'texto', msg: 'm', delta: 'oi' }]);
assert.deepStrictEqual(traduzir({ type: 'stream_event', event: { type: 'content_block_delta', delta: { type: 'text_delta', text: 'x' } }, parent_tool_use_id: 'tu' }), [], 'texto de sub-agente fica de fora');
assert.deepStrictEqual(traduzir({ type: 'assistant', message: { id: 'm', content: [{ type: 'thinking', thinking: '' }, { type: 'text', text: 'ola' }, { type: 'tool_use', id: 't', name: 'Read', input: { file_path: '/a.xlsx' } }] } }),
  [{ t: 'texto-fim', msg: 'm', texto: 'ola' }, { t: 'ferramenta', id: 't', nome: 'Read', entrada: { file_path: '/a.xlsx' } }]);
assert.deepStrictEqual(traduzir({ type: 'user', message: { content: [{ type: 'tool_result', tool_use_id: 't', content: [{ type: 'text', text: 'conteudo' }], is_error: true }] } }), [{ t: 'resultado', id: 't', erro: true, texto: 'conteudo' }]);
assert.strictEqual(traduzir({ type: 'control_request', request_id: 'r', request: { subtype: 'can_use_tool', tool_name: 'Write', input: { file_path: '/x' }, tool_use_id: 'tu', description: 'x' } })[0].t, 'permissao');
assert.deepStrictEqual(traduzir({ type: 'control_request', request_id: 'r', request: { subtype: 'interrupt' } }), []);
const fim = traduzir({ type: 'result', subtype: 'error_during_execution', is_error: true, result: 'parou', total_cost_usd: 0.1 })[0];
assert.ok(fim.t === 'fim' && fim.erro && fim.subtipo === 'error_during_execution');
assert.deepStrictEqual(traduzir({ type: 'rate_limit_event', rate_limit_info: { unifiedWindows: { seven_day: { utilization: 0.77, resetsAt: 1795903200 } } } }), [{ t: 'uso', sessao: null, semana: { used_percentage: 77, resets_at: 1795903200 } }]);
assert.deepStrictEqual(traduzir(null), []);
assert.deepStrictEqual(traduzir({ type: 'coisa-nova' }), [], 'tipo desconhecido e ignorado');

// ---- sessao inteira ----
const espera = (f, ms = 8000) => new Promise((ok, erro) => { const t0 = Date.now(); const i = setInterval(() => { if (f()) { clearInterval(i); ok(); } else if (Date.now() - t0 > ms) { clearInterval(i); erro(new Error('tempo esgotado: ' + JSON.stringify(eventos.map((e) => e.t)))); } }, 20); });
const eventos = [];
const s = new SessaoChat({ arquivo: process.execPath, args: [path.join(__dirname, 'fake-claude.js')], cwd: __dirname, env: process.env });
s.on('evento', (e) => eventos.push(e));
let saiu = null; s.on('saiu', (c) => { saiu = c ?? 'sinal'; }); // morto por sinal chega como null
(async () => {
  s.iniciar();
  await espera(() => eventos.some((e) => e.t === 'pronto'));
  s.enviar('Oi, tudo bem?');
  await espera(() => eventos.some((e) => e.t === 'fim'));
  assert.strictEqual(eventos.filter((e) => e.t === 'texto').map((e) => e.delta).join(''), 'Entendi: Oi, tudo bem?. Posso detalhar algum ponto?', 'streaming remonta o texto');
  assert.ok(eventos.some((e) => e.t === 'uso' && e.semana.used_percentage === 50));

  // permissao: negar e permitir
  eventos.length = 0;
  s.enviar('crie o arquivo memorial');
  await espera(() => eventos.some((e) => e.t === 'permissao'));
  const pedido = eventos.find((e) => e.t === 'permissao');
  assert.strictEqual(pedido.ferramenta, 'Write');
  assert.strictEqual(s.responder('desconhecido', true), false, 'pedido que nao existe');
  assert.strictEqual(s.responder(pedido.pedido, false), true);
  await espera(() => eventos.some((e) => e.t === 'fim'));
  assert.ok(eventos.find((e) => e.t === 'resultado').erro, 'negado chega como erro');
  assert.strictEqual(s.responder(pedido.pedido, true), false, 'nao responde duas vezes');
  eventos.length = 0;
  s.enviar('outro arquivo');
  await espera(() => eventos.some((e) => e.t === 'permissao'));
  s.responder(eventos.find((e) => e.t === 'permissao').pedido, true);
  await espera(() => eventos.some((e) => e.t === 'fim'));
  assert.ok(!eventos.find((e) => e.t === 'resultado').erro);

  // pergunta do Claude com opcoes: a resposta volta em "answers"
  eventos.length = 0;
  s.enviar('faça uma pergunta');
  await espera(() => eventos.some((e) => e.t === 'permissao'));
  const perg = eventos.find((e) => e.t === 'permissao');
  assert.strictEqual(perg.ferramenta, 'AskUserQuestion');
  assert.strictEqual(perg.entrada.questions[0].options[1].label, 'Azul');
  s.responder(perg.pedido, true, { answers: { 'Qual cor você prefere?': 'Azul' } });
  await espera(() => eventos.some((e) => e.t === 'fim'));
  assert.ok(eventos.some((e) => e.t === 'texto-fim' && e.texto === 'Você escolheu Azul.'));

  // interromper, compactar e fechar
  eventos.length = 0;
  s.interromper();
  await espera(() => eventos.some((e) => e.t === 'fim'));
  assert.strictEqual(eventos.find((e) => e.t === 'fim').subtipo, 'error_during_execution');
  eventos.length = 0;
  s.enviar('/compact');
  await espera(() => eventos.some((e) => e.t === 'compactado'));
  assert.strictEqual(eventos.find((e) => e.t === 'compactado').depois, 900);
  s.fechar();
  await espera(() => saiu !== null);
  assert.strictEqual(s.enviar('depois de fechar'), false);
  console.log('chat.test.js: tudo certo');
})().catch((e) => { console.error(e); s.fechar(); process.exit(1); });
