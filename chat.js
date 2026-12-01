// Conversa em modo chat: roda o Claude Code no modo estruturado (stream-json) e traduz os eventos dele
// para eventos simples que a tela desenha como mensagens, passos e pedidos de permissao.
// Mesmo motor e mesmo custo do terminal. Sem Electron; testado em chat.test.js com um Claude de mentira.
const { spawn } = require('child_process');
const { EventEmitter } = require('events');

const limitar = (t, n) => (String(t).length > n ? `${String(t).slice(0, n)}…` : String(t));
const textoDe = (c) => (typeof c === 'string' ? c : Array.isArray(c) ? c.map((x) => x?.text || '').join('\n') : '');
// A API manda a utilizacao como fracao (0 a 1) nos eventos de limite.
const janela = (w) => (w && typeof w.utilization === 'number' ? { used_percentage: Math.min(100, Math.round(w.utilization * 1000) / 10), resets_at: w.resetsAt } : null);

// Um evento do Claude vira zero ou mais eventos da tela.
function traduzir(o) {
  const ev = [];
  if (!o || typeof o !== 'object') return ev;
  switch (o.type) {
    case 'system':
      if (o.subtype === 'init') ev.push({ t: 'pronto', sessao: o.session_id, modelo: o.model });
      else if (o.subtype === 'status' && o.status === 'requesting') ev.push({ t: 'trabalhando' });
      else if (o.subtype === 'compact_boundary') ev.push({ t: 'compactado', antes: o.compact_metadata?.pre_tokens, depois: o.compact_metadata?.post_tokens });
      break;
    case 'stream_event': {
      const e = o.event || {};
      if (o.parent_tool_use_id) break; // texto de sub-agentes nao entra na conversa
      if (e.type === 'content_block_delta' && e.delta?.type === 'text_delta') ev.push({ t: 'texto', msg: o.api_message_id || 'x', delta: e.delta.text });
      else if (e.type === 'content_block_start' && e.content_block?.type === 'thinking') ev.push({ t: 'pensando' });
      break;
    }
    case 'assistant':
      if (o.parent_tool_use_id) break;
      for (const b of o.message?.content || []) {
        if (b.type === 'text') ev.push({ t: 'texto-fim', msg: o.message.id, texto: b.text });
        else if (b.type === 'tool_use') ev.push({ t: 'ferramenta', id: b.id, nome: b.name, entrada: b.input || {} });
      }
      break;
    case 'user':
      for (const b of Array.isArray(o.message?.content) ? o.message.content : []) {
        if (b.type === 'tool_result') ev.push({ t: 'resultado', id: b.tool_use_id, erro: !!b.is_error, texto: limitar(textoDe(b.content), 800) });
      }
      break;
    case 'control_request':
      if (o.request?.subtype === 'can_use_tool') ev.push({ t: 'permissao', pedido: o.request_id, ferramenta: o.request.tool_name, entrada: o.request.input || {}, descricao: o.request.description || '', id: o.request.tool_use_id });
      break;
    case 'result':
      ev.push({ t: 'fim', erro: !!o.is_error || o.subtype !== 'success', subtipo: o.subtype, custo: o.total_cost_usd, texto: o.is_error || o.subtype !== 'success' ? limitar(textoDe(o.result), 400) : '' });
      break;
    case 'rate_limit_event': {
      const w = o.rate_limit_info?.unifiedWindows || {};
      ev.push({ t: 'uso', sessao: janela(w.five_hour), semana: janela(w.seven_day) });
      break;
    }
    default: break;
  }
  return ev;
}

class SessaoChat extends EventEmitter {
  // arquivo/args ja vem montados (nucleo.comandoChat); spawnFn so muda nos testes
  constructor({ arquivo, args, cwd, env, spawnFn = spawn }) {
    super();
    Object.assign(this, { arquivo, args, cwd, env, spawnFn });
    this.pedidos = new Map(); // pedido de permissao -> entrada original (devolvida ao permitir)
    this.vivo = false;
    this.erroTexto = '';
  }

  iniciar() {
    const p = (this.p = this.spawnFn(this.arquivo, this.args, { cwd: this.cwd, env: this.env, windowsHide: true, stdio: ['pipe', 'pipe', 'pipe'] }));
    this.vivo = true;
    let resto = '';
    p.stdout.setEncoding('utf8'); p.stderr.setEncoding('utf8'); // evita cortar acento no meio
    p.stdout.on('data', (d) => {
      const linhas = (resto + d).split('\n');
      resto = linhas.pop();
      for (const l of linhas) this._linha(l);
    });
    p.stderr.on('data', (d) => { this.erroTexto = (this.erroTexto + d).slice(-600); });
    p.on('error', (e) => { this.vivo = false; this.emit('saiu', -1, e.message); });
    p.on('close', (code) => { this.vivo = false; this.emit('saiu', code, this.erroTexto.trim()); }); // 'close' = depois de ler tudo que ele escreveu
    p.stdin.on('error', () => {}); // escrever depois que o processo saiu nao derruba o app
    return this;
  }

  _linha(l) {
    if (!l.trim()) return;
    let o;
    try { o = JSON.parse(l); } catch { return; } // linha que nao e JSON (aviso solto): ignora
    if (o.type === 'control_request' && o.request?.subtype === 'can_use_tool') this.pedidos.set(o.request_id, o.request.input || {});
    for (const e of traduzir(o)) this.emit('evento', e);
  }

  _enviar(o) {
    if (!this.vivo || !this.p?.stdin.writable) return false;
    this.p.stdin.write(`${JSON.stringify(o)}\n`);
    return true;
  }

  enviar(texto) { return this._enviar({ type: 'user', message: { role: 'user', content: [{ type: 'text', text: String(texto) }] } }); }

  // extra = { answers } para perguntas do Claude (AskUserQuestion): vai junto da entrada original
  responder(pedido, permitir, extra) {
    const entrada = this.pedidos.get(pedido);
    if (entrada === undefined) return false; // pedido desconhecido ou ja respondido
    this.pedidos.delete(pedido);
    const resposta = permitir ? { behavior: 'allow', updatedInput: extra ? { ...entrada, ...extra } : entrada } : { behavior: 'deny', message: 'O usuário clicou em Não ou não respondeu ao pedido de confirmação. Isso não é falta de permissão do computador: explique que precisa do "Permitir" dela e peça para tentar de novo.' };
    return this._enviar({ type: 'control_response', response: { subtype: 'success', request_id: pedido, response: resposta } });
  }

  interromper() { return this._enviar({ type: 'control_request', request_id: `i${Date.now()}`, request: { subtype: 'interrupt' } }); }
  trocarPermissao(modo) { return this._enviar({ type: 'control_request', request_id: `p${Date.now()}`, request: { subtype: 'set_permission_mode', mode: modo } }); }
  trocarModelo(modelo) { return this._enviar({ type: 'control_request', request_id: `m${Date.now()}`, request: { subtype: 'set_model', model: modelo } }); }
  fechar() {
    this.vivo = false;
    const p = this.p;
    if (!p) return;
    try { p.stdin.end(); } catch { /* ja fechado */ }
    // No Windows o claude roda dentro do powershell: matar so o powershell deixaria o claude vivo (e gastando).
    if (process.platform === 'win32' && p.pid) { try { this.spawnFn('taskkill', ['/pid', String(p.pid), '/T', '/F'], { windowsHide: true, stdio: 'ignore' }); return; } catch { /* cai no kill normal */ } }
    try { p.kill(); } catch { /* ja saiu */ }
  }
}

module.exports = { traduzir, SessaoChat };
