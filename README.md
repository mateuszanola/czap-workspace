# CZAP Workspace

Desktop app for Windows, branded for CZAP Engenharia, that runs the real Claude Code (`claude`) with tabs, windows and shortcut buttons. Everything below is in Portuguese for the team.

## Para a usuária

**Primeira vez**
1. Rode `CZAP Workspace Setup.exe`. Se o Windows mostrar "O Windows protegeu o computador", clique em **Mais informações** e depois em **Executar assim mesmo** (o app não tem certificado pago de assinatura).
2. O app abre sozinho e pede a **pasta de trabalho**. Escolha a pasta mãe dos projetos.
3. Pronto. Depois disso, abra pelo atalho **CZAP Workspace** na área de trabalho.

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
  - Retomar anterior: volta para uma conversa antiga.
  - A− / A+: tamanho da letra.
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

Requisitos no PC dela: Claude Code instalado e logado, e Git for Windows.

```bash
npm install
npm test          # testa a limpeza e a montagem do comando (só pastas falsas)
npm run smoke     # abre o app de verdade com comando falso, tira prints e confere a limpeza
npm run dist:win  # gera dist/CZAP Workspace Setup x.y.z.exe
```

**Aviso:** `npm start` usa o seu `~/.claude` real, e ao fechar apaga os temporários e o histórico de conversas dele. Para desenvolver, rode com `CLAUDE_CONFIG_DIR=/tmp/claude-teste npm start`.

A cada push na `main`, o GitHub Actions faz o build num Windows real, roda os testes e o smoke test no app empacotado, e publica o instalador como artefato.

Arquivos:
- `main.js`: janelas, terminais (node-pty), configuração, limpeza ao fechar.
- `preload.js`: ponte segura entre a interface e o sistema.
- `nucleo.js`: lógica pura de limpeza e de montagem do comando, testada em `nucleo.test.js`.
- `renderer/`: interface (xterm.js), atalhos, configurações, limpeza.
- `resources/instrucoes.md`: regras que o Claude recebe em toda conversa. Para mudar, basta editar o arquivo e gerar outro build.
