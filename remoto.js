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
  '/logo.svg': ['logo.svg', 'image/svg+xml', 'extra'], // vem de renderer/ (uma copia so)
  '/climb-selo.js': ['climb-selo.js', 'text/javascript; charset=utf-8', 'extra'],
};
const TIPOS = ['enviar', 'decidir', 'parar', 'nova', 'avisar', 'escolher'];
const MAX_CORPO = 64 * 1024;

function novoToken() { return crypto.randomBytes(24).toString('base64url'); }

function igual(a, b) {
  const x = Buffer.from(String(a)), y = Buffer.from(String(b));
  return x.length === y.length && crypto.timingSafeEqual(x, y);
}

// estado = { token, vapid:{publica,privada}, assinaturas:[...] }, guardado por quem chama (salvar).
function criar({ estado, salvar, abas, comando, pasta, pastaExtra = pasta, uso = () => null }) {
  webpush.setVapidDetails('https://czap.com.br', estado.vapid.publica, estado.vapid.privada);
  const ouvintes = new Set();
  let ultimo = '';

  const ler = (req) => new Promise((ok, erro) => {
    let n = 0; const partes = [];
    req.on('data', (c) => { n += c.length; if (n > MAX_CORPO) { erro(new Error('grande')); req.destroy(); } else partes.push(c); });
    req.on('end', () => { try { ok(JSON.parse(Buffer.concat(partes).toString() || '{}')); } catch (e) { erro(e); } });
    req.on('error', erro);
  });
  const json = (res, code, obj) => { res.writeHead(code, { 'content-type': 'application/json', 'cache-control': 'no-store' }); res.end(JSON.stringify(obj)); };

  const servidor = http.createServer(async (req, res) => {
    const url = new URL(req.url, 'http://x');
    res.setHeader('x-content-type-options', 'nosniff');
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
    if (!igual(token, estado.token)) { await new Promise((r) => setTimeout(r, 400)); return json(res, 401, { erro: 'sem acesso' }); }

    try {
      if (req.method === 'GET' && url.pathname === '/api/estado') return json(res, 200, { abas: abas(), uso: uso() });
      if (req.method === 'GET' && url.pathname === '/api/chave') return json(res, 200, { publica: estado.vapid.publica });
      if (req.method === 'GET' && url.pathname === '/api/eventos') {
        res.writeHead(200, { 'content-type': 'text/event-stream', 'cache-control': 'no-store', connection: 'keep-alive' });
        res.write(`data: ${JSON.stringify({ abas: abas(), uso: uso() })}\n\n`);
        ouvintes.add(res);
        const bat = setInterval(() => res.write(': \n\n'), 20000);
        req.on('close', () => { clearInterval(bat); ouvintes.delete(res); });
        return;
      }
      if (req.method === 'POST' && url.pathname === '/api/push') {
        const sub = await ler(req);
        if (!sub.endpoint || !/^https:\/\//.test(sub.endpoint)) return json(res, 400, { erro: 'assinatura invalida' });
        estado.assinaturas = [...estado.assinaturas.filter((s) => s.endpoint !== sub.endpoint), sub];
        salvar();
        return json(res, 200, { ok: true });
      }
      if (req.method === 'POST' && url.pathname === '/api/push/remover') { // "desligar avisos neste celular"
        const sub = await ler(req);
        estado.assinaturas = estado.assinaturas.filter((s) => s.endpoint !== sub.endpoint);
        salvar();
        return json(res, 200, { ok: true });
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

  return {
    servidor,
    // Avisa quem esta com a tela aberta, so se algo mudou.
    mudou() {
      const dados = JSON.stringify({ abas: abas(), uso: uso() });
      if (dados === ultimo) return;
      ultimo = dados;
      for (const r of ouvintes) r.write(`data: ${dados}\n\n`);
    },
    async notificar({ titulo, corpo, tag }) {
      const msg = JSON.stringify({ titulo, corpo, tag });
      const mortas = [];
      await Promise.all(estado.assinaturas.map((s) => webpush.sendNotification(s, msg, { TTL: 3600 }).catch((e) => {
        if (e.statusCode === 404 || e.statusCode === 410) mortas.push(s.endpoint);
      })));
      if (mortas.length) { estado.assinaturas = estado.assinaturas.filter((s) => !mortas.includes(s.endpoint)); salvar(); }
    },
    iniciar: (porta) => new Promise((ok, erro) => { servidor.once('error', erro); servidor.listen(porta, '127.0.0.1', () => ok(servidor.address().port)); }),
    parar() { for (const r of ouvintes) r.end(); servidor.close(); servidor.closeAllConnections?.(); },
  };
}

function novoEstado() { return { token: novoToken(), vapid: (({ publicKey, privateKey }) => ({ publica: publicKey, privada: privateKey }))(webpush.generateVAPIDKeys()), assinaturas: [] }; }

module.exports = { criar, novoEstado, novoToken };
