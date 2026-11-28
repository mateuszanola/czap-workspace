// Servidor MCP do WhatsApp: o Claude do workspace le conversas de clientes cadastrados e envia mensagens.
// Configuracao em CZAP_WA_CONFIG (arquivo sem segredos); o token da ponte vem em CZAP_WA_TOKEN.
const fs = require('fs');
const { McpServer } = require('@modelcontextprotocol/sdk/server/mcp.js');
const { StdioServerTransport } = require('@modelcontextprotocol/sdk/server/stdio.js');
const { z } = require('zod');
const { criar } = require('./whatsapp');

// Le a configuracao a cada chamada: mudancas em Conexoes valem na hora, sem reabrir a conversa.
const lerCfg = () => ({ ...JSON.parse(fs.readFileSync(process.env.CZAP_WA_CONFIG, 'utf8')), token: process.env.CZAP_WA_TOKEN });
const cfg = lerCfg();
const wa = new Proxy({}, { get: (_o, nome) => (args) => criar(lerCfg())[nome](args) });
const servidor = new McpServer({ name: 'czap-whatsapp', version: '1.0.0' });
const rodar = (fn) => async (args) => {
  try { return { content: [{ type: 'text', text: JSON.stringify(await fn(args), null, 2) }] }; }
  catch (e) { return { isError: true, content: [{ type: 'text', text: String(e.message || e) }] }; }
};
const quem = cfg.leitura === 'tudo' ? 'todas as conversas' : 'só conversas e grupos de clientes cadastrados';

servidor.registerTool('whatsapp_listar_chats', {
  description: `Lista chats do WhatsApp (${quem}), do mais recente para o mais antigo.`,
  inputSchema: { busca: z.string().optional().describe('Parte do nome'), limite: z.number().optional() },
}, rodar((a) => wa.listarChats(a)));

servidor.registerTool('whatsapp_listar_mensagens', {
  description: `Lê mensagens de um chat (${quem}). "chat" é o nome do cliente, o nome do grupo ou o id do chat.`,
  inputSchema: { chat: z.string(), limite: z.number().optional().describe('Padrão 30'), busca: z.string().optional().describe('Só mensagens com este texto') },
}, rodar((a) => wa.listarMensagens(a)));

servidor.registerTool('whatsapp_baixar_midia', {
  description: 'Baixa uma foto, documento ou áudio recebido (id da mensagem vem de whatsapp_listar_mensagens) para a pasta de anexos e devolve o caminho.',
  inputSchema: { chat: z.string(), mensagem: z.string().describe('id da mensagem') },
}, rodar((a) => wa.baixarMidia(a)));

servidor.registerTool('whatsapp_enviar', {
  description: 'Envia texto para um cliente cadastrado (conversa direta). Só funciona com o envio ligado. Antes de chamar, mostre o texto ao usuário.',
  inputSchema: { cliente: z.string().describe('Nome do cliente cadastrado'), texto: z.string() },
}, rodar((a) => wa.enviar(a)));

servidor.registerTool('whatsapp_enviar_arquivo', {
  description: 'Envia um arquivo da pasta de trabalho para um cliente cadastrado. Só funciona com o envio ligado.',
  inputSchema: { cliente: z.string(), arquivo: z.string().describe('Caminho dentro da pasta de trabalho'), legenda: z.string().optional() },
}, rodar((a) => wa.enviarArquivo(a)));

servidor.connect(new StdioServerTransport());
