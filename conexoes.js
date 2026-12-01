// Gera o que o Claude precisa para usar WhatsApp e e-mail: configuracao dos servidores MCP,
// permissoes e instrucoes com a lista de clientes. Sem Electron (testado em conexoes.test.js).
// Nenhum segredo vai para arquivo: senha e token chegam por variavel de ambiente.
const fs = require('fs');
const path = require('path');

const barras = (p) => String(p).replace(/\\/g, '/'); // barras normais valem no cmd, PowerShell e bash
const LEITURA = ['mcp__czap-email__email_listar', 'mcp__czap-email__email_ler', 'mcp__czap-whatsapp__whatsapp_listar_chats', 'mcp__czap-whatsapp__whatsapp_listar_mensagens'];

function textoClientes(clientes) {
  if (!clientes.length) return 'Nenhum cliente cadastrado ainda.';
  return clientes.map((c) => `- ${c.nome}${c.whatsapp ? `, WhatsApp ${c.whatsapp}` : ''}${c.email ? `, e-mail ${c.email}` : ''}${c.grupo ? `, grupo do WhatsApp "${c.grupo}"` : ''}`).join('\n');
}

const TEXTO_AVISO = `
## Avisar o celular
Se o usuário pedir "me avise quando terminar" (ou algo parecido), use a ferramenta avisar_celular, que manda uma notificação para o celular dele. Não use outra ferramenta de notificação e não diga que precisa de "Remote Control": avisar_celular é a que funciona aqui.
`;

function instrucoes(base, integ, emailOk, waOk, celOk) {
  const aviso = celOk ? TEXTO_AVISO : '';
  if (!emailOk && !waOk) return base + aviso;
  return `${base}${aviso}

## Conexões (WhatsApp e e-mail)
Você tem ferramentas para ler e enviar ${[waOk && 'WhatsApp', emailOk && 'e-mail'].filter(Boolean).join(' e ')} dos clientes cadastrados no workspace:

${textoClientes(integ.clientes || [])}

Regras:
- Você pode ler mensagens, ouvir áudios e abrir anexos de todas as conversas do WhatsApp, cadastradas ou não. Só envie mensagens e arquivos para clientes cadastrados: se o pedido de envio citar alguém que não está na lista, diga que ele precisa ser cadastrado em Conexões.
- Antes de enviar qualquer mensagem, mostre o texto final ao usuário e envie só depois de ele concordar.
- Arquivos recebidos vão para a pasta "Anexos recebidos" dentro da pasta de trabalho. Nunca sobrescreva arquivo original.
- Se uma ferramenta recusar o envio por segurança do número do WhatsApp ("Não enviei por segurança do número"), explique o motivo ao usuário em português simples e pare. Não tente contornar com outro texto, outro contato ou outro canal.
`;
}

// Escreve os arquivos em `dados` e devolve os argumentos do claude + variaveis de ambiente.
function preparar({ dados, exe, raiz, pastaMae, integ, instrucoesBase }) {
  const e = integ.email, w = integ.whatsapp, celOk = !!(integ.celular && integ.celular.ativo && integ.celular.token);
  const emailOk = !!(e && e.usuario && e.senhaCripto);
  const waOk = !!(w && w.ativo && w.token);
  const anexos = path.join(pastaMae, 'Anexos recebidos');
  const servidores = {};
  const env = {};
  fs.mkdirSync(dados, { recursive: true });

  if (emailOk) {
    const arq = path.join(dados, 'email-mcp.json');
    fs.writeFileSync(arq, JSON.stringify({ usuario: e.usuario, imap: e.imap, smtp: e.smtp, leitura: e.leitura, envio: e.envio, clientes: integ.clientes || [], pastaAnexos: anexos, pastaTrabalho: pastaMae }));
    servidores['czap-email'] = { command: barras(exe), args: [barras(path.join(raiz, 'mcp-email.js'))], env: { ELECTRON_RUN_AS_NODE: '1', CZAP_EMAIL_CONFIG: barras(arq), CZAP_EMAIL_SENHA: '${CZAP_EMAIL_SENHA}' } };
  }
  if (waOk) {
    const arq = path.join(dados, 'wa-mcp.json');
    fs.writeFileSync(arq, JSON.stringify({ db: path.join(dados, 'whatsapp', 'store', 'messages.db'), porta: w.porta, envio: w.envio, clientes: integ.clientes || [], pastaAnexos: anexos, pastaTrabalho: pastaMae, arquivoEnvios: path.join(dados, 'whatsapp', 'envios.json'), vinculadoEm: w.vinculadoEm || null }));
    servidores['czap-whatsapp'] = { command: barras(exe), args: [barras(path.join(raiz, 'mcp-whatsapp.js'))], env: { ELECTRON_RUN_AS_NODE: '1', CZAP_WA_CONFIG: barras(arq), CZAP_WA_TOKEN: '${CZAP_WA_TOKEN}' } };
  }
  if (celOk) {
    const arq = path.join(dados, 'cel-mcp.json');
    fs.writeFileSync(arq, JSON.stringify({ porta: integ.celular.porta }));
    servidores['czap-avisos'] = { command: barras(exe), args: [barras(path.join(raiz, 'mcp-avisos.js'))], env: { ELECTRON_RUN_AS_NODE: '1', CZAP_CEL_CONFIG: barras(arq), CZAP_CEL_TOKEN: '${CZAP_CEL_TOKEN}' } };
  }
  const mcp = path.join(dados, 'mcp.json');
  fs.writeFileSync(mcp, JSON.stringify({ mcpServers: servidores }));
  const arqInstr = path.join(dados, 'instrucoes-geradas.md');
  fs.writeFileSync(arqInstr, instrucoes(instrucoesBase, integ, emailOk, waOk, celOk));
  return {
    instrucoes: arqInstr,
    extras: Object.keys(servidores).length ? ['--mcp-config', mcp] : [],
    permitir: [...LEITURA.filter((t) => (t.includes('email') ? emailOk : waOk)), ...(celOk ? ['mcp__czap-avisos__avisar_celular'] : [])], // ler e avisar o proprio celular nao perguntam; baixar e enviar sempre perguntam
    env, emailOk, waOk, celOk,
  };
}

module.exports = { preparar, instrucoes, textoClientes };
