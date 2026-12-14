import { StdioServerTransport } from '@modelcontextprotocol/sdk/server/stdio.js';
import { createTalktoMyAgentMcpServer } from './mcp.js';
import { initDb } from './db.js';

await initDb();
const server = createTalktoMyAgentMcpServer();
const transport = new StdioServerTransport();
await server.connect(transport);
