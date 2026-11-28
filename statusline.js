// Chamado pelo Claude Code a cada atualizacao da linha de status (via --settings).
// Guarda o uso da conta (sessao de 5 h e semana) em CZAP_USO e nao imprime nada.
const fs = require('fs');
let d = '';
process.stdin.on('data', (c) => { d += c; }).on('end', () => {
  try {
    const arq = process.env.CZAP_USO, r = JSON.parse(d).rate_limits;
    if (!arq || !r) return;
    const uso = { atualizadoEm: Date.now(), sessao: r.five_hour || null, semana: r.seven_day || null };
    fs.writeFileSync(`${arq}.tmp`, JSON.stringify(uso));
    fs.renameSync(`${arq}.tmp`, arq);
  } catch { /* linha de status nunca pode quebrar o Claude */ }
});
