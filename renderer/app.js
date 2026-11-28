/* global Terminal, FitAddon */
const api = window.czap;
const $ = (s) => document.querySelector(s);
const PROV = { claude: 'Claude', codex: 'GPT (Codex)', gemini: 'Gemini' };
const NOME_MODELO = { haiku: 'Haiku', sonnet: 'Sonnet', opus: 'Opus' };
const ESTADO = { iniciando: 'Abrindo…', trabalhando: 'Trabalhando…', precisa: 'Precisa de você', pronto: 'Pronto', encerrada: 'Encerrada' };
// Terminal claro: fundo cinza claro e letra preta. A paleta ANSI e escura e sobria para ter contraste sobre o claro.
const TEMA = {
  background: '#e9ebe6', foreground: '#15181b', cursor: '#15181b', cursorAccent: '#e9ebe6',
  selectionBackground: '#1d212126', selectionInactiveBackground: '#1d212114',
  black: '#1d2125', red: '#b3382c', green: '#2c7a47', yellow: '#8a6400', blue: '#2d5f9a', magenta: '#85489a', cyan: '#1f7676', white: '#4f565c',
  brightBlack: '#5a6168', brightRed: '#c24a3d', brightGreen: '#35905a', brightYellow: '#9a7300', brightBlue: '#3a72b3', brightMagenta: '#9a58b0', brightCyan: '#2a8c8c', brightWhite: '#15181b',
  scrollbarSliderBackground: '#1d212112', scrollbarSliderHoverBackground: '#1d212128', scrollbarSliderActiveBackground: '#1d212140',
};
let cfg;
let celularAtivo = false; // acesso pelo celular ligado em Conexoes
let aparelhos = { push: 0, app: 0 }; // celulares com avisos ligados (iPhone/Chrome por push, app Android conectado)
const temAparelho = () => aparelhos.push + aparelhos.app > 0;
const abas = []; // { id, nome, modelo, term, fit, el, viva, estado }
let ativa = null;
let contador = 0;
const msg = $('#mensagem');

// ---------- Conversas (abas) ----------
// Conversa em modo chat: so o Claude (os outros CLIs e as abas de login continuam no terminal).
const usaChat = (provedor, acao) => provedor === 'claude' && acao === 'abrir' && cfg.modoConversa !== 'terminal';
// O resto do programa conversa com `aba.term`; no chat ele e um objeto vazio para nao quebrar nada.
const termFalso = () => ({ rows: 0, cols: 0, options: {}, reset() {}, dispose() {}, write() {}, focus() {}, hasSelection: () => false, getSelection: () => '', clearSelection() {}, paste() {}, buffer: { active: { viewportY: 0, length: 0, getLine: () => null } } });
function novaAba(modelo = cfg.modelo, op = {}) {
  if (!cfg.pastaMae) return mostrarBoasVindas();
  const provedor = op.provedor || cfg.provedor || 'claude', acao = op.acao || 'abrir';
  if (provedor !== 'claude') modelo = cfg.modeloProvedor?.[provedor] || ''; // texto livre; vazio = padrao do CLI
  const modo = provedor === 'claude' && modelo === 'auto' ? 'auto' : 'manual';
  if (modo === 'auto') modelo = 'sonnet'; // comeca no padrao; o Auto troca a cada pedido
  const emChat = usaChat(provedor, acao);
  const el = document.createElement('div');
  el.className = emChat ? 'painel-chat' : 'term';
  $('#terminais').appendChild(el);
  const term = emChat ? termFalso() : new Terminal({
    fontFamily: '"Cascadia Mono", Consolas, Menlo, monospace', fontSize: cfg.fonte,
    cursorBlink: true, cursorStyle: 'bar', cursorWidth: 2, lineHeight: 1.28, theme: TEMA, scrollback: 5000,
    minimumContrastRatio: 4.5, // o Claude usa cores pensadas para fundo escuro: o xterm ajusta o que ficaria apagado sobre o claro
    ...(api.plataforma === 'win32' && { windowsPty: { backend: 'conpty' } }),
  });
  const fit = emChat ? { fit() {} } : new FitAddon.FitAddon();
  if (!emChat) term.loadAddon(fit);
  const aba = { permissao: cfg.permissao || 'manual', id: null, chat: emChat ? criarConversa(el, { enviarArquivo: (p) => abrirEnvio(p) }) : null, nome: acao === 'abrir' ? `Conversa ${++contador}` : `${acao === 'login' ? 'Login' : 'Sair'} ${PROV[provedor]}`, nomeAuto: acao === 'abrir', provedor, acao, modelo, modo, term, fit, el, viva: false, estado: 'iniciando' };
  abas.push(aba);
  if (!emChat) {
    term.open(el);
    term.onData((d) => aba.viva && api.escrever(aba.id, d));
    let t;
    term.onWriteParsed(() => { clearTimeout(t); t = setTimeout(() => detectarEstado(aba), 200); snapshot(); agendarMascaras(aba); });
    term.onScroll(() => agendarMascaras(aba));
    el.addEventListener('contextmenu', (e) => { e.preventDefault(); copiarOuColar(aba); });
  }
  if (op.restaurar) { // conversa de antes: so mostra o que foi dito; o Claude abre quando a aba for usada (poupa memoria)
    Object.assign(aba, { sessao: op.restaurar.sid, nome: op.restaurar.nome || aba.nome, nomeAuto: false, adormecida: true, estado: 'pronto', permissao: op.restaurar.permissao || aba.permissao });
    el.hidden = true;
    renderAbas();
    return aba;
  }
  ativar(aba);
  iniciarProcesso(aba);
  return aba;
}

async function iniciarProcesso(aba, retomar) {
  aba.el.querySelector('.encerrado')?.remove();
  aba.term.reset();
  aba.fit.fit();
  aba.id = crypto.randomUUID();
  aba.viva = true;
  aba.pergunta = ''; aba.pedido = null;
  mudarEstado(aba, 'iniciando');
  if (aba.chat) { // chat: a sessao do Claude abre sem terminal
    try {
      await api.chat.abrir({ id: aba.id, modelo: aba.modelo === 'auto' ? 'sonnet' : aba.modelo, retomar, permissao: aba.permissao });
      mudarEstado(aba, 'pronto');
    } catch (err) {
      aba.chat.nota(String(err.message).replace(/^Error invoking remote method '[^']+': (Error: )?/, ''), 'erro');
      encerrada(aba);
    }
    return;
  }
  try {
    await api.abrir({ id: aba.id, modelo: aba.modelo, provedor: aba.provedor, acao: aba.acao, cols: aba.term.cols, rows: aba.term.rows });
  } catch (err) {
    aba.term.write(`\r\n\x1b[33m${String(err.message).replace(/^Error invoking remote method '[^']+': (Error: )?/, '')}\x1b[0m\r\n`);
    encerrada(aba);
  }
}

// ---------- Eventos do chat (Claude no modo estruturado) ----------
api.chat.aoEvento((id, ev) => {
  const aba = abas.find((x) => x.id === id);
  if (!aba?.chat || !aba.viva) return; // evento atrasado de uma sessao que ja encerrou
  aba.chat.evento(ev);
  if (ev.t === 'pronto') { aba.sessao = ev.sessao; salvarAbas(); } // para "Abrir de novo" e para reabrir o programa retomarem a mesma conversa
  else if (ev.t === 'trabalhando' || ev.t === 'pensando') { if (aba.estado !== 'precisa') mudarEstado(aba, 'trabalhando'); }
  else if (ev.t === 'permissao') { // o Claude pode pedir mais de uma permissao seguida: vira fila, uma por vez
    const escolha = ev.ferramenta === 'AskUserQuestion';
    const item = { pedido: ev.pedido, pergunta: window.perguntaPermissao(ev.ferramenta, ev.entrada), tipo: escolha ? 'escolha' : 'permissao', entrada: ev.entrada };
    if (escolha) item.cartao = aba.chat.escolha(ev.entrada, (resp) => responderEscolha(aba, ev.pedido, resp));
    (aba.pedidos ??= []).push(item);
    aba.pedido = aba.pedidos[0].pedido; aba.pergunta = aba.pedidos[0].pergunta;
    mudarEstado(aba, 'precisa');
  } else if (ev.t === 'fim') { aba.pergunta = ''; aba.pedido = null; aba.pedidos = []; mudarEstado(aba, 'pronto'); }
  snapshot();
});
api.chat.aoSair((id, code, erro) => {
  const aba = abas.find((x) => x.id === id);
  if (!aba?.chat) return;
  aba.chat.nota(`O Claude foi encerrado${erro ? `: ${erro}` : ''}.`, 'erro');
  encerrada(aba);
});
// Fila de pedidos do Claude (permissoes e perguntas): um por vez
function avancarFila(aba, pedido) {
  aba.pedidos = (aba.pedidos || []).filter((p) => p.pedido !== pedido);
  if (aba.pedidos.length) { aba.pedido = aba.pedidos[0].pedido; aba.pergunta = aba.pedidos[0].pergunta; renderPainel(); snapshot(); return; }
  aba.pergunta = ''; aba.pedido = null;
  mudarEstado(aba, 'trabalhando');
}
// Pergunta com opcoes respondida (no cartao da conversa ou pelo celular); resp = null: preferiu nao responder
function responderEscolha(aba, pedido, resp) {
  if (!aba?.viva || !aba.pedidos?.some((p) => p.pedido === pedido)) return;
  api.chat.responder(aba.id, pedido, !!resp, resp ? { answers: resp } : undefined);
  aba.chat.nota(resp ? `Você respondeu: ${Object.values(resp).join(' · ')}` : 'Você preferiu não responder.');
  avancarFila(aba, pedido);
}
// Responde um pedido de permissao (faixa ambar ou celular)
function decidir(aba, sim) {
  if (!aba?.viva || aba.estado !== 'precisa') return;
  if (aba.chat) {
    const atual = aba.pedidos?.[0];
    if (atual?.tipo === 'escolha') { if (!sim) { atual.cartao?.classList.add('respondida'); responderEscolha(aba, atual.pedido, null); } return; } // pergunta: so por opcao
    api.chat.responder(aba.id, aba.pedido, sim);
    aba.chat.nota(`${sim ? 'Permitido' : 'Negado'}: ${aba.pergunta.replace(/^Posso /, '').replace(/\?$/, '').slice(0, 160)}`);
    avancarFila(aba, aba.pedido);
  } else api.escrever(aba.id, sim ? '\r' : '\x1b');
}

function encerrada(aba) {
  aba.viva = false;
  mudarEstado(aba, 'encerrada');
  if (aba.el.querySelector('.encerrado')) return;
  const caixa = document.createElement('div');
  caixa.className = 'encerrado';
  caixa.innerHTML = '<span>Esta conversa foi encerrada.</span><button class="botao escuro pequeno">Abrir de novo</button>';
  caixa.querySelector('button').addEventListener('click', () => iniciarProcesso(aba, aba.chat ? aba.sessao : undefined)); // chat: continua a mesma conversa
  aba.el.appendChild(caixa);
}

// Le a tela do Claude para saber o estado: trabalhando, esperando permissao ou pronto.
function telaAtual(aba) {
  const b = aba.term.buffer.active;
  const linhas = [];
  for (let i = b.viewportY; i < b.viewportY + aba.term.rows; i++) linhas.push(b.getLine(i)?.translateToString(true) || '');
  return linhas;
}
function detectarEstado(aba) {
  if (!aba.viva) return;
  if (aba.provedor !== 'claude') { if (aba.estado !== 'pronto') mudarEstado(aba, 'pronto'); return; } // so o Claude tem LED de permissao
  const linhas = telaAtual(aba);
  const tela = linhas.join('\n');
  let estado = 'pronto';
  if (/Do you (want|trust)/.test(tela) && /\b1\. Yes\b/.test(tela)) {
    estado = 'precisa';
    aba.pergunta = (linhas.find((l) => /Do you (want|trust)/.test(l)) || '').trim();
  } else if (/esc to interrupt/i.test(tela)) estado = 'trabalhando';
  mudarEstado(aba, estado);
}

function mudarEstado(aba, estado) {
  const antes = aba.estado;
  aba.estado = estado;
  if (antes !== estado && (estado === 'precisa' || (antes === 'trabalhando' && estado === 'pronto'))) api.chamar();
  // Aviso no celular. "Concluida" so depois de 4 s parado, para nao avisar entre um passo e outro.
  if (antes !== estado) clearTimeout(aba.timerAviso); // so ao mudar de estado (senao um redesenho cancela o aviso de "concluida")
  if (aba.avisar === false) { /* sino desligado nesta conversa */ }
  else if (antes !== estado && estado === 'precisa') api.celularAvisar({ titulo: `${aba.nome}: precisa de você`, corpo: aba.pergunta || '', tag: aba.id });
  else if (antes === 'trabalhando' && estado === 'pronto') {
    aba.timerAviso = setTimeout(() => { if (aba.estado === 'pronto') api.celularAvisar({ titulo: `${aba.nome}: tarefa concluída`, corpo: '', tag: aba.id }); }, 4000);
  }
  renderAbas();
  if (aba === ativa) renderPainel();
  agendarMascaras(aba);
}

// As conversas abertas ficam gravadas: ao reabrir o programa elas voltam com o que ja foi dito.
let tSalvar;
function salvarAbas() {
  clearTimeout(tSalvar);
  tSalvar = setTimeout(() => {
    cfg.abasAbertas = cfg.apagarConversasAoFechar ? [] : abas.filter((a) => a.chat && a.acao === 'abrir' && a.sessao)
      .map((a) => ({ sid: a.sessao, nome: a.nome, modelo: a.modo === 'auto' ? 'auto' : a.modelo, permissao: a.permissao, ativa: a === ativa })).slice(0, 8);
    api.salvarConfig(cfg);
  }, 600);
}
async function restaurarAbas() {
  if (cfg.apagarConversasAoFechar || !cfg.abasAbertas?.length || !usaChat('claude', 'abrir')) return false;
  let escolhida = null;
  for (const r of cfg.abasAbertas) {
    const h = await api.chat.historico(r.sid);
    if (!h) continue; // a conversa nao existe mais no disco
    const aba = novaAba(r.modelo, { provedor: 'claude', restaurar: r });
    aba.chat.historico(h);
    if (r.ativa) escolhida = aba;
  }
  if (!abas.length) return false;
  ativar(escolhida || abas[abas.length - 1]);
  return true;
}

function ativar(aba) {
  ativa = aba;
  if (aba.adormecida) { aba.adormecida = false; iniciarProcesso(aba, aba.sessao); }
  salvarAbas();
  for (const a of abas) a.el.hidden = a !== aba;
  renderAbas();
  renderPainel();
  ajustar();
  agendarMascaras(aba);
  msg.focus();
}

function fecharAba(aba) {
  clearTimeout(aba.timerAviso);
  if (aba.viva && !confirm(`Encerrar “${aba.nome}”?`)) return;
  if (aba.viva) { if (aba.chat) api.chat.fechar(aba.id); else api.fechar(aba.id); }
  aba.viva = false;
  aba.term.dispose();
  aba.el.remove();
  abas.splice(abas.indexOf(aba), 1);
  if (ativa === aba) {
    ativa = abas.at(-1) || null;
    if (ativa) ativar(ativa); else { renderAbas(); renderPainel(); }
  } else renderAbas();
  salvarAbas();
}

// ---------- Mascaras: so respostas e processos ----------
// Cobre o banner do Claude e a caixa de entrada dele (o workspace tem a sua). "Terminal completo" mostra tudo de novo.
function criarMascara(aba) { const d = document.createElement('div'); d.className = 'mascara'; d.hidden = true; aba.el.appendChild(d); return d; }
function mascaras(aba) {
  const tela = aba.el.querySelector('.xterm-screen');
  if (!tela || aba.el.hidden) return;
  aba.mascaraTopo ??= criarMascara(aba);
  aba.mascaraBase ??= criarMascara(aba);
  const ligado = aba.viva && aba.provedor === 'claude' && aba.acao === 'abrir' && !aba.terminalCompleto;
  const b = aba.term.buffer.active, linhas = [];
  if (ligado) for (let i = 0; i < aba.term.rows; i++) linhas.push(b.getLine(b.viewportY + i)?.translateToString(true) || '');
  const m = ligado ? window.acharMascaras(linhas, aba.estado === 'precisa') : { topo: null, base: null };
  const area = aba.el.getBoundingClientRect(), t = tela.getBoundingClientRect(), h = t.height / aba.term.rows, y0 = t.top - area.top;
  aba.mascaraTopo.hidden = !m.topo;
  if (m.topo) Object.assign(aba.mascaraTopo.style, { top: `${y0 + m.topo[0] * h}px`, height: `${(m.topo[1] - m.topo[0] + 1) * h}px` });
  aba.mascaraBase.hidden = m.base == null;
  if (m.base != null) Object.assign(aba.mascaraBase.style, { top: `${y0 + m.base * h}px`, bottom: '0' });
}
function agendarMascaras(aba) { if (!aba.rafMascara) aba.rafMascara = requestAnimationFrame(() => { aba.rafMascara = 0; mascaras(aba); }); }

// Pergunta com opcoes simples (uma pergunta, escolha unica) pode ser respondida pelo celular; as demais so no computador.
function opcoesParaCelular(aba) {
  const p = aba.pedidos?.[0];
  if (aba.estado !== 'precisa' || p?.tipo !== 'escolha') return null;
  const qs = p.entrada?.questions || [];
  return qs.length === 1 && !qs[0].multiSelect ? { pergunta: qs[0].question, opcoes: (qs[0].options || []).map((o) => o.label).slice(0, 6) } : { pergunta: qs[0]?.question || '', opcoes: [] };
}

// Conversas e o fim da tela de cada uma, para o site do celular.
function linhasDaTela(aba, n = 40) {
  if (aba.chat) return aba.chat.linhas(n);
  const b = aba.term.buffer.active, l = [];
  for (let i = Math.max(0, b.length - 80); i < b.length; i++) l.push(b.getLine(i)?.translateToString(true) || '');
  while (l.length && !l.at(-1).trim()) l.pop();
  return l.slice(-n);
}
let tSnap;
function snapshot() {
  clearTimeout(tSnap);
  tSnap = setTimeout(() => api.celularSnapshot(abas.filter((a) => a.id).map((a) => ({
    id: a.id, nome: a.nome, modelo: a.modelo, chat: !!a.chat, avisar: a.avisar !== false, escolha: opcoesParaCelular(a), estado: a.estado, pergunta: a.estado === 'precisa' ? a.pergunta || '' : '', tela: linhasDaTela(a),
  }))), 500);
}

// Comandos que chegam do celular.
api.aoComandoCelular(async (c) => {
  if (c.tipo === 'nova') {
    const n = novaAba();
    if (n && c.texto && await aguardarPronto(n)) enviar(c.texto, n);
    return;
  }
  const aba = abas.find((a) => a.id === c.id);
  if (!aba?.viva) return;
  if (c.tipo === 'avisar') { aba.avisar = !!c.ligado; renderPainel(); snapshot(); return; } // sino pelo celular
  if (c.tipo === 'enviar' && c.texto && aba.estado !== 'precisa') {
    if (aba.nomeAuto) { aba.nome = c.texto.replace(/\s+/g, ' ').slice(0, 42); aba.nomeAuto = false; renderAbas(); if (aba === ativa) $('#titulo').value = aba.nome; }
    enviar(c.texto, aba);
  } else if (c.tipo === 'escolher' && aba.chat && aba.estado === 'precisa') {
    const p = aba.pedidos?.[0], q = p?.entrada?.questions?.[0];
    if (p?.tipo === 'escolha' && p.entrada.questions.length === 1 && !q.multiSelect && (q.options || []).some((o) => o.label === c.resposta)) { p.cartao?.classList.add('respondida'); responderEscolha(aba, p.pedido, { [q.question]: c.resposta }); }
  } else if (c.tipo === 'decidir' && aba.estado === 'precisa' && (c.pergunta == null || c.pergunta === (aba.pergunta || ''))) decidir(aba, !!c.sim);
  else if (c.tipo === 'parar') parar(aba);
});

// Renomear: leva o cursor ao nome da conversa, com o texto selecionado
function renomear() { if (!ativa) return; const t = $('#titulo'); t.focus(); t.select(); }
function renderAbas() {
  snapshot();
  const lista = $('#abas');
  lista.replaceChildren(...abas.map((a) => {
    const li = document.createElement('li');
    li.innerHTML = `<button class="conversa"><span class="led"></span><span class="nome"></span>
      <span class="estado"><b></b></span></button>
      <button class="icone fechar" title="Fechar conversa (Ctrl+W)" aria-label="Fechar conversa"><svg class="ic"><use href="#i-fechar"/></svg></button>`;
    const b = li.firstElementChild;
    b.classList.toggle('ativa', a === ativa);
    b.dataset.estado = a.estado;
    b.querySelector('.led').dataset.estado = a.estado;
    b.querySelector('.nome').textContent = a.nome;
    b.querySelector('.estado b').textContent = ESTADO[a.estado];
    b.addEventListener('click', () => ativar(a));
    b.title = 'Clique duas vezes para renomear';
    b.addEventListener('dblclick', () => { ativar(a); renomear(); });
    li.querySelector('.fechar').addEventListener('click', () => fecharAba(a));
    return li;
  }));
}

// Titulo, seletor de modelo, faixa de decisao e caixa de mensagem da conversa ativa.
function renderPainel() {
  const a = ativa;
  $('#boas-vindas').hidden = !!cfg.pastaMae;
  $('#vazio').hidden = !!a || !cfg.pastaMae;
  $('#titulo').value = a ? a.nome : '';
  $('#titulo').disabled = !a; $('#renomear').disabled = !a;
  // Sino: reflete se esta conversa avisa o celular, e so vale se algum celular tem os avisos ligados (o mesmo botao do celular)
  const avisa = !!a && a.avisar !== false && celularAtivo && temAparelho();
  $('#sino').setAttribute('aria-pressed', String(avisa)); $('#sino').disabled = !a;
  $('#sino use').setAttribute('href', avisa ? '#i-sino' : '#i-sino-off');
  $('#sino').title = !celularAtivo ? 'Avisos no celular: ligue o acesso pelo celular em Conexões'
    : !temAparelho() ? 'Nenhum celular com avisos ligados. No app do celular: ⚙, Receber avisos.'
    : avisa ? 'Avisando o celular quando esta conversa terminar. Clique para desligar.' : 'Avisos desta conversa desligados. Clique para ligar.';
  $('#permissao').value = a?.permissao || cfg.permissao || 'manual';
  $('#permissao').disabled = !a?.chat; // so no modo conversa (no terminal, use Shift+Tab)
  document.querySelectorAll('#modelo button').forEach((b) => {
    const auto = b.dataset.modelo === 'auto';
    b.setAttribute('aria-checked', String(auto ? a?.modo === 'auto' : a?.modo !== 'auto' && a?.modelo === b.dataset.modelo));
    b.disabled = !a || a.provedor !== 'claude';
    if (auto) b.querySelector('small').textContent = a?.modo === 'auto' ? `agora: ${NOME_MODELO[a.modelo]}` : 'escolhe sozinho';
  });
  const ea = $('#estado-ativo');
  ea.hidden = !a;
  if (a) {
    ea.dataset.estado = a.estado;
    ea.querySelector('.led').dataset.estado = a.estado;
    ea.querySelector('b').textContent = ESTADO[a.estado];
  }
  document.querySelectorAll('.teclas-base [data-acao]').forEach((b) => {
    b.disabled = !a?.viva || (a.provedor !== 'claude' && b.dataset.acao !== 'parar') || (a.estado === 'precisa' && b.dataset.acao !== 'parar');
  });
  $('#terminais').dataset.estado = a?.estado || '';
  const coberto = !!a && !a.chat && a.provedor === 'claude' && a.acao === 'abrir'; // so o terminal do Claude tem banner e caixa para cobrir
  $('#btn-terminal').hidden = !!a?.chat;
  document.querySelector('[data-acao="parar"]').hidden = !(a?.estado === 'trabalhando' || a?.estado === 'precisa'); // Parar so aparece quando ha o que parar
  $('#btn-terminal').disabled = !coberto;
  $('#btn-terminal').setAttribute('aria-pressed', String(!!a?.terminalCompleto));
  const precisa = a?.estado === 'precisa';
  const escolhendo = precisa && a?.pedidos?.[0]?.tipo === 'escolha'; // pergunta com opcoes: responde-se no cartao da conversa
  $('#faixa').hidden = !precisa || escolhendo;
  if (precisa) $('#faixa-pergunta').textContent = a.pergunta || 'Escolha uma opção.';
  msg.disabled = !a?.viva || precisa;
  $('#composer').classList.toggle('precisa', precisa);
  msg.placeholder = escolhendo ? 'Escolha uma das opções na conversa.' : precisa ? 'Responda na faixa acima primeiro.'
    : a?.viva ? 'Escreva o que você precisa. Enter envia, Shift+Enter quebra a linha.'
    : cfg.pastaMae ? 'Abra uma conversa para escrever.' : 'Escolha a pasta de trabalho para começar.';
  atualizarEnviar();
  desenharUso();
  desenharPlano();
}
const atualizarEnviar = () => { $('#enviar').disabled = msg.disabled || !msg.value.trim(); };

function ajustar() {
  if (!ativa || ativa.chat) return;
  ativa.fit.fit();
  agendarMascaras(ativa);
  if (ativa.viva) api.redimensionar(ativa.id, ativa.term.cols, ativa.term.rows);
}
new ResizeObserver(() => ajustar()).observe($('#terminais'));

api.aoReceber((id, d) => abas.find((a) => a.id === id)?.term.write(d));
api.aoSair((id) => {
  const a = abas.find((x) => x.id === id);
  if (!a) return;
  if (a.acao !== 'abrir') { // entrar/sair da conta: mantem a aba para ler o resultado
    a.viva = false;
    a.term.write('\r\n\x1b[32mTerminou. Você pode fechar esta aba.\x1b[0m\r\n');
    mudarEstado(a, 'encerrada');
    return;
  }
  encerrada(a);
});

// ---------- Enviar texto para o Claude ----------
function parar(aba) { if (!aba?.viva) return; if (aba.chat) api.chat.interromper(aba.id); else api.escrever(aba.id, '\x1b'); }

async function enviar(texto, aba = ativa) {
  if (aba?.adormecida) { aba.adormecida = false; await iniciarProcesso(aba, aba.sessao); }
  if (!aba?.viva) return;
  if (aba.chat) { // chat: manda a mensagem pelo canal estruturado (mesmo custo do terminal)
    if (aba.estado === 'precisa') { aba.chat.nota('Responda ao pedido de permissão antes de continuar.'); return; }
    if (aba.modo === 'auto' && aba.estado === 'pronto' && !texto.startsWith('/')) {
      const m = window.escolherModelo(texto);
      if (m !== aba.modelo) { aba.modelo = m; api.chat.modelo(aba.id, m); renderAbas(); if (aba === ativa) renderPainel(); }
    }
    if (texto.startsWith('/compact')) aba.chat.nota('Resumindo a conversa…'); else aba.chat.usuario(texto);
    mudarEstado(aba, 'trabalhando');
    api.chat.enviar(aba.id, texto);
    return;
  }
  // Modo Auto: antes de cada pedido (nao de comandos), troca para o modelo que serve.
  if (aba.modo === 'auto' && aba.estado === 'pronto' && !texto.startsWith('/')) {
    const m = window.escolherModelo(texto);
    if (m !== aba.modelo) {
      aba.modelo = m;
      renderAbas();
      if (aba === ativa) renderPainel();
      await digitar(aba, `/model ${m}`);
      await new Promise((r) => setTimeout(r, 800));
      if (!aba.viva) return;
    }
  }
  await digitar(aba, texto);
}
function digitar(aba, texto) {
  // Texto com varias linhas vai como "colar", para o Claude nao enviar no meio.
  api.escrever(aba.id, texto.includes('\n') ? `\x1b[200~${texto}\x1b[201~` : texto);
  return new Promise((r) => setTimeout(() => { api.escrever(aba.id, '\r'); r(); }, 200));
}

function enviarMensagem() {
  const texto = msg.value.trim();
  if (!texto || msg.disabled) return;
  if (ativa.nomeAuto) { ativa.nome = texto.replace(/\s+/g, ' ').slice(0, 42); ativa.nomeAuto = false; renderAbas(); $('#titulo').value = ativa.nome; }
  enviar(texto);
  msg.value = '';
  crescer();
}
$('#composer').addEventListener('submit', (e) => { e.preventDefault(); enviarMensagem(); });
msg.addEventListener('keydown', (e) => {
  if (e.key === 'Enter' && !e.shiftKey && !e.isComposing) { e.preventDefault(); enviarMensagem(); }
  else if (e.key === 'Escape' && !msg.value && ativa?.viva) parar(ativa);
});
function crescer() { msg.style.height = 'auto'; msg.style.height = `${msg.scrollHeight}px`; atualizarEnviar(); }
msg.addEventListener('input', crescer);

const citar = (p) => (/\s/.test(p) ? `"${p}"` : p);
function inserirCaminhos(caminhos) {
  if (!caminhos.length || msg.disabled) return;
  const antes = msg.value && !/\s$/.test(msg.value) ? ' ' : '';
  msg.value += antes + caminhos.map(citar).join(' ') + ' ';
  crescer();
  msg.focus();
}
$('#anexar').addEventListener('click', async () => { const p = await api.escolherArquivo(); if (p) inserirCaminhos([p]); });

$('#faixa-sim').addEventListener('click', () => decidir(ativa, true));
$('#faixa-nao').addEventListener('click', () => decidir(ativa, false));

// ---------- Atalhos (teclas F1, F2...) ----------
// Espera o Claude abrir antes de mandar o pedido (ate 30 s).
async function aguardarPronto(aba) {
  for (let i = 0; i < 150 && aba.viva && aba.estado === 'iniciando'; i++) await new Promise((r) => setTimeout(r, 200));
  await new Promise((r) => setTimeout(r, 600));
  return aba.viva;
}

async function usarAtalho(atalho) {
  if (!cfg.pastaMae) return mostrarBoasVindas();
  if (!ativa || ativa.acao !== 'abrir') novaAba(); // aba de login/logout nao serve para atalho
  else if (!ativa.viva) iniciarProcesso(ativa);
  if (ativa.estado === 'iniciando' && !(await aguardarPronto(ativa))) return;
  if (ativa.estado === 'precisa') { $('#faixa').animate([{ transform: 'translateX(-4px)' }, { transform: 'translateX(4px)' }, { transform: 'none' }], 240); return; }
  let texto = atalho.prompt;
  if (texto.includes('{arquivo}')) {
    const arq = await api.escolherArquivo();
    if (!arq) return;
    texto = texto.replaceAll('{arquivo}', citar(arq));
  }
  if (ativa.nomeAuto) { ativa.nome = atalho.rotulo; ativa.nomeAuto = false; renderAbas(); $('#titulo').value = ativa.nome; }
  enviar(texto.replace(/\s*\n\s*/g, ' '));
}

const ultimaPasta = (p) => p.split(/[\\/]/).filter(Boolean).pop() || p;
function mostrarPasta(nomeEl, caminhoEl, p) {
  nomeEl.textContent = p ? ultimaPasta(p) : 'Nenhuma pasta escolhida';
  nomeEl.classList.toggle('vazia', !p);
  nomeEl.title = p || '';
  caminhoEl.textContent = caminhoEl.closest('.pasta') ? '' : (p ? `\u200e${p}\u200e` : ''); // na coluna so o nome (o caminho completo fica na dica)
  caminhoEl.title = p || '';
}

function renderAtalhos() {
  const box = $('#atalhos');
  box.replaceChildren();
  if (!cfg.atalhos.length) box.innerHTML = '<p class="sem">Nenhum atalho ainda.</p>';
  cfg.atalhos.forEach((a, i) => {
    const b = document.createElement('button');
    b.className = 'tecla';
    b.title = a.prompt;
    b.innerHTML = i < 12 ? `<kbd>F${i + 1}</kbd><span></span>` : '<kbd>·</kbd><span></span>';
    b.querySelector('span').textContent = a.rotulo;
    b.disabled = !cfg.pastaMae;
    b.addEventListener('click', () => usarAtalho(a));
    box.appendChild(b);
  });
  mostrarPasta($('#pasta-nome'), $('#pasta-atual'), cfg.pastaMae);
  $('#abrir-pasta').hidden = !cfg.pastaMae;
}

// ---------- Copiar, colar, arrastar ----------
async function colar(aba) {
  const t = await api.lerClip();
  if (t && aba?.viva) aba.term.paste(t);
}
function copiarOuColar(aba) {
  const sel = aba.term.getSelection();
  if (sel) { api.escreverClip(sel); aba.term.clearSelection(); } else colar(aba);
}
const centro = $('.centro');
centro.addEventListener('dragover', (e) => { e.preventDefault(); $('#composer').classList.add('arrastando'); });
centro.addEventListener('dragleave', (e) => { if (!centro.contains(e.relatedTarget)) $('#composer').classList.remove('arrastando'); });
centro.addEventListener('drop', (e) => {
  e.preventDefault();
  $('#composer').classList.remove('arrastando');
  inserirCaminhos([...e.dataTransfer.files].map((f) => api.caminhoDoArquivo(f)).filter(Boolean));
});
document.addEventListener('dragover', (e) => e.preventDefault());
document.addEventListener('drop', (e) => e.preventDefault());

// ---------- Teclado ----------
window.addEventListener('keydown', (e) => {
  if (document.querySelector('dialog[open]')) return;
  const ctrl = e.ctrlKey || e.metaKey;
  const k = e.key.toLowerCase();
  const noTerminal = !!e.target.closest?.('.xterm');
  const f = /^F(\d{1,2})$/.exec(e.key);
  let feito = true;
  if (f && !ctrl && !e.altKey && cfg.atalhos[f[1] - 1]) usarAtalho(cfg.atalhos[f[1] - 1]);
  else if (ctrl && k === '/') abrirAjuda();
  else if (ctrl && e.shiftKey && k === 'n') api.novaJanela();
  else if (ctrl && !e.shiftKey && k === 't') novaAba();
  else if (ctrl && !e.shiftKey && k === 'w') { if (ativa) fecharAba(ativa); }
  else if (ctrl && (k === '=' || k === '+')) mudarFonte(1);
  else if (ctrl && k === '-') mudarFonte(-1);
  else if (ctrl && e.key === 'Tab' && abas.length > 1) ativar(abas[(abas.indexOf(ativa) + (e.shiftKey ? -1 : 1) + abas.length) % abas.length]);
  else if (noTerminal && ctrl && k === 'v') colar(ativa);
  else if (noTerminal && ctrl && k === 'c' && ativa?.term.hasSelection()) { api.escreverClip(ativa.term.getSelection()); ativa.term.clearSelection(); }
  else if (noTerminal && e.shiftKey && e.key === 'Enter' && ativa?.viva) api.escrever(ativa.id, '\\\r');
  else feito = false;
  if (feito) { e.preventDefault(); e.stopPropagation(); }
}, true);

// ---------- Botoes ----------
const ACOES = {
  parar: () => parar(ativa),
  nova: () => { if (ativa?.chat) { api.chat.fechar(ativa.id); ativa.chat.limpar(); iniciarProcesso(ativa); } else enviar('/clear'); },
  resumir: () => enviar('/compact'),
  retomar: () => { if (ativa?.chat) return abrirRetomar(); if (ativa) { ativa.terminalCompleto = true; mascaras(ativa); renderPainel(); } enviar('/resume'); ativa?.term.focus(); }, // o menu aparece no lugar da caixa: mostra o terminal inteiro
};
document.querySelectorAll('[data-acao]').forEach((b) => b.addEventListener('click', () => ACOES[b.dataset.acao]()));

function mudarFonte(d) {
  cfg.fonte = Math.min(28, Math.max(10, cfg.fonte + d));
  $('#terminais').style.setProperty('--chat-fonte', `${cfg.fonte}px`);
  for (const a of abas) a.term.options.fontSize = cfg.fonte;
  ajustar();
  api.salvarConfig(cfg);
}

document.querySelectorAll('#modelo button').forEach((b) => b.addEventListener('click', () => {
  if (!ativa) return;
  if (b.dataset.modelo === 'auto') { ativa.modo = 'auto'; renderPainel(); return; } // vale a partir do proximo pedido
  if (ativa.modo !== 'auto' && ativa.modelo === b.dataset.modelo) return;
  ativa.modo = 'manual';
  ativa.modelo = b.dataset.modelo;
  renderAbas();
  renderPainel();
  if (ativa.viva && ativa.chat) api.chat.modelo(ativa.id, ativa.modelo);
  else if (ativa.viva && ativa.estado !== 'precisa') enviar(`/model ${ativa.modelo}`);
}));
$('#permissao').addEventListener('change', (e) => {
  if (!ativa?.chat) return;
  ativa.permissao = cfg.permissao = e.target.value; // a escolha vira o padrao das proximas conversas
  api.salvarConfig(cfg);
  if (ativa.viva) api.chat.permissao(ativa.id, ativa.permissao);
});
$('#titulo').addEventListener('input', (e) => { if (ativa) { ativa.nome = e.target.value || 'Conversa'; ativa.nomeAuto = false; renderAbas(); } });
$('#titulo').addEventListener('change', salvarAbas);
$('#renomear').addEventListener('click', renomear);
$('#titulo').addEventListener('keydown', (e) => { if (e.key === 'Enter') msg.focus(); });
$('#nova-aba').addEventListener('click', () => novaAba());
$('#vazio-nova').addEventListener('click', () => novaAba());
$('#abrir-pasta').addEventListener('click', () => api.abrirPasta());

// ---------- Enviar ao cliente (WhatsApp ou e-mail, sempre pelo Claude, com confirmacao) ----------
const RAPIDAS = ['Bom dia! Segue o documento solicitado.', 'Pode confirmar o recebimento?', 'Estamos finalizando e retornamos em breve.', 'Precisamos de mais uma informação para continuar:'];
let envio = { canal: 'whatsapp', anexo: '', estados: {}, clientes: [] };
function desenharEnvio() {
  const { canal, estados, clientes } = envio;
  document.querySelectorAll('#env-canais button').forEach((b) => b.setAttribute('aria-checked', String(b.dataset.canal === canal)));
  const est = estados[canal], nomeCanal = canal === 'whatsapp' ? 'o WhatsApp' : 'o e-mail';
  const lista = clientes.filter((c) => (canal === 'whatsapp' ? c.whatsapp : c.email));
  const aviso = est === 'desconectado' ? `Conecte ${nomeCanal} em Conexões para usar este canal.`
    : est === 'envio-desligado' ? `O envio por ${canal === 'whatsapp' ? 'WhatsApp' : 'e-mail'} está desligado. Ligue em Conexões.`
    : !lista.length ? `Nenhum cliente cadastrado com ${canal === 'whatsapp' ? 'WhatsApp' : 'e-mail'}. Cadastre na aba Clientes.` : '';
  $('#env-aviso').hidden = !aviso; $('#env-aviso').textContent = aviso;
  $('#env-form').hidden = !!aviso;
  const semCliente = !!aviso && est !== 'desconectado' && est !== 'envio-desligado'; // o aviso e de cliente faltando, nao de conexao
  $('#env-conexoes').hidden = !aviso || semCliente;
  $('#env-clientes').hidden = !semCliente;
  $('#env-enviar').hidden = !!aviso;
  $('#env-cliente').replaceChildren(...lista.map((c) => Object.assign(document.createElement('option'), { value: c.nome, textContent: c.nome })));
  $('#env-arquivo').textContent = envio.anexo ? envio.anexo.split(/[\\/]/).pop() : '';
}
async function abrirEnvio(arquivo = '') {
  const [wa, em, clientes] = await Promise.all([api.whatsapp.info(), api.email.ler(), api.clientes.ler()]);
  const estado = (ligado, envioLigado) => (!ligado ? 'desconectado' : envioLigado ? 'ok' : 'envio-desligado');
  envio = { canal: envio.canal, anexo: arquivo, clientes, estados: { whatsapp: estado(wa.ativo && wa.status === 'conectado', wa.envio === 'ligado'), email: estado(em.usuario && em.senhaDefinida, em.envio === 'ligado') } };
  $('#env-texto').value = '';
  $('#env-rapidas').replaceChildren(...RAPIDAS.map((t) => { const b = Object.assign(document.createElement('button'), { type: 'button', className: 'chip', textContent: t }); b.addEventListener('click', () => { const x = $('#env-texto'); x.value = (x.value ? `${x.value} ` : '') + t; x.focus(); }); return b; }));
  desenharEnvio();
  $('#dlg-enviar').showModal();
}
document.querySelectorAll('#env-canais button').forEach((b) => b.addEventListener('click', () => { envio.canal = b.dataset.canal; desenharEnvio(); }));
$('#btn-enviar-cliente').addEventListener('click', () => abrirEnvio());
$('#env-anexar').addEventListener('click', async () => { const p = await api.escolherArquivo(); if (p) { envio.anexo = p; desenharEnvio(); } });
$('#env-conexoes').addEventListener('click', () => { $('#dlg-enviar').close(); $('#btn-conexoes').click(); });
$('#env-clientes').addEventListener('click', () => { $('#dlg-enviar').close(); $('#btn-clientes').click(); });
$('#env-enviar').addEventListener('click', async () => {
  const texto = $('#env-texto').value.trim(), cliente = $('#env-cliente').value;
  if (!cliente || !texto) { $('#env-texto').focus(); return; }
  const anexo = envio.anexo ? ` Anexe o arquivo "${envio.anexo}".` : '';
  const pedido = envio.canal === 'whatsapp'
    ? `Envie por WhatsApp para o cliente "${cliente}" esta mensagem: "${texto}".${anexo} Mostre o texto final e envie só depois da minha confirmação.`
    : `Envie um e-mail para o cliente "${cliente}" com um assunto curto que você escolher e este texto: "${texto}".${anexo} Mostre o assunto e o texto finais e envie só depois da minha confirmação.`;
  $('#dlg-enviar').close();
  if (!cfg.pastaMae) return mostrarBoasVindas();
  if (!ativa || ativa.acao !== 'abrir' || !ativa.viva) { novaAba(); await aguardarPronto(ativa); }
  if (ativa.nomeAuto) { ativa.nome = `Envio para ${cliente}`.slice(0, 42); ativa.nomeAuto = false; renderAbas(); $('#titulo').value = ativa.nome; }
  enviar(pedido);
});

// ---------- Retomar anterior (chat) ----------
async function abrirRetomar() {
  const aba = ativa; // a aba de agora (um comando do celular pode trocar a ativa com o painel aberto)
  const lista = $('#retomar-lista');
  lista.replaceChildren(Object.assign(document.createElement('p'), { className: 'nota', textContent: 'Procurando…' }));
  $('#dlg-retomar').showModal();
  const itens = await api.chat.sessoes();
  lista.replaceChildren(...(itens.length ? itens.map((s) => {
    const b = document.createElement('button');
    b.className = 'retomar-item';
    b.append(Object.assign(document.createElement('b'), { textContent: s.titulo }), Object.assign(document.createElement('small'), { textContent: new Date(s.quando).toLocaleString('pt-BR', { dateStyle: 'short', timeStyle: 'short' }) }));
    b.addEventListener('click', async () => {
      $('#dlg-retomar').close();
      if (!abas.includes(aba)) return;
      const h = await api.chat.historico(s.id);
      api.chat.fechar(aba.id);
      aba.chat.limpar();
      if (h?.length) aba.chat.historico(h); else aba.chat.nota(`Conversa retomada: “${s.titulo}”. O Claude lembra do que foi dito.`);
      aba.nome = s.titulo.slice(0, 42); aba.nomeAuto = false; renderAbas();
      iniciarProcesso(aba, s.id);
    });
    return b;
  }) : [Object.assign(document.createElement('p'), { className: 'nota', textContent: 'Nenhuma conversa anterior nesta pasta. (Se o histórico é apagado ao fechar, ligue-o em Configurações.)' })]));
}

api.versao().then((v) => { $('#versao').textContent = `Versão ${v}`; });
document.querySelectorAll('[data-marca]').forEach((m) => m.replaceWith(window.criarMarca()));

// ---------- Novidades da versao ----------
function mostrarNovidades(lista, atual) {
  $('#nov-titulo').textContent = `CZAP A.I Workspace ${atual}: o que mudou`;
  $('#nov-lista').replaceChildren(...lista.flatMap((n) => {
    const ul = document.createElement('ul');
    n.itens.forEach((t) => ul.append(Object.assign(document.createElement('li'), { textContent: t })));
    return [...(lista.length > 1 ? [Object.assign(document.createElement('h2'), { textContent: `Versão ${n.versao}` })] : []), ul];
  }));
  $('#dlg-novidades').showModal();
}
async function avisarNovidades() {
  const atual = await api.versao();
  if (!cfg.pastaMae) { cfg.ultimaVersaoVista = atual; api.salvarConfig(cfg); return; } // primeira instalacao: nada a contar
  if (cfg.ultimaVersaoVista === atual) return;
  const lista = window.novidades.novidadesPara(cfg.ultimaVersaoVista, atual);
  cfg.ultimaVersaoVista = atual; api.salvarConfig(cfg);
  if (lista.length) mostrarNovidades(lista, atual);
}
$('#nov-ok').addEventListener('click', () => $('#dlg-novidades').close());
$('#versao').addEventListener('click', async () => { const v = await api.versao(); mostrarNovidades(window.novidades.NOVIDADES.filter((n) => window.novidades.comparar(n.versao, v) <= 0).slice(0, 1), v); });

// ---------- Boas-vindas ----------
function mostrarBoasVindas() { $('#boas-vindas').hidden = false; $('#vazio').hidden = true; }
$('#bv-escolher').addEventListener('click', async () => {
  const p = await api.escolherPasta();
  if (!p) return;
  cfg.pastaMae = p;
  await api.salvarConfig(cfg);
  $('#boas-vindas').hidden = true;
  novaAba();
});

// ---------- Gavetas ----------
document.querySelectorAll('[data-fechar]').forEach((b) => b.addEventListener('click', () => b.closest('dialog').close()));
document.querySelectorAll('dialog').forEach((d) => d.addEventListener('click', (e) => { if (e.target === d) d.close(); }));

let rascunho;
function abrirConfig(secao) {
  rascunho = structuredClone(cfg);
  mostrarPasta($('#cfg-pasta-nome'), $('#cfg-pasta'), rascunho.pastaMae);
  $('#cfg-modelo').value = rascunho.modelo;
  rascunho.modeloProvedor ??= { codex: '', gemini: '' };
  $('#cfg-provedor').value = rascunho.provedor || 'claude';
  $('#cfg-uso-vivo').checked = !!rascunho.usoAoVivo;
  $('#cfg-modo').value = rascunho.modoConversa || 'chat';
  verificarCli();
  $('#cfg-fonte').value = rascunho.fonte;
  $('#cfg-apagar').checked = rascunho.apagarConversasAoFechar;
  renderEditorAtalhos();
  $('#dlg-config').showModal();
  if (secao) $(secao).scrollIntoView({ block: 'start' });
}

function renderEditorAtalhos() {
  const box = $('#cfg-atalhos');
  box.replaceChildren();
  rascunho.atalhos.forEach((a, i) => {
    const d = document.createElement('div');
    d.className = 'atalho-ed';
    d.innerHTML = `<kbd>${i < 12 ? `F${i + 1}` : '·'}</kbd>
      <div class="linha">
        <input placeholder="Nome do botão" aria-label="Nome do botão">
        <button class="icone" title="Subir" aria-label="Subir" data-m="-1"><svg class="ic"><use href="#i-enviar"/></svg></button>
        <button class="icone" title="Descer" aria-label="Descer" data-m="1"><svg class="ic" style="transform:rotate(180deg)"><use href="#i-enviar"/></svg></button>
        <button class="icone remover" title="Remover" aria-label="Remover atalho"><svg class="ic"><use href="#i-fechar"/></svg></button>
      </div>
      <textarea placeholder="O que o Claude deve fazer. Use {arquivo} para escolher um arquivo." aria-label="Pedido"></textarea>`;
    const [nome, pedido] = [d.querySelector('input'), d.querySelector('textarea')];
    nome.value = a.rotulo;
    pedido.value = a.prompt;
    nome.addEventListener('input', () => { a.rotulo = nome.value; });
    pedido.addEventListener('input', () => { a.prompt = pedido.value; });
    d.querySelector('.remover').addEventListener('click', () => { rascunho.atalhos.splice(i, 1); renderEditorAtalhos(); });
    d.querySelectorAll('[data-m]').forEach((b) => b.addEventListener('click', () => {
      const j = i + Number(b.dataset.m);
      if (j < 0 || j >= rascunho.atalhos.length) return;
      [rascunho.atalhos[i], rascunho.atalhos[j]] = [rascunho.atalhos[j], rascunho.atalhos[i]];
      renderEditorAtalhos();
    }));
    box.appendChild(d);
  });
}

$('#btn-config').addEventListener('click', () => abrirConfig());
$('#editar-atalhos').addEventListener('click', () => abrirConfig('#sec-atalhos'));
$('#cfg-novo-atalho').addEventListener('click', () => {
  rascunho.atalhos.push({ rotulo: 'Novo atalho', prompt: '' });
  renderEditorAtalhos();
  const ultimo = $('#cfg-atalhos').lastElementChild;
  ultimo.scrollIntoView({ block: 'nearest' });
  ultimo.querySelector('input').select();
});
$('#cfg-restaurar').addEventListener('click', async () => {
  if (!confirm('Trocar os seus atalhos pelos originais?')) return;
  rascunho.atalhos = await api.atalhosPadrao();
  renderEditorAtalhos();
});
$('#cfg-trocar-pasta').addEventListener('click', async () => {
  const p = await api.escolherPasta();
  if (p) { rascunho.pastaMae = p; mostrarPasta($('#cfg-pasta-nome'), $('#cfg-pasta'), p); }
});
// IA e login: o login de cada CLI e feito no proprio programa dele, numa aba do workspace.
async function verificarCli() {
  const p = $('#cfg-provedor').value;
  $('#cfg-modelo').closest('label').hidden = p !== 'claude';
  $('#cfg-modelo-outro-campo').hidden = p === 'claude';
  $('#cfg-modelo-outro').value = rascunho.modeloProvedor?.[p] || '';
  $('#cfg-logout').hidden = p === 'gemini'; // o Gemini nao tem comando de sair
  $('#cfg-uso-vivo-campo').hidden = p !== 'claude';
  $('#cfg-modo-campo').hidden = p !== 'claude';
  $('#cfg-cli-status').textContent = 'Verificando…';
  const r = await api.verificarProvedor(p);
  $('#cfg-cli-status').textContent = r.instalado ? `${PROV[p]} instalado${r.versao ? ` (${r.versao})` : ''}. Use Entrar / trocar conta para escolher a conta.` : `${PROV[p]} não foi encontrado neste computador. ${r.instalar || ''}`;
}
$('#cfg-provedor').addEventListener('change', (e) => {
  const antes = rascunho.provedor || 'claude';
  if (antes !== 'claude') rascunho.modeloProvedor[antes] = $('#cfg-modelo-outro').value.trim();
  rascunho.provedor = e.target.value;
  verificarCli();
});
$('#cfg-uso-vivo').addEventListener('change', (e) => {
  if (e.target.checked && !confirm('Autorizar o workspace a ler o token do seu login do Claude (somente leitura) para consultar o uso na Anthropic?')) e.target.checked = false;
});
const abrirConta = (acao) => {
  if (!cfg.pastaMae) return alert('Escolha a pasta de trabalho primeiro.');
  const p = $('#cfg-provedor').value;
  if (acao === 'logout' && !confirm(`Sair da conta ${PROV[p]} neste computador?`)) return;
  $('#dlg-config').close();
  novaAba(undefined, { provedor: p, acao });
};
$('#cfg-login').addEventListener('click', () => abrirConta('login'));
$('#cfg-logout').addEventListener('click', () => abrirConta('logout'));
$('#cfg-cancelar').addEventListener('click', () => $('#dlg-config').close());
$('#cfg-salvar').addEventListener('click', async () => {
  rascunho.modelo = $('#cfg-modelo').value;
  rascunho.provedor = $('#cfg-provedor').value;
  rascunho.usoAoVivo = $('#cfg-uso-vivo').checked;
  rascunho.modoConversa = $('#cfg-modo').value;
  if (rascunho.provedor !== 'claude') rascunho.modeloProvedor[rascunho.provedor] = $('#cfg-modelo-outro').value.trim();
  rascunho.fonte = Math.min(28, Math.max(10, Number($('#cfg-fonte').value) || 15));
  rascunho.apagarConversasAoFechar = $('#cfg-apagar').checked;
  rascunho.atalhos = rascunho.atalhos.filter((a) => a.rotulo.trim() && a.prompt.trim());
  const trocouPasta = rascunho.pastaMae !== cfg.pastaMae;
  await api.salvarConfig(rascunho);
  $('#dlg-config').close();
  if (trocouPasta && abas.some((a) => a.viva)) alert('A nova pasta vale para as próximas conversas. As que estão abertas continuam na pasta antiga.');
});

api.aoMudarConfig((c) => {
  cfg = c;
  $('#terminais').style.setProperty('--chat-fonte', `${cfg.fonte}px`);
  for (const a of abas) a.term.options.fontSize = cfg.fonte;
  ajustar();
  renderAtalhos();
});

// ---------- Guia de uso ----------
const semAcento = (t) => t.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();
function comMarca(el, texto, termos) {
  const plano = semAcento(texto), marcas = [];
  for (const t of termos) for (let i = plano.indexOf(t); i >= 0; i = plano.indexOf(t, i + t.length)) marcas.push([i, i + t.length]);
  marcas.sort((a, b) => a[0] - b[0]);
  let pos = 0;
  for (const [ini, fim] of marcas) {
    if (ini < pos) continue;
    el.append(texto.slice(pos, ini));
    const m = document.createElement('mark'); m.textContent = texto.slice(ini, fim); el.append(m);
    pos = fim;
  }
  el.append(texto.slice(pos));
}
function desenharAjuda(q = '') {
  const termos = semAcento(q).split(/\s+/).filter(Boolean);
  const box = $('#ajuda-corpo');
  box.replaceChildren();
  let secao = '', achou = 0;
  for (const t of window.AJUDA) {
    if (!termos.every((x) => semAcento(`${t.secao} ${t.titulo} ${t.texto.join(' ')}`).includes(x))) continue;
    achou++;
    if (t.secao !== secao) { secao = t.secao; const h = document.createElement('h2'); h.className = 'legenda'; h.textContent = secao; box.append(h); }
    const d = document.createElement('details');
    d.className = 'topico';
    d.open = termos.length > 0 || achou === 1;
    const s = document.createElement('summary'), titulo = document.createElement('span'); comMarca(titulo, t.titulo, termos); s.append(titulo); d.append(s);
    const corpo = document.createElement('div'); corpo.className = 'topico-corpo';
    let ul = null;
    for (const linha of t.texto) {
      if (linha.startsWith('- ')) { if (!ul) { ul = document.createElement('ul'); corpo.append(ul); } const li = document.createElement('li'); comMarca(li, linha.slice(2), termos); ul.append(li); }
      else { ul = null; const p = document.createElement('p'); comMarca(p, linha, termos); corpo.append(p); }
    }
    d.append(corpo);
    box.append(d);
  }
  if (!achou) { const p = document.createElement('p'); p.className = 'nota'; p.textContent = `Nada encontrado para "${q}". Tente outra palavra, como modelo, whatsapp ou celular.`; box.append(p); }
}
function abrirAjuda() { $('#ajuda-q').value = ''; desenharAjuda(); $('#dlg-ajuda').showModal(); $('#ajuda-q').focus(); }
$('#btn-ajuda').addEventListener('click', abrirAjuda);
$('#ajuda-q').addEventListener('input', (e) => desenharAjuda(e.target.value));

$('#btn-terminal').addEventListener('click', () => { if (!ativa) return; ativa.terminalCompleto = !ativa.terminalCompleto; mascaras(ativa); renderPainel(); });
$('#sino').addEventListener('click', () => {
  if (!ativa) return;
  if (!celularAtivo) { $('#btn-conexoes').click(); return; }
  if (!temAparelho()) { $('#btn-conexoes').click(); return; } // ninguem para avisar: mostra como ligar
  ativa.avisar = ativa.avisar === false;
  renderPainel();
  snapshot(); // o celular enxerga o mesmo estado do sino
});
const atualizarAparelhos = async () => { aparelhos = await api.aparelhos(); renderPainel(); if ($('#dlg-conexoes').open) atualizarCelular(); };
api.aoAparelhos(atualizarAparelhos);
$('#cel-testar').addEventListener('click', async () => { $('#cel-resultado').textContent = 'Enviando…'; $('#cel-resultado').textContent = await api.testarAviso(); });

// ---------- Uso da conta ----------
// O Claude informa a % usada e quando reinicia; so aparece depois da primeira mensagem.
let uso = null;
function janelaUso(id, j, comDia) {
  const el = $(id), vivo = j && j.resets_at * 1000 > Date.now();
  const pct = vivo ? Math.min(100, Math.round(j.used_percentage)) : null;
  el.querySelector('b').textContent = pct == null ? '—' : `${pct}%`;
  el.querySelector('i').style.setProperty('--p', (pct || 0) / 100);
  el.toggleAttribute('data-alto', pct >= 90);
  const quando = new Date((j?.resets_at || 0) * 1000);
  el.querySelector('small').textContent = vivo
    ? `reinicia ${comDia ? quando.toLocaleDateString('pt-BR', { weekday: 'short' }) + ' ' : ''}${quando.toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' })}`
    : ''; // sem janela ativa: so o traco (a dica fica no title do bloco)
}
function desenharUso() {
  const prov = provedorAtual();
  $('.uso').toggleAttribute('data-sem-uso', prov !== 'claude');
  $('#uso-nota').textContent = prov === 'claude' ? '' : `O contador de sessão e semana só existe para o Claude. Para ${PROV[prov]}, veja o limite no próprio programa.`;
  janelaUso('#uso-sessao', uso?.sessao, false); janelaUso('#uso-semana', uso?.semana, true);
  $('.uso').title = !uso ? 'O uso aparece depois da primeira mensagem ao Claude.' : `“—” = nenhuma janela ativa agora. Última leitura às ${new Date(uso.atualizadoEm).toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' })}${uso.fonte === 'ao vivo' ? ' (consulta ao vivo)' : '. Atualiza a cada resposta do Claude; para ver ao vivo, ligue em Configurações, Opções avançadas'}.`;
}
// O contador e o plano seguem a IA da conversa ativa (ou a escolhida em Configuracoes, sem conversa).
let planos = {};
const provedorAtual = () => ativa?.provedor || cfg?.provedor || 'claude';
function desenharPlano() {
  const p = planos[provedorAtual()];
  $('#uso-plano').hidden = !p;
  $('#uso-plano').replaceChildren('Plano ', Object.assign(document.createElement('b'), { textContent: p || '' }));
}
async function carregarPlanos() { planos = await api.lerPlano(); desenharPlano(); }
api.aoMudarPlano(carregarPlanos);
api.aoMudarUso((u) => { uso = u; desenharUso(); });
setInterval(desenharUso, 60000);

// ---------- Conexoes ----------
// A imagem do QR so existe quando ha codigo (sem <img> vazio na tela).
function mostrarQr(el, dataUrl, alt) {
  el.hidden = !dataUrl;
  el.replaceChildren(...(dataUrl ? [Object.assign(new Image(), { src: dataUrl, alt, className: 'qr' })] : []));
}
// ---- Clientes ----
let clientes = [];
function desenharClientes() {
  const box = $('#cli-lista');
  box.replaceChildren();
  if (!clientes.length) box.innerHTML = '<p class="nota">Nenhum cliente cadastrado.</p>';
  clientes.forEach((c, i) => {
    const d = document.createElement('div');
    d.className = 'cliente-ed';
    d.innerHTML = `<div class="nome"><input data-k="nome" placeholder="Nome do cliente" aria-label="Nome do cliente"><button class="icone remover" title="Remover" aria-label="Remover cliente"><svg class="ic"><use href="#i-fechar"/></svg></button></div>
      <input data-k="whatsapp" placeholder="WhatsApp: (11) 98765-4321" aria-label="WhatsApp" inputmode="tel">
      <input data-k="email" placeholder="E-mail" aria-label="E-mail" type="email">
      <input data-k="grupo" placeholder="Grupo do WhatsApp: id (xxx@g.us, mais seguro) ou nome exato" aria-label="Grupo do WhatsApp" style="grid-column:1/-1">
      <label class="check" style="grid-column:1/-1" title="Use se o WhatsApp não trouxe o histórico deste cliente. Os limites de envio continuam valendo."><input data-k="conversou" type="checkbox"> Já conversa comigo no WhatsApp (liberar o envio mesmo sem histórico)</label>`;
    d.querySelectorAll('input').forEach((inp) => {
      if (inp.type === 'checkbox') { inp.checked = c[inp.dataset.k] === true; inp.addEventListener('change', () => { c[inp.dataset.k] = inp.checked; }); return; }
      inp.value = c[inp.dataset.k] || ''; inp.addEventListener('input', () => { c[inp.dataset.k] = inp.value; });
    });
    d.querySelector('.remover').addEventListener('click', () => { clientes.splice(i, 1); desenharClientes(); });
    box.appendChild(d);
  });
}
$('#cli-novo').addEventListener('click', () => { clientes.push({ nome: '', whatsapp: '', email: '', grupo: '', conversou: false }); desenharClientes(); $('#cli-lista').lastElementChild.querySelector('input').focus(); });
$('#cli-salvar').addEventListener('click', async () => {
  try { clientes = await api.clientes.salvar(clientes); desenharClientes(); $('#cli-resultado').textContent = 'Clientes salvos.'; }
  catch (e) { $('#cli-resultado').textContent = limparErro(e); }
});
const limparErro = (e) => String(e.message).replace(/^Error invoking remote method '[^']+': (Error: )?/, '');

// ---- WhatsApp ----
const STATUS_WA = { desligado: 'Desligado.', iniciando: 'Conectando…', qr: 'Aguardando você escanear o código.', conectado: 'Conectado.', desconectado: 'O WhatsApp foi desconectado pelo celular. Desvincule e conecte de novo.', erro: 'Não foi possível conectar.' };
async function atualizarWhatsapp() {
  const i = await api.whatsapp.info();
  $('#wa-ativo').checked = i.ativo;
  $('#wa-corpo').hidden = !i.ativo;
  $('#wa-status').textContent = i.erro ? `${STATUS_WA[i.status]} ${i.erro}` : STATUS_WA[i.status];
  $('#wa-qr-dica').hidden = !i.qr;
  mostrarQr($('#wa-qr'), i.qr, 'Código para conectar o WhatsApp');
  if (document.activeElement !== $('#wa-leitura')) $('#wa-leitura').value = i.leitura;
  if (document.activeElement !== $('#wa-envio')) $('#wa-envio').value = i.envio;
  const r = i.resumo;
  $('#wa-resumo').textContent = `Envios nas últimas 24 h: ${r.hoje} de ${r.limiteDia}.${i.novo ? ' Número recente: limites reduzidos por 7 dias.' : ''}${r.ultimoBloqueio ? ` Último bloqueio: ${r.ultimoBloqueio.motivo}` : ''}`;
}
api.whatsapp.aoMudar(() => { if ($('#dlg-conexoes').open) atualizarWhatsapp(); });
$('#wa-ativo').addEventListener('change', async (e) => { await api.whatsapp.ativar(e.target.checked); atualizarWhatsapp(); });
const salvarWa = async () => { await api.whatsapp.config({ leitura: $('#wa-leitura').value, envio: $('#wa-envio').value }); atualizarWhatsapp(); };
$('#wa-leitura').addEventListener('change', async (e) => {
  if (e.target.value === 'tudo' && !confirm('O Claude poderá ler todas as suas conversas, inclusive as pessoais. Continuar?')) { e.target.value = 'clientes'; return; }
  salvarWa();
});
$('#wa-envio').addEventListener('change', salvarWa);
$('#wa-diag').addEventListener('click', async () => {
  const box = $('#wa-diag-texto'); box.hidden = false; box.textContent = 'Verificando…';
  const r = await api.whatsapp.diagnostico();
  if (!r.ok) { box.textContent = r.erro; return; }
  const data = (t) => (t ? new Date(t).toLocaleDateString('pt-BR') : 'nunca');
  box.textContent = [`Guardado: ${r.chats} conversas, ${r.mensagens} mensagens (${r.recebidas} recebidas).`,
    ...r.clientes.map((c) => `${c.nome}: ${c.recebidas} mensagens recebidas, última ${data(c.ultima)}${c.marcado ? ' (liberado manualmente)' : ''}${!c.recebidas && !c.marcado ? ' — sem histórico: marque “Já conversa comigo” na aba Clientes' : ''}`),
    ...(r.mensagens < 20 ? ['O WhatsApp enviou pouco histórico. Para trazer mais, desvincule e conecte de novo (o celular manda o histórico na conexão).'] : [])].join('\n');
});
$('#wa-desvincular').addEventListener('click', async () => {
  if (!confirm('Desvincular o WhatsApp? A sessão e as mensagens guardadas aqui serão apagadas.')) return;
  await api.whatsapp.desvincular();
  atualizarWhatsapp();
});

// ---- E-mail ----
async function carregarEmail() {
  const e = await api.email.ler();
  $('#em-usuario').value = e.usuario; $('#em-senha').value = ''; $('#em-senha').placeholder = e.senhaDefinida ? '(guardada; deixe em branco para manter)' : e.senhaIlegivel ? 'A senha guardada não pôde ser lida: digite de novo' : '';
  if (e.senhaIlegivel) $('#em-resultado').textContent = 'A senha guardada não pôde ser lida neste computador. Digite a senha de novo e clique em Entrar.';
  $('#em-imap').value = e.imap.host; $('#em-imap-porta').value = e.imap.port; $('#em-smtp').value = e.smtp.host; $('#em-smtp-porta').value = e.smtp.port;
  $('#em-leitura').value = e.leitura; $('#em-envio').value = e.envio;
}
const dadosEmail = () => ({ usuario: $('#em-usuario').value, senha: $('#em-senha').value, imap: { host: $('#em-imap').value, port: $('#em-imap-porta').value }, smtp: { host: $('#em-smtp').value, port: $('#em-smtp-porta').value }, leitura: $('#em-leitura').value, envio: $('#em-envio').value });
$('#em-ver').addEventListener('change', (e) => { $('#em-senha').type = e.target.checked ? 'text' : 'password'; });
$('#em-entrar').addEventListener('click', async () => {
  $('#em-entrar').disabled = true; $('#em-resultado').textContent = 'Conferindo o e-mail e a senha…';
  try { const r = await api.email.entrar(dadosEmail()); $('#em-resultado').textContent = r.texto; if (r.ok) { $('#em-ver').checked = false; $('#em-senha').type = 'password'; carregarEmail(); } }
  catch (e) { $('#em-resultado').textContent = limparErro(e); }
  $('#em-entrar').disabled = false;
});
// Leitura e envio salvam sozinhos quando o e-mail ja esta conectado
const salvarOpcoesEmail = async () => { if (!$('#em-usuario').value) return; try { await api.email.salvar({ ...dadosEmail(), senha: '' }); $('#em-resultado').textContent = 'Opção salva.'; } catch (e) { $('#em-resultado').textContent = limparErro(e); } };
$('#em-envio').addEventListener('change', salvarOpcoesEmail);
$('#em-remover').addEventListener('click', async () => {
  if (!confirm('Remover o e-mail e a senha guardada?')) return;
  await api.email.remover(); carregarEmail(); $('#em-resultado').textContent = 'Removido.';
});
$('#em-leitura').addEventListener('change', (e) => { if (e.target.value === 'tudo' && !confirm('O Claude poderá ler toda a caixa de entrada. Continuar?')) { e.target.value = 'clientes'; return; } salvarOpcoesEmail(); });


let linkCelular = '';
$('#cel-copiar').addEventListener('click', async () => { await navigator.clipboard.writeText(linkCelular); $('#cel-resultado').textContent = 'Link copiado. No app do celular, toque em Conectar de novo e cole o link.'; });
async function atualizarCelular() {
  const i = await api.celular.info();
  $('#cel-ativo').checked = i.ativo;
  celularAtivo = i.ativo;
  renderPainel();
  $('#cel-corpo').hidden = !i.ativo;
  $('#cel-wifi').checked = i.wifi; $('#cel-ts').checked = i.ts;
  $('#cel-ts-estado').textContent = i.tsEncontrado ? '✓ Tailscale encontrado neste computador' : 'Ainda não encontrei o Tailscale aqui.';
  $('#cel-ts-estado').classList.toggle('ok', i.tsEncontrado);
  if (document.activeElement !== $('#cel-host')) $('#cel-host').value = i.host;
  mostrarQr($('#cel-qr-android'), i.qrAndroid && i.ligado ? i.qrAndroid : '', 'Código para conectar o app Android');
  $('#cel-enderecos').textContent = !i.ativo ? '' : !i.ligado ? 'Desligado: veja a mensagem abaixo.'
    : i.enderecos.length ? `Endereços: ${i.enderecos.join(', ')}` : 'Marque Wi-Fi ou Tailscale para gerar o código.';
  mostrarQr($('#cel-qr'), i.qr && i.ligado ? i.qr : '', 'Código para conectar o celular');
  linkCelular = i.qr && i.ligado ? i.url : ''; $('#cel-copiar').hidden = !linkCelular;
  $('#cel-aparelhos').textContent = !i.ativo ? '' : (temAparelho() ? `Avisos ligados em ${aparelhos.push + aparelhos.app} celular(es). ` : 'Nenhum celular com avisos ligados ainda (no app: ⚙, Receber avisos). ') + 'Quem escanear o código passa a ter acesso às suas conversas. Em Opções avançadas dá para gerar outro código e desconectar todos.';
}
const salvarRedes = async () => { const r = await api.celular.redes({ wifi: $('#cel-wifi').checked, ts: $('#cel-ts').checked }); $('#cel-resultado').textContent = r.erro || ''; atualizarCelular(); };
$('#cel-wifi').addEventListener('change', salvarRedes);
$('#cel-ts').addEventListener('change', salvarRedes);
$('#btn-clientes').addEventListener('click', async () => {
  $('#cli-resultado').textContent = '';
  $('#dlg-clientes').showModal();
  clientes = await api.clientes.ler(); desenharClientes();
});
$('#btn-conexoes').addEventListener('click', () => {
  for (const r of ['#cel-resultado', '#em-resultado']) $(r).textContent = '';
  $('#dlg-conexoes').showModal();
  atualizarCelular(); atualizarWhatsapp(); carregarEmail();
});
$('#cel-ativo').addEventListener('change', async (e) => {
  const r = await api.celular.ativar(e.target.checked);
  $('#cel-resultado').textContent = r.erro || '';
  atualizarCelular();
});
$('#cel-host').addEventListener('change', async (e) => { await api.celular.host(e.target.value); atualizarCelular(); });
$('#cel-preparar').addEventListener('click', async () => {
  $('#cel-resultado').textContent = 'Preparando…';
  const msg = await api.celular.preparar();
  await atualizarCelular();
  const temQr = !$('#cel-qr').hidden;
  $('#cel-resultado').textContent = temQr ? '' : (msg && msg.trim()) || 'Não consegui gerar o código. Confira os passos 1 e 2 (Tailscale instalado e HTTPS ligado).';
});
$('#cel-renovar').addEventListener('click', async () => {
  if (!confirm('Gerar outro código? Os celulares conectados vão precisar escanear de novo.')) return;
  await api.celular.renovar();
  atualizarCelular();
});

// ---------- Limpeza ----------
const formatar = (b) => (b < 1024 ? `${b} B` : b < 1048576 ? `${(b / 1024).toFixed(0)} KB` : `${(b / 1048576).toFixed(1)} MB`);
async function medir() {
  document.querySelectorAll('[data-tam]').forEach((b) => { b.textContent = 'medindo…'; });
  const t = await api.medirLimpeza();
  document.querySelectorAll('[data-tam]').forEach((b) => { b.textContent = formatar(t[b.dataset.tam] || 0); });
}
const abrirLimpeza = () => { $('#lp-resultado').textContent = ''; $('#dlg-limpeza').showModal(); medir(); };
$('#cfg-limpar').addEventListener('click', () => { $('#dlg-config').close(); abrirLimpeza(); });
$('#lp-cancelar').addEventListener('click', () => $('#dlg-limpeza').close());
$('#lp-limpar').addEventListener('click', async () => {
  const quais = [...document.querySelectorAll('#dlg-limpeza input:checked')].map((i) => i.value);
  if (!quais.length) { $('#lp-resultado').textContent = 'Marque pelo menos um item.'; return; }
  const abertas = abas.filter((a) => a.viva).length;
  const perdas = [abertas && `${abertas === 1 ? 'a conversa aberta será encerrada' : `as ${abertas} conversas abertas serão encerradas`}`,
    quais.includes('conversas') && 'o histórico de conversas será apagado e não poderá ser retomado'].filter(Boolean);
  if (perdas.length && !confirm(`Limpar agora? ${perdas.join(' e ')}.`.replace('? a', '? A').replace('? o', '? O'))) return;
  $('#lp-limpar').disabled = true;
  $('#lp-resultado').textContent = 'Limpando…';
  const liberado = await api.limpar(quais);
  $('#lp-limpar').disabled = false;
  $('#lp-resultado').textContent = `Pronto. ${formatar(liberado)} liberados.`;
  medir();
  if (ativa) iniciarProcesso(ativa); else novaAba();
});

// ---------- Entrada ----------
// A placa liga e a logo voa ate o lugar dela no topo. Clique ou tecla pula.
const entrada = $('#entrada');
let pousou = false;
let liberarInicio;
const inicioLiberado = new Promise((r) => { liberarInicio = r; }); // a conversa so abre depois do desenho da logo: nada pesado enquanto anima
function pousar(rapido) {
  if (pousou) return;
  pousou = true;
  liberarInicio();
  const logo = $('#entrada-logo'), alvo = $('.placa .logo');
  const fim = () => { document.body.classList.remove('entrando'); entrada.remove(); };
  entrada.classList.add('voando'); // fundo, linha e legenda somem
  if (matchMedia('(prefers-reduced-motion: reduce)').matches) return setTimeout(fim, 300);
  const a = logo.getBoundingClientRect(), b = alvo.getBoundingClientRect();
  logo.style.transformOrigin = '0 0';
  setTimeout(fim, (rapido ? 350 : 850) + 600); // rede de seguranca: janela encoberta ou minimizada pausa a animacao
  logo.animate(
    [{ transform: 'none' }, { transform: `translate(${b.left - a.left}px, ${b.top - a.top}px) scale(${b.width / a.width})` }],
    { duration: rapido ? 350 : 850, easing: 'cubic-bezier(.65, 0, .25, 1)', fill: 'forwards' },
  ).onfinish = fim;
}
document.body.classList.add('entrando');
setTimeout(() => pousar(), matchMedia('(prefers-reduced-motion: reduce)').matches ? 600 : 2100);
entrada.addEventListener('click', () => pousar(true));
window.addEventListener('keydown', () => pousar(true), { once: true });

// ---------- Inicio ----------
(async () => {
  celularAtivo = await api.celular.ativo();
  aparelhos = await api.aparelhos();
  uso = await api.lerUso();
  desenharUso();
  cfg = await api.lerConfig();
  $('#terminais').style.setProperty('--chat-fonte', `${cfg.fonte}px`);
  carregarPlanos();
  renderAtalhos();
  renderPainel();
  if (cfg.pastaMae) { await inicioLiberado; if (!(await restaurarAbas())) novaAba(); } else mostrarBoasVindas();
  setTimeout(avisarNovidades, 1200); // depois da entrada, sem atrapalhar
})();
