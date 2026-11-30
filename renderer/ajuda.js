// Guia de uso (botao "?"). Cada topico: { secao, titulo, texto: [linhas] }; linha com "- " no inicio vira item de lista.
window.AJUDA = [
  { secao: 'Primeiros passos', titulo: 'Escolher a pasta de trabalho', texto: [
    'Na primeira vez o programa pede a pasta onde ficam os seus trabalhos. Escolha a pasta mãe dos projetos: o Claude abre sempre nela e enxerga todas as subpastas.',
    'Para trocar depois: Configurações, Pasta de trabalho, Alterar. A nova pasta vale para as próximas conversas.'] },
  { secao: 'Primeiros passos', titulo: 'Conversar com o Claude', texto: [
    '- Escreva na caixa de baixo e aperte Enter. Shift+Enter quebra a linha sem enviar.',
    '- Arraste um arquivo para o terminal (ou use o clipe) para inserir o caminho dele.',
    '- Cada conversa é uma aba na coluna da esquerda. Use + Nova conversa, ou Ctrl+T.',
    '- O LED mostra o estado: verde piscando é trabalhando, verde fixo é pronto, âmbar é precisa de você, cinza é encerrada.',
    '- Ao abrir o programa, a logo da CZAP aparece animada e voa para o topo. Clique ou tecle qualquer coisa para pular.'] },
  { secao: 'Primeiros passos', titulo: 'Sino: avisos no celular', texto: [
    'O sino, ao lado do nome da conversa, liga ou desliga os avisos no celular só daquela conversa. Com o sino ligado, o celular recebe um aviso quando a tarefa termina ou quando o Claude precisa da sua resposta.',
    '- Sino com risco: avisos desligados nesta conversa.',
    '- O sino acompanha o celular: fica apagado (cortado) quando nenhum celular tem os avisos ligados. No app do celular, toque em ⚙ e ligue Receber avisos; o sino acende aqui sozinho. Clicar no sino apagado abre Conexões.',
    '- O aviso só vai para o celular quando você não está usando o computador (janela fora de foco ou computador parado há 45 segundos). Em Conexões, Celular, o botão Enviar aviso de teste confere se está funcionando.',
    'O aviso só é enviado quando você não está olhando o workspace.'] },
  { secao: 'Primeiros passos', titulo: 'A conversa em formato de chat', texto: [
    'As conversas com o Claude aparecem como num chat: o que você escreveu à direita, as respostas dele à esquerda, e os passos que ele faz (ler um arquivo, criar uma planilha…) em linhas discretas, com um ✓ quando terminam.',
    '- Toque em um passo para ver o detalhe (o comando ou o caminho do arquivo).',
    '- Quando o Claude faz uma pergunta com opções, ela aparece como um cartão na conversa: toque na opção. No celular, as perguntas simples também podem ser respondidas.',
    '- Respostas com listas e tabelas aparecem formatadas.',
    '- Quem prefere a tela original do Claude Code pode trocar em Configurações, Opções avançadas, Como mostrar as conversas do Claude: Terminal.',
    '- Em GPT (Codex) e Gemini a conversa continua no terminal.'] },
  { secao: 'Primeiros passos', titulo: 'Responder pedidos de permissão', texto: [
    'Quando o Claude quer criar, alterar ou apagar algo, aparece uma faixa âmbar acima da caixa de mensagem. Leia o que ele pede e toque em Sim, pode fazer ou Não.',
    'Isso também aparece no celular e chega como aviso, se você ligou o acesso pelo celular.'] },
  { secao: 'Primeiros passos', titulo: 'Nível de permissão e modo do Claude', texto: [
    'Ao lado do nome da conversa, o campo Permissão define o quanto o Claude pode fazer sem perguntar. Vale para a conversa aberta e vira o padrão das próximas.',
    '- Perguntar sempre: pede sua confirmação para criar, alterar ou rodar qualquer coisa (o mais seguro).',
    '- Aceitar edições de arquivos: edita e cria arquivos sem perguntar; o resto continua pedindo.',
    '- Automático: o Claude decide sozinho e só pergunta quando algo é arriscado.',
    '- Só planejar: ele estuda e monta um plano, sem alterar nada. Quando o plano estiver pronto, ele pergunta se pode executar.',
    'Enviar WhatsApp ou e-mail continua dependendo da sua confirmação nos modos que perguntam. Em Automático, confira com cuidado os pedidos de envio.'] },
  { secao: 'Primeiros passos', titulo: 'O ícone CZ da conversa', texto: [
    'O ícone da CZAP ao lado das respostas mostra o que o Claude está fazendo agora:',
    '- Barras laranja piscando: pensando.',
    '- Barras correndo em sentidos opostos: usando uma ferramenta (criando ou lendo arquivos, por exemplo).',
    '- Barras e C piscando rápido: escrevendo a resposta.',
    '- Barras em âmbar pulsando: esperando uma decisão sua.',
    '- Parado: terminou.'] },
  { secao: 'Primeiros passos', titulo: 'Novidades de cada versão', texto: [
    'Quando o programa é atualizado, a primeira abertura mostra um aviso com o que mudou. A versão aparece no rodapé; clique nela para ver as novidades de novo.'] },
  { secao: 'Primeiros passos', titulo: 'Renomear uma conversa', texto: [
    'Clique no nome da conversa (no alto) ou no lápis ao lado, digite o novo nome e aperte Enter. Também dá para clicar duas vezes na conversa, na lista da esquerda.'] },
  { secao: 'Primeiros passos', titulo: 'Suas conversas ficam salvas', texto: [
    'Ao fechar e abrir o programa, as conversas que estavam abertas voltam com o que já foi dito, e você continua de onde parou. Cada conversa só “acorda” o Claude quando você clica nela (isso poupa memória).',
    'Para não guardar nada, ligue em Configurações: Apagar o histórico de conversas ao fechar o programa.'] },
  { secao: 'Modelo e economia', titulo: 'Haiku, Sonnet e Opus', texto: [
    '- Haiku: rápido e econômico, para tarefas simples.',
    '- Sonnet: equilibrado, o padrão recomendado.',
    '- Opus: o mais potente, para tarefas difíceis; gasta mais.',
    'A escolha vale só para a conversa atual. O modelo das conversas novas fica em Configurações.'] },
  { secao: 'Modelo e economia', titulo: 'Modo Auto', texto: [
    'Ao lado de Opus, o botão Auto escolhe o modelo a cada pedido, pelo que você escreveu:',
    '- Pedidos curtos e simples (oi, resuma, traduza, o que é) vão no Haiku.',
    '- Análises, estudos, arc flash, coordenação, depuração e textos muito longos vão no Opus.',
    '- O resto vai no Sonnet.',
    'O botão mostra o modelo em uso ("agora: Sonnet"). Para fixar um modelo, toque nele.'] },
  { secao: 'Modelo e economia', titulo: 'Parar, Começar do zero, Resumir e Abrir conversa antiga', texto: [
    '- Parar: interrompe o que o Claude está fazendo (ou tecle Esc).',
    '- Começar do zero: apaga o que foi dito nesta conversa e começa de novo. Economiza tokens.',
    '- Resumir conversa: compacta o histórico e gasta menos daí para frente.',
    '- Abrir conversa antiga: lista as conversas de antes desta pasta, com as mensagens, para você continuar (precisa do histórico guardado).',
    'O botão Parar só aparece enquanto o Claude está trabalhando.'] },
  { secao: 'Modelo e economia', titulo: 'Uso da conta (sessão e semana)', texto: [
    'Na coluna da esquerda, Uso da conta mostra o plano da sua assinatura (por exemplo, Max 20x) e quanto do limite dele já foi usado: a sessão de 5 horas e a semana, com a hora em que reiniciam.',
    'Por padrão os números vêm do próprio Claude e mudam a cada resposta dele. Para ver ao vivo, ligue Atualizar o uso da conta ao vivo em Configurações, Opções avançadas: o workspace lê (só leitura) o token do login do Claude e consulta a Anthropic a cada 2 minutos, sem gravar nem mostrar o token.',
    'Passe o mouse para ver a hora da última leitura. Em 90% ou mais a barra fica vermelha.',
    'Se aparecer "nenhuma janela ativa", você ainda não usou nesta janela de tempo.',
    'O contador e o plano seguem a IA da conversa aberta. Com GPT (Codex) ou Gemini o contador não existe (cada programa mostra o limite dele); o plano aparece quando o programa informa.'] },
  { secao: 'Modelo e economia', titulo: 'Gastar menos tokens', texto: [
    'O workspace gasta o mesmo que o Claude Code no terminal: ele só abre o programa, sem chamar modelos por conta própria.',
    '- Use o Auto ou o Haiku para pedidos simples; guarde o Opus para o que for difícil.',
    '- Começar do zero e Resumir conversa deixam o contexto pequeno. Faça isso ao trocar de assunto.',
    '- Peça direto o que precisa, em uma mensagem só, e cite o arquivo ou a aba da planilha.',
    '- O Claude já recebe regras de economia: respostas objetivas, busca antes de ler arquivo grande e scripts curtos para dados grandes.',
    '- WhatsApp e e-mail só entram na conversa (e só somam um pouco de contexto) quando você conecta cada um em Conexões.'] },
  { secao: 'Modelo e economia', titulo: 'IA e login: Claude, GPT ou Gemini', texto: [
    'Em Configurações, IA e login, escolha qual IA as conversas novas usam: Claude, GPT (Codex) ou Gemini. Cada uma tem o seu próprio login.',
    '- Entrar / trocar conta: abre uma aba com o login do programa escolhido. Siga as instruções que aparecerem (normalmente abre o navegador). Quando terminar, feche a aba.',
    '- Sair da conta: sai do login atual (o Gemini não tem esse comando).',
    '- O programa da IA precisa estar instalado no computador. A tela avisa se não estiver e mostra como instalar.',
    '- Em GPT e Gemini você pode informar o nome do modelo, ou deixar vazio para o padrão.',
    'Modelo Auto, uso da conta, WhatsApp, e-mail e as regras do CZAP só funcionam com o Claude. Conversas já abertas continuam na IA com que começaram.'] },
  { secao: 'Atalhos', titulo: 'Usar e editar atalhos', texto: [
    'Na coluna da direita, cada tecla envia um pedido pronto. Também funciona com F1, F2, F3…',
    'Para criar, renomear, reordenar ou remover: Editar atalhos. Onde entra um arquivo, escreva {arquivo} e o programa pede para você escolher qual.'] },
  { secao: 'Clientes e conexões', titulo: 'Enviar ao cliente (WhatsApp ou e-mail)', texto: [
    'O botão com o balão, ao lado do clipe da caixa de mensagem, abre o Enviar ao cliente: escolha o canal, o cliente, uma mensagem rápida (ou escreva a sua) e, se quiser, um arquivo.',
    '- Quando o Claude cria um arquivo, aparece o atalho Enviar ao cliente logo abaixo do passo.',
    '- O Claude sempre mostra o texto final e só envia depois da sua confirmação.',
    '- Se o canal não estiver conectado ou o envio estiver desligado, a tela avisa e leva você para Conexões.'] },
  { secao: 'Clientes e conexões', titulo: 'Cadastrar clientes', texto: [
    'Botão Clientes (no topo). Para cada cliente: nome, WhatsApp (com DDD), e-mail e, se quiser, o grupo do WhatsApp. Para o grupo, prefira o id (termina em @g.us; o Claude mostra na lista de chats): o nome sozinho pode ser copiado por outra pessoa.',
    'No WhatsApp o Claude lê todas as conversas e o histórico, cadastrado ou não. Para enviar mensagem, o contato precisa estar cadastrado antes. O e-mail segue a opção de Conexões.'] },
  { secao: 'Clientes e conexões', titulo: 'Conectar o WhatsApp', texto: [
    '- Conexões, WhatsApp, marque Conectar ao WhatsApp.',
    '- No celular: WhatsApp, Aparelhos conectados, Conectar um aparelho, e aponte para o código da tela.',
    '- Depois de conectado, peça por exemplo: "Leia as últimas mensagens do cliente Alfa e me diga o que ele pediu".',
    'A conexão só funciona com o workspace aberto. Desvincular apaga a sessão e as mensagens guardadas.'] },
  { secao: 'Clientes e conexões', titulo: 'O WhatsApp diz que o cliente nunca escreveu', texto: [
    'O envio só é liberado para quem já escreveu para este número. Se o cliente já conversa com você mas o programa não achou as mensagens (o celular não mandou o histórico):',
    '- Conexões, WhatsApp, Verificar histórico: mostra quantas mensagens o programa guardou de cada cliente.',
    '- Aba Clientes: marque Já conversa comigo no WhatsApp no cadastro dele. Os limites de envio continuam valendo.',
    '- Para trazer o histórico: Conexões, WhatsApp, Desvincular e conectar de novo com o QR. O celular manda o histórico na conexão.'] },
  { secao: 'Clientes e conexões', titulo: 'Proteção do número do WhatsApp', texto: [
    'Para o número não ser bloqueado, o envio é cauteloso e começa desligado. Quando ligado:',
    '- só envia para cliente cadastrado que já mandou mensagem para este número nos últimos 180 dias (nunca inicia conversa fria);',
    '- espera pelo menos 30 segundos entre mensagens;',
    '- no máximo 10 por cliente por hora, 20 no total por hora e 80 por dia (5 e 20 nos primeiros 7 dias do número);',
    '- nunca repete o mesmo texto, nem quase igual para outro cliente (mudar só números ou pontuação não adianta);',
    '- sempre mostra o texto e pede a sua confirmação antes de enviar.',
    'Quando o Claude não envia por um desses motivos, ele explica o porquê. Nesses casos, espere ou peça para o cliente escrever primeiro.'] },
  { secao: 'Clientes e conexões', titulo: 'Configurar o e-mail comercial (Locaweb)', texto: [
    '- Conexões, E-mail comercial: digite o endereço e a senha e clique em Entrar. O programa confere na hora e diz se a senha está errada (marque Mostrar a senha para conferir o que digitou).',
    '- Não lembra a senha? Troque-a no painel da Locaweb (E-mail) e digite a nova aqui.',
    '- Os servidores da Locaweb já vêm preenchidos (IMAP e SMTP). Confira no painel da Locaweb se a sua conta usa outros.',
    'A senha fica guardada criptografada pelo Windows. O envio vem desligado, só vai para clientes cadastrados e você confirma cada um. Anexos só saem da pasta de trabalho.'] },
  { secao: 'Celular', titulo: 'Usar o workspace pelo celular', texto: [
    'O celular vê as conversas, manda pedidos por texto ou voz, responde permissões e recebe aviso quando uma tarefa termina. Só funciona com o workspace aberto no computador.',
    '- Instale o Tailscale (tailscale.com) no computador e no celular, com a mesma conta.',
    '- No painel do Tailscale, ligue HTTPS Certificates (uma vez só, em DNS).',
    '- Conexões, Celular: ative, clique em Gerar código e aponte a câmera do celular para ele.',
    '- iPhone: no Safari, Compartilhar, Adicionar à Tela de Início, e abra sempre pelo ícone criado. Depois, em ⚙, ligue os avisos.',
    '- Android: instale o app CZAP A.I Workspace (APK), toque em Escanear QR e aponte para o mesmo código.',
    '- Se o app do celular perder a conexão: nele, toque em Conectar de novo e escaneie o QR de Conexões, Celular. (Escanear com a câmera do celular abre o Safari, não o app.) Também dá para tocar em Copiar link do código e colar no app.',
    '- Para desligar os avisos de uma conversa, use o sino ao lado do nome dela.',
    '- Também dá para pedir ao Claude: “me avise no celular quando terminar”. Ele usa a ferramenta avisar_celular do workspace (precisa do acesso pelo celular ligado e de um celular com avisos ligados). Não precisa instalar nada.',
    'Para tirar o acesso de um celular, use Gerar novo código: todos os aparelhos antigos são desconectados.'] },
  { secao: 'Privacidade e limpeza', titulo: 'O que é apagado ao fechar', texto: [
    'Ao fechar, o programa apaga sozinho: o cache do programa, os temporários do Claude e, se estiver ligado em Configurações, o histórico de conversas.',
    'Nunca toca em: skills, configurações, login do Claude e arquivos de trabalho.',
    'As conexões (sessão do WhatsApp, e-mail e celular) e as conversas (se o histórico não for apagado) ficam guardadas para você não ter que conectar de novo. Para apagar, use Desvincular, Remover e-mail ou Gerar novo código.'] },
  { secao: 'Privacidade e limpeza', titulo: 'Limpar agora', texto: [
    'Em Configurações, o botão Limpar agora mostra o espaço usado e apaga na hora o cache, os temporários e, se marcado, o histórico. As conversas abertas são encerradas.'] },
  { secao: 'Teclado', titulo: 'Atalhos de teclado', texto: [
    '- Ctrl+T: nova conversa. Ctrl+W: fecha a aba. Ctrl+Tab: próxima aba. Ctrl+Shift+N: nova janela.',
    '- Ctrl + e Ctrl −: aumenta e diminui a letra (ou em Configurações).',
    '- F1, F2, F3…: usam os atalhos da coluna da direita.',
    '- Ctrl+C copia (com texto selecionado) e Ctrl+V cola. O botão direito também copia ou cola.',
    '- Esc: interrompe o Claude. Ctrl+/: abre este guia.'] },
  { secao: 'Problemas comuns', titulo: 'Algo não funciona', texto: [
    '- "A pasta de trabalho não foi encontrada": escolha outra em Configurações.',
    '- Celular não conecta: confira se o Tailscale está ligado nos dois aparelhos e se o workspace está aberto.',
    '- WhatsApp não envia: veja se está Conectado e leia o último bloqueio em Conexões, WhatsApp.',
    '- Uso da conta mostra "—": envie uma mensagem ao Claude; o número aparece depois da primeira resposta.',
    '- O programa da IA (GPT ou Gemini) não abre: veja em Configurações, IA e login, se ele está instalado e se você entrou na conta.',
    '- Aviso do celular não chega: no Chrome do celular, toque em Ativar avisos e libere as notificações do site.'] },
];
