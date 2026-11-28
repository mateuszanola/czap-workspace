// WhatsApp via ponte do whatsapp-mcp (whatsapp-bridge): le o banco de mensagens e envia pela API local.
// Sem Electron; usado por mcp-whatsapp.js e testado em whatsapp.test.js.
const fs = require('fs');
const path = require('path');
const { DatabaseSync } = require('node:sqlite');
const pol = require('./politica');

const HORA = 36e5, DIA = 864e5;
// Limites de envio para nao arriscar o numero (o WhatsApp bloqueia quem age como robo).
// Numero vinculado ha menos de 7 dias: limites bem menores.
function limites(vinculadoEm, agora) {
  const novo = vinculadoEm && agora - vinculadoEm < 7 * DIA;
  return { intervalo: 30e3, porContatoHora: novo ? 3 : 10, porHora: novo ? 5 : 20, porDia: novo ? 20 : 80 };
}
const PREFIXO = 'Não enviei por segurança do número: ';
const normalizar = (t) => String(t || '').trim().toLowerCase().replace(/\s+/g, ' ');
// Para blindar contra "mesma mensagem para varios": ignora numeros, pontuacao e emoji e compara as palavras (>= 85% iguais).
const palavras = (t) => new Set(normalizar(t).replace(/[^\p{L}\s]/gu, ' ').split(' ').filter(Boolean));
function parecido(a, b) {
  if (a === b) return true;
  const x = palavras(a), y = palavras(b);
  if (Math.min(x.size, y.size) < 4) return false;
  const comum = [...x].filter((p) => y.has(p)).length;
  return comum / (x.size + y.size - comum) >= 0.85;
}
const RECENTE = 180 * DIA; // so responde a quem escreveu nos ultimos 180 dias

// Quantos envios hoje e o ultimo bloqueio (para a tela de Conexoes).
function resumoDeEnvios(arquivo, vinculadoEm, t = Date.now()) {
  let r = { enviados: [], bloqueios: [] };
  try { r = JSON.parse(fs.readFileSync(arquivo, 'utf8')); } catch { /* ainda sem envios */ }
  return { hoje: r.enviados.filter((e) => t - e.t < DIA).length, limiteDia: limites(vinculadoEm, t).porDia, ultimoBloqueio: r.bloqueios.at(-1) || null };
}

// cfg = { db, porta, token, clientes, leitura:'clientes'|'tudo', envio:'ligado'|'desligado', pastaAnexos, pastaTrabalho, arquivoEnvios, vinculadoEm }
// ext = { agora, esperar } (trocados nos testes)
function criar(cfg, buscar = fetch, ext = {}) {
  const agora = ext.agora || Date.now;
  const esperar = ext.esperar || ((ms) => new Promise((r) => setTimeout(r, ms)));
  const abrir = () => new DatabaseSync(cfg.db, { readOnly: true, timeout: 3000 }); // a ponte grava ao mesmo tempo: espera em vez de falhar
  // O WhatsApp novo identifica varios contatos por um codigo interno (NNN@lid), nao pelo telefone. A ponte guarda a
  // correspondencia codigo -> telefone no banco de sessao; sem ela o cliente "nunca escreveu" e a conversa nao aparece.
  let mapa = { t: 0, m: new Map() };
  function mapaLid() {
    if (agora() - mapa.t < 5000) return mapa.m;
    const m = new Map();
    try {
      const db = new DatabaseSync(cfg.dbSessao || path.join(path.dirname(cfg.db), 'whatsapp.db'), { readOnly: true, timeout: 3000 });
      try { for (const r of db.prepare('SELECT lid, pn FROM whatsmeow_lid_map').all()) m.set(parte(r.lid), parte(r.pn)); } finally { db.close(); }
    } catch { /* ponte antiga ou sem o mapa: segue so com o que tem */ }
    mapa = { t: agora(), m };
    return m;
  }
  const parte = (v) => String(v).split('@')[0].split(':')[0];
  const numeroDoJid = (jid) => (jid.endsWith('@lid') ? mapaLid().get(parte(jid)) || parte(jid) : parte(jid));
  const numeroDoRemetente = (s) => mapaLid().get(parte(s)) || String(s);
  const ehGrupo = (jid) => jid.endsWith('@g.us');

  // Cliente a que o chat pertence (conversa direta pelo numero, grupo pelo nome cadastrado).
  function clienteDoChat(chat) {
    // Grupo: o id do grupo (xxx@g.us) e o jeito seguro; pelo nome, qualquer um poderia criar um grupo com o mesmo nome.
    if (ehGrupo(chat.jid)) return cfg.clientes.find((c) => c.grupo && [chat.jid, String(chat.name || '')].some((v) => v.trim().toLowerCase() === c.grupo.trim().toLowerCase()));
    return pol.clientePorNumero(cfg.clientes, numeroDoJid(chat.jid));
  }
  const liberado = (chat) => cfg.leitura === 'tudo' || !!clienteDoChat(chat);

  function chats() {
    const db = abrir();
    try { return db.prepare('SELECT jid, name, last_message_time AS ultima FROM chats ORDER BY last_message_time DESC').all().filter(liberado); }
    finally { db.close(); }
  }
  const nomeDe = (chat) => (ehGrupo(chat.jid) ? chat.name : clienteDoChat(chat)?.nome || chat.name) || numeroDoJid(chat.jid);

  function listarChats({ busca, limite = 20 } = {}) {
    const q = String(busca || '').toLowerCase();
    return chats().filter((c) => !q || nomeDe(c).toLowerCase().includes(q) || String(c.name || '').toLowerCase().includes(q))
      .slice(0, limite).map((c) => ({ chat: c.jid, nome: nomeDe(c), grupo: ehGrupo(c.jid), ultima: c.ultima }));
  }

  // "Alfa Energia", "Grupo Obra X" ou o JID.
  function acharChat(ref) {
    const q = String(ref || '').trim().toLowerCase();
    if (!q) throw new Error('Informe o chat: nome do cliente, nome do grupo ou o id.');
    const todos = chats();
    const achados = todos.filter((c) => c.jid.toLowerCase() === q || nomeDe(c).toLowerCase().includes(q) || String(c.name || '').toLowerCase().includes(q));
    if (!achados.length) throw new Error(cfg.leitura === 'tudo' ? `Nenhum chat com "${ref}".` : `Nenhum chat de cliente cadastrado com "${ref}". Só leio conversas de clientes cadastrados.`);
    const exatos = achados.filter((c) => nomeDe(c).toLowerCase() === q || c.jid.toLowerCase() === q);
    if ((exatos.length || achados.length) > 1) throw new Error(`Mais de um chat: ${(exatos.length ? exatos : achados).map((c) => `${nomeDe(c)} (${c.jid})`).join('; ')}. Use o id.`);
    return exatos[0] || achados[0];
  }

  function listarMensagens({ chat, limite = 30, busca }) {
    const c = acharChat(chat);
    const db = abrir();
    try {
      const filtro = busca ? ' AND content LIKE ?' : '';
      const args = busca ? [c.jid, `%${busca}%`, limite] : [c.jid, limite];
      const linhas = db.prepare(`SELECT id, sender, content, timestamp, is_from_me AS minha, media_type AS midia, filename FROM messages WHERE chat_jid = ?${filtro} ORDER BY timestamp DESC LIMIT ?`).all(...args);
      return {
        chat: c.jid, nome: nomeDe(c),
        mensagens: linhas.reverse().map((m) => ({
          id: m.id, hora: m.timestamp, de: m.minha ? 'eu' : (pol.clientePorNumero(cfg.clientes, numeroDoRemetente(m.sender))?.nome || numeroDoRemetente(m.sender)),
          texto: m.content || '', ...(m.midia && { midia: m.midia, arquivo: m.filename }),
        })),
      };
    } finally { db.close(); }
  }

  async function chamar(rota, corpo) {
    const r = await buscar(`http://127.0.0.1:${cfg.porta}/api/${rota}`, { method: 'POST', headers: { 'content-type': 'application/json', 'x-token': cfg.token }, body: JSON.stringify(corpo), signal: AbortSignal.timeout(30000) });
    let j = {};
    try { j = await r.json(); } catch { /* sem corpo */ }
    if (!r.ok || j.success === false) throw Object.assign(new Error(j.message || `A ponte do WhatsApp respondeu ${r.status}. O WhatsApp está conectado?`), { definitivo: true });
    return j;
  }

  async function baixarMidia({ chat, mensagem }) {
    const c = acharChat(chat);
    const j = await chamar('download', { message_id: mensagem, chat_jid: c.jid });
    fs.mkdirSync(cfg.pastaAnexos, { recursive: true });
    const alvo = pol.nomeLivre(cfg.pastaAnexos, j.filename || 'midia');
    fs.copyFileSync(j.path, alvo);
    return { arquivo: alvo };
  }

  // Chats diretos (nao grupo) e mensagens recebidas deste numero. Procura de varios jeitos, porque o WhatsApp guarda o mesmo contato
  // ora pelo telefone, ora por um codigo interno (@lid), e a ponte nem sempre grava o mapa entre os dois.
  function conversaDoNumero(db, whatsapp) {
    const chave = pol.numero(whatsapp).slice(-8);
    const lids = [...mapaLid()].filter(([, pn]) => pol.mesmoNumero(pn, whatsapp)).map(([lid]) => lid);
    const jids = db.prepare('SELECT jid FROM chats').all().map((x) => x.jid)
      .filter((j) => !ehGrupo(j) && (pol.mesmoNumero(numeroDoJid(j), whatsapp) || lids.includes(parte(j))));
    const marcas = (l) => l.map(() => '?').join(',');
    const cond = [`sender LIKE ?`]; const args = [`%${chave}`];
    if (jids.length) { cond.push(`chat_jid IN (${marcas(jids)})`); args.push(...jids); }
    if (lids.length) { cond.push(`sender IN (${marcas(lids)})`); args.push(...lids); }
    const linhas = db.prepare(`SELECT timestamp FROM messages WHERE is_from_me = 0 AND chat_jid NOT LIKE '%@g.us' AND (${cond.join(' OR ')}) ORDER BY timestamp DESC LIMIT 200`).all(...args);
    const datas = linhas.map((r) => Date.parse(String(r.timestamp).replace(' ', 'T'))).filter(Number.isFinite);
    return { jids, recebidas: linhas.length, ultima: datas.length ? Math.max(...datas) : null };
  }
  // Ja teve conversa? So vale se o cliente ja mandou mensagem alguma vez (nunca iniciar contato frio).
  function ultimaRecebida(c) {
    const db = abrir();
    try { return conversaDoNumero(db, c.whatsapp).ultima; } finally { db.close(); }
  }

  // Para a tela de Conexoes: o que a ponte guardou e o que ela enxerga de cada cliente.
  function diagnostico() {
    const db = abrir();
    try {
      const n = (sql) => db.prepare(sql).get().n;
      return {
        chats: n('SELECT COUNT(*) n FROM chats'), mensagens: n('SELECT COUNT(*) n FROM messages'), recebidas: n('SELECT COUNT(*) n FROM messages WHERE is_from_me = 0'), mapaLid: mapaLid().size,
        clientes: cfg.clientes.filter((c) => c.whatsapp).map((c) => { const r = conversaDoNumero(db, c.whatsapp); return { nome: c.nome, chats: r.jids.length, recebidas: r.recebidas, ultima: r.ultima, marcado: c.conversou === true }; }),
      };
    } finally { db.close(); }
  }

  // Registro dos envios (arquivo compartilhado entre as conversas abertas).
  // ponytail: ler-e-gravar sem trava; duas conversas enviando no mesmo instante podem perder um registro. Trocar por trava se precisar.
  const lerEnvios = () => { try { return JSON.parse(fs.readFileSync(cfg.arquivoEnvios, 'utf8')); } catch { return { enviados: [], bloqueios: [] }; } };
  function gravarEnvios(r) {
    const corte = agora() - 2 * DIA;
    r.enviados = r.enviados.filter((e) => e.t > corte); r.bloqueios = r.bloqueios.filter((b) => b.t > corte).slice(-50);
    fs.mkdirSync(path.dirname(cfg.arquivoEnvios), { recursive: true });
    fs.writeFileSync(`${cfg.arquivoEnvios}.tmp`, JSON.stringify(r));
    for (let i = 0; ; i++) { // no Windows o rename pode falhar um instante (antivirus, outro processo lendo)
      try { fs.renameSync(`${cfg.arquivoEnvios}.tmp`, cfg.arquivoEnvios); break; } catch (e) {
        if (i >= 4 || !['EPERM', 'EBUSY', 'EACCES'].includes(e.code)) throw e;
        Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0, 60);
      }
    }
  }
  function recusar(motivo) {
    const r = lerEnvios(); r.bloqueios.push({ t: agora(), motivo }); gravarEnvios(r);
    throw new Error(PREFIXO + motivo);
  }

  // Todas as regras de seguranca do numero, antes de qualquer envio.
  function verificarEnvio(c, texto) {
    // O usuario pode marcar que o cliente ja conversa com ele (quando o historico nao veio do celular): vale no lugar da conferencia.
    const ultima = c.conversou === true ? agora() : ultimaRecebida(c);
    if (ultima == null) recusar(`${c.nome} nunca enviou mensagem para este número (não achei nenhuma mensagem dele no que o programa guardou). Só respondo a quem já conversou com você, para não parecer spam. Se ele já conversa com você, marque “Já conversa comigo no WhatsApp” no cadastro do cliente, na aba Clientes; senão, peça para ele escrever primeiro.`);
    if (agora() - ultima > RECENTE) recusar(`a última mensagem de ${c.nome} para este número foi há mais de 180 dias. Conversa antiga parece contato frio; peça para o cliente escrever de novo.`);
    const L = limites(cfg.vinculadoEm, agora()), t = agora(), r = lerEnvios();
    const num = pol.numero(c.whatsapp);
    const ultimo = Math.max(0, ...r.enviados.map((e) => e.t));
    if (t - ultimo < L.intervalo) recusar(`o último envio foi há ${Math.ceil((t - ultimo) / 1000)} s. Espero ${L.intervalo / 1000} s entre mensagens para não parecer robô. Tente de novo em instantes.`);
    const ult1h = r.enviados.filter((e) => t - e.t < HORA), ult24h = r.enviados.filter((e) => t - e.t < DIA);
    const novo = L.porDia < 80 ? ' (o número foi vinculado há menos de 7 dias, então o limite é menor)' : '';
    if (ult1h.filter((e) => e.num === num).length >= L.porContatoHora) recusar(`já enviei ${L.porContatoHora} mensagens para ${c.nome} na última hora${novo}.`);
    if (ult1h.length >= L.porHora) recusar(`já foram ${L.porHora} envios na última hora${novo}. Tente depois.`);
    if (ult24h.length >= L.porDia) recusar(`já foram ${L.porDia} envios nas últimas 24 h${novo}.`);
    const h = normalizar(texto);
    if (h && ult24h.some((e) => e.num !== num && parecido(e.h, h))) recusar('esta mesma mensagem já foi enviada para outro contato hoje. Mensagem igual para vários contatos é típica de spam; reescreva para cada cliente.');
    if (h && ult1h.some((e) => e.h === h && e.num === num)) recusar(`a mesma mensagem já foi enviada para ${c.nome} na última hora.`);
    return { r, num, h };
  }
  // Trava de arquivo: duas conversas (ou duas chamadas em paralelo) nunca verificam e reservam ao mesmo tempo.
  const arqTrava = `${cfg.arquivoEnvios}.lock`;
  async function comTrava(fn) {
    fs.mkdirSync(path.dirname(cfg.arquivoEnvios), { recursive: true });
    for (let i = 0; i < 60; i++) {
      let fd;
      try { fd = fs.openSync(arqTrava, 'wx'); } catch (e) {
        if (e.code !== 'EEXIST') throw e;
        try { if (Date.now() - fs.statSync(arqTrava).mtimeMs > 30000) fs.rmSync(arqTrava, { force: true }); } catch { /* outra conversa limpou */ }
        await esperar(100);
        continue;
      }
      try { return await fn(); } finally { fs.closeSync(fd); fs.rmSync(arqTrava, { force: true }); }
    }
    throw new Error('Outro envio está em andamento. Tente de novo em instantes.');
  }
  // Reserva o envio ANTES de mandar: o intervalo e os limites ja contam, mesmo com varias chamadas ao mesmo tempo.
  async function enviarSeguro(c, texto, corpo) {
    const reserva = await comTrava(async () => {
      const { r, num, h } = verificarEnvio(c, texto);
      const item = { t: agora(), num, h, id: Math.random().toString(36).slice(2) };
      r.enviados.push(item);
      gravarEnvios(r);
      return item;
    });
    try {
      await esperar(2000 + Math.random() * 4000); // pausa curta, como uma pessoa digitando
      await chamar('send', corpo);
    } catch (e) {
      if (e.definitivo) { // a ponte respondeu que NAO enviou: devolve a reserva
        await comTrava(async () => { const r = lerEnvios(); r.enviados = r.enviados.filter((x) => x.id !== reserva.id); gravarEnvios(r); });
        throw e;
      }
      // sem resposta (tempo esgotado, rede): pode ter saido. Mantem a reserva e avisa para nao repetir.
      throw new Error(`Não consegui confirmar se a mensagem foi enviada (${e.message}). Não envie de novo: peça ao usuário para conferir no WhatsApp.`);
    }
  }

  const resumoEnvios = () => resumoDeEnvios(cfg.arquivoEnvios, cfg.vinculadoEm, agora());

  function destino(clienteRef) {
    if (cfg.envio !== 'ligado') throw new Error('O envio de WhatsApp está desligado em Conexões.');
    const q = String(clienteRef || '').trim();
    const achados = pol.clientePorNome(cfg.clientes, q).filter((c) => c.whatsapp);
    const exato = achados.filter((c) => c.nome.toLowerCase() === q.toLowerCase());
    const c = (exato.length ? exato : achados);
    if (c.length !== 1) throw new Error(c.length ? `Mais de um cliente: ${c.map((x) => x.nome).join(', ')}.` : `"${clienteRef}" não é cliente cadastrado com WhatsApp. Cadastre em Conexões antes de enviar.`);
    return c[0];
  }
  async function enviar({ cliente, texto }) {
    if (!texto) throw new Error('Informe o texto.');
    const c = destino(cliente);
    await enviarSeguro(c, texto, { recipient: pol.numero(c.whatsapp), message: texto });
    return { enviado: true, para: c.nome };
  }
  async function enviarArquivo({ cliente, arquivo, legenda = '' }) {
    const c = destino(cliente);
    const caminho = pol.arquivoDaPasta(cfg.pastaTrabalho, arquivo);
    await enviarSeguro(c, legenda || `arquivo:${caminho}`, { recipient: pol.numero(c.whatsapp), message: legenda, media_path: caminho });
    return { enviado: true, para: c.nome, arquivo: caminho };
  }

  return { listarChats, listarMensagens, baixarMidia, enviar, enviarArquivo, resumoEnvios, diagnostico };
}

module.exports = { criar, resumoDeEnvios };
