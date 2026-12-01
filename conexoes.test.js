const assert = require('assert');
const fs = require('fs');
const os = require('os');
const path = require('path');
const { preparar } = require('./conexoes');

const raiz = fs.mkdtempSync(path.join(os.tmpdir(), 'czap-cx-'));
const dados = path.join(raiz, 'dados');
const base = { dados, exe: 'C:\\Program Files\\CZAP Workspace\\CZAP Workspace.exe', raiz: 'C:\\app\\resources\\app.asar', pastaMae: raiz, instrucoesBase: '# Base\n' };
const clientes = [{ nome: 'Alfa Energia', whatsapp: '(11) 98765-4321', email: 'compras@alfa.com.br', grupo: 'Obra Alfa' }];

// nada configurado: so as instrucoes de base, sem servidores
let r = preparar({ ...base, integ: { clientes } });
assert.deepStrictEqual(r.extras, []);
assert.strictEqual(fs.readFileSync(r.instrucoes, 'utf8'), '# Base\n');
assert.deepStrictEqual(r.permitir, []);

// os dois ligados
const integ = { clientes, email: { usuario: 'eu@czap.com.br', senhaCripto: 'x', imap: { host: 'h', port: 993 }, smtp: { host: 's', port: 465 }, leitura: 'clientes', envio: 'desligado' }, whatsapp: { ativo: true, token: 'tok', porta: 18081, leitura: 'clientes', envio: 'desligado' } };
r = preparar({ ...base, integ });
const mcp = JSON.parse(fs.readFileSync(r.extras[1], 'utf8')).mcpServers;
assert.deepStrictEqual(Object.keys(mcp), ['czap-email', 'czap-whatsapp']);
assert.strictEqual(mcp['czap-email'].command, 'C:/Program Files/CZAP Workspace/CZAP Workspace.exe', 'barras normais');
assert.strictEqual(mcp['czap-email'].env.CZAP_EMAIL_SENHA, '${CZAP_EMAIL_SENHA}', 'senha so por variavel de ambiente');
const tudo = ['email-mcp.json', 'wa-mcp.json', 'mcp.json', 'instrucoes-geradas.md'].map((f) => fs.readFileSync(path.join(dados, f), 'utf8')).join('\n');
assert.ok(!tudo.includes('tok"') && !tudo.includes('"senha'), 'nenhum segredo em arquivo');
assert.ok(tudo.includes('Alfa Energia') && tudo.includes('Não enviei por segurança do número'));
assert.deepStrictEqual(r.permitir.length, 4, 'leitura liberada, envio e download sempre perguntam');
assert.ok(!r.permitir.some((p) => /enviar|baixar/.test(p)));

// so o WhatsApp
r = preparar({ ...base, integ: { ...integ, email: undefined } });
assert.deepStrictEqual(Object.keys(JSON.parse(fs.readFileSync(r.extras[1], 'utf8')).mcpServers), ['czap-whatsapp']);
assert.ok(r.permitir.every((p) => p.includes('whatsapp')));
// a instrucao nao pode proibir a leitura de quem nao e cliente (a ferramenta le tudo; so o envio exige cadastro)
const instr = fs.readFileSync(r.instrucoes, 'utf8');
assert.ok(!/Só leia e escreva/.test(instr), 'instrucao nao restringe a leitura');
assert.match(instr, /todas as conversas do WhatsApp, cadastradas ou não/);
fs.rmSync(raiz, { recursive: true, force: true });
console.log('conexoes.test.js: tudo certo');

// celular ativo: o Claude ganha a ferramenta avisar_celular (e nao precisa do "Remote Control" do Claude Code)
{
  const dados2 = fs.mkdtempSync(path.join(os.tmpdir(), 'czap-cel-'));
  const r = preparar({ dados: dados2, exe: 'C:\\App\\app.exe', raiz: 'C:\\App\\resources\\app.asar', pastaMae: raiz, integ: { clientes: [], celular: { ativo: true, porta: 8787, token: 'tok-celular-1234567890' } }, instrucoesBase: 'BASE' });
  const mcp2 = JSON.parse(fs.readFileSync(r.extras[1], 'utf8')).mcpServers;
  assert.deepStrictEqual(Object.keys(mcp2), ['czap-avisos']);
  assert.strictEqual(mcp2['czap-avisos'].env.CZAP_CEL_TOKEN, '${CZAP_CEL_TOKEN}', 'o codigo vai por variavel, nunca em arquivo');
  assert.ok(!fs.readFileSync(path.join(dados2, 'cel-mcp.json'), 'utf8').includes('tok-celular'), 'sem codigo no arquivo');
  assert.deepStrictEqual(r.permitir, ['mcp__czap-avisos__avisar_celular']);
  assert.match(fs.readFileSync(r.instrucoes, 'utf8'), /avisar_celular/);
  assert.ok(!preparar({ dados: dados2, exe: 'x', raiz: 'y', pastaMae: raiz, integ: { clientes: [] }, instrucoesBase: 'BASE' }).permitir.length, 'sem celular, sem a ferramenta');
  console.log('conexoes: avisar_celular ok');
}
