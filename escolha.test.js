const assert = require('assert');
const { escolherModelo } = require('./renderer/escolha');
const casos = [
  ['oi', 'haiku'], ['Olá!', 'haiku'], ['Resuma esse texto em 3 linhas', 'haiku'], ['O que é seletividade?', 'haiku'],
  ['Analise o relatório de arc flash e liste os pontos críticos', 'opus'],
  ['Revise a planilha de cargas e corrija as fórmulas', 'sonnet'],
  ['Gere o memorial descritivo do projeto Alfa', 'sonnet'],
  ['x'.repeat(1600), 'opus'], ['Traduza ' + 'a'.repeat(400), 'sonnet'],
];
for (const [t, m] of casos) assert.strictEqual(escolherModelo(t), m, t.slice(0, 40));
console.log('escolha.test.js: tudo certo');
