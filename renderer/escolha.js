// Escolha automatica do modelo a partir do pedido. Sem chamada de rede: so regras simples e baratas.
// Carregado na tela (window.escolherModelo) e nos testes (require).
(function (raiz) {
  const PESADO = /arc ?flash|coordena[cç][aã]o|estudo de|an[aá]lis[ea]|audit|debug|depur|refator|migra|arquitet|investig|diagn[oó]stic|compar[ea]|otimiz|dimension/i;
  const LEVE = /^\s*(oi|ol[aá]|bom dia|boa tarde|boa noite|obrigad[oa]|ok|sim|n[aã]o)(?=[\s.,!?]|$)|\btraduz|\bresum(a|e|ir)\b|\breescrev|\bcorrij[ao] (o )?(texto|ortografia)|\bo que (é|e|significa)(?=[\s.,!?]|$)|\bformate|\brenomei|\blist[ea] (os )?arquivos/i;
  function escolherModelo(texto) {
    const n = texto.trim().length;
    if (LEVE.test(texto) && n < 220) return 'haiku';
    if (PESADO.test(texto) || n > 1500) return 'opus';
    return 'sonnet';
  }
  if (typeof module !== 'undefined') module.exports = { escolherModelo };
  else raiz.escolherModelo = escolherModelo;
})(this);
