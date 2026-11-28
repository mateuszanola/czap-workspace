// Servidor MCP do e-mail comercial: o Claude do workspace le e envia e-mail por aqui.
// Configuracao em CZAP_EMAIL_CONFIG (arquivo sem senha); a senha vem em CZAP_EMAIL_SENHA.
const fs = require('fs');
const { McpServer } = require('@modelcontextprotocol/sdk/server/mcp.js');
const { StdioServerTransport } = require('@modelcontextprotocol/sdk/server/stdio.js');
const { z } = require('zod');
const email = require('./email');

// Le a configuracao a cada chamada: mudancas em Conexoes valem na hora, sem reabrir a conversa.
const lerCfg = () => ({ ...JSON.parse(fs.readFileSync(process.env.CZAP_EMAIL_CONFIG, 'utf8')), senha: process.env.CZAP_EMAIL_SENHA });
const cfg = lerCfg();
const servidor = new McpServer({ name: 'czap-email', version: '1.0.0' });

// Resposta padrao: texto JSON, e erro legivel (sem derrubar o servidor).
const rodar = (fn) => async (args) => {
  try { return { content: [{ type: 'text', text: JSON.stringify(await fn(args), null, 2) }] }; }
  catch (e) { return { isError: true, content: [{ type: 'text', text: String(e.message || e) }] }; }
};

servidor.registerTool('email_listar', {
  description: `Lista e-mails recebidos (mais novos primeiro). ${cfg.leitura === 'tudo' ? 'Mostra todos os remetentes.' : 'Mostra só e-mails de clientes cadastrados.'}`,
  inputSchema: { pasta: z.string().optional().describe('Padrão INBOX'), de: z.string().optional().describe('Filtrar por remetente'), assunto: z.string().optional(), dias: z.number().optional().describe('Últimos N dias (padrão 30)'), limite: z.number().optional().describe('Padrão 20') },
}, rodar((a) => email.listar(lerCfg(), a)));

servidor.registerTool('email_ler', {
  description: 'Lê o texto de um e-mail pelo uid retornado em email_listar.',
  inputSchema: { uid: z.number(), pasta: z.string().optional() },
}, rodar((a) => email.ler(lerCfg(), a)));

servidor.registerTool('email_baixar_anexo', {
  description: 'Salva um anexo de e-mail na pasta de anexos do workspace e devolve o caminho do arquivo. Nunca sobrescreve.',
  inputSchema: { uid: z.number(), nome: z.string().optional().describe('Nome do anexo; omita se houver só um'), pasta: z.string().optional() },
}, rodar((a) => email.baixarAnexo(lerCfg(), a)));

servidor.registerTool('email_enviar', {
  description: 'Envia e-mail para cliente cadastrado. Só funciona se o envio estiver ligado e o destinatário estiver cadastrado. Anexos: caminhos dentro da pasta de trabalho. Antes de chamar, mostre o texto ao usuário.',
  inputSchema: { para: z.array(z.string()), assunto: z.string(), texto: z.string(), anexos: z.array(z.string()).optional() },
}, rodar((a) => email.enviar(lerCfg(), a)));

servidor.connect(new StdioServerTransport());
