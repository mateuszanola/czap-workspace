// Servidor MCP "czap-avisos": deixa o Claude do workspace avisar o celular do usuario ("me avise quando terminar").
// Fala so com o servidor local do celular (127.0.0.1). A porta vem de CZAP_CEL_CONFIG; o codigo, de CZAP_CEL_TOKEN (nunca em arquivo).
const fs = require('fs');
const { McpServer } = require('@modelcontextprotocol/sdk/server/mcp.js');
const { StdioServerTransport } = require('@modelcontextprotocol/sdk/server/stdio.js');
const { z } = require('zod');

const servidor = new McpServer({ name: 'czap-avisos', version: '1.0.0' });
servidor.registerTool('avisar_celular', {
  description: 'Manda um aviso (notificação) para o celular do usuário. Use quando ele pedir "me avise quando terminar" ou similar. Não use outra ferramenta de notificação: esta é a que funciona neste workspace.',
  inputSchema: { texto: z.string().describe('Mensagem curta, até 160 caracteres'), titulo: z.string().optional().describe('Título curto (opcional)') },
}, async ({ texto, titulo }) => {
  try {
    const { porta } = JSON.parse(fs.readFileSync(process.env.CZAP_CEL_CONFIG, 'utf8'));
    const r = await fetch(`http://127.0.0.1:${porta}/api/avisar`, { method: 'POST', headers: { 'content-type': 'application/json', 'x-token': process.env.CZAP_CEL_TOKEN || '' }, body: JSON.stringify({ texto, titulo }), signal: AbortSignal.timeout(20000) });
    const j = await r.json().catch(() => ({}));
    if (!r.ok) return { isError: true, content: [{ type: 'text', text: `Não consegui avisar o celular (${j.erro || r.status}).` }] };
    if (j.ok === false) return { isError: true, content: [{ type: 'text', text: j.motivo }] };
    return { content: [{ type: 'text', text: j.falhas ? `Avisei, mas ${j.falhas} celular(es) não receberam.` : 'Celular avisado.' }] };
  } catch (e) {
    return { isError: true, content: [{ type: 'text', text: `Não consegui falar com o acesso pelo celular: ${e.message}. Ele está ligado em Conexões?` }] };
  }
});
servidor.connect(new StdioServerTransport());
