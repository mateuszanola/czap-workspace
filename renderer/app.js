/* global Terminal, FitAddon */
const api = window.czap;
const $ = (s) => document.querySelector(s);
const NOME_MODELO = { haiku: 'Haiku', sonnet: 'Sonnet', opus: 'Opus' };
const ESTADO = { iniciando: 'Abrindo…', trabalhando: 'Trabalhando…', precisa: 'Precisa de você', pronto: 'Pronto', encerrada: 'Encerrada' };
const TEMA = {
  background: '#111417', foreground: '#e4e6e1', cursor: '#e4e6e1', cursorAccent: '#111417',
  selectionBackground: '#ffffff40', black: '#1d2125', brightBlack: '#6b7278',
  scrollbarSliderBackground: '#ffffff22', scrollbarSliderHoverBackground: '#ffffff38', scrollbarSliderActiveBackground: '#ffffff50',
};

let cfg;
const abas = []; // { id, nome, modelo, term, fit, el, viva, estado }
let ativa = null;
let contador = 0;
const msg = $('#mensagem');

// ---------- Conversas (abas) ----------
function novaAba(modelo = cfg.modelo) {
  if (!cfg.pastaMae) return mostrarBoasVindas();
  const el = document.createElement('div');
  el.className = 'term';
  $('#terminais').appendChild(el);
  const term = new Terminal({
    fontFamily: '"Cascadia Mono", Consolas, Menlo, monospace', fontSize: cfg.fonte,
    cursorBlink: true, theme: TEMA, scrollback: 5000,
    ...(api.plataforma === 'win32' && { windowsPty: { backend: 'conpty' } }),
  });
  const fit = new FitAddon.FitAddon();
  term.loadAddon(fit);
  const aba = { id: null, nome: `Conversa ${++contador}`, nomeAuto: true, modelo, term, fit, el, viva: false, estado: 'iniciando' };
  abas.push(aba);
  term.open(el);
  term.onData((d) => aba.viva && api.escrever(aba.id, d));
  let t;
  term.onWriteParsed(() => { clearTimeout(t); t = setTimeout(() => detectarEstado(aba), 200); });
  el.addEventListener('contextmenu', (e) => { e.preventDefault(); copiarOuColar(aba); });
  ativar(aba);
  iniciarProcesso(aba);
  return aba;
}

async function iniciarProcesso(aba) {
  aba.el.querySelector('.encerrado')?.remove();
  aba.term.reset();
  aba.fit.fit();
  aba.id = crypto.randomUUID();
  aba.viva = true;
  mudarEstado(aba, 'iniciando');
  try {
    await api.abrir({ id: aba.id, modelo: aba.modelo, cols: aba.term.cols, rows: aba.term.rows });
  } catch (err) {
    aba.term.write(`\r\n\x1b[33m${String(err.message).replace(/^Error invoking remote method '[^']+': (Error: )?/, '')}\x1b[0m\r\n`);
    encerrada(aba);
  }
}

function encerrada(aba) {
  aba.viva = false;
  mudarEstado(aba, 'encerrada');
  if (aba.el.querySelector('.encerrado')) return;
  const caixa = document.createElement('div');
  caixa.className = 'encerrado';
  caixa.innerHTML = '<span>Esta conversa foi encerrada.</span><button class="botao escuro pequeno">Abrir de novo</button>';
  caixa.querySelector('button').addEventListener('click', () => iniciarProcesso(aba));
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
  renderAbas();
  if (aba === ativa) renderPainel();
}

function ativar(aba) {
  ativa = aba;
  for (const a of abas) a.el.hidden = a !== aba;
  renderAbas();
  renderPainel();
  ajustar();
  msg.focus();
}

function fecharAba(aba) {
  if (aba.viva && !confirm(`Encerrar “${aba.nome}”?`)) return;
  if (aba.viva) api.fechar(aba.id);
  aba.viva = false;
  aba.term.dispose();
  aba.el.remove();
  abas.splice(abas.indexOf(aba), 1);
  if (ativa === aba) {
    ativa = abas.at(-1) || null;
    if (ativa) ativar(ativa); else { renderAbas(); renderPainel(); }
  } else renderAbas();
}

function renderAbas() {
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
    li.querySelector('.fechar').addEventListener('click', () => fecharAba(a));
    return li;
  }));
}

// Titulo, seletor de modelo, faixa de decisao e caixa de mensagem da conversa ativa.
function renderPainel() {
  const a = ativa;
  $('#vazio').hidden = !!a || !cfg.pastaMae;
  $('#titulo').value = a ? a.nome : '';
  $('#titulo').disabled = !a;
  document.querySelectorAll('#modelo button').forEach((b) => {
    b.setAttribute('aria-checked', String(a?.modelo === b.dataset.modelo));
    b.disabled = !a;
  });
  const ea = $('#estado-ativo');
  ea.hidden = !a;
  if (a) {
    ea.dataset.estado = a.estado;
    ea.querySelector('.led').dataset.estado = a.estado;
    ea.querySelector('b').textContent = ESTADO[a.estado];
  }
  document.querySelectorAll('.teclas-base [data-acao]').forEach((b) => {
    if (!['menor', 'maior'].includes(b.dataset.acao)) b.disabled = !a?.viva;
  });
  const precisa = a?.estado === 'precisa';
  $('#faixa').hidden = !precisa;
  if (precisa) $('#faixa-pergunta').textContent = a.pergunta || 'Escolha uma opção.';
  msg.disabled = !a?.viva || precisa;
  $('#composer').classList.toggle('precisa', precisa);
  msg.placeholder = precisa ? 'Responda na faixa acima primeiro.'
    : a?.viva ? 'Escreva o que você precisa. Enter envia, Shift+Enter quebra a linha.'
    : cfg.pastaMae ? 'Abra uma conversa para escrever.' : 'Escolha a pasta de trabalho para começar.';
  atualizarEnviar();
}
const atualizarEnviar = () => { $('#enviar').disabled = msg.disabled || !msg.value.trim(); };

function ajustar() {
  if (!ativa) return;
  ativa.fit.fit();
  if (ativa.viva) api.redimensionar(ativa.id, ativa.term.cols, ativa.term.rows);
}
new ResizeObserver(() => ajustar()).observe($('#terminais'));

api.aoReceber((id, d) => abas.find((a) => a.id === id)?.term.write(d));
api.aoSair((id) => { const a = abas.find((x) => x.id === id); if (a) encerrada(a); });

// ---------- Enviar texto para o Claude ----------
function enviar(texto, aba = ativa) {
  if (!aba?.viva) return;
  // Texto com varias linhas vai como "colar", para o Claude nao enviar no meio.
  api.escrever(aba.id, texto.includes('\n') ? `\x1b[200~${texto}\x1b[201~` : texto);
  setTimeout(() => api.escrever(aba.id, '\r'), 200);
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
  else if (e.key === 'Escape' && !msg.value && ativa?.viva) api.escrever(ativa.id, '\x1b');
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

$('#faixa-sim').addEventListener('click', () => ativa?.viva && api.escrever(ativa.id, '\r'));
$('#faixa-nao').addEventListener('click', () => ativa?.viva && api.escrever(ativa.id, '\x1b'));

// ---------- Atalhos (teclas F1, F2...) ----------
// Espera o Claude abrir antes de mandar o pedido (ate 30 s).
async function aguardarPronto(aba) {
  for (let i = 0; i < 150 && aba.viva && aba.estado === 'iniciando'; i++) await new Promise((r) => setTimeout(r, 200));
  await new Promise((r) => setTimeout(r, 600));
  return aba.viva;
}

async function usarAtalho(atalho) {
  if (!cfg.pastaMae) return mostrarBoasVindas();
  if (!ativa) novaAba();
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
  caminhoEl.textContent = p ? `\u200e${p}\u200e` : '';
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
  parar: () => ativa?.viva && api.escrever(ativa.id, '\x1b'),
  nova: () => enviar('/clear'),
  resumir: () => enviar('/compact'),
  retomar: () => { enviar('/resume'); ativa?.term.focus(); },
  menor: () => mudarFonte(-1),
  maior: () => mudarFonte(1),
};
document.querySelectorAll('[data-acao]').forEach((b) => b.addEventListener('click', () => ACOES[b.dataset.acao]()));

function mudarFonte(d) {
  cfg.fonte = Math.min(28, Math.max(10, cfg.fonte + d));
  for (const a of abas) a.term.options.fontSize = cfg.fonte;
  ajustar();
  api.salvarConfig(cfg);
}

document.querySelectorAll('#modelo button').forEach((b) => b.addEventListener('click', () => {
  if (!ativa || ativa.modelo === b.dataset.modelo) return;
  ativa.modelo = b.dataset.modelo;
  renderAbas();
  renderPainel();
  if (ativa.viva && ativa.estado !== 'precisa') enviar(`/model ${ativa.modelo}`);
}));
$('#titulo').addEventListener('input', (e) => { if (ativa) { ativa.nome = e.target.value || 'Conversa'; ativa.nomeAuto = false; renderAbas(); } });
$('#titulo').addEventListener('keydown', (e) => { if (e.key === 'Enter') msg.focus(); });
$('#nova-aba').addEventListener('click', () => novaAba());
$('#vazio-nova').addEventListener('click', () => novaAba());
$('#abrir-pasta').addEventListener('click', () => api.abrirPasta());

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
$('#cfg-cancelar').addEventListener('click', () => $('#dlg-config').close());
$('#cfg-salvar').addEventListener('click', async () => {
  rascunho.modelo = $('#cfg-modelo').value;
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
  for (const a of abas) a.term.options.fontSize = cfg.fonte;
  ajustar();
  renderAtalhos();
});

// ---------- Limpeza ----------
const formatar = (b) => (b < 1024 ? `${b} B` : b < 1048576 ? `${(b / 1024).toFixed(0)} KB` : `${(b / 1048576).toFixed(1)} MB`);
async function medir() {
  document.querySelectorAll('[data-tam]').forEach((b) => { b.textContent = 'medindo…'; });
  const t = await api.medirLimpeza();
  document.querySelectorAll('[data-tam]').forEach((b) => { b.textContent = formatar(t[b.dataset.tam] || 0); });
}
$('#btn-limpeza').addEventListener('click', () => { $('#lp-resultado').textContent = ''; $('#dlg-limpeza').showModal(); medir(); });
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

// ---------- Inicio ----------
(async () => {
  cfg = await api.lerConfig();
  renderAtalhos();
  renderPainel();
  if (cfg.pastaMae) novaAba(); else mostrarBoasVindas();
})();
