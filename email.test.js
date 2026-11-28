// Testa as regras do e-mail (quem pode receber, que anexo pode ir). IMAP/SMTP reais nao sao testados aqui.
const assert = require('assert');
const fs = require('fs');
const os = require('os');
const path = require('path');
const nodemailer = require('nodemailer');
const { enviar } = require('./email');

(async () => {
  const pasta = fs.mkdtempSync(path.join(os.tmpdir(), 'czap-email-'));
  fs.writeFileSync(path.join(pasta, 'memorial.pdf'), 'pdf');
  const cfg = { usuario: 'eu@czap.com.br', pastaTrabalho: pasta, envio: 'ligado', clientes: [{ nome: 'Alfa', email: 'compras@alfa.com.br' }] };
  const t = nodemailer.createTransport({ jsonTransport: true });
  const msg = { para: ['compras@alfa.com.br'], assunto: 'Memorial', texto: 'Segue.', anexos: ['memorial.pdf'] };

  const ok = await enviar(cfg, msg, t);
  assert.ok(ok.enviado);
  await assert.rejects(enviar({ ...cfg, envio: 'desligado' }, msg, t), /desligado/);
  await assert.rejects(enviar(cfg, { ...msg, para: ['estranho@x.com'] }, t), /Não é cliente cadastrado/);
  await assert.rejects(enviar(cfg, { ...msg, para: ['compras@alfa.com.br', 'estranho@x.com'] }, t), /estranho@x.com/, 'um fora basta para barrar');
  await assert.rejects(enviar(cfg, { ...msg, anexos: ['../../etc/hosts'] }, t), /fora da pasta|ENOENT/);
  await assert.rejects(enviar(cfg, { ...msg, texto: '' }, t), /Informe/);
  fs.rmSync(pasta, { recursive: true, force: true });
  console.log('email.test.js: tudo certo');
})().catch((e) => { console.error(e); process.exit(1); });

// mensagens de erro do login em portugues
{
  const { explicarErro } = require('./email');
  assert.match(explicarErro({ authenticationFailed: true, responseText: 'Invalid credentials' }), /senha estão incorretos/);
  assert.match(explicarErro({ code: 'EAUTH', response: '535 5.7.8 Authentication failed' }), /senha estão incorretos/);
  assert.match(explicarErro({ code: 'ENOTFOUND', message: 'getaddrinfo ENOTFOUND imap.x' }), /não achei o servidor/);
  assert.match(explicarErro({ code: 'ETIMEDOUT' }), /não respondeu/);
  console.log('email: erros em portugues ok');
}
