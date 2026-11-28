// Tela do modo chat: mensagens, passos ("processos") e markdown simples e seguro (so cria elementos com textContent).
// As funcoes puras (markdown, rotulos) tambem rodam no Node: conversa.test.js. O resto precisa do DOM.
(function (raiz) {
  const base = (p) => String(p || '').split(/[\\/]/).filter(Boolean).pop() || '';
  const curto = (t, n = 60) => (String(t).length > n ? `${String(t).slice(0, n)}…` : String(t));

  // ---------- rotulos em portugues ----------
  const MCP = {
    email_listar: 'Lendo e-mails', email_ler: 'Lendo um e-mail', email_baixar_anexo: 'Baixando um anexo de e-mail', email_enviar: 'Enviando e-mail',
    whatsapp_listar_chats: 'Lendo conversas do WhatsApp', whatsapp_listar_mensagens: 'Lendo mensagens do WhatsApp', whatsapp_baixar_midia: 'Baixando um arquivo do WhatsApp',
    whatsapp_enviar: 'Enviando WhatsApp', whatsapp_enviar_arquivo: 'Enviando arquivo por WhatsApp',
  };
  function rotuloFerramenta(nome, e = {}) {
    const n = String(nome || '');
    const mcp = /^mcp__[^_]+(?:-[^_]+)*__(.+)$/.exec(n);
    if (mcp) return MCP[mcp[1]] || `Usando ${mcp[1].replace(/_/g, ' ')}`;
    switch (n) {
      case 'Read': return `Lendo ${base(e.file_path)}`;
      case 'Write': return `Criando ${base(e.file_path)}`;
      case 'Edit': case 'MultiEdit': case 'NotebookEdit': return `Editando ${base(e.file_path || e.notebook_path)}`;
      case 'Bash': return 'Executando um comando';
      case 'Glob': case 'Grep': case 'LS': return `Procurando ${curto(e.pattern || e.path || 'arquivos', 40)}`;
      case 'WebSearch': return `Pesquisando: ${curto(e.query || '', 50)}`;
      case 'WebFetch': { try { return `Abrindo ${new URL(e.url).hostname}`; } catch { return 'Abrindo uma página'; } }
      case 'Task': case 'Agent': return 'Delegando uma tarefa';
      case 'TodoWrite': return 'Atualizando a lista de tarefas';
      case 'AskUserQuestion': return 'Fazendo uma pergunta';
      case 'Skill': return `Usando a skill ${e.skill || e.name || ''}`.trim();
      default: return `Usando ${n}`;
    }
  }
  // Pergunta mostrada na faixa de permissao: sempre com TUDO que esta sendo autorizado (caminho inteiro, comando inteiro, destinatario e texto).
  function perguntaPermissao(nome, e = {}) {
    const n = String(nome || '');
    const arq = e.file_path || e.notebook_path || e.path || '';
    if (n === 'Write') return `Posso criar o arquivo ${arq}?`;
    if (['Edit', 'MultiEdit', 'NotebookEdit'].includes(n)) return `Posso alterar o arquivo ${arq}?`;
    if (n === 'Read') return `Posso ler o arquivo ${arq}?`;
    if (n === 'Bash') return `Posso executar este comando? ${String(e.command || '')}`;
    if (n === 'WebFetch') return `Posso abrir ${e.url || 'uma página'}?`;
    if (n === 'WebSearch') return `Posso pesquisar na internet: ${e.query || ''}?`;
    if (/whatsapp_enviar_arquivo$/.test(n)) return `Posso enviar o arquivo ${e.arquivo || ''} por WhatsApp para ${e.cliente || ''}?${e.legenda ? ` Legenda: “${e.legenda}”` : ''}`;
    if (/whatsapp_enviar$/.test(n)) return `Posso enviar este WhatsApp para ${e.cliente || ''}? “${e.texto || ''}”`;
    if (/email_enviar$/.test(n)) return `Posso enviar este e-mail para ${[].concat(e.para || []).join(', ')}? Assunto: ${e.assunto || ''}. “${e.texto || ''}”${e.anexos?.length ? ` Anexos: ${e.anexos.join(', ')}` : ''}`;
    if (n === 'ExitPlanMode') return `O Claude terminou o plano. Posso começar a executar?${e.plan ? ` Plano: ${String(e.plan).slice(0, 1500)}` : ''}`;
    if (n === 'AskUserQuestion') return 'O Claude fez uma pergunta: escolha uma opção na conversa.';
    const det = detalheFerramenta(n, e);
    return `Posso usar “${rotuloFerramenta(n, e)}”?${det ? ` ${det}` : ''}`;
  }
  // Detalhe curto do passo (aparece ao expandir).
  function detalheFerramenta(nome, e = {}) {
    if (nome === 'Bash') return String(e.command || '');
    if (e.file_path) return String(e.file_path);
    if (e.query) return String(e.query);
    if (e.url) return String(e.url);
    if (e.pattern) return String(e.pattern);
    return '';
  }

  // ---------- markdown ----------
  const INLINE = /(`[^`\n]+`|\*\*[^*\n]+\*\*|\*[^*\s][^*\n]*\*|\[[^\]\n]+\]\(https?:\/\/[^)\s]+\))/g;
  function analisarInline(texto) {
    const out = [];
    let i = 0;
    for (const m of String(texto).matchAll(INLINE)) {
      if (m.index > i) out.push({ t: 'txt', v: texto.slice(i, m.index) });
      const s = m[0];
      if (s.startsWith('`')) out.push({ t: 'cod', v: s.slice(1, -1) });
      else if (s.startsWith('**')) out.push({ t: 'neg', v: s.slice(2, -2) });
      else if (s.startsWith('[')) { const k = /^\[([^\]]+)\]\((.+)\)$/.exec(s); out.push({ t: 'link', v: k[1], url: k[2] }); }
      else out.push({ t: 'it', v: s.slice(1, -1) });
      i = m.index + s.length;
    }
    if (i < texto.length) out.push({ t: 'txt', v: texto.slice(i) });
    return out;
  }
  const celulas = (l) => l.trim().replace(/^\||\|$/g, '').split('|').map((c) => c.trim());
  function analisarMarkdown(texto) {
    const linhas = String(texto).replace(/\r/g, '').split('\n');
    const blocos = [];
    for (let i = 0; i < linhas.length;) {
      const l = linhas[i];
      if (!l.trim()) { i++; continue; }
      if (/^```/.test(l.trim())) { // codigo
        const cod = []; i++;
        while (i < linhas.length && !/^```/.test(linhas[i].trim())) cod.push(linhas[i++]);
        i++;
        blocos.push({ t: 'codigo', v: cod.join('\n') });
      } else if (/^#{1,4}\s/.test(l)) { blocos.push({ t: 'titulo', nivel: /^#+/.exec(l)[0].length, v: l.replace(/^#+\s+/, '') }); i++; }
      else if (/^\s*([-*_])\1{2,}\s*$/.test(l)) { blocos.push({ t: 'hr' }); i++; }
      else if (/^\s*\|/.test(l) && /^\s*\|?\s*:?-{2,}/.test(linhas[i + 1] || '')) { // tabela
        const cab = celulas(l), rows = []; i += 2;
        while (i < linhas.length && /^\s*\|/.test(linhas[i])) rows.push(celulas(linhas[i++]));
        blocos.push({ t: 'tabela', cab, linhas: rows });
      } else if (/^\s*([-*]|\d+[.)])\s+/.test(l)) { // lista
        const ord = /^\s*\d/.test(l), itens = [];
        while (i < linhas.length && /^\s*([-*]|\d+[.)])\s+/.test(linhas[i])) itens.push(linhas[i++].replace(/^\s*([-*]|\d+[.)])\s+/, ''));
        blocos.push({ t: 'lista', ord, itens });
      } else if (/^>\s?/.test(l)) {
        const q = [];
        while (i < linhas.length && /^>\s?/.test(linhas[i])) q.push(linhas[i++].replace(/^>\s?/, ''));
        blocos.push({ t: 'citacao', v: q.join('\n') });
      } else { // paragrafo
        const p = [];
        while (i < linhas.length && linhas[i].trim() && !/^(```|#{1,4}\s|\s*([-*]|\d+[.)])\s+|>\s?|\s*\|)/.test(linhas[i])) p.push(linhas[i++]);
        if (!p.length) p.push(linhas[i++]);
        blocos.push({ t: 'par', v: p.join('\n') });
      }
    }
    return blocos;
  }
  // texto puro (para o celular e para copiar)
  const textoPuro = (md) => String(md).replace(/\*\*([^*]+)\*\*/g, '$1').replace(/`([^`]+)`/g, '$1').replace(/^#{1,4}\s+/gm, '');

  const api = { rotuloFerramenta, perguntaPermissao, detalheFerramenta, analisarInline, analisarMarkdown, textoPuro };
  if (typeof module !== 'undefined') { module.exports = api; return; }

  // ---------- DOM (so no navegador) ----------
  const el = (tag, cls, txt) => { const e = document.createElement(tag); if (cls) e.className = cls; if (txt != null) e.textContent = txt; return e; };
  function inline(pai, texto) {
    for (const s of analisarInline(texto)) {
      if (s.t === 'txt') pai.append(s.v);
      else if (s.t === 'cod') pai.append(el('code', '', s.v));
      else if (s.t === 'neg') pai.append(el('strong', '', s.v));
      else if (s.t === 'it') pai.append(el('em', '', s.v));
      else { const a = el('a', '', s.v); a.href = s.url; a.target = '_blank'; a.rel = 'noopener noreferrer'; a.title = s.url; /* o destino real aparece ao passar o mouse */ pai.append(a); }
    }
  }
  function renderizar(destino, texto) {
    const nos = analisarMarkdown(texto).map((b) => {
      if (b.t === 'codigo') return el('pre', 'md-codigo', b.v);
      if (b.t === 'titulo') { const h = el('div', `md-titulo n${b.nivel}`); inline(h, b.v); return h; }
      if (b.t === 'hr') return el('hr');
      if (b.t === 'citacao') { const q = el('blockquote'); inline(q, b.v); return q; }
      if (b.t === 'lista') { const l = el(b.ord ? 'ol' : 'ul'); for (const i of b.itens) { const li = el('li'); inline(li, i); l.append(li); } return l; }
      if (b.t === 'tabela') {
        const caixa = el('div', 'md-tabela'), t = el('table'), cab = el('thead'), tr = el('tr');
        for (const c of b.cab) { const th = el('th'); inline(th, c); tr.append(th); }
        cab.append(tr); t.append(cab);
        const corpo = el('tbody');
        for (const r of b.linhas) { const row = el('tr'); for (const c of r) { const td = el('td'); inline(td, c); row.append(td); } corpo.append(row); }
        t.append(corpo); caixa.append(t); return caixa;
      }
      const p = el('p'); inline(p, b.v); return p;
    });
    destino.replaceChildren(...nos);
  }

  function criarConversa(pai, opcoes = {}) {
    const raizEl = el('div', 'chat'), lista = el('div', 'chat-lista');
    lista.setAttribute('role', 'log'); lista.setAttribute('aria-label', 'Conversa'); // leitores de tela anunciam a conversa
    raizEl.append(lista);
    pai.append(raizEl);
    const msgs = new Map(), passos = new Map();
    let digitando = null, rolar = 0;
    const linhasTxt = [];
    const aparar = () => { if (linhasTxt.length > 300) linhasTxt.splice(0, linhasTxt.length - 300); }; // so o fim vai para o celular
    const rolagem = () => { if (!rolar) rolar = requestAnimationFrame(() => { rolar = 0; const f = lista.scrollHeight - lista.scrollTop - lista.clientHeight < 140; if (f || lista.dataset.forcar) { lista.scrollTop = lista.scrollHeight; delete lista.dataset.forcar; } }); };
    const quandoVazia = () => { const v = el('div', 'chat-vazio'); v.innerHTML = '<svg class="avatar" aria-hidden="true"><use href="#i-claude"/></svg>'; v.append(el('h2', '', 'Olá! Como posso ajudar?'), el('p', '', 'Escreva abaixo o que você precisa ou use um dos atalhos.')); lista.append(v); return v; };
    let vazio = quandoVazia();
    const tirarVazio = () => { vazio?.remove(); vazio = null; };
    const avatar = () => { const s = document.createElementNS('http://www.w3.org/2000/svg', 'svg'); s.setAttribute('class', 'avatar'); s.setAttribute('aria-hidden', 'true'); s.innerHTML = '<use href="#i-claude"/>'; return s; };

    function msgClaude(id) {
      if (msgs.has(id)) return msgs.get(id);
      tirarVazio(); tirarDigitando();
      const linha = el('div', 'msg claude'), corpo = el('div', 'msg-corpo');
      linha.append(avatar(), corpo);
      lista.append(linha);
      const m = { linha, corpo, texto: '' };
      msgs.set(id, m);
      return m;
    }
    function mostrarDigitando() {
      if (digitando) return;
      tirarVazio();
      digitando = el('div', 'msg claude digitando-linha');
      digitando.append(avatar());
      const d = el('div', 'digitando'); d.innerHTML = '<i></i><i></i><i></i>'; d.setAttribute('aria-label', 'Claude está digitando');
      digitando.append(d); lista.append(digitando); rolagem();
    }
    function tirarDigitando() { digitando?.remove(); digitando = null; }
    function nota(txt, tipo) { tirarVazio(); const n = el('div', `chat-nota ${tipo || ''}`, txt); lista.append(n); rolagem(); linhasTxt.push(`— ${txt}`); aparar(); }

    return {
      raiz: raizEl,
      usuario(texto) {
        tirarVazio(); tirarDigitando();
        const l = el('div', 'msg usuario'), b = el('div', 'msg-bolha'); b.textContent = texto; l.append(b); lista.append(l);
        linhasTxt.push(`Você: ${texto}`); aparar();
        lista.dataset.forcar = '1'; rolagem();
        mostrarDigitando();
      },
      // Mensagens de uma conversa anterior (so texto): [{ p: 'u' | 'c', t }]
      historico(itens) {
        if (!itens?.length) return;
        tirarVazio();
        itens.forEach((m, i) => {
          if (m.p === 'u') { const l = el('div', 'msg usuario'), b = el('div', 'msg-bolha'); b.textContent = m.t; l.append(b); lista.append(l); linhasTxt.push(`Você: ${m.t}`); }
          else { const c = msgClaude(`h${i}`); c.texto = m.t; renderizar(c.corpo, m.t); linhasTxt.push(m.t); }
        });
        aparar();
        nota('Conversa anterior. Continue de onde parou.');
      },
      evento(ev) {
        if (ev.t === 'trabalhando' || ev.t === 'pensando') mostrarDigitando();
        else if (ev.t === 'texto') { const m = msgClaude(ev.msg); m.texto += ev.delta; m.corpo.dataset.parcial = '1'; if (!m.raf) m.raf = requestAnimationFrame(() => { m.raf = 0; renderizar(m.corpo, m.texto); rolagem(); }); }
        else if (ev.t === 'texto-fim') { const m = msgClaude(ev.msg); m.texto = ev.texto; if (m.raf) cancelAnimationFrame(m.raf); m.raf = 0; renderizar(m.corpo, m.texto); delete m.corpo.dataset.parcial; m.final = true; rolagem(); }
        else if (ev.t === 'ferramenta') {
          tirarVazio(); tirarDigitando();
          const d = el('details', 'passo'), s = el('summary');
          s.append(el('span', 'passo-icone'), el('span', 'passo-rotulo', rotuloFerramenta(ev.nome, ev.entrada)));
          d.append(s);
          const det = detalheFerramenta(ev.nome, ev.entrada);
          if (det) d.append(el('pre', 'passo-detalhe', det)); else d.classList.add('sem-detalhe');
          d.dataset.estado = 'andamento';
          if (ev.nome === 'Write' && ev.entrada?.file_path) d.dataset.arquivo = ev.entrada.file_path;
          lista.append(d); passos.set(ev.id, d); rolagem();
          linhasTxt.push(`· ${rotuloFerramenta(ev.nome, ev.entrada)}`); aparar();
        } else if (ev.t === 'resultado') {
          const d = passos.get(ev.id); if (!d) return;
          d.dataset.estado = ev.erro ? 'erro' : 'ok';
          if (!ev.erro && d.dataset.arquivo && opcoes.enviarArquivo) { // arquivo criado: um clique para mandar ao cliente
            const b = el('button', 'passo-acao', 'Enviar ao cliente');
            b.addEventListener('click', () => opcoes.enviarArquivo(d.dataset.arquivo));
            d.after(b);
          }
          if (ev.texto) { d.classList.remove('sem-detalhe'); d.append(el('pre', 'passo-resultado', ev.texto)); }
          mostrarDigitando();
        } else if (ev.t === 'permissao') { const d = passos.get(ev.id); if (d) d.dataset.estado = 'espera'; tirarDigitando(); }
        else if (ev.t === 'compactado') nota(`Conversa resumida: de ${Math.round((ev.antes || 0) / 1000)} mil para ${Math.round((ev.depois || 0) / 1000)} mil tokens.`);
        else if (ev.t === 'fim') {
          tirarDigitando();
          for (const m of msgs.values()) if (!m.final && m.texto) { renderizar(m.corpo, m.texto); m.final = true; }
          for (const d of passos.values()) if (d.dataset.estado === 'andamento') d.dataset.estado = 'ok';
          if (ev.erro) nota(ev.subtipo === 'error_during_execution' ? 'Interrompido.' : `Algo deu errado${ev.texto ? `: ${ev.texto}` : '.'}`, 'erro');
          for (const m of msgs.values()) if (m.texto && !m.registrado) { linhasTxt.push(`Claude: ${textoPuro(m.texto)}`); m.registrado = true; aparar(); }
        }
        rolagem();
      },
      // Pergunta do Claude (AskUserQuestion): cartao com as opcoes; devolve { pergunta: opcao } ao responder
      escolha(entrada, aoResponder) {
        tirarVazio(); tirarDigitando();
        const cartao = el('div', 'escolha'), q = (entrada.questions || []).slice(0, 4), resp = {};
        const concluir = (negou) => { cartao.classList.add('respondida'); cartao.querySelectorAll('button').forEach((b) => { b.disabled = true; }); aoResponder(negou ? null : resp); };
        for (const pergunta of q) {
          const bloco = el('div', 'escolha-q');
          if (pergunta.header) bloco.append(el('small', '', pergunta.header));
          bloco.append(el('div', 'escolha-titulo', pergunta.question));
          const ops = el('div', 'escolha-ops'), marcadas = new Set();
          for (const o of pergunta.options || []) {
            const b = el('button', 'escolha-op'); b.type = 'button';
            b.append(el('b', '', o.label)); if (o.description) b.append(el('span', '', o.description));
            b.addEventListener('click', () => {
              if (pergunta.multiSelect) { marcadas.has(o.label) ? marcadas.delete(o.label) : marcadas.add(o.label); b.classList.toggle('marcada'); resp[pergunta.question] = [...marcadas].join(', '); }
              else { resp[pergunta.question] = o.label; bloco.querySelectorAll('.escolha-op').forEach((x) => x.classList.toggle('marcada', x === b)); if (q.length === 1) concluir(false); }
            });
            ops.append(b);
          }
          bloco.append(ops); cartao.append(bloco);
        }
        if (q.length > 1 || q.some((x) => x.multiSelect)) { const ok = el('button', 'botao escuro pequeno', 'Responder'); ok.type = 'button'; ok.addEventListener('click', () => { if (q.every((x) => resp[x.question])) concluir(false); }); cartao.append(ok); }
        const pular = el('button', 'escolha-pular', 'Prefiro não responder'); pular.type = 'button'; pular.addEventListener('click', () => concluir(true)); cartao.append(pular);
        lista.append(cartao); rolagem();
        linhasTxt.push(`? ${q.map((x) => x.question).join(' / ')}`); aparar();
        return cartao;
      },
      nota,
      limpar() { lista.replaceChildren(); msgs.clear(); passos.clear(); linhasTxt.length = 0; digitando = null; vazio = quandoVazia(); },
      // ultimas linhas em texto, para o celular
      linhas(n = 60) { return linhasTxt.join('\n').split('\n').slice(-n); },
    };
  }
  raiz.criarConversa = criarConversa;
  Object.assign(raiz, api);
})(this);
