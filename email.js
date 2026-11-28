// E-mail comercial (Locaweb ou qualquer IMAP/SMTP): listar, ler, baixar anexo e enviar.
// Sem Electron; usado pelo servidor MCP (mcp-email.js) e pelo "Testar conexao".
const fs = require('fs');
const path = require('path');
const { ImapFlow } = require('imapflow');
const { simpleParser } = require('mailparser');
const nodemailer = require('nodemailer');
const pol = require('./politica');

const MAX_TEXTO = 20000;

// Padroes da Locaweb (confirme no painel da conta, em E-mail > Configurações de acesso).
const LOCAWEB = { imap: { host: 'imap.email-ssl.com.br', port: 993 }, smtp: { host: 'email-ssl.com.br', port: 465 } };

// Sempre com TLS: porta 993 direto; outra porta exige STARTTLS (nada de senha em texto puro).
const abrir = (cfg) => new ImapFlow({
  host: cfg.imap.host, port: cfg.imap.port, secure: cfg.imap.port === 993, doSTARTTLS: cfg.imap.port !== 993 ? true : undefined,
  auth: { user: cfg.usuario, pass: cfg.senha }, logger: false,
});

async function comPasta(cfg, pasta, fn) {
  const c = abrir(cfg);
  await c.connect();
  try {
    const trava = await c.getMailboxLock(pasta || 'INBOX');
    try { return await fn(c); } finally { trava.release(); }
  } finally { await c.logout().catch(() => {}); }
}

// Mensagem em portugues para o que o servidor respondeu (senha errada, servidor errado, sem internet...).
function explicarErro(e) {
  const t = `${e?.authenticationFailed ? 'AUTH ' : ''}${e?.responseText || ''} ${e?.response || ''} ${e?.code || ''} ${e?.message || ''}`;
  if (/AUTH|authenticat|credential|invalid login|LOGIN failed|535|534|password/i.test(t)) return 'o e-mail ou a senha estão incorretos.';
  if (/ENOTFOUND|EAI_AGAIN/i.test(t)) return 'não achei o servidor. Confira o nome em Servidores ou a internet.';
  if (/ETIMEDOUT|ECONNREFUSED|ECONNRESET|timeout|EHOSTUNREACH/i.test(t)) return 'o servidor não respondeu. Confira a internet e a porta em Servidores.';
  if (/certificate|TLS|SSL/i.test(t)) return 'o servidor usa uma segurança diferente (certificado/TLS). Confira o servidor e a porta.';
  return String(e?.responseText || e?.response || e?.message || e);
}
const comPrazo = (p, ms = 25000) => Promise.race([p, new Promise((_, rej) => setTimeout(() => rej(Object.assign(new Error('timeout'), { code: 'ETIMEDOUT' })), ms))]);
// Confere a senha antes de guardar: { leitura, envio }, cada um null (ok) ou o motivo.
async function diagnosticar(cfg) {
  const r = { leitura: null, envio: null };
  try { const c = abrir(cfg); await comPrazo(c.connect()); await c.logout().catch(() => {}); } catch (e) { r.leitura = explicarErro(e); }
  try { await comPrazo(nodemailer.createTransport(transporteOpts(cfg)).verify()); } catch (e) { r.envio = explicarErro(e); }
  return r;
}

// Quem manda ou recebe e cliente cadastrado? (regra de leitura)
// Na caixa de entrada vale quem ENVIA (cliente em copia nao basta: um estranho poderia incluir um cliente so para passar);
// nas pastas de enviados vale quem RECEBE.
const ehEnviados = (pasta) => /enviad|sent/i.test(String(pasta || ''));
function liberado(cfg, { de, para }, pasta) {
  return cfg.leitura === 'tudo' || (ehEnviados(pasta) ? para : de).some((e) => pol.clientePorEmail(cfg.clientes, e));
}
const lista = (a) => (a || []).map((x) => x.address).filter(Boolean);

async function listar(cfg, { pasta = 'INBOX', de, assunto, dias = 30, limite = 20 } = {}) {
  return comPasta(cfg, pasta, async (c) => {
    const busca = { since: new Date(Date.now() - dias * 864e5) };
    if (de) busca.from = de;
    if (assunto) busca.subject = assunto;
    const uids = (await c.search(busca, { uid: true })).slice(-200);
    const saida = [];
    for await (const m of c.fetch(uids, { uid: true, envelope: true, flags: true, bodyStructure: true }, { uid: true })) {
      if (!liberado(cfg, { de: lista(m.envelope.from), para: lista(m.envelope.to) }, pasta)) continue;
      saida.push({
        uid: m.uid, data: m.envelope.date, de: lista(m.envelope.from).join(', '), assunto: m.envelope.subject || '',
        naoLido: !m.flags.has('\\Seen'), anexos: contarAnexos(m.bodyStructure),
      });
    }
    return saida.sort((a, b) => b.uid - a.uid).slice(0, limite);
  });
}
function contarAnexos(no) {
  if (!no) return 0;
  return (no.disposition === 'attachment' ? 1 : 0) + (no.childNodes || []).reduce((s, f) => s + contarAnexos(f), 0);
}

async function baixarMensagem(cfg, pasta, uid) {
  return comPasta(cfg, pasta, async (c) => {
    const m = await c.fetchOne(String(uid), { source: true }, { uid: true });
    if (!m) throw new Error('Mensagem não encontrada.');
    const p = await simpleParser(m.source);
    if (!liberado(cfg, { de: lista(p.from?.value), para: lista(p.to?.value) }, pasta)) throw new Error('Esta mensagem não é de um cliente cadastrado.');
    return p;
  });
}

async function ler(cfg, { pasta = 'INBOX', uid }) {
  const p = await baixarMensagem(cfg, pasta, uid);
  const texto = (p.text || '').trim();
  return {
    de: p.from?.text, para: p.to?.text, data: p.date, assunto: p.subject,
    texto: texto.slice(0, MAX_TEXTO), cortado: texto.length > MAX_TEXTO,
    anexos: p.attachments.map((a) => ({ nome: a.filename || 'anexo', tipo: a.contentType, bytes: a.size })),
  };
}

async function baixarAnexo(cfg, { pasta = 'INBOX', uid, nome }) {
  const p = await baixarMensagem(cfg, pasta, uid);
  const a = p.attachments.find((x) => x.filename === nome) || (p.attachments.length === 1 && !nome ? p.attachments[0] : null);
  if (!a) throw new Error(`Anexo não encontrado. Disponíveis: ${p.attachments.map((x) => x.filename).join(', ') || 'nenhum'}`);
  fs.mkdirSync(cfg.pastaAnexos, { recursive: true });
  const alvo = pol.nomeLivre(cfg.pastaAnexos, a.filename);
  fs.writeFileSync(alvo, a.content);
  return { arquivo: alvo };
}

const transporteOpts = (cfg) => ({
  host: cfg.smtp.host, port: cfg.smtp.port, secure: cfg.smtp.port === 465, requireTLS: cfg.smtp.port !== 465,
  auth: { user: cfg.usuario, pass: cfg.senha },
});

// So para clientes cadastrados, so se o envio estiver ligado, e anexos so da pasta de trabalho.
async function enviar(cfg, { para, assunto, texto, anexos = [] }, transporte = nodemailer.createTransport(transporteOpts(cfg))) {
  if (cfg.envio !== 'ligado') throw new Error('O envio de e-mail está desligado em Conexões.');
  const destinos = [].concat(para);
  if (!destinos.length || !assunto || !texto) throw new Error('Informe destinatário, assunto e texto.');
  const fora = destinos.filter((d) => !pol.clientePorEmail(cfg.clientes, d));
  if (fora.length) throw new Error(`Não é cliente cadastrado: ${fora.join(', ')}. Cadastre em Conexões antes de enviar.`);
  const arquivos = anexos.map((a) => ({ path: pol.arquivoDaPasta(cfg.pastaTrabalho, a) }));
  const r = await transporte.sendMail({ from: cfg.usuario, to: destinos.map(pol.emailLimpo), subject: assunto, text: texto, attachments: arquivos });
  return { enviado: true, id: r.messageId };
}

module.exports = { LOCAWEB, explicarErro, diagnosticar, listar, ler, baixarAnexo, enviar };
