import { StdioServerTransport } from '@modelcontextprotocol/sdk/server/stdio.js';
import { createTalktoMyAgentMcpServer } from './mcp.js';
import { getDb } from './db.js';

getDb();
const server = createTalktoMyAgentMcpServer();
const transport = new StdioServerTransport();
await server.connect(transport);
