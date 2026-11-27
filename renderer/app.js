/* global Terminal, FitAddon */
const api = window.czap;
const $ = (s) => document.querySelector(s);
const NOME_MODELO = { haiku: 'Haiku', sonnet: 'Sonnet', opus: 'Opus' };
const TEMA = {
  background: '#121212', foreground: '#e8e8e8', cursor: '#ffb400', cursorAccent: '#121212',
  selectionBackground: '#ffb40055', black: '#1b1b1b', brightBlack: '#6b6b6b',
  yellow: '#ffb400', brightYellow: '#ffc633',
};

let cfg;
const abas = []; // { id, nome, modelo, term, fit, el, botao, viva }
let ativa = null;
let contador = 0;

// ---------- Abas ----------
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
  const aba = { id: null, nome: `Conversa ${++contador}`, modelo, term, fit, el, viva: false };

  const botao = document.createElement('button');
  botao.className = 'aba';
  botao.innerHTML = '<span class="nome"></span><span class="mod"></span><span class="fechar" title="Fechar (Ctrl+W)">×</span>';
  botao.querySelector('.nome').textContent = aba.nome;
  botao.addEventListener('click', (e) => (e.target.classList.contains('fechar') ? fecharAba(aba) : ativar(aba)));
  aba.botao = botao;
  $('#abas').appendChild(botao);

  abas.push(aba);
  term.open(el);
  term.onData((d) => aba.viva && api.escrever(aba.id, d));
  el.addEventListener('contextmenu', (e) => { e.preventDefault(); copiarOuColar(aba); });
  configurarArrastar(aba);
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
  atualizarAba(aba);
  try {
    await api.abrir({ id: aba.id, modelo: aba.modelo, cols: aba.term.cols, rows: aba.term.rows });
  } catch (err) {
    aba.viva = false;
    aba.term.write(`\r\n\x1b[33m${String(err.message).replace(/^Error invoking remote method '[^']+': (Error: )?/, '')}\x1b[0m\r\n`);
    encerrada(aba);
  }
}

function encerrada(aba) {
  aba.viva = false;
  atualizarAba(aba);
  if (aba.el.querySelector('.encerrado')) return;
  const caixa = document.createElement('div');
  caixa.className = 'encerrado';
  caixa.innerHTML = '<span>Conversa encerrada.</span><button class="primario">Abrir de novo</button>';
  caixa.querySelector('button').addEventListener('click', () => iniciarProcesso(aba));
  aba.el.appendChild(caixa);
}

function atualizarAba(aba) {
  aba.botao.querySelector('.mod').textContent = NOME_MODELO[aba.modelo];
  aba.botao.classList.toggle('encerrada', !aba.viva);
  if (aba === ativa) $('#modelo').value = aba.modelo;
}

function ativar(aba) {
  ativa = aba;
  for (const a of abas) {
    a.el.hidden = a !== aba;
    a.botao.classList.toggle('ativa', a === aba);
  }
  $('#vazio').hidden = true;
  $('#modelo').value = aba.modelo;
  ajustar();
  aba.term.focus();
}

function fecharAba(aba) {
  if (aba.viva && !confirm(`Encerrar a ${aba.nome}?`)) return;
  if (aba.viva) api.fechar(aba.id);
  aba.term.dispose();
  aba.el.remove();
  aba.botao.remove();
  abas.splice(abas.indexOf(aba), 1);
  if (ativa === aba) {
    ativa = abas.at(-1) || null;
    if (ativa) ativar(ativa); else $('#vazio').hidden = false;
  }
}

function ajustar() {
  if (!ativa || ativa.el.hidden) return;
  ativa.fit.fit();
  if (ativa.viva) api.redimensionar(ativa.id, ativa.term.cols, ativa.term.rows);
}
new ResizeObserver(() => ajustar()).observe($('#terminais'));

api.aoReceber((id, d) => abas.find((a) => a.id === id)?.term.write(d));
api.aoSair((id) => { const a = abas.find((x) => x.id === id); if (a) encerrada(a); });

// ---------- Enviar texto para o Claude ----------
function enviar(texto, aba = ativa) {
  if (!aba?.viva) return;
  api.escrever(aba.id, texto.replace(/\s*\n\s*/g, ' '));
  setTimeout(() => api.escrever(aba.id, '\r'), 200);
  aba.term.focus();
}

const citar = (p) => (/\s/.test(p) ? `"${p}"` : p);

async function usarAtalho(atalho) {
  if (!ativa?.viva) return alert('Abra uma conversa primeiro.');
  let texto = atalho.prompt;
  if (texto.includes('{arquivo}')) {
    const arq = await api.escolherArquivo();
    if (!arq) return;
    texto = texto.replaceAll('{arquivo}', citar(arq));
  }
  enviar(texto);
}

function renderAtalhos() {
  const box = $('#atalhos');
  box.replaceChildren();
  if (!cfg.atalhos.length) box.innerHTML = '<p class="sem">Nenhum atalho. Crie em Configurações.</p>';
  for (const a of cfg.atalhos) {
    const b = document.createElement('button');
    b.textContent = a.rotulo;
    b.title = a.prompt;
    b.addEventListener('click', () => usarAtalho(a));
    box.appendChild(b);
  }
  $('#pasta-atual').textContent = cfg.pastaMae ? `📁 ${cfg.pastaMae}` : '';
  $('#pasta-atual').title = cfg.pastaMae;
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

function configurarArrastar(aba) {
  const el = aba.el;
  el.addEventListener('dragover', (e) => { e.preventDefault(); el.classList.add('arrastando'); });
  el.addEventListener('dragleave', () => el.classList.remove('arrastando'));
  el.addEventListener('drop', (e) => {
    e.preventDefault();
    el.classList.remove('arrastando');
    const caminhos = [...e.dataTransfer.files].map((f) => api.caminhoDoArquivo(f)).filter(Boolean);
    if (caminhos.length && aba.viva) { api.escrever(aba.id, caminhos.map(citar).join(' ') + ' '); aba.term.focus(); }
  });
}
// Soltar fora do terminal nao abre o arquivo na janela.
document.addEventListener('dragover', (e) => e.preventDefault());
document.addEventListener('drop', (e) => e.preventDefault());

// ---------- Teclado ----------
window.addEventListener('keydown', (e) => {
  if (document.querySelector('dialog[open]')) return;
  const ctrl = e.ctrlKey || e.metaKey;
  const k = e.key.toLowerCase();
  let feito = true;
  if (ctrl && e.shiftKey && k === 'n') api.novaJanela();
  else if (ctrl && !e.shiftKey && k === 't') novaAba();
  else if (ctrl && !e.shiftKey && k === 'w') { if (ativa) fecharAba(ativa); }
  else if (ctrl && (k === '=' || k === '+')) mudarFonte(1);
  else if (ctrl && k === '-') mudarFonte(-1);
  else if (ctrl && k === 'v') colar(ativa);
  else if (ctrl && k === 'c' && ativa?.term.hasSelection()) { api.escreverClip(ativa.term.getSelection()); ativa.term.clearSelection(); }
  else if (e.shiftKey && e.key === 'Enter' && ativa?.viva) api.escrever(ativa.id, '\\\r'); // quebra de linha no Claude
  else if (ctrl && e.key === 'Tab' && abas.length > 1) ativar(abas[(abas.indexOf(ativa) + (e.shiftKey ? -1 : 1) + abas.length) % abas.length]);
  else feito = false;
  if (feito) { e.preventDefault(); e.stopPropagation(); }
}, true);

// ---------- Barra de baixo e topo ----------
const ACOES = {
  parar: () => ativa?.viva && api.escrever(ativa.id, '\x1b'),
  nova: () => enviar('/clear'),
  resumir: () => enviar('/compact'),
  retomar: () => enviar('/resume'),
  menor: () => mudarFonte(-1),
  maior: () => mudarFonte(1),
};
document.querySelectorAll('footer [data-acao]').forEach((b) => b.addEventListener('click', () => ACOES[b.dataset.acao]()));

function mudarFonte(d) {
  cfg.fonte = Math.min(28, Math.max(10, cfg.fonte + d));
  for (const a of abas) a.term.options.fontSize = cfg.fonte;
  ajustar();
  api.salvarConfig(cfg);
}

$('#modelo').addEventListener('change', (e) => {
  if (!ativa) return;
  ativa.modelo = e.target.value;
  atualizarAba(ativa);
  if (ativa.viva) enviar(`/model ${ativa.modelo}`);
});
$('#nova-aba').addEventListener('click', () => novaAba());
$('#vazio-nova').addEventListener('click', () => novaAba());
$('#abrir-pasta').addEventListener('click', () => api.abrirPasta());

// ---------- Boas-vindas ----------
function mostrarBoasVindas() { $('#dlg-boas-vindas').showModal(); }
$('#dlg-boas-vindas').addEventListener('cancel', (e) => e.preventDefault());
$('#bv-escolher').addEventListener('click', async () => {
  const p = await api.escolherPasta();
  if (!p) return;
  cfg.pastaMae = p;
  await api.salvarConfig(cfg);
  $('#dlg-boas-vindas').close();
  novaAba();
});

// ---------- Configuracoes ----------
let rascunho;
function abrirConfig() {
  rascunho = structuredClone(cfg);
  $('#cfg-pasta').textContent = rascunho.pastaMae || '(nenhuma)';
  $('#cfg-modelo').value = rascunho.modelo;
  $('#cfg-fonte').value = rascunho.fonte;
  $('#cfg-apagar').checked = rascunho.apagarConversasAoFechar;
  renderEditorAtalhos();
  $('#dlg-config').showModal();
}

function renderEditorAtalhos() {
  const box = $('#cfg-atalhos');
  box.replaceChildren();
  rascunho.atalhos.forEach((a, i) => {
    const d = document.createElement('div');
    d.className = 'atalho-ed';
    d.innerHTML = `<div class="linha">
        <input placeholder="Nome do botão" aria-label="Nome do botão">
        <button title="Subir" data-m="-1">↑</button><button title="Descer" data-m="1">↓</button>
        <button class="remover" title="Remover">Remover</button></div>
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

$('#btn-config').addEventListener('click', abrirConfig);
$('#cfg-novo-atalho').addEventListener('click', () => {
  rascunho.atalhos.push({ rotulo: 'Novo atalho', prompt: '' });
  renderEditorAtalhos();
  $('#cfg-atalhos').lastElementChild.querySelector('input').select();
});
$('#cfg-restaurar').addEventListener('click', async () => {
  if (!confirm('Trocar os seus atalhos pelos originais?')) return;
  rascunho.atalhos = await api.atalhosPadrao();
  renderEditorAtalhos();
});
$('#cfg-trocar-pasta').addEventListener('click', async () => {
  const p = await api.escolherPasta();
  if (p) { rascunho.pastaMae = p; $('#cfg-pasta').textContent = p; }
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
  if (trocouPasta && abas.some((a) => a.viva)) alert('A nova pasta vale para as próximas conversas. As abertas continuam na pasta antiga.');
});

api.aoMudarConfig((c) => {
  cfg = c;
  for (const a of abas) a.term.options.fontSize = cfg.fonte;
  ajustar();
  renderAtalhos();
});

// ---------- Limpeza ----------
const formatar = (b) => (b < 1024 ? `${b} B` : b < 1048576 ? `${(b / 1024).toFixed(0)} KB` : `${(b / 1048576).toFixed(1)} MB`);
$('#btn-limpeza').addEventListener('click', async () => {
  document.querySelectorAll('[data-tam]').forEach((b) => { b.textContent = '…'; });
  $('#dlg-limpeza').showModal();
  const t = await api.medirLimpeza();
  document.querySelectorAll('[data-tam]').forEach((b) => { b.textContent = formatar(t[b.dataset.tam] || 0); });
});
$('#lp-cancelar').addEventListener('click', () => $('#dlg-limpeza').close());
$('#lp-limpar').addEventListener('click', async () => {
  const quais = [...document.querySelectorAll('#dlg-limpeza input:checked')].map((i) => i.value);
  if (!quais.length) return;
  $('#lp-limpar').disabled = true;
  const liberado = await api.limpar(quais);
  $('#lp-limpar').disabled = false;
  $('#dlg-limpeza').close();
  alert(`Limpeza concluída. ${formatar(liberado)} liberados.`);
  if (ativa) iniciarProcesso(ativa); else novaAba();
});

// ---------- Inicio ----------
(async () => {
  cfg = await api.lerConfig();
  renderAtalhos();
  if (cfg.pastaMae) novaAba(); else { $('#vazio').hidden = false; mostrarBoasVindas(); }
})();
