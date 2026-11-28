// Acha, na tela do Claude Code, o banner (mascote + versao) e a caixa de entrada dele, para o workspace cobrir os dois:
// a conversa fica so com respostas e processos, e quem escreve e a caixa de mensagem do workspace.
// Carregado na tela (window.acharMascaras) e nos testes (require).
(function (raiz) {
  const SEPARADOR = /^[─━]{20,}$/;
  // linhas = texto de cada linha visivel; precisa = o Claude esta pedindo permissao (a caixa vira o dialogo e fica visivel)
  function acharMascaras(linhas, precisa) {
    let topo = null, base = null;
    // Banner: a linha "Claude Code vX.Y.Z" fica nas primeiras linhas; o mascote ocupa essa linha e as duas seguintes (mais uma em branco).
    for (let i = 0; i < Math.min(12, linhas.length); i++) {
      if (/Claude Code v\d/.test(linhas[i])) { topo = [i, Math.min(linhas.length - 1, i + 3)]; break; }
    }
    // Caixa de entrada: linha de ─ cheia, depois "❯ ...". Dialogo de permissao ("❯ 1. Yes") nunca e coberto.
    if (!precisa) {
      for (let i = linhas.length - 2; i >= 0; i--) {
        if (SEPARADOR.test(linhas[i].trim()) && /^\s*[❯>]/.test(linhas[i + 1]) && !/^\s*[❯>]\s*\d+[.)]/.test(linhas[i + 1])) {
          base = i;
          // indicador de esforco ("● high · /effort") fica numa linha colada acima da caixa
          if (i > 0 && /\/effort\s*$/.test(linhas[i - 1].trim())) base = i - 1;
          break;
        }
      }
    }
    return { topo, base };
  }
  if (typeof module !== 'undefined') module.exports = { acharMascaras };
  else raiz.acharMascaras = acharMascaras;
})(this);
