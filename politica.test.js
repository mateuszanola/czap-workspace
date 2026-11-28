const assert = require('assert');
const fs = require('fs');
const os = require('os');
const path = require('path');
const p = require('./politica');

const clientes = [{ nome: 'Alfa Energia', whatsapp: '(11) 98765-4321', email: 'Compras@Alfa.com.br' }];
assert.strictEqual(p.numero('(11) 98765-4321'), '5511987654321');
assert.ok(p.mesmoNumero('11987654321', '+55 11 98765-4321'));
assert.ok(p.mesmoNumero('1187654321', '5511987654321'), 'com e sem o 9');
assert.ok(!p.mesmoNumero('11987654321', '11987654322'));
assert.ok(!p.mesmoNumero('', '11987654321'));
assert.ok(p.clientePorEmail(clientes, 'Fulano <compras@alfa.com.br>'));
assert.ok(!p.clientePorEmail(clientes, 'outro@alfa.com.br'));
assert.ok(p.clientePorNumero(clientes, '5511987654321@s.whatsapp.net'));
assert.strictEqual(p.clientePorNome(clientes, 'alfa').length, 1);
assert.strictEqual(p.clientePorNome(clientes, '').length, 0);

const raiz = fs.mkdtempSync(path.join(os.tmpdir(), 'czap-pol-'));
const pasta = path.join(raiz, 'trab'); fs.mkdirSync(pasta);
fs.writeFileSync(path.join(pasta, 'a.pdf'), 'x'); fs.writeFileSync(path.join(raiz, 'segredo.txt'), 's');
fs.symlinkSync(path.join(raiz, 'segredo.txt'), path.join(pasta, 'atalho.txt'));
assert.ok(p.arquivoDaPasta(pasta, 'a.pdf').endsWith('a.pdf'));
assert.throws(() => p.arquivoDaPasta(pasta, '../segredo.txt'), /fora da pasta/);
assert.throws(() => p.arquivoDaPasta(pasta, 'atalho.txt'), /fora da pasta/, 'atalho que aponta para fora');
assert.throws(() => p.arquivoDaPasta(pasta, process.platform === 'win32' ? 'C:\\Windows\\win.ini' : '/etc/hosts'), /fora da pasta/);

assert.strictEqual(path.basename(p.nomeLivre(pasta, '../../x:y.pdf')), 'x_y.pdf');
assert.strictEqual(path.basename(p.nomeLivre(pasta, 'a.pdf')), 'a (1).pdf', 'nao sobrescreve');
fs.rmSync(raiz, { recursive: true, force: true });
console.log('politica.test.js: tudo certo');
