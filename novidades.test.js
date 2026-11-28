// Novidades por versao: `npm test`
const assert = require('assert');
const { NOVIDADES, comparar, novidadesPara } = require('./renderer/novidades');
const pkg = require('./package.json');

assert.strictEqual(comparar('1.3.10', '1.3.9'), 1);
assert.strictEqual(comparar('1.3.5', '1.3.5'), 0);
assert.strictEqual(comparar('1.2.9', '1.3.0'), -1);
assert.deepStrictEqual(novidadesPara('1.3.4', '1.3.6').map((n) => n.versao), ['1.3.6', '1.3.5'], 'tudo que passou desde a ultima vista');
assert.deepStrictEqual(novidadesPara('1.3.6', '1.3.6'), [], 'mesma versao: nada a mostrar');
assert.deepStrictEqual(novidadesPara('', '1.3.6').map((n) => n.versao), ['1.3.6', '1.3.5'], 'sem registro: as 2 ultimas');
assert.deepStrictEqual(novidadesPara('1.3.5', '1.3.5'), []);
assert.ok(NOVIDADES.every((n) => n.itens.length), 'toda versao tem itens');
assert.ok(NOVIDADES.some((n) => n.versao === pkg.version), `a versao ${pkg.version} do package.json precisa ter novidades em renderer/novidades.js`);
console.log('novidades.test.js: tudo certo');
