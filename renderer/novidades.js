// O que mudou em cada versao, em linguagem simples. Na primeira abertura depois de atualizar, o programa mostra isto num aviso.
// Ao publicar uma versao nova: acrescente uma entrada NO TOPO (a versao tem que ser igual a do package.json).
(function (raiz) {
  const NOVIDADES = [
    { versao: '1.3.12', itens: [
      'WhatsApp: corrigida a trava que ainda fazia o Claude dizer "só leio e escrevo para clientes cadastrados". Agora ele lê todas as conversas, ouve áudios e abre anexos; só o envio continua restrito a clientes cadastrados.',
      'Quando um pedido de confirmação é negado ou fica sem resposta, o Claude agora explica que precisa do seu "Permitir" em vez de dizer que "não tem permissão".',
    ] },
    { versao: '1.3.11', itens: [
      'O Claude não recusa mais tarefas com seus arquivos dizendo que "não tem permissão": converter para PDF, criar, mover ou instalar uma ferramenta agora ele faz, e só pede o seu "sim" antes de alterar ou apagar o que já existe.',
    ] },
    { versao: '1.3.10', itens: [
      'WhatsApp: o Claude agora lê todas as conversas e o histórico, mesmo de quem não é cliente cadastrado. Para enviar mensagem, o contato continua precisando estar cadastrado.',
    ] },
    { versao: '1.3.9', itens: [
      'Dá para pedir ao Claude "me avise no celular quando terminar": ele manda a notificação pelo workspace, sem precisar de "Remote Control" nem de instalar nada.',
    ] },
    { versao: '1.3.8', itens: [
      'Avisos no celular: o sino do computador agora acompanha o celular (apagado quando nenhum celular tem os avisos ligados) e o clique volta a funcionar.',
      'Os avisos passaram a ser enviados mesmo com a janela do computador em foco, desde que o computador esteja parado.',
      'Novo botão Enviar aviso de teste (Conexões, Celular), que mostra se o aviso chegou ou o motivo de não chegar.',
      'O celular registra os avisos de novo a cada abertura, para não perdê-los quando o código é renovado.',
    ] },
    { versao: '1.3.7', itens: [
      'Celular: o botão do microfone fica vermelho e mostra "Ouvindo…" enquanto escuta, e explica o que fazer quando o microfone está bloqueado.',
      'App Android: o microfone usa a tela de voz do Android.',
      'O app do celular se reconecta sozinho ao voltar para ele (depois do microfone ou de outro app).',
    ] },
    { versao: '1.3.6', itens: [
      'Ao atualizar, a primeira abertura mostra um aviso com o que mudou (este aqui).',
      'A versão do programa aparece no rodapé. Clique nela para ver as novidades de novo.',
    ] },
    { versao: '1.3.5', itens: [
      'O e-mail agora mantém a senha guardada depois de fechar o programa. Digite a senha uma vez de novo em Conexões e clique em Entrar.',
      'Se a senha guardada não puder ser lida, o painel de e-mail avisa e pede para digitar de novo.',
    ] },
    { versao: '1.3.4', itens: [
      'WhatsApp: novo botão Verificar histórico (em Conexões) e a opção "Já conversa comigo no WhatsApp" no cadastro do cliente, para liberar o envio quando o histórico não veio do celular.',
      'A atualização do programa ficou mais confiável e deixa um registro do que aconteceu.',
    ] },
    { versao: '1.3.3', itens: ['O ícone da CZAP nas respostas se mexe conforme o que o Claude está fazendo: pensando, usando uma ferramenta, escrevendo ou esperando você.'] },
    { versao: '1.3.2', itens: [
      'No celular, o botão Conectar de novo lê o QR sem sair do app.',
      'Dá para renomear uma conversa (lápis ao lado do nome ou dois cliques na lista).',
    ] },
    { versao: '1.3.1', itens: [
      'O programa avisa quando há uma versão nova e atualiza com um clique.',
      'E-mail: botão Entrar que confere a senha na hora.',
      'O programa passou a se chamar CZAP A.I Workspace.',
    ] },
  ];
  // -1, 0, 1
  const comparar = (a, b) => { const x = String(a).split('.').map(Number), y = String(b).split('.').map(Number); for (let i = 0; i < 3; i++) { if ((x[i] || 0) !== (y[i] || 0)) return (x[i] || 0) < (y[i] || 0) ? -1 : 1; } return 0; };
  // O que mostrar: tudo que e mais novo que a ultima versao vista (ate a atual); sem registro, as 2 ultimas.
  function novidadesPara(ultimaVista, atual, max = 4) {
    const ate = NOVIDADES.filter((n) => comparar(n.versao, atual) <= 0);
    const novas = ultimaVista ? ate.filter((n) => comparar(n.versao, ultimaVista) > 0) : ate.slice(0, 2);
    return novas.slice(0, max);
  }
  const api = { NOVIDADES, comparar, novidadesPara };
  if (typeof module !== 'undefined') module.exports = api; else raiz.novidades = api;
})(typeof window !== 'undefined' ? window : globalThis);
