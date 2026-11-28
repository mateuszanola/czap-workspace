// Claude de mentira para testes: fala o mesmo protocolo (stream-json) do Claude Code, sem rede e sem gastar nada.
// "arquivo" na mensagem -> pede permissao para escrever; qualquer outra -> responde direto.
const readline = require('readline');
const saida = (o) => process.stdout.write(`${JSON.stringify(o)}\n`);
const S = 'sessao-falsa';
let esperando = null; // permissao pendente
saida({ type: 'system', subtype: 'init', session_id: S, model: 'claude-fake', cwd: process.cwd() });

function responder(texto) {
  const id = `msg_${Date.now()}`;
  saida({ type: 'system', subtype: 'status', status: 'requesting', session_id: S });
  for (const parte of texto.match(/.{1,12}/g) || []) saida({ type: 'stream_event', event: { type: 'content_block_delta', index: 0, delta: { type: 'text_delta', text: parte } }, api_message_id: id, parent_tool_use_id: null, session_id: S });
  saida({ type: 'assistant', message: { id, role: 'assistant', content: [{ type: 'text', text: texto }] }, parent_tool_use_id: null, session_id: S });
  saida({ type: 'rate_limit_event', rate_limit_info: { unifiedWindows: { seven_day: { utilization: 0.5, resetsAt: 1900000000 } } } });
  saida({ type: 'result', subtype: 'success', is_error: false, result: texto, total_cost_usd: 0.001, session_id: S });
}

readline.createInterface({ input: process.stdin }).on('line', (l) => {
  let o; try { o = JSON.parse(l); } catch { return; }
  if (o.type === 'user') {
    const texto = o.message.content.map((c) => c.text).join(' ');
    if (/arquivo/i.test(texto)) {
      saida({ type: 'system', subtype: 'status', status: 'requesting', session_id: S });
      saida({ type: 'assistant', message: { id: 'm1', role: 'assistant', content: [{ type: 'tool_use', id: 'tu1', name: 'Write', input: { file_path: '/pasta/memorial.docx', content: 'x' } }] }, parent_tool_use_id: null, session_id: S });
      esperando = 'rq1';
      saida({ type: 'control_request', request_id: 'rq1', request: { subtype: 'can_use_tool', tool_name: 'Write', input: { file_path: '/pasta/memorial.docx', content: 'x' }, description: 'memorial.docx', tool_use_id: 'tu1' } });
    } else if (/pergunta/i.test(texto)) {
      saida({ type: 'system', subtype: 'status', status: 'requesting', session_id: S });
      esperando = 'rq2';
      saida({ type: 'control_request', request_id: 'rq2', request: { subtype: 'can_use_tool', tool_name: 'AskUserQuestion', input: { questions: [{ question: 'Qual cor você prefere?', header: 'Cor', options: [{ label: 'Vermelho', description: 'v' }, { label: 'Azul', description: 'a' }], multiSelect: false }] }, tool_use_id: 'tu2' } });
    } else if (/^\/compact/.test(texto)) {
      saida({ type: 'system', subtype: 'compact_boundary', compact_metadata: { pre_tokens: 5000, post_tokens: 900 }, session_id: S });
      saida({ type: 'result', subtype: 'success', is_error: false, result: '', total_cost_usd: 0, session_id: S });
    } else responder(`Entendi: ${texto}. Posso detalhar algum ponto?`);
  } else if (o.type === 'control_response' && esperando === o.response.request_id) {
    esperando = null;
    const ok = o.response.response.behavior === 'allow';
    if (o.response.request_id === 'rq2') { const r = o.response.response.updatedInput?.answers; responder(ok && r ? `Você escolheu ${Object.values(r)[0]}.` : 'Sem resposta.'); return; }
    saida({ type: 'user', message: { role: 'user', content: [{ type: 'tool_result', tool_use_id: 'tu1', content: ok ? 'Arquivo criado.' : 'O usuário não autorizou.', is_error: !ok }] }, parent_tool_use_id: null, session_id: S });
    responder(ok ? 'Criei o memorial.' : 'Tudo bem, não criei.');
  } else if (o.type === 'control_request' && o.request.subtype === 'interrupt') {
    saida({ type: 'control_response', response: { subtype: 'success', request_id: o.request_id, response: { still_queued: [] } } });
    saida({ type: 'result', subtype: 'error_during_execution', is_error: true, result: 'interrompido', session_id: S });
  } else if (o.type === 'control_request' && o.request.subtype === 'set_model') {
    saida({ type: 'control_response', response: { subtype: 'success', request_id: o.request_id, response: { model: o.request.model } } });
  }
});
