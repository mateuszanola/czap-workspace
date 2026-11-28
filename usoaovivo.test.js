// Testa a leitura do token e a consulta de uso com arquivos e rede falsos (nunca toca no login real).
const assert = require('assert');
const { lerToken, consultar, janela, epoch } = require('./usoaovivo');

(async () => {
  const agora = () => Date.UTC(2026, 10, 28, 12, 0, 0);
  const cred = (extra = {}) => JSON.stringify({ claudeAiOauth: { accessToken: 'tok-secreto', expiresAt: agora() + 3600e3, ...extra } });
  const arq = (txt) => () => { if (txt == null) throw new Error('ENOENT'); return txt; };

  // token: valido, expirado, sem arquivo, formato plano, lixo
  assert.strictEqual(await lerToken({ claudeDir: 'x', plataforma: 'win32', agora, lerArquivo: arq(cred()) }), 'tok-secreto');
  assert.strictEqual(await lerToken({ claudeDir: 'x', plataforma: 'win32', agora, lerArquivo: arq(cred({ expiresAt: agora() - 1 })) }), null, 'expirado');
  assert.strictEqual(await lerToken({ claudeDir: 'x', plataforma: 'win32', agora, lerArquivo: arq(null) }), null, 'sem arquivo');
  assert.strictEqual(await lerToken({ claudeDir: 'x', plataforma: 'win32', agora, lerArquivo: arq('{lixo') }), null);
  assert.strictEqual(await lerToken({ claudeDir: 'x', plataforma: 'win32', agora, lerArquivo: arq(JSON.stringify({ accessToken: 'plano' })) }), 'plano');
  // macOS: arquivo velho/expirado cai para o chaveiro; no Windows o chaveiro nem e consultado
  let consultouChaveiro = 0;
  const keychain = async () => { consultouChaveiro++; return cred({ accessToken: 'do-chaveiro' }); };
  assert.strictEqual(await lerToken({ claudeDir: 'x', plataforma: 'darwin', agora, lerArquivo: arq(cred({ expiresAt: 1 })), keychain }), 'do-chaveiro');
  assert.strictEqual(await lerToken({ claudeDir: 'x', plataforma: 'win32', agora, lerArquivo: arq(null), keychain }), null);
  assert.strictEqual(consultouChaveiro, 1);

  // datas e janelas
  assert.strictEqual(epoch('2026-11-28T21:59:59.578319+00:00'), Date.UTC(2026, 10, 28, 21, 59, 59) / 1000);
  assert.strictEqual(epoch(1900000000), 1900000000);
  assert.strictEqual(epoch(1900000000000), 1900000000, 'milissegundos');
  assert.strictEqual(epoch('nao e data'), null);
  assert.strictEqual(janela(null, 1), null);
  assert.deepStrictEqual(janela({ utilization: 0.37, resets_at: 1900000000 }, 100), { used_percentage: 37, resets_at: 1900000000 }, 'escala em fracao');
  assert.strictEqual(janela({ utilization: 250, resets_at: 1900000000 }, 1).used_percentage, 100, 'nunca passa de 100');

  // consulta: so o token vai no cabecalho e so para a Anthropic
  const chamadas = [];
  const ok = async (url, init) => { chamadas.push({ url, init }); return { ok: true, status: 200, json: async () => ({ five_hour: null, seven_day: { utilization: 77, resets_at: '2026-11-28T21:59:59+00:00' } }) }; };
  const u = await consultar('tok-secreto', { buscar: ok, agora });
  assert.strictEqual(u.sessao, null, 'sem janela de 5 h ativa');
  assert.strictEqual(u.semana.used_percentage, 77);
  assert.strictEqual(u.atualizadoEm, agora());
  assert.strictEqual(chamadas[0].url, 'https://api.anthropic.com/api/oauth/usage');
  assert.strictEqual(chamadas[0].init.headers.authorization, 'Bearer tok-secreto');
  assert.ok(!JSON.stringify(u).includes('tok-secreto'), 'o token nunca vai no resultado');
  assert.deepStrictEqual(await consultar('t', { buscar: async () => ({ ok: false, status: 401 }) }), { negado: true });
  await assert.rejects(consultar('t', { buscar: async () => ({ ok: false, status: 500 }) }), /HTTP 500/);
  console.log('usoaovivo.test.js: tudo certo');
})().catch((e) => { console.error(e); process.exit(1); });
