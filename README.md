# CZAP A.I Workspace

Desktop app for Windows, branded for CZAP Engenharia, that runs the real Claude Code (`claude`) with tabs, windows and shortcut buttons. Everything below is in Portuguese for the team.

## Para a usuária

**Primeira vez**
1. Rode `CZAP A.I Workspace Setup.exe`. Se o Windows mostrar "O Windows protegeu o computador", clique em **Mais informações** e depois em **Executar assim mesmo** (o app não tem certificado pago de assinatura).
2. O app abre sozinho e pede a **pasta de trabalho**. Escolha a pasta mãe dos projetos.
3. Pronto. Depois disso, abra pelo atalho **CZAP A.I Workspace** na área de trabalho.

**No dia a dia**
- **Atalhos** (lateral): um clique envia um pedido pronto. Se ele precisar de arquivo, o programa pede para escolher.
- **Arrastar arquivo** para o terminal insere o caminho dele.
- **Modelo** (topo, à direita): muda o modelo só da conversa atual.
  - Haiku: rápido e barato.
  - Sonnet: o padrão.
  - Opus: para tarefas difíceis, gasta mais.
- **+** ou `Ctrl+T`: nova conversa em outra aba. `Ctrl+W` fecha a aba. `Ctrl+Shift+N` abre outra janela.
- **Copiar e colar**: `Ctrl+C` com texto selecionado copia e `Ctrl+V` cola. O botão direito também copia (se houver seleção) ou cola.
- **Shift+Enter**: nova linha sem enviar.
- **Barra de baixo**:
  - Parar: interrompe o Claude.
  - Nova conversa: começa do zero e economiza tokens.
  - Resumir conversa: compacta o histórico e economiza tokens.
  - Abrir conversa antiga: lista as conversas de antes desta pasta para continuar uma delas.
  - Tamanho da letra: `Ctrl +` e `Ctrl −`, ou em Configurações.
- **Configurações**: pasta de trabalho, modelo padrão, tamanho da letra, apagar histórico ao fechar e edição dos atalhos (criar, renomear, reordenar, remover).
- **Limpeza**: mostra o espaço usado e apaga na hora o cache do programa, os temporários do Claude e, se marcado, o histórico de conversas.

## O que é apagado e o que nunca é tocado

Ao fechar o programa, ele apaga sozinho:
- Cache do programa: tudo na pasta de dados do app, exceto `config.json`.
- Temporários do Claude, dentro de `~/.claude`: `shell-snapshots`, `debug`, `paste-cache`, `image-cache`, `session-env`, `todos`, `statsig`, `telemetry`, `tmp`, `file-history`.
- Histórico de conversas (`~/.claude/history.jsonl` e as conversas em `~/.claude/projects`). Vem ligado por padrão e pode ser desligado em Configurações.

O que nunca é tocado:
- skills
- `settings.json`
- login (credenciais)
- plugins
- `CLAUDE.md`
- memória (`projects/*/memory`)
- os arquivos de trabalho

Alguns arquivos do Windows que ficam presos no instante de fechar (`Local State`, `Preferences`) são apagados na próxima abertura.

## Modelo Auto, uso da conta e guia

- **Auto** (ao lado de Opus): escolhe o modelo a cada pedido, sem rede e sem gastar tokens. Pedido curto e simples vai no Haiku; análise, estudo, arc flash, depuração ou texto muito longo vai no Opus; o resto vai no Sonnet. As regras estão em `renderer/escolha.js` (testadas em `escolha.test.js`).
- **Uso da conta** (coluna da esquerda): plano da assinatura (ex.: Max 20x, vindo de `claude auth status --json`, só o plano), sessão de 5 h e semana, com % e hora do reinício. O Claude informa os limites na linha de status (`refreshInterval` de 30 s); o `statusline.js` guarda em `dados/uso.json`. Por padrão os números só mudam quando o Claude faz uma chamada à API (a cada resposta). Opcional e desligado por padrão, em Configurações, IA e login: **uso ao vivo** (`usoaovivo.js`): com a autorização do usuário, lê só em memória o token de acesso do login do Claude (`.credentials.json`; no macOS também o chaveiro), consulta `GET /api/oauth/usage` a cada 2 min e vale a leitura mais recente das duas fontes. O token nunca é gravado, impresso nem enviado a outro endereço. Para Codex e Gemini o contador não existe (a tela avisa) e o plano vem de `codex login status` quando reconhecido.
- **Modo chat (padrão para o Claude):** o Claude roda no modo estruturado (`claude -p --input-format stream-json --output-format stream-json --permission-prompt-tool stdio`, mesmo motor e mesmo custo do terminal) e a tela desenha mensagens, passos e pedidos de permissão (`chat.js` traduz os eventos, `renderer/conversa.js` desenha, `fake-claude.js` é o Claude de mentira dos testes). Trocar de modelo, interromper e `/compact` usam pedidos de controle do próprio protocolo. O limite de uso vem dos eventos `rate_limit_event`. Em Configurações, Opções avançadas, dá para voltar ao **terminal** (e aí valem as máscaras abaixo).
- **Terminal: só respostas e processos:** o banner do Claude e a caixa de entrada dele são cobertos com a cor do fundo (`renderer/mascara.js`, testado em `mascara.test.js`); "Terminal completo" mostra tudo (liga sozinho no Retomar anterior). O workspace não herda marcadores de outra sessão do Claude no ambiente.
- **Enviar ao cliente:** botão com balão ao lado do clipe e atalho depois de criar um arquivo. Escolhe canal (WhatsApp ou e-mail), cliente, mensagem rápida e anexo, e pede ao Claude (com confirmação e com as travas de segurança) para enviar.
- **Sino** (ao lado do nome da conversa): liga ou desliga os avisos no celular por conversa.
- **IA e login** (Configurações): troca o CLI das conversas novas entre Claude, GPT (Codex) e Gemini. "Entrar / trocar conta" abre uma aba rodando o login do próprio CLI (`claude auth login`, `codex login`, `gemini`); "Sair da conta" roda o logout. Cada CLI guarda o próprio login. Auto, uso, WhatsApp, e-mail e as regras do CZAP valem só para o Claude; Codex e Gemini abrem puros (`--model` opcional). Registro dos CLIs em `nucleo.js` (`PROVEDORES`).
- **Entrada animada (fluida):** so `transform` e `opacity` (cada peca da logo e uma camada propria, o fundo some por `opacity`), e o que abre processos (plano, uso ao vivo, ponte do WhatsApp, a primeira conversa) espera o desenho terminar. O `npm run smoke` mede os quadros: ~60 por segundo, nenhum acima de 20 ms.
- **Entrada animada (detalhes):** `renderer/logo.svg` (logo vetorizada com potrace a partir do PNG) desenhada peça a peça e voando para o topo; clique ou tecla pula; respeita `prefers-reduced-motion`.
- **Custo de tokens:** igual ao do terminal. O workspace não chama modelos. As regras de economia em `resources/instrucoes.md` valem para todos, e o contexto extra de WhatsApp e e-mail só entra quando cada conexão está ligada.
- **?** (canto inferior direito, ou `Ctrl+/`): guia de uso com busca. O texto fica em `renderer/ajuda.js`.

## Atualização automática

`atualizacao.js` (electron-updater) consulta as Releases do GitHub ao abrir o programa instalado e a cada 6 h; se houver versão nova, mostra uma janela "Atualizar agora / Depois", baixa, instala e reabre. A tag `vX.Y.Z` publica `CZAP-Workspace-Setup.exe`, o `.blockmap` e `latest.yml` (é o `latest.yml` que o programa lê). O repositório precisa ser público (ou ter token). Só vale a partir da 1.3.1.

## Conexões (celular, clientes, WhatsApp, e-mail)

Clientes têm a aba própria **Clientes**; celular, WhatsApp e e-mail ficam em **Conexões** (os dois no topo). Os dados ficam em `dados/` dentro da pasta do app, que a limpeza nunca apaga.

- **App Android (`android/`):** app Java pequeno (WebView do site do celular + leitor de QR + serviço que ouve os eventos do workspace e notifica; sem Firebase). Compilado pelo fluxo "APK Android" (`.github/workflows/android.yml`); assinatura estável via segredos `ANDROID_KEYSTORE_B64` e `ANDROID_KEYSTORE_PASSWORD`. O QR de Conexões leva `{v, urls, t}`; o servidor aceita este computador, a rede local e o Tailscale (só endereços privados, com limite de tentativas erradas). iPhone: o mesmo site, pela Tela de Início do Safari (HTTPS pelo Tailscale). Passo a passo em `INSTALACAO.md`.
- **Conversas salvas:** as abas abertas e seus ids de sessão ficam em `config.json` (`abasAbertas`); ao reabrir, o texto vem do `.jsonl` do Claude (`chat:historico`) e o processo só sobe quando a aba é usada. **Permissão:** campo ao lado do título (`--permission-mode`: manual, acceptEdits, auto, plan; troca ao vivo por `set_permission_mode`).
- **Aviso pedido ao Claude:** com o acesso pelo celular ligado, o Claude ganha a ferramenta `avisar_celular` (`mcp-avisos.js`, só fala com `127.0.0.1`; o código vai por variável de ambiente). Ela chama `POST /api/avisar`, que manda o push e avisa o app Android pelo canal de eventos (`{"aviso":…}`). A ferramenta `PushNotification` do Claude Code (que exige "Remote Control") fica bloqueada.
- **Celular:** site instalável (PWA, em `mobile/`) servido só em `127.0.0.1` e publicado pelo **Tailscale** (HTTPS privado, só para os aparelhos da conta). Mostra as conversas, aceita texto e voz, responde permissões e manda aviso push quando a tarefa termina ou o Claude precisa de você (só se ninguém estiver olhando o workspace). Pareamento por QR com token; "Gerar novo código" desconecta os aparelhos antigos. Requer o Tailscale com HTTPS Certificates ligado.
- **Clientes (aba Clientes):** nome, WhatsApp, e-mail e grupo. O Claude só lê e escreve para quem está na lista.
- **WhatsApp:** usa a ponte do [whatsapp-mcp](https://github.com/lharries/whatsapp-mcp) (`whatsapp-bridge/`, em Go, ajustada para rodar sem C, só em 127.0.0.1 e com token) e um servidor MCP em Node (`mcp-whatsapp.js`). Conecta por QR. Leitura: só clientes (ou tudo, se escolhido). **Envio vem desligado** e, quando ligado, protege o número: só para cliente que já mandou mensagem nos últimos 180 dias, 30 s entre envios (com trava e reserva antes de enviar, valendo mesmo com chamadas em paralelo), 10 por cliente e 20 no total por hora, 80 por dia (5 e 20 nos 7 primeiros dias do número), nunca o mesmo texto, e o Claude sempre pede sua confirmação. Quando recusa, explica o motivo.
- **E-mail:** IMAP/SMTP (padrões da Locaweb preenchidos; confirme no painel). Servidor MCP em `mcp-email.js`: listar, ler, baixar anexo, enviar. Senha criptografada pelo Windows (DPAPI). Envio desligado por padrão, só para clientes, anexos só da pasta de trabalho.

Leitura (listar e ler) não pergunta nada; baixar arquivo e enviar sempre perguntam na faixa âmbar.

**Verificado com o programa real:** `claude auth status --json` (plano), `codex login status` ("Logged in using ChatGPT"), `codex --model`, a abertura do Codex dentro do workspace, o protocolo estruturado do Claude (permissões, `AskUserQuestion`, trocar de modelo, interromper, `/compact`) e a consulta de uso ao vivo. Pacotes de instalação conferidos no npm: `@openai/codex` e `@google/gemini-cli`.

**O que não foi testado com contas reais:** login no WhatsApp, o servidor IMAP/SMTP da Locaweb e o aviso push em um celular. As regras de segurança, a ponte (QR gerado), os servidores MCP e o servidor do celular têm teste automático.

## Economia de tokens

- O app em si não gasta tokens: ele só roda o `claude` instalado no PC.
- Sonnet é o padrão. Haiku fica a um clique para tarefas simples.
- `DISABLE_NON_ESSENTIAL_MODEL_CALLS=1` desliga chamadas de modelo que não são essenciais.
- Os botões "Nova conversa" e "Resumir conversa" deixam o contexto pequeno.
- `resources/instrucoes.md` vai para o Claude com `--append-system-prompt-file`. Ele pede:
  - português simples
  - nunca sobrescrever originais
  - nenhum arquivo temporário nas pastas de trabalho
  - respostas objetivas e uso da skill `skm-powertools-helper`

## Para quem mantém

Requisitos no PC dela: Claude Code instalado e logado, e Git for Windows. Para o celular, o Tailscale. Para gerar o instalador, o Go (compila a ponte do WhatsApp).

```bash
npm install
npm test          # limpeza, comando, celular, Auto, regras de WhatsApp e e-mail (tudo com dados falsos)
npm run build:whatsapp  # compila a ponte do WhatsApp (o dist:win já faz isso)
node build-whatsapp.js host  # ponte para testar neste computador
npm run smoke     # abre o app de verdade com comando falso, tira prints e confere a limpeza
npm run dist:win  # gera dist/CZAP A.I Workspace Setup x.y.z.exe
```

**Aviso:** `npm start` usa o seu `~/.claude` real, e ao fechar apaga os temporários e o histórico de conversas dele. Para desenvolver, rode com `CLAUDE_CONFIG_DIR=/tmp/claude-teste npm start`.

A cada push na `main`, o GitHub Actions faz o build num Windows real, roda os testes e o smoke test no app empacotado, e publica o instalador como artefato.

Arquivos:
- `main.js`: janelas, terminais (node-pty), configuração, limpeza ao fechar.
- `preload.js`: ponte segura entre a interface e o sistema.
- `remoto.js` + `mobile/`: servidor e site do celular. `conexoes.js`: gera a configuração dos servidores MCP. `politica.js`, `email.js`, `whatsapp.js`: regras de quem pode ser lido ou receber mensagem. `mcp-email.js`, `mcp-whatsapp.js`: ferramentas do Claude. `whatsapp-bridge/`: ponte do WhatsApp (Go). `statusline.js`: uso da conta.
- `nucleo.js`: lógica pura de limpeza e de montagem do comando, testada em `nucleo.test.js`.
- `renderer/`: interface (xterm.js), atalhos, configurações, limpeza.
- `resources/instrucoes.md`: regras que o Claude recebe em toda conversa. Para mudar, basta editar o arquivo e gerar outro build.
