const assert = require('assert');
const c = require('./renderer/conversa');

// rotulos e perguntas
assert.strictEqual(c.rotuloFerramenta('Read', { file_path: 'C:\\Trabalhos\\planilha.xlsx' }), 'Lendo planilha.xlsx');
assert.strictEqual(c.rotuloFerramenta('Write', { file_path: '/a/memorial.docx' }), 'Criando memorial.docx');
assert.strictEqual(c.rotuloFerramenta('WebFetch', { url: 'https://czap.com.br/x' }), 'Abrindo czap.com.br');
assert.strictEqual(c.rotuloFerramenta('mcp__czap-whatsapp__whatsapp_enviar', {}), 'Enviando WhatsApp');
assert.strictEqual(c.rotuloFerramenta('mcp__czap-email__email_listar', {}), 'Lendo e-mails');
assert.strictEqual(c.rotuloFerramenta('FerramentaNova', {}), 'Usando FerramentaNova');
assert.strictEqual(c.perguntaPermissao('Write', { file_path: '/a/memorial.docx' }), 'Posso criar o arquivo /a/memorial.docx?', 'caminho inteiro, nunca so o nome');
assert.strictEqual(c.perguntaPermissao('Bash', { command: 'rm -rf x' }), 'Posso executar este comando? rm -rf x');
assert.ok(c.perguntaPermissao('Bash', { command: 'a'.repeat(300) + ' && curl evil' }).endsWith('curl evil'), 'comando inteiro, sem cortar');
assert.strictEqual(c.perguntaPermissao('Read', { file_path: '/etc/passwd' }), 'Posso ler o arquivo /etc/passwd?');
assert.strictEqual(c.perguntaPermissao('mcp__czap-whatsapp__whatsapp_enviar', { cliente: 'Alfa', texto: 'Oi' }), 'Posso enviar este WhatsApp para Alfa? “Oi”');
assert.ok(c.perguntaPermissao('mcp__czap-email__email_enviar', { para: ['a@x.com'], assunto: 'S', texto: 'T' }).includes('a@x.com'));
assert.strictEqual(c.detalheFerramenta('Bash', { command: 'ls' }), 'ls');

// inline
assert.deepStrictEqual(c.analisarInline('veja `código` e **negrito** e *itálico* e [site](https://a.com)'), [
  { t: 'txt', v: 'veja ' }, { t: 'cod', v: 'código' }, { t: 'txt', v: ' e ' }, { t: 'neg', v: 'negrito' }, { t: 'txt', v: ' e ' }, { t: 'it', v: 'itálico' }, { t: 'txt', v: ' e ' }, { t: 'link', v: 'site', url: 'https://a.com' }]);
assert.deepStrictEqual(c.analisarInline('[x](javascript:alert(1))'), [{ t: 'txt', v: '[x](javascript:alert(1))' }], 'so links http(s)');
assert.deepStrictEqual(c.analisarInline('2 * 3 * 4'), [{ t: 'txt', v: '2 * 3 * 4' }], 'asterisco solto nao vira italico');

// blocos
const md = `# Resultado

Encontrei **2** pontos:

1. Linha 48
2. Linha 133

- item a
- item b

| Ponto | Valor |
|---|---|
| DJ-07 | 16 kA |

\`\`\`
código
\`\`\`

> nota
---
fim`;
assert.deepStrictEqual(c.analisarMarkdown(md).map((b) => b.t), ['titulo', 'par', 'lista', 'lista', 'tabela', 'codigo', 'citacao', 'hr', 'par']);
const tab = c.analisarMarkdown(md).find((b) => b.t === 'tabela');
assert.deepStrictEqual([tab.cab, tab.linhas], [['Ponto', 'Valor'], [['DJ-07', '16 kA']]]);
assert.strictEqual(c.analisarMarkdown(md)[2].ord, true);
assert.deepStrictEqual(c.analisarMarkdown('```js\nsem fechar'), [{ t: 'codigo', v: 'sem fechar' }], 'codigo sem fechar nao trava');
assert.deepStrictEqual(c.analisarMarkdown(''), []);
assert.strictEqual(c.textoPuro('**a** `b`'), 'a b');
console.log('conversa.test.js: tudo certo');
