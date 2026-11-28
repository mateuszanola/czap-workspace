# Instalação do CZAP Workspace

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

1. Duplo clique no `CZAP Workspace Setup ... .exe`.
2. Se o Windows mostrar **"O Windows protegeu o computador"** (o app não tem certificado pago), clique em **Mais informações** e depois em **Executar assim mesmo**.
3. A instalação é por usuário (sem senha de administrador), cria o atalho **CZAP Workspace** e abre o programa.
4. Na primeira abertura, escolha a **pasta de trabalho** (a pasta mãe dos projetos do cliente).
5. Teste: **Nova conversa** e "olá". Se o Claude pedir login: **Configurações, IA e login, Entrar / trocar conta**.

## 3. Configurar as conexões (no PC)

Botão **Conexões**, no topo.

1. **Clientes:** nome, WhatsApp (com DDD), e-mail e, se quiser, o grupo (use o id `...@g.us`). **Salvar clientes**.
2. **WhatsApp:** marque **Conectar ao WhatsApp** e escaneie o código com o celular do cliente (WhatsApp, Aparelhos conectados). O envio vem **desligado**; ligue só depois de testar a leitura.
3. **E-mail:** endereço e senha. Os servidores da Locaweb já vêm preenchidos (confira no painel dela). **Testar conexão**. O envio também vem desligado.

## 4. App no celular Android (APK)

1. No PC: **Conexões, Celular**, marque **Ativar acesso pelo celular**. Deixe marcado **Pelo Wi-Fi** (celular e PC na mesma rede) e, se quiser acessar de qualquer lugar, **Tailscale** (veja o item abaixo). Um QR aparece.
2. No celular, abra o arquivo `CZAP-Workspace.apk`. O Android pede para permitir **instalar apps desconhecidos** desta origem: permita e instale.
3. Abra o app **CZAP Workspace**, permita as notificações, toque em **Escanear QR** e aponte para o QR do PC.
4. Pronto: as conversas aparecem. O app mantém uma notificação pequena ("Conectado ao computador") e **avisa quando uma tarefa termina ou o Claude precisa de você**. Ao abrir o app, os avisos pausam.
5. Ajustes ficam em ⚙ dentro do app (avisos, tamanho da letra, desconectar).

Para acessar **de qualquer lugar** (fora do Wi-Fi): instale o **Tailscale** (tailscale.com) no PC e no celular, na mesma conta, e deixe marcado Tailscale em Conexões. Não é preciso mais nada.

Se mudar o Wi-Fi ou o endereço do PC e o app não achar o computador, escaneie o QR de novo.

## 5. App no iPhone (pelo Safari)

O iPhone não instala APK. O app entra pela Tela de Início, e os avisos exigem conexão segura (HTTPS) pelo Tailscale:

1. Instale o **Tailscale** no PC e no iPhone, na mesma conta.
2. No painel do Tailscale (login.tailscale.com, aba **DNS**), ligue **HTTPS Certificates** (uma vez só).
3. No PC: **Conexões, Celular, iPhone (pelo Safari)**, clique em **Preparar acesso** e escaneie o QR com a câmera do iPhone.
4. No **Safari**: Compartilhar, **Adicionar à Tela de Início**. Abra o ícone CZ criado.
5. No app, toque em ⚙ e ligue **Receber avisos** (permita as notificações). Precisa de iOS 16.4 ou mais novo.

## 6. Problemas comuns

| Sintoma | O que fazer |
|---|---|
| "A pasta de trabalho não foi encontrada" | Configurações, Pasta de trabalho, Alterar. |
| O Claude não responde | PowerShell, `claude`, conferir o login. |
| App Android: "Não encontrei o computador" | O PC precisa estar ligado, com o workspace aberto, e na mesma rede (ou com o Tailscale ligado nos dois). Se mudou de rede, escaneie o QR de novo. |
| O Android não instala o APK | Permita "instalar apps desconhecidos" para o app que abriu o arquivo. |
| Não chegam avisos no Android | Permita as notificações do app e tire o app da economia de bateria. Depois de reiniciar o celular, abra o app uma vez. |
| WhatsApp não envia | Veja se está **Conectado** e leia o último bloqueio em Conexões, WhatsApp. |

## 7. Atualizar e desinstalar

- **PC:** rode o novo `Setup.exe` por cima. Configurações e conexões ficam guardadas (em `%APPDATA%\CZAP Workspace\dados`). Desinstalar: Configurações do Windows, Aplicativos.
- **Android:** instale o novo APK por cima, se vier assinado com a mesma chave (veja abaixo). Senão, desinstale o antigo antes.
- Para tirar o acesso de um celular: **Conexões, Celular, Gerar novo código**.

## Para quem mantém

- A versão do instalador do PC sai do `package.json`; a do APK, de `android/app/build.gradle` (`versionName` e `versionCode`). Mantenha as duas iguais e use a mesma no nome da tag.
- **Assinatura do APK:** para cada versão instalar por cima da anterior, o APK precisa ser assinado sempre com a mesma chave. O fluxo "APK Android" usa a chave guardada nos segredos do repositório (`ANDROID_KEYSTORE_B64` e `ANDROID_KEYSTORE_PASSWORD`, alias `czap`; já configurados). A cópia da chave e a senha ficam em `~/czap-android` no computador de quem a criou: **faça backup**. Impressão digital (SHA-256): `7C:DE:2A:41:...:60:75:C3`.
- Gerar a chave: `keytool -genkeypair -keystore czap-release.jks -alias czap -keyalg RSA -keysize 2048 -validity 10000`. Guarde uma cópia: sem ela não dá para atualizar os celulares.
