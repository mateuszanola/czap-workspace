const $ = (s) => document.querySelector(s);
const ESTADO = { iniciando: 'Abrindo…', trabalhando: 'Trabalhando…', precisa: 'Precisa de você', pronto: 'Pronto', encerrada: 'Encerrada' };
let token = '', abas = [], aberta = null, uso = null, conectado = false;

try {
  const m = /[?#&]t=([\w-]+)/.exec(location.search + location.hash);
  if (m) localStorage.setItem('czap-token', m[1]);
  token = (m && m[1]) || localStorage.getItem('czap-token') || '';
} catch { const m = /[?#&]t=([\w-]+)/.exec(location.search + location.hash); token = m ? m[1] : ''; }
// Sem armazenamento compartilhado no iPhone (o atalho da Tela de Inicio nao enxerga o do Safari): o codigo
// fica no endereco da pagina e no manifesto, e o atalho ja abre conectado.
if (token) {
  try { history.replaceState(null, '', '/?t=' + token); } catch { /* ok */ }
  const mf = document.querySelector('link[rel=manifest]'); if (mf) mf.href = '/manifest.json?t=' + encodeURIComponent(token);
}

const aviso = (t) => { $('#aviso').textContent = t || ''; $('#aviso').hidden = !t; $('#reconectar-caixa').hidden = !t; };
const api = (caminho, corpo) => fetch(caminho, { method: corpo ? 'POST' : 'GET', headers: { 'x-token': token, 'content-type': 'application/json' }, body: corpo && JSON.stringify(corpo) })
  .then((r) => { if (!r.ok) throw new Error(r.status === 401 ? 'Sem acesso. Escaneie o QR do workspace de novo.' : 'Erro ' + r.status); return r.json(); });

// ---- uso da conta (plano, sessao e semana) ----
function janela(el, j, comDia) {
  const vivo = j && j.resets_at * 1000 > Date.now();
  const pct = vivo ? Math.min(100, Math.round(j.used_percentage)) : null;
  el.querySelector('b').textContent = pct == null ? '—' : `${pct}%`;
  el.querySelector('i').style.setProperty('--p', (pct || 0) / 100);
  el.toggleAttribute('data-alto', pct >= 90);
  const q = new Date((j?.resets_at || 0) * 1000);
  el.querySelector('small').textContent = vivo
    ? `reinicia ${comDia ? q.toLocaleDateString('pt-BR', { weekday: 'short' }) + ' ' : ''}${q.toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' })}`
    : uso ? 'nenhuma janela ativa' : 'aparece após a 1ª mensagem';
}
function desenharUso() {
  $('#uso').hidden = !uso;
  if (!uso) return;
  const v = (j) => (j && j.resets_at * 1000 > Date.now() ? Math.round(j.used_percentage) : null);
  const pct = (x) => (x == null ? '—' : `${x}%`);
  // resumo de uma linha (visivel mesmo fechado): plano, sessao e semana
  $('#uso-resumo').textContent = `${uso.plano ? `${uso.plano} · ` : ''}Sessão ${pct(v(uso.sessao))} · Semana ${pct(v(uso.semana))}`;
  $('#uso').toggleAttribute('data-alto', Math.max(v(uso.sessao) ?? 0, v(uso.semana) ?? 0) >= 90);
  $('#plano').textContent = uso.plano ? `Plano ${uso.plano}` : '';
  janela($('#m-sessao'), uso.sessao, false);
  janela($('#m-semana'), uso.semana, true);
}

// lembra se o uso ficou aberto (comeca fechado, para sobrar espaco)
try { $('#uso').open = localStorage.getItem('czap-uso-aberto') === '1'; } catch { /* sem armazenamento */ }
$('#uso').addEventListener('toggle', () => { try { localStorage.setItem('czap-uso-aberto', $('#uso').open ? '1' : '0'); } catch { /* ok */ } });

// ---- lista e conversa ----
// O workspace manda o chat como linhas ("Você: ", "Claude: ", "· passo", "— aviso"); aqui viram balões.
function baloes(linhas) {
  const it = [];
  for (const l of linhas) {
    if (l.startsWith('Você: ')) it.push(['b-eu', l.slice(6)]);
    else if (l.startsWith('Claude: ')) it.push(['b-ia', l.slice(8)]);
    else if (l.startsWith('· ')) it.push(['b-passo', l.slice(2)]);
    else if (l.startsWith('— ')) it.push(['b-nota', l.slice(2)]);
    else if (it.length && (it.at(-1)[0] === 'b-eu' || it.at(-1)[0] === 'b-ia')) it.at(-1)[1] += `\n${l}`;
    else it.push(['b-ia', l]);
  }
  return it.map(([cls, txt]) => Object.assign(document.createElement('div'), { className: cls, textContent: txt }));
}

function desenhar() {
  const a = abas.find((x) => x.id === aberta);
  if (aberta && !a) aberta = null;
  $('#lista').hidden = !!aberta; $('#conversa').hidden = !aberta; $('#voltar').hidden = !aberta;
  $('#nova').hidden = !!aberta; $('#cfg').hidden = !!aberta; $('#sino').hidden = !aberta;
  $('#marca-logo').hidden = $('#marca').hidden = !!aberta; $('#titulo').hidden = !aberta;
  $('#titulo').textContent = a ? a.nome : '';
  if (!a) {
    $('#lista').replaceChildren(...(abas.length ? abas : [null]).map((x) => {
      const li = document.createElement('li');
      if (!x) { li.className = 'vazio'; li.textContent = conectado ? 'Nenhuma conversa aberta no workspace.' : ''; return li; }
      li.innerHTML = '<button><span class="led"></span><span class="nome"></span><small></small></button>';
      li.querySelector('.led').dataset.e = x.estado;
      li.querySelector('.nome').textContent = x.nome;
      li.querySelector('small').textContent = ESTADO[x.estado] || x.estado;
      li.firstChild.onclick = () => { aberta = x.id; desenhar(); };
      return li;
    }));
    return;
  }
  const liga = a.avisar !== false;
  $('#sino').setAttribute('aria-pressed', String(liga));
  $('#sino use').setAttribute('href', liga ? '#i-sino' : '#i-sino-off');
  $('#sino').setAttribute('aria-label', liga ? 'Avisos desta conversa: ligados' : 'Avisos desta conversa: desligados');
  const tela = $('#tela'), fundo = tela.scrollTop + tela.clientHeight >= tela.scrollHeight - 30;
  tela.classList.toggle('chat', !!a.chat);
  if (a.chat) tela.replaceChildren(...baloes(a.tela || [])); else tela.textContent = (a.tela || []).join('\n').trimEnd();
  if (fundo) tela.scrollTop = tela.scrollHeight;
  $('#faixa').hidden = a.estado !== 'precisa';
  $('#parar').hidden = !(a.estado === 'trabalhando' || a.estado === 'precisa'); // so aparece quando ha o que parar
  const e = a.escolha; // pergunta do Claude com opcoes
  $('#pergunta').textContent = e ? (e.opcoes.length ? e.pergunta : `${e.pergunta} (responda no computador)`) : (a.pergunta || '');
  $('#simnao').hidden = !!e; $('#opcoes').hidden = !e?.opcoes.length;
  if (e?.opcoes.length) $('#opcoes').replaceChildren(...e.opcoes.map((o) => { const b = Object.assign(document.createElement('button'), { textContent: o }); b.onclick = () => cmd({ tipo: 'escolher', id: aberta, resposta: o }); return b; }));
  $('#msg').disabled = $('#enviar').disabled = a.estado === 'precisa' || a.estado === 'encerrada';
}

let canal = null;
function ouvir() {
  canal?.close();
  const es = canal = new EventSource('/api/eventos?t=' + encodeURIComponent(token));
  es.onmessage = (e) => { aviso(''); conectado = true; const d = JSON.parse(e.data); if (d.aviso) return; abas = d.abas; uso = d.uso; $('#cfg-conexao').textContent = 'Conectado ao workspace'; desenharUso(); desenhar(); };
  es.onerror = async () => {
    conectado = false; $('#cfg-conexao').textContent = 'Sem conexão';
    // 401 = codigo trocado ou errado: o navegador nao reconecta sozinho nesse caso
    const r = await fetch('/api/estado', { headers: { 'x-token': token } }).catch(() => null);
    aviso(r && r.status === 401 ? 'Sem acesso. Escaneie o QR do workspace de novo.' : 'Sem conexão com o workspace. Tentando de novo…');
    if (es.readyState === 2 && r?.status !== 401) setTimeout(() => { if (canal === es) ouvir(); }, 2500); // o navegador desistiu: refaz a conexao
  };
}
// Ao voltar para o app (depois do microfone, de outro app ou de uma queda de rede), garante que a conexao esta de pe
const religar = () => { if (token && (!canal || canal.readyState === 2 || !conectado)) ouvir(); };
document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible') religar(); });
addEventListener('online', religar);

const cmd = (c) => api('/api/comando', c).catch((e) => aviso(e.message));
$('#voltar').onclick = () => { aberta = null; desenhar(); };
$('#nova').onclick = () => cmd({ tipo: 'nova' });
$('#parar').onclick = () => cmd({ tipo: 'parar', id: aberta });
$('#sino').onclick = () => { const a = abas.find((x) => x.id === aberta); if (a) cmd({ tipo: 'avisar', id: aberta, ligado: a.avisar === false }); };
// A resposta vai junto com a pergunta que voce viu: se outra pergunta aparecer no meio do caminho, o "Sim" nao vale para ela.
const perguntaVista = () => (abas.find((x) => x.id === aberta) || {}).pergunta || '';
$('#sim').onclick = () => cmd({ tipo: 'decidir', id: aberta, sim: true, pergunta: perguntaVista() });
$('#nao').onclick = () => cmd({ tipo: 'decidir', id: aberta, sim: false, pergunta: perguntaVista() });
$('#form').onsubmit = (e) => {
  e.preventDefault();
  const t = $('#msg').value.trim();
  if (!t) return;
  cmd({ tipo: 'enviar', id: aberta, texto: t });
  $('#msg').value = '';
};

// ---- voz: no iPhone/Chrome usa o reconhecimento do navegador; no app Android, a tela de voz do Android ----
const Voz = window.SpeechRecognition || window.webkitSpeechRecognition;
const ERROS_VOZ = {
  'not-allowed': 'O microfone está bloqueado para este app. Libere em Ajustes (iPhone: Safari, Microfone; e Geral, Teclado, Ditado). Enquanto isso, use o microfone do teclado.',
  'service-not-allowed': 'O ditado está desligado. No iPhone: Ajustes, Geral, Teclado, ligue Ditado. Enquanto isso, use o microfone do teclado.',
  'no-speech': 'Não ouvi nada. Toque no microfone e fale de novo.',
  'audio-capture': 'Não encontrei o microfone.',
  network: 'Sem internet para reconhecer a voz.',
};
const vozEstado = (ouvindo, texto) => { $('#mic').classList.toggle('ouvindo', ouvindo); $('#voz').hidden = !texto; $('#voz').textContent = texto || ''; };
const vozTexto = (t) => { const m = $('#msg'); m.value = (m.value + ' ' + t).trim(); m.focus(); };
window.czapVoz = (texto, erro) => { // chamado pelo app Android
  vozEstado(false);
  if (texto) vozTexto(texto); else aviso(erro === 'sem-servico' ? 'Este celular não tem o ditado por voz instalado. Use o microfone do teclado.' : '');
};
let reconhecedor = null;
function falar() {
  if (nativo) { vozEstado(true, 'Ouvindo… fale o seu pedido.'); try { window.CZAP.falar(); } catch { vozEstado(false); aviso('Atualize o app para usar o microfone.'); } return; }
  if (reconhecedor) { reconhecedor.stop(); return; } // segundo toque: para
  const r = reconhecedor = new Voz(); r.lang = 'pt-BR'; r.interimResults = true; r.continuous = false;
  const base = $('#msg').value;
  let comecou = false;
  const aviso4s = setTimeout(() => { if (!comecou) vozEstado(true, 'Se nada acontecer, use o microfone do teclado.'); }, 4000);
  vozEstado(true, 'Abrindo o microfone…');
  r.onstart = () => { comecou = true; vozEstado(true, 'Ouvindo… fale agora. Toque no microfone para parar.'); aviso(''); };
  r.onresult = (e) => { $('#msg').value = (base + ' ' + [...e.results].map((x) => x[0].transcript).join(' ')).trim(); };
  r.onerror = (e) => { if (e.error !== 'aborted') aviso(ERROS_VOZ[e.error] || `Não consegui ouvir (${e.error}). Use o microfone do teclado.`); };
  r.onend = () => { clearTimeout(aviso4s); reconhecedor = null; vozEstado(false); };
  try { r.start(); } catch { clearTimeout(aviso4s); reconhecedor = null; vozEstado(false); aviso('Não consegui abrir o microfone. Use o microfone do teclado.'); }
}
$('#mic').onclick = falar;
if (!Voz && !window.CZAP) $('#mic').hidden = true; // navegador sem reconhecimento de voz

// ---- avisos push ----
const b64 = (s) => Uint8Array.from(atob((s + '='.repeat((4 - s.length % 4) % 4)).replace(/-/g, '+').replace(/_/g, '/')), (c) => c.charCodeAt(0));
const nativo = !!window.CZAP; // dentro do app Android: avisos, voz e desconectar sao do proprio app
const temPush = 'serviceWorker' in navigator && 'PushManager' in window && 'Notification' in window;
async function assinatura() { return temPush ? (await navigator.serviceWorker.ready).pushManager.getSubscription() : null; }
async function ligarAvisos() {
  if (await Notification.requestPermission() !== 'granted') throw new Error('Avisos bloqueados. Libere nas configurações do site.');
  const reg = await navigator.serviceWorker.ready;
  const sub = await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: b64((await api('/api/chave')).publica) });
  await api('/api/push', sub.toJSON());
  try { localStorage.setItem('czap-avisos', '1'); } catch { /* ok */ }
}
// Os avisos ligados neste celular precisam estar tambem registrados no computador. O computador esquece os celulares quando o codigo
// e renovado; por isso, a cada abertura o app registra de novo (e refaz a assinatura se o sistema a perdeu).
async function ressincronizarAvisos() {
  if (nativo || !temPush || Notification.permission !== 'granted') return;
  let ligado = false; try { ligado = localStorage.getItem('czap-avisos') === '1'; } catch { /* ok */ }
  let sub = await assinatura();
  if (!sub && ligado) sub = await (await navigator.serviceWorker.ready).pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: b64((await api('/api/chave')).publica) });
  if (sub) await api('/api/push', sub.toJSON());
}
async function desligarAvisos() {
  try { localStorage.setItem('czap-avisos', '0'); } catch { /* ok */ }
  const sub = await assinatura();
  if (!sub) return;
  await api('/api/push/remover', { endpoint: sub.endpoint }).catch(() => {});
  await sub.unsubscribe();
}

// ---- como usar (curto, com busca) ----
const AJUDA = [
  ['Ver e abrir conversas', ['A tela inicial lista as conversas abertas no computador. Toque em uma para ver o que o Claude está fazendo.', 'O ponto verde é “pronto”, verde piscando é “trabalhando” e âmbar é “precisa de você”.']],
  ['Mandar um pedido', ['Abra a conversa, escreva e toque em Enviar. Ou toque no microfone e fale: o botão fica vermelho enquanto ouve. Se o microfone não funcionar, use o microfone do próprio teclado (ditado).', '+ Nova abre uma conversa nova no computador.']],
  ['Responder permissões', ['Quando o Claude quer criar ou alterar algo, aparece um quadro âmbar. Leia e toque em Sim, pode fazer ou Não.']],
  ['Avisos no celular', ['O sino, dentro da conversa, liga ou desliga os avisos só dela. Em Configurações você liga ou desliga todos os avisos deste celular.']],
  ['Uso da conta', ['A linha “Uso” mostra o plano e quanto da sessão (5 horas) e da semana já foi usado. Toque nela para ver as barras e a hora em que reiniciam.']],
  ['Parar o Claude', ['O botão Parar aparece enquanto ele está trabalhando e interrompe o que ele faz.']],
  ['Se não conectar', ['O computador precisa estar ligado, com o workspace aberto e o Tailscale ativo nos dois aparelhos.', 'Se aparecer “Sem acesso”, escaneie o QR de Conexões, Celular, no workspace de novo.']],
];
const sem = (t) => t.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
function desenharAjuda(q = '') {
  const termos = sem(q).split(/\s+/).filter(Boolean);
  const box = $('#ajuda-corpo');
  box.replaceChildren();
  const achados = AJUDA.filter(([t, ps]) => termos.every((x) => sem(`${t} ${ps.join(' ')}`).includes(x)));
  if (!achados.length) { box.append(Object.assign(document.createElement('p'), { className: 'vazio', textContent: `Nada encontrado para “${q}”.` })); return; }
  for (const [t, ps] of achados) {
    const d = document.createElement('details'), s = document.createElement('summary');
    d.className = 'topico'; d.open = termos.length > 0 || achados.length === 1;
    s.textContent = t; d.append(s);
    for (const p of ps) d.append(Object.assign(document.createElement('p'), { textContent: p }));
    box.append(d);
  }
}
$('#btn-ajuda').onclick = () => { $('#ajuda-q').value = ''; desenharAjuda(); $('#dlg-ajuda').showModal(); };
$('#ajuda-q').oninput = (e) => desenharAjuda(e.target.value);
$('#ajuda-fechar').onclick = () => $('#dlg-ajuda').close();
$('#dlg-ajuda').addEventListener('click', (e) => { if (e.target === $('#dlg-ajuda')) $('#dlg-ajuda').close(); });

// ---- configuracoes ----
const FONTES = [10, 11, 12, 13, 14, 16, 18];
let fonte = 12;
try { fonte = Number(localStorage.getItem('czap-fonte')) || 12; } catch { /* sem armazenamento */ }
const aplicarFonte = () => { document.documentElement.style.setProperty('--fonte', fonte + 'px'); try { localStorage.setItem('czap-fonte', String(fonte)); } catch { /* ok */ } };
const passo = (d) => { const i = Math.min(FONTES.length - 1, Math.max(0, FONTES.indexOf(fonte) + d)); fonte = FONTES[i < 0 ? 2 : i]; aplicarFonte(); };
aplicarFonte();
$('#letra-menor').onclick = () => passo(-1);
$('#letra-maior').onclick = () => passo(1);
$('#cfg').onclick = async () => {
  $('#cfg-avisos').disabled = !temPush && !nativo;
  $('#cfg-avisos-dica').hidden = temPush || nativo;
  $('#cfg-avisos').checked = nativo ? window.CZAP.avisos() : !!(await assinatura()) && Notification.permission === 'granted';
  $('#dlg-cfg').showModal();
};
$('#cfg-fechar').onclick = () => $('#dlg-cfg').close();
$('#dlg-cfg').addEventListener('click', (e) => { if (e.target === $('#dlg-cfg')) $('#dlg-cfg').close(); });
$('#cfg-avisos').onchange = async (e) => {
  if (nativo) { window.CZAP.definirAvisos(e.target.checked); return; }
  try { if (e.target.checked) await ligarAvisos(); else await desligarAvisos(); aviso(''); }
  catch (err) { e.target.checked = !e.target.checked; aviso(err.message); $('#dlg-cfg').close(); }
};
$('#cfg-sair').onclick = async () => {
  if (nativo) { window.CZAP.sair(); return; }
  await desligarAvisos().catch(() => {});
  try { localStorage.removeItem('czap-token'); } catch { /* ok */ }
  location.reload();
};

// ---- reconectar sem sair do app: le o QR do workspace pela camera (o QR aberto pela camera do celular cairia no Safari, que nao compartilha o codigo com o app instalado) ----
let fluxo = null;
function pararCamera() { fluxo?.getTracks().forEach((t) => t.stop()); fluxo = null; $('#leitor').hidden = true; }
function usarCodigo(texto) {
  const m = /[?#&]t=([\w-]{16,128})/.exec(texto) || /"t"\s*:\s*"([\w-]{16,128})"/.exec(texto);
  if (!m) return false;
  pararCamera();
  try { localStorage.setItem('czap-token', m[1]); } catch { /* ok */ }
  let u; try { u = new URL(texto.trim()); } catch { u = null; }
  const outro = u && u.protocol === 'https:' && u.origin !== location.origin; // o computador mudou de nome: vai para o endereco novo
  location.replace((outro ? u.origin : '') + '/?t=' + m[1]);
  return true;
}
async function escanear() {
  const av = $('#conectar-aviso');
  try {
    if (!navigator.mediaDevices?.getUserMedia) throw new Error('sem camera');
    if (!window.jsQR) await new Promise((ok, falha) => { const s = document.createElement('script'); s.src = '/jsqr.js'; s.onload = ok; s.onerror = falha; document.head.append(s); });
    fluxo = await navigator.mediaDevices.getUserMedia({ video: { facingMode: 'environment' }, audio: false });
  } catch { av.textContent = 'Não consegui abrir a câmera. Permita a câmera para este app ou cole o link abaixo.'; return; }
  const v = $('#leitor-video'); v.srcObject = fluxo; await v.play().catch(() => {});
  $('#leitor').hidden = false; av.textContent = 'Aponte para o código na tela do computador.';
  const tela = document.createElement('canvas'), ctx = tela.getContext('2d', { willReadFrequently: true });
  const olhar = () => {
    if (!fluxo) return;
    if (v.videoWidth) {
      tela.width = v.videoWidth; tela.height = v.videoHeight; ctx.drawImage(v, 0, 0);
      const r = window.jsQR(ctx.getImageData(0, 0, tela.width, tela.height).data, tela.width, tela.height);
      if (r?.data) { if (usarCodigo(r.data)) return; av.textContent = 'Esse QR não é do workspace. Tente o de Conexões, Celular.'; }
    }
    setTimeout(olhar, 150);
  };
  olhar();
}
const abrirConectar = () => { if (nativo) { window.CZAP.sair(); return; } $('#dlg-cfg').close(); $('#conectar-aviso').textContent = ''; $('#dlg-conectar').showModal(); };
$('#reconectar').onclick = abrirConectar;
$('#cfg-reconectar').onclick = abrirConectar;
$('#conectar-escanear').onclick = escanear;
$('#conectar-colar').onclick = () => { if (!usarCodigo($('#conectar-link').value)) $('#conectar-aviso').textContent = 'Esse link não parece o do workspace. Copie o link inteiro (termina com ?t=…).'; };
$('#conectar-fechar').onclick = () => $('#dlg-conectar').close();
$('#dlg-conectar').addEventListener('close', pararCamera);

// ---- entrada animada: a logo monta peca a peca e voa para o topo; toque pula ----
let liberarInicio;
const inicioLiberado = new Promise((r) => { liberarInicio = r; }); // a conexao com o workspace so abre depois do desenho da logo
(async function entrada() {
  const el = $('#entrada'), caixa = $('#entrada-logo');
  const fim = () => { document.body.classList.remove('entrando'); el.remove(); liberarInicio(); };
  setTimeout(fim, 5000); // nunca deixa a tela de abertura cobrindo os botoes
  const reduz = matchMedia('(prefers-reduced-motion: reduce)').matches;
  try {
    const doc = new DOMParser().parseFromString(await (await fetch('/logo.svg', { signal: AbortSignal.timeout(2500) })).text(), 'image/svg+xml');
    const vb = doc.documentElement.getAttribute('viewBox'), pecas = ['c', 'z1', 'z2', 'a', 'p'];
    // cada peca vira um svg proprio (uma camada so dela): so transform e opacity animam, sem repintar o desenho
    doc.querySelectorAll('path').forEach((p, i) => {
      const s = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
      s.setAttribute('viewBox', vb); s.setAttribute('class', `lg lg-${pecas[i]}`); s.setAttribute('aria-hidden', 'true');
      s.appendChild(document.importNode(p, true));
      caixa.appendChild(s);
    });
  } catch { return fim(); } // sem a logo: nada de tela travada
  document.body.classList.add('entrando');
  let pousou = false;
  const pousar = (rapido) => {
    if (pousou) return;
    pousou = true;
    el.classList.add('voando');
    liberarInicio();
    const alvo = $('#marca-logo').getBoundingClientRect(), a = caixa.getBoundingClientRect();
    if (reduz || !alvo.width) return setTimeout(fim, 300);
    caixa.style.transformOrigin = '0 0';
    setTimeout(fim, (rapido ? 350 : 850) + 600); // rede de seguranca: aba em segundo plano pausa a animacao
    caixa.animate([{ transform: 'none' }, { transform: `translate(${alvo.left - a.left}px, ${alvo.top - a.top}px) scale(${alvo.width / a.width})` }],
      { duration: rapido ? 350 : 850, easing: 'cubic-bezier(.65, 0, .25, 1)', fill: 'forwards' }).onfinish = fim;
  };
  setTimeout(() => pousar(), reduz ? 600 : 2100);
  el.addEventListener('click', () => pousar(true));
})();

(async () => {
  await inicioLiberado; // service worker e conexao so depois da animacao: nada pesado enquanto ela roda
  if ('serviceWorker' in navigator && !nativo) navigator.serviceWorker.register('/sw.js').catch(() => {});
  if (!token) return aviso('Escaneie o QR de Conexões, Celular, no workspace.');
  ouvir();
  ressincronizarAvisos().catch(() => {});
})();
