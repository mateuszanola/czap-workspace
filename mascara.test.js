const assert = require('assert');
const { acharMascaras } = require('./renderer/mascara');
const sep = '─'.repeat(80);

// tela inicial real: banner, linha em branco, caixa de entrada e aviso
const inicial = ['▐▛███▜▌   Claude Code v2.1.332', '▝▜█████▛▘  Sonnet 5.5 with high effort · Claude Ultra', '  ▘▘ ▝▝    ~/czap-workspace', '', '', sep, '❯ Try "fix typecheck errors"', sep, '  ⚠ Transcript saving is off', '', ''];
assert.deepStrictEqual(acharMascaras(inicial, false), { topo: [0, 3], base: 5 });
// conversa: banner ja rolou para fora; caixa continua la embaixo, com a linha de "processo" acima dela
const conversa = ['> resuma o relatório', '● Lendo os arquivos da pasta...', '✻ Pensando… (esc to interrupt)', '', sep, '❯ ', sep, '  ? for shortcuts'];
assert.deepStrictEqual(acharMascaras(conversa, false), { topo: null, base: 4 });
// permissao: a caixa e o dialogo, nao cobre
const dialogo = ['● Write(memorial.docx)', sep, 'Do you want to create memorial.docx?', '❯ 1. Yes', '  2. No'];
assert.deepStrictEqual(acharMascaras(dialogo, true), { topo: null, base: null });
assert.strictEqual(acharMascaras([sep, '❯ 1. Yes', '  2. No'], false).base, null, 'dialogo sem estado "precisa" tambem nao e coberto');
// o indicador de esforco acima da caixa tambem e coberto
assert.strictEqual(acharMascaras(['resposta', '                        ● high · /effort', sep, '❯ ', sep], false).base, 1);
// resposta com uma linha de tracos longa no meio do texto nao e confundida com a caixa
assert.strictEqual(acharMascaras(['texto', sep, 'mais texto', '', ''], false).base, null);
// pickers sem ❯ nao sao cobertos
assert.deepStrictEqual(acharMascaras(['Select a session', '  one', '  two'], false), { topo: null, base: null });
console.log('mascara.test.js: tudo certo');
