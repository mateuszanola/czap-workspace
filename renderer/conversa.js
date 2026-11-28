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

  // Marca da CZAP (o C e as duas barras do Z da logo). A do ultimo trecho da conversa se mexe conforme o que o Claude esta fazendo.
  const MARCA = ['M16.67 0.16C16.67 0.42 16.68 0.42 14.38 1.26C13.49 1.57 11.61 2.53 10.84 3.05C10.65 3.18 10.33 3.38 10.13 3.5C9.94 3.62 9.62 3.84 9.41 4.01C9.21 4.17 8.93 4.37 8.79 4.46C7.73 5.12 5.29 7.69 4.33 9.17C4.19 9.37 4 9.66 3.89 9.81C3.19 10.82 1.83 13.52 1.83 13.9C1.83 13.95 1.67 14.4 1.47 14.89C1.18 15.58 1.07 16.02 0.96 16.78C0.73 18.4 0.46 19.27 0.18 19.32C-0.09 19.36 -0.11 24.7 0.17 24.77C0.42 24.84 0.58 25.3 0.89 26.87C1.06 27.73 1.28 28.57 1.46 29C1.61 29.39 1.82 29.95 1.92 30.24C2.2 31.11 3.36 33.38 3.99 34.32C4.07 34.42 4.26 34.71 4.42 34.95C5.58 36.71 8.78 39.87 10.03 40.51C10.13 40.56 10.3 40.69 10.42 40.79C10.53 40.9 10.85 41.11 11.13 41.25C11.4 41.4 11.83 41.63 12.08 41.77C12.88 42.21 13.63 42.57 13.93 42.65C14.08 42.7 14.53 42.87 14.92 43.04C16.57 43.76 18.48 44 22.42 44C26.73 44 29.53 43.67 30.54 43.03C30.63 42.98 30.8 42.91 30.92 42.87C31.2 42.79 31.99 42.44 32.25 42.29C32.37 42.22 32.85 41.97 33.33 41.73C34.28 41.26 34.92 40.87 35.98 40.07C36.37 39.77 36.76 39.49 36.86 39.42C36.96 39.36 37.19 39.17 37.38 39C37.56 38.83 37.88 38.58 38.08 38.42C38.52 38.12 39.02 37.73 39.67 37.21C39.92 37 40.38 36.63 40.68 36.4C40.98 36.16 41.5 35.73 41.83 35.46C42.16 35.18 42.61 34.83 42.82 34.68C43.03 34.52 43.34 34.28 43.5 34.12C43.66 33.98 43.91 33.77 44.06 33.69C44.2 33.6 44.8 33.12 45.38 32.62C45.96 32.12 46.63 31.57 46.88 31.42C47.12 31.26 47.49 30.96 47.72 30.76C48.73 29.86 49.07 29.54 49.46 29.18C49.69 28.96 50.16 28.53 50.5 28.21C50.84 27.9 51.28 27.51 51.46 27.33C51.81 27.01 53.29 25.73 54.38 24.83C54.73 24.53 55.67 23.71 56.44 23C57.23 22.29 58.13 21.48 58.45 21.18C58.78 20.89 59.27 20.45 59.54 20.21C60.43 19.42 61.7 18.31 62.38 17.75C62.97 17.26 64.28 16.09 65.52 14.98C65.78 14.73 66.26 14.3 66.59 14C66.93 13.7 67.33 13.33 67.49 13.16C67.66 12.99 67.96 12.74 68.17 12.6C68.38 12.46 68.73 12.15 68.96 11.92C69.19 11.68 69.66 11.27 70 11C70.34 10.73 70.93 10.25 71.29 9.93C71.66 9.59 72.18 9.13 72.46 8.88C73.96 7.54 75.24 6.37 75.46 6.13C75.6 5.98 75.88 5.74 76.08 5.6C76.29 5.46 76.68 5.12 76.96 4.83C77.23 4.55 77.68 4.17 77.94 3.98C78.21 3.81 78.73 3.37 79.12 3.02C79.5 2.67 80.13 2.11 80.51 1.79C81.66 0.83 82 0.47 82 0.22C82 0 82 0 76.17 0C70.33 0 70.33 0 70.33 0.24C70.33 0.43 70.25 0.56 69.99 0.77C69.8 0.92 69.35 1.3 68.98 1.63C68.63 1.94 68.21 2.29 68.07 2.4C67.92 2.5 67.59 2.78 67.33 3.03C67.08 3.26 66.66 3.63 66.42 3.83C66.18 4.04 65.74 4.42 65.46 4.67C65.18 4.92 64.46 5.53 63.88 6.04C63.28 6.54 62.5 7.24 62.13 7.59C61.76 7.94 61.33 8.31 61.17 8.42C61.01 8.53 60.67 8.8 60.41 9.03C60.15 9.27 59.67 9.68 59.33 9.96C59 10.23 58.63 10.56 58.51 10.68C58.39 10.79 58.02 11.12 57.68 11.39C57 11.98 56.54 12.37 55.1 13.67C54.54 14.17 54.04 14.58 53.98 14.58C53.93 14.58 53.52 14.95 53.05 15.4C52.58 15.85 52.08 16.32 51.92 16.43C51.76 16.53 51.48 16.78 51.29 16.96C50.91 17.33 49.58 18.48 48.96 18.98C48.73 19.16 48.23 19.6 47.85 19.95C47.48 20.3 47.13 20.58 47.09 20.58C47.05 20.58 46.55 21 45.98 21.51C43.95 23.33 42.5 24.61 41.75 25.23C40.1 26.63 39.79 26.89 39.6 27.08C39.49 27.2 39.2 27.43 38.96 27.58C38.72 27.74 37.94 28.38 37.23 28.98C35.69 30.33 34.23 31.58 33.63 32.08C33.38 32.29 32.94 32.66 32.65 32.9C30.53 34.69 27.46 36.22 25.42 36.5C25.08 36.54 24.49 36.63 24.12 36.68C23.75 36.73 23.3 36.75 23.12 36.72C22.94 36.69 22.23 36.63 21.54 36.59C20.78 36.55 20 36.45 19.54 36.34C18.72 36.13 16.59 35.45 16.46 35.33C16.38 35.28 15.93 35 15 34.48C14.84 34.39 14.63 34.25 14.54 34.18C14.45 34.09 14.21 33.91 14 33.78C13.48 33.42 11.53 31.48 11.03 30.83C10.16 29.68 9.22 27.88 8.93 26.81C8.83 26.45 8.66 25.94 8.54 25.68C8.13 24.67 8.04 24.11 8.04 22.04C8.05 19.93 8.08 19.69 8.58 18.17C8.76 17.64 8.98 16.95 9.08 16.63C9.68 14.69 12.13 11.48 13.92 10.25C14.08 10.14 14.34 9.93 14.51 9.78C14.68 9.64 14.9 9.49 15.01 9.46C15.12 9.42 15.54 9.21 15.95 8.98C16.36 8.76 17.05 8.45 17.49 8.3C17.94 8.15 18.38 7.98 18.48 7.93C18.66 7.83 19.1 7.73 20.13 7.53C20.68 7.42 21.92 7.38 27.54 7.34C33.63 7.3 34.32 7.28 34.54 7.15C34.91 6.95 35.31 6.51 35.46 6.13C35.53 5.94 35.67 5.64 35.75 5.46C35.84 5.28 36.07 4.77 36.26 4.33C36.44 3.9 36.63 3.5 36.67 3.45C36.72 3.4 36.88 3.03 37.04 2.63C37.21 2.22 37.47 1.66 37.63 1.37C37.81 1.06 37.94 0.68 37.98 0.43L38.02 0L27.34 0C16.96 0 16.67 0.01 16.67 0.16Z','M43.57 0.36C43.54 0.56 43.29 1.24 43.01 1.88C42.73 2.52 42.38 3.28 42.25 3.58C42.12 3.88 41.92 4.34 41.8 4.61C41.68 4.87 41.58 5.12 41.58 5.15C41.58 5.18 41.51 5.34 41.42 5.51C41.13 6.05 41.05 6.44 41.17 6.78C41.36 7.37 40.66 7.33 50.49 7.33L59.36 7.33L59.87 7.05C60.46 6.72 61.07 6.24 62.17 5.27C62.98 4.56 63.7 3.94 64.7 3.11C65.01 2.84 65.53 2.38 65.87 2.09C66.19 1.8 66.7 1.37 66.99 1.13C67.5 0.74 67.82 0.26 67.71 0.08C67.67 0.03 63.19 -0 55.63 -0L43.61 -0L43.57 0.36Z','M56.5 36.17C42.81 36.22 43.91 36.16 43.12 36.8C42.77 37.08 41.21 38.46 39.54 39.97C39.02 40.43 38.57 40.82 37.42 41.78C36.31 42.71 35.98 43.32 36.45 43.62C36.66 43.76 66.02 43.83 66.39 43.69C66.88 43.52 67.74 42.14 68.12 40.95C68.15 40.85 68.34 40.46 68.55 40.08C68.76 39.69 68.98 39.23 69.05 39.05C69.12 38.88 69.3 38.55 69.46 38.33C70.3 37.19 70.12 36.04 69.11 36.1C68.93 36.12 63.26 36.14 56.5 36.17Z'];
  const avatar = () => {
    const s = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
    s.setAttribute('class', 'avatar marca entra'); setTimeout(() => s.classList.remove('entra'), 900); // a animacao de entrada roda so uma vez
     s.setAttribute('viewBox', '0 0 82.1 44'); s.setAttribute('aria-hidden', 'true');
    ['c', 'z1', 'z2'].forEach((k, i) => { const p = document.createElementNS('http://www.w3.org/2000/svg', 'path'); p.setAttribute('class', k); p.setAttribute('d', MARCA[i]); s.append(p); });
    return s;
  };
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
    const quandoVazia = () => { const v = el('div', 'chat-vazio'); v.append(avatar()); v.append(el('h2', '', 'Olá! Como posso ajudar?'), el('p', '', 'Escreva abaixo o que você precisa ou use um dos atalhos.')); lista.append(v); return v; };
    let vazio = quandoVazia();
    const tirarVazio = () => { vazio?.remove(); vazio = null; };
    // estado da marca: pensando | trabalhando (usa uma ferramenta) | escrevendo | precisa (espera voce) | pronto
    let estadoMarca = 'pronto';
    const animarMarca = (estado) => {
      if (estado) { estadoMarca = estado; raizEl.dataset.estado = estado; }
      lista.querySelectorAll('.avatar.ativo').forEach((a) => a.classList.remove('ativo'));
      (digitando?.querySelector('.avatar') || [...lista.querySelectorAll('.msg.claude > .avatar')].at(-1))?.classList.add('ativo');
    };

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
        mostrarDigitando(); animarMarca('pensando');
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
        if (ev.t === 'trabalhando' || ev.t === 'pensando') { if (estadoMarca !== 'trabalhando') animarMarca('pensando'); mostrarDigitando(); animarMarca(); }
        else if (ev.t === 'texto') { if (estadoMarca !== 'escrevendo') animarMarca('escrevendo'); const m = msgClaude(ev.msg); animarMarca(); m.texto += ev.delta; m.corpo.dataset.parcial = '1'; if (!m.raf) m.raf = requestAnimationFrame(() => { m.raf = 0; renderizar(m.corpo, m.texto); rolagem(); }); }
        else if (ev.t === 'texto-fim') { const m = msgClaude(ev.msg); m.texto = ev.texto; if (m.raf) cancelAnimationFrame(m.raf); m.raf = 0; renderizar(m.corpo, m.texto); delete m.corpo.dataset.parcial; m.final = true; rolagem(); }
        else if (ev.t === 'ferramenta') {
          tirarVazio(); tirarDigitando(); animarMarca('trabalhando');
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
          mostrarDigitando(); animarMarca('pensando');
        } else if (ev.t === 'permissao') { const d = passos.get(ev.id); if (d) d.dataset.estado = 'espera'; tirarDigitando(); animarMarca('precisa'); }
        else if (ev.t === 'compactado') nota(`Conversa resumida: de ${Math.round((ev.antes || 0) / 1000)} mil para ${Math.round((ev.depois || 0) / 1000)} mil tokens.`);
        else if (ev.t === 'fim') {
          tirarDigitando(); animarMarca('pronto');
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
  raiz.criarMarca = avatar;
  Object.assign(raiz, api);
})(this);
