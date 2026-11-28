// Servidor do celular: um site pequeno (PWA) que mostra as conversas, aceita comandos
// e manda aviso push. Sem Electron aqui, para testar com `npm test`.
// Escuta so em 127.0.0.1; o celular chega nele pelo Tailscale (`tailscale serve`), que traz o HTTPS.
const crypto = require('crypto');
const fs = require('fs');
const http = require('http');
const path = require('path');
const webpush = require('web-push');

const ARQUIVOS = { // so estes arquivos de mobile/ sao servidos
  '/': ['index.html', 'text/html; charset=utf-8'],
  '/app.js': ['app.js', 'text/javascript; charset=utf-8'],
  '/sw.js': ['sw.js', 'text/javascript; charset=utf-8'],
  '/manifest.json': ['manifest.json', 'application/manifest+json'],
  '/icone.png': ['icone.png', 'image/png'],
  '/icone-192.png': ['icone-192.png', 'image/png'],
  '/icone-maskable.png': ['icone-maskable.png', 'image/png'],
  '/apple-touch.png': ['apple-touch.png', 'image/png'],
  '/jsqr.js': ['jsqr.js', 'text/javascript; charset=utf-8'], // leitor de QR (reconectar pelo proprio app)
  '/logo.svg': ['logo.svg', 'image/svg+xml', 'extra'], // vem de renderer/ (uma copia so)
  '/climb-selo.js': ['climb-selo.js', 'text/javascript; charset=utf-8', 'extra'],
};
const TIPOS = ['enviar', 'decidir', 'parar', 'nova', 'avisar', 'escolher'];
const MAX_CORPO = 64 * 1024;

// Quem pode conectar: so este computador, a rede local (Wi-Fi/cabo) e o Tailscale. IP publico nunca.
function classificar(ip) {
  const a = String(ip || '').replace(/^::ffff:/, '');
  if (a === '::1' || a.startsWith('127.')) return 'local';
  const p = a.split('.').map(Number);
  if (p.length !== 4 || p.some((x) => !Number.isInteger(x))) return 'fora';
  if (p[0] === 100 && p[1] >= 64 && p[1] <= 127) return 'ts'; // CGNAT do Tailscale
  if (p[0] === 10 || (p[0] === 192 && p[1] === 168) || (p[0] === 172 && p[1] >= 16 && p[1] <= 31) || (p[0] === 169 && p[1] === 254)) return 'wifi';
  return 'fora';
}
// Enderecos deste computador por tipo de rede (para o QR): { wifi: [...], ts: [...] }
function enderecosDe(interfaces) {
  const r = { wifi: [], ts: [] };
  for (const lista of Object.values(interfaces || {})) {
    for (const i of lista || []) {
      if (i.family !== 'IPv4' || i.internal) continue;
      const tipo = classificar(i.address);
      if (tipo === 'wifi' || tipo === 'ts') r[tipo].push(i.address);
    }
  }
  return r;
}

function novoToken() { return crypto.randomBytes(24).toString('base64url'); }

function igual(a, b) {
  const x = Buffer.from(String(a)), y = Buffer.from(String(b));
  return x.length === y.length && crypto.timingSafeEqual(x, y);
}

// estado = { token, vapid:{publica,privada}, assinaturas:[...] }, guardado por quem chama (salvar).
// redes: quais tipos de conexao aceitar alem do proprio computador, ex.: () => ({ wifi: true, ts: false })
function criar({ estado, salvar, abas, comando, pasta, pastaExtra = pasta, uso = () => null, redes = () => ({ wifi: false, ts: false }), aoAparelhos = () => {}, log = () => {} }) {
  webpush.setVapidDetails('https://czap.com.br', estado.vapid.publica, estado.vapid.privada);
  const ouvintes = new Set();
  let ultimo = '', avisosPedidos = [];

  const ler = (req) => new Promise((ok, erro) => {
    let n = 0; const partes = [];
    req.on('data', (c) => { n += c.length; if (n > MAX_CORPO) { erro(new Error('grande')); req.destroy(); } else partes.push(c); });
    req.on('end', () => { try { ok(JSON.parse(Buffer.concat(partes).toString() || '{}')); } catch (e) { erro(e); } });
    req.on('error', erro);
  });
  const json = (res, code, obj) => { res.writeHead(code, { 'content-type': 'application/json', 'cache-control': 'no-store' }); res.end(JSON.stringify(obj)); };

  // Freio para tentativas erradas (o servidor agora pode ser alcancado pela rede): 20 erros em 1 min bloqueiam o endereco por 1 min.
  const erros = new Map();
  const bloqueado = (ip) => { const e = erros.get(ip); return !!e && e.n >= 20 && Date.now() - e.t < 60000; };
  const erro = (ip) => { const e = erros.get(ip); const agora = Date.now(); erros.set(ip, e && agora - e.t < 60000 ? { n: e.n + 1, t: e.t } : { n: 1, t: agora }); };

  const servidor = http.createServer(async (req, res) => {
    const tipo = classificar(req.socket.remoteAddress);
    const r = redes();
    if (!(tipo === 'local' || (tipo === 'wifi' && r.wifi) || (tipo === 'ts' && r.ts))) { res.writeHead(403); return res.end(); }
    const ip = req.socket.remoteAddress;
    const url = new URL(req.url, 'http://x');
    res.setHeader('x-content-type-options', 'nosniff');
    if (req.method === 'GET' && url.pathname === '/manifest.json' && igual(url.searchParams.get('t') || '', estado.token)) {
      let m; try { m = JSON.parse(fs.readFileSync(path.join(pasta, 'manifest.json'), 'utf8')); } catch { return json(res, 404, { erro: 'nao encontrado' }); }
      m.start_url = `/?t=${estado.token}`; // o atalho abre ja com o codigo
      res.writeHead(200, { 'content-type': 'application/manifest+json', 'cache-control': 'no-store' });
      return res.end(JSON.stringify(m));
    }
    if (req.method === 'GET' && ARQUIVOS[url.pathname]) {
      const [nome, tipo, origem] = ARQUIVOS[url.pathname];
      let corpo;
      try { corpo = fs.readFileSync(path.join(origem === 'extra' ? pastaExtra : pasta, nome)); } catch { return json(res, 404, { erro: 'nao encontrado' }); }
      res.writeHead(200, { 'content-type': tipo, 'cache-control': 'no-cache',
        'content-security-policy': "default-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' data:; connect-src 'self'" });
      return res.end(corpo);
    }
    if (!url.pathname.startsWith('/api/')) return json(res, 404, { erro: 'nao encontrado' });

    const token = req.headers['x-token'] || url.searchParams.get('t') || '';
    if (bloqueado(ip)) return json(res, 429, { erro: 'muitas tentativas' });
    if (!igual(token, estado.token)) { erro(ip); await new Promise((r) => setTimeout(r, 400)); return json(res, 401, { erro: 'sem acesso' }); }

    try {
      if (req.method === 'GET' && url.pathname === '/api/estado') return json(res, 200, { abas: abas(), uso: uso() });
      if (req.method === 'GET' && url.pathname === '/api/chave') return json(res, 200, { publica: estado.vapid.publica });
      if (req.method === 'GET' && url.pathname === '/api/eventos') {
        res.writeHead(200, { 'content-type': 'text/event-stream', 'cache-control': 'no-store', connection: 'keep-alive' });
        res.write(`data: ${JSON.stringify({ abas: abas(), uso: uso() })}\n\n`);
        res.origem = url.searchParams.get('origem') === 'android' ? 'android' : 'web'; // o app Android se anuncia: conta como aparelho com avisos
        ouvintes.add(res);
        if (res.origem === 'android') aoAparelhos();
        const bat = setInterval(() => res.write(': \n\n'), 20000);
        req.on('close', () => { clearInterval(bat); ouvintes.delete(res); if (res.origem === 'android') aoAparelhos(); });
        return;
      }
      if (req.method === 'POST' && url.pathname === '/api/push') {
        const sub = await ler(req);
        if (!sub.endpoint || !/^https:\/\//.test(sub.endpoint)) return json(res, 400, { erro: 'assinatura invalida' });
        estado.assinaturas = [...estado.assinaturas.filter((s) => s.endpoint !== sub.endpoint), sub];
        salvar(); aoAparelhos();
        return json(res, 200, { ok: true });
      }
      if (req.method === 'POST' && url.pathname === '/api/push/remover') { // "desligar avisos neste celular"
        const sub = await ler(req);
        estado.assinaturas = estado.assinaturas.filter((s) => s.endpoint !== sub.endpoint);
        salvar(); aoAparelhos();
        return json(res, 200, { ok: true });
      }
      if (req.method === 'POST' && url.pathname === '/api/avisar') { // pedido do Claude (servidor MCP local): avisar os celulares
        const a = await ler(req);
        const titulo = String(a.titulo || 'CZAP A.I Workspace').slice(0, 80), corpo = String(a.texto || '').trim().slice(0, 160);
        if (!corpo) return json(res, 400, { erro: 'sem texto' });
        const agoraMs = Date.now(); avisosPedidos = avisosPedidos.filter((t) => agoraMs - t < 60000);
        if (avisosPedidos.length >= 10) return json(res, 429, { erro: 'muitos avisos em um minuto' });
        avisosPedidos.push(agoraMs);
        const ap = objeto.aparelhos();
        if (!ap.push && !ap.app) return json(res, 200, { ok: false, motivo: 'Nenhum celular com avisos ligados. No app do celular, toque em ⚙ e ligue Receber avisos.' });
        for (const o of ouvintes) if (o.origem === 'android') o.write(`data: ${JSON.stringify({ aviso: { titulo, corpo } })}\n\n`); // o app Android mostra por conta propria
        const r = ap.push ? await objeto.notificar({ titulo, corpo, tag: 'claude' }) : { enviados: 0, falhas: [] };
        return json(res, 200, { ok: true, push: r.enviados, app: ap.app, falhas: r.falhas.length });
      }
      if (req.method === 'POST' && url.pathname === '/api/comando') {
        const c = await ler(req);
        if (!TIPOS.includes(c.tipo) || (c.texto != null && (typeof c.texto !== 'string' || c.texto.length > 8000)) || (c.pergunta != null && (typeof c.pergunta !== 'string' || c.pergunta.length > 5000)) || (c.tipo === 'avisar' && typeof c.ligado !== 'boolean') || (c.tipo === 'escolher' && (typeof c.resposta !== 'string' || c.resposta.length > 500))) return json(res, 400, { erro: 'comando invalido' });
        await comando(c);
        return json(res, 200, { ok: true });
      }
    } catch (e) { return json(res, 500, { erro: String(e.message || e) }); }
    return json(res, 404, { erro: 'nao encontrado' });
  });

  const objeto = {
    servidor,
    // Avisa quem esta com a tela aberta, so se algo mudou.
    mudou() {
      const dados = JSON.stringify({ abas: abas(), uso: uso() });
      if (dados === ultimo) return;
      ultimo = dados;
      for (const r of ouvintes) r.write(`data: ${dados}\n\n`);
    },
    // Quantos celulares recebem avisos: assinaturas de push (iPhone/Chrome) e apps Android conectados.
    aparelhos: () => ({ push: estado.assinaturas.length, app: [...ouvintes].filter((r) => r.origem === 'android').length }),
    // Devolve { enviados, falhas: [{ status, motivo }] } (e registra as falhas: antes elas sumiam sem ninguem saber).
    async notificar({ titulo, corpo, tag }) {
      const msg = JSON.stringify({ titulo, corpo, tag });
      const mortas = [], falhas = [];
      let enviados = 0;
      await Promise.all(estado.assinaturas.map((s) => webpush.sendNotification(s, msg, { TTL: 3600, urgency: 'high' }).then(() => { enviados++; }).catch((e) => {
        if (e.statusCode === 404 || e.statusCode === 410) mortas.push(s.endpoint);
        const f = { status: e.statusCode || 0, motivo: String(e.body || e.message || e).slice(0, 160) };
        falhas.push(f); log(`aviso nao enviado (${new URL(s.endpoint).host}): ${f.status} ${f.motivo}`);
      })));
      if (mortas.length) { estado.assinaturas = estado.assinaturas.filter((s) => !mortas.includes(s.endpoint)); salvar(); aoAparelhos(); }
      return { enviados, falhas };
    },
    // host: '127.0.0.1' (so este computador) ou '0.0.0.0' (rede/Tailscale; quem pode entrar e decidido por classificar + redes)
    iniciar: (porta, host = '127.0.0.1') => new Promise((ok, falha) => { servidor.once('error', falha); servidor.listen(porta, host, () => ok(servidor.address().port)); }),
    parar() { for (const r of ouvintes) r.end(); servidor.close(); servidor.closeAllConnections?.(); },
  };
  return objeto;
}

function novoEstado() { return { token: novoToken(), vapid: (({ publicKey, privateKey }) => ({ publica: publicKey, privada: privateKey }))(webpush.generateVAPIDKeys()), assinaturas: [] }; }

module.exports = { criar, novoEstado, novoToken, classificar, enderecosDe };
