// Uso da conta Claude ao vivo (opcional, ligado em Configuracoes): le o token de acesso do login do Claude
// (somente leitura, so em memoria), pergunta o uso para a propria Anthropic e devolve sessao e semana.
// O token nunca e gravado, impresso ou enviado a outro endereco. Sem Electron; testado em usoaovivo.test.js.
const fs = require('fs');
const path = require('path');
const { execFile } = require('child_process');

const URL_USO = 'https://api.anthropic.com/api/oauth/usage';

function doKeychain() {
  return new Promise((ok) => execFile('security', ['find-generic-password', '-s', 'Claude Code-credentials', '-w'], { timeout: 10000 }, (err, out) => ok(err ? null : out)));
}

// Windows/Linux: <pasta do Claude>/.credentials.json. macOS (so desenvolvimento): tambem o chaveiro.
// Usa a primeira fonte com token valido; null = sem login legivel ou todos expirados.
async function lerToken({ plataforma = process.platform, claudeDir, agora = Date.now, lerArquivo = (p) => fs.readFileSync(p, 'utf8'), keychain = doKeychain } = {}) {
  const fontes = [async () => { try { return lerArquivo(path.join(claudeDir, '.credentials.json')); } catch { return null; } }];
  if (plataforma === 'darwin') fontes.push(keychain);
  for (const ler of fontes) {
    const bruto = await ler();
    if (!bruto) continue;
    let o;
    try { const j = JSON.parse(bruto); o = j.claudeAiOauth || j; } catch { continue; }
    if (typeof o.accessToken !== 'string' || !o.accessToken) continue;
    if (typeof o.expiresAt === 'number' && o.expiresAt <= agora() + 30e3) continue; // expirado: o Claude renova quando for usado
    return o.accessToken;
  }
  return null;
}

const epoch = (v) => { // aceita segundos, milissegundos ou texto ISO; devolve segundos
  if (typeof v === 'number') return v > 1e12 ? Math.floor(v / 1000) : Math.floor(v);
  const t = Date.parse(v);
  return Number.isFinite(t) ? Math.floor(t / 1000) : null;
};
function janela(w, escala) {
  if (!w || typeof w.utilization !== 'number') return null;
  const reinicia = epoch(w.resets_at);
  if (reinicia == null) return null;
  return { used_percentage: Math.min(100, Math.round(w.utilization * escala * 10) / 10), resets_at: reinicia };
}

// escala: 100 se a API manda fracao (0 a 1), 1 se ja manda porcentagem (0 a 100).
async function consultar(token, { buscar = fetch, escala = 1, agora = Date.now } = {}) {
  const r = await buscar(URL_USO, { headers: { authorization: `Bearer ${token}`, 'anthropic-beta': 'oauth-2025-04-20', accept: 'application/json', 'user-agent': 'czap-workspace' }, signal: AbortSignal.timeout(15000), redirect: 'error' }); // o token nunca segue um redirecionamento
  if (r.status === 401 || r.status === 403) return { negado: true };
  if (!r.ok) throw new Error(`HTTP ${r.status}`);
  const j = await r.json();
  return { sessao: janela(j.five_hour, escala), semana: janela(j.seven_day, escala), atualizadoEm: agora(), fonte: 'ao vivo' };
}

module.exports = { lerToken, consultar, janela, epoch };
