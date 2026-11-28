# Instalação do CZAP A.I Workspace

No PC: um instalador `.exe`. No celular: um app (APK no Android; no iPhone, o app pela Tela de Início do Safari).

Tempo estimado: 20 a 30 minutos.

## 0. O que precisa existir antes

No **PC do cliente** (Windows 10 ou 11):

- **Claude Code** instalado e com login feito (claude.com/claude-code). Teste: abra o PowerShell, digite `claude` e entre na conta.
- **Git for Windows** (git-scm.com). O Claude Code precisa dele no Windows.
- Para as conexões: e-mail comercial (endereço e senha) e o celular com o WhatsApp.

## 1. Baixar os instaladores (sem precisar de login)

Abra a página de downloads: **https://github.com/mateuszanola/czap-workspace/releases/latest**

Ou use os links diretos:

| Para | Link |
|---|---|
| PC (Windows) | https://github.com/mateuszanola/czap-workspace/releases/latest/download/CZAP-Workspace-Setup.exe |
| Celular Android | https://github.com/mateuszanola/czap-workspace/releases/latest/download/CZAP-Workspace.apk |
| iPhone | Não há arquivo: veja o item 5 (pelo Safari). |

Abra o link do Android direto no celular. O do PC, no PC.

*Para quem mantém:* uma tag `vX.Y.Z` (`git tag v1.2.0 && git push origin v1.2.0`) gera os dois arquivos e publica a Release sozinha. Os builds comuns ficam em Actions, Artifacts (exigem login).

## 2. Instalar no PC

1. Duplo clique no `CZAP A.I Workspace Setup ... .exe`.
2. Se o Windows mostrar **"O Windows protegeu o computador"** (o app não tem certificado pago), clique em **Mais informações** e depois em **Executar assim mesmo**.
3. A instalação é por usuário (sem senha de administrador), cria o atalho **CZAP A.I Workspace** e abre o programa.
4. Na primeira abertura, escolha a **pasta de trabalho** (a pasta mãe dos projetos do cliente).
5. Teste: **Nova conversa** e "olá". Se o Claude pedir login: **Configurações, IA e login, Entrar / trocar conta**.

## 3. Configurar as conexões (no PC)

Botões **Clientes** e **Conexões**, no topo.

1. **Clientes:** nome, WhatsApp (com DDD), e-mail e, se quiser, o grupo (use o id `...@g.us`). **Salvar clientes**.
2. **Conexões, WhatsApp:** marque **Conectar ao WhatsApp** e escaneie o código com o celular do cliente (WhatsApp, Aparelhos conectados). O envio vem **desligado**; ligue só depois de testar a leitura.
3. **Conexões, E-mail:** digite o endereço e a senha e clique em **Entrar**. O programa confere na hora e avisa se a senha está errada (marque *Mostrar a senha* para conferir o que digitou; se não lembra, troque a senha no painel da Locaweb). Os servidores da Locaweb já vêm preenchidos. O envio vem desligado.

## 4. Conectar o celular (Android e iPhone: o mesmo código)

No PC e no celular, faça uma vez:

1. Instale o **Tailscale** (tailscale.com/download) no PC e no celular e entre na **mesma conta** nos dois.
2. No navegador do PC, abra login.tailscale.com, aba **DNS**, role até **HTTPS Certificates** e clique em **Enable**.
3. No workspace: **Conexões, Celular**, marque **Ativar acesso pelo celular** e clique em **Gerar código**. Aparece um QR.

Depois, escolha o seu celular:

**iPhone**
1. Aponte a **câmera** para o QR e abra o link. Ele abre no **Safari**.
2. Toque em **Compartilhar** (quadrado com seta), role e toque em **Adicionar à Tela de Início**.
3. Feche o Safari e abra o app pelo **ícone CZ** criado (use sempre o ícone: o código de acesso vai junto).
4. No app, toque em ⚙ e ligue **Receber avisos** (permita as notificações). Precisa de iOS 16.4 ou mais novo.

**Android**
1. Baixe e instale o APK (item 1). O Android pede para permitir **instalar apps desconhecidos**: permita.
2. Abra o app **CZAP A.I Workspace**, permita as notificações, toque em **Escanear QR** e aponte para o QR do PC.
3. As conversas aparecem. O app avisa quando uma tarefa termina ou o Claude precisa de você.

Em **Opções avançadas** (no mesmo lugar) há o modo pelo Wi-Fi sem Tailscale (só Android) e o botão para gerar um novo código e desconectar todos os celulares.

## 6. Problemas comuns

| Sintoma | O que fazer |
|---|---|
| "A pasta de trabalho não foi encontrada" | Configurações, Pasta de trabalho, Alterar. |
| O Claude não responde | PowerShell, `claude`, conferir o login. |
| App Android: "Não encontrei o computador" | O PC precisa estar ligado, com o workspace aberto, e na mesma rede (ou com o Tailscale ligado nos dois). Se mudou de rede, escaneie o QR de novo. |
| O Android não instala o APK | Permita "instalar apps desconhecidos" para o app que abriu o arquivo. |
| iPhone: não consigo ligar os avisos | Abra pelo ícone da Tela de Início (não pelo Safari) e confira o iOS 16.4 ou mais novo. |
| iPhone: perdeu a conexão | Apague o ícone e refaça o passo do iPhone com o QR novo. |
| Não chegam avisos no Android | Permita as notificações do app e tire o app da economia de bateria. Depois de reiniciar o celular, abra o app uma vez. |
| WhatsApp não envia | Veja se está **Conectado** e leia o último bloqueio em Conexões, WhatsApp. |

## 7. Atualizar e desinstalar

- **PC:** ao abrir o programa (e a cada 6 horas), ele procura sozinho uma versão nova. Se houver, aparece uma janela **"Há uma versão nova"**: clique em **Atualizar agora**, e ele baixa, instala e reabre sozinho. Configurações, conexões e conversas ficam. (A atualização automática existe a partir da versão 1.3.1; quem tem uma versão mais antiga instala a 1.3.1 uma vez, pelo `.exe` do item 1.) Desinstalar: Configurações do Windows, Aplicativos.
- **Android:** instale o novo APK por cima, se vier assinado com a mesma chave (veja abaixo). Senão, desinstale o antigo antes.
- Para tirar o acesso de um celular: **Conexões, Celular, Gerar novo código**.

## Para quem mantém

- A versão do instalador do PC sai do `package.json`; a do APK, de `android/app/build.gradle` (`versionName` e `versionCode`). Mantenha as duas iguais e use a mesma no nome da tag.
- **Assinatura do APK:** para cada versão instalar por cima da anterior, o APK precisa ser assinado sempre com a mesma chave. O fluxo "APK Android" usa a chave guardada nos segredos do repositório (`ANDROID_KEYSTORE_B64` e `ANDROID_KEYSTORE_PASSWORD`, alias `czap`; já configurados). A cópia da chave e a senha ficam em `~/czap-android` no computador de quem a criou: **faça backup**. Impressão digital (SHA-256): `7C:DE:2A:41:...:60:75:C3`.
- Gerar a chave: `keytool -genkeypair -keystore czap-release.jks -alias czap -keyalg RSA -keysize 2048 -validity 10000`. Guarde uma cópia: sem ela não dá para atualizar os celulares.
