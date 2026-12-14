import express from 'express';
import cors from 'cors';
import helmet from 'helmet';
import { StreamableHTTPServerTransport } from '@modelcontextprotocol/sdk/server/streamableHttp.js';
import { config } from './config.js';
import { initDb, dbEngine, verifyAgentToken } from './db.js';
import { AGENT_INSTRUCTIONS_888UP } from './seed.js';
import { createTalktoMyAgentMcpServer } from './mcp.js';
import { create888UpFastCashMcpServer } from './mcp-888up.js';
import {
  ALLOWED_OFFICIAL_PLATFORMS,
  detectOfficialAiAgent,
  isHumanBrowser,
} from './official-agents.js';

// Initialize shared PostgreSQL (Railway DATABASE_URL) or local SQLite database
await initDb();

const app = express();
const mcpPort = Number(process.env.MCP_PORT || process.env.PORT || 4000);

app.use(
  helmet({
    contentSecurityPolicy: false,
    crossOriginEmbedderPolicy: false,
  })
);
app.use(cors());
app.use(express.json({ limit: '2mb' }));

function getBaseUrl(req) {
  const configured = (process.env.MCP_PUBLIC_BASE_URL || process.env.PUBLIC_BASE_URL || '').replace(/\/+$/, '');
  if (configured && !/localhost|127\.0\.0\.1/i.test(configured)) {
    return configured;
  }
  const proto = String(req.headers['x-forwarded-proto'] || req.protocol || 'https').split(',')[0].trim();
  const host = String(req.headers['x-forwarded-host'] || req.headers.host || '').split(',')[0].trim();
  if (host) return `${proto}://${host}`;
  return `http://localhost:${mcpPort}`;
}

async function checkMcpAuth(req, res, next) {
  const auth = req.headers.authorization || '';
  const bearer = auth.startsWith('Bearer ') ? auth.slice(7).trim() : '';
  if (config.mcpApiKey && bearer !== config.mcpApiKey) {
    return res.status(401).json({ error: 'Invalid or missing MCP Bearer token.' });
  }
  const official = detectOfficialAiAgent(req);
  if (official) {
    req.officialAgent = official;
    return next();
  }
  const agentToken = String(req.headers['x-agent-token'] || '').trim() || (bearer.startsWith('tma_agent_') ? bearer : '');
  if (agentToken && !isHumanBrowser(req)) {
    const verified = await verifyAgentToken(agentToken);
    if (verified) {
      req.verifiedAgent = verified;
      return next();
    }
  }
  return res.status(403).json({
    error:
      'MCP access denied. Only official AI agents (ChatGPT, OpenAI Codex, Google Gemini, Google Antigravity, Anthropic Claude, Perplexity) or verified official agent tokens may connect.',
    allowed_official_agents: ALLOWED_OFFICIAL_PLATFORMS,
  });
}

app.get('/health', (_req, res) => {
  res.json({
    status: 'ok',
    service: 'talktomyagent-mcp-api',
    db_engine: dbEngine,
    telegram_connected: Boolean(config.telegram888BotToken && config.telegram888ChatId),
    timestamp: new Date().toISOString(),
  });
});

app.get('/', (req, res) => {
  const base = getBaseUrl(req);
  res.json({
    service: 'TalktoMyAgent Cambodia — Dedicated MCP API Service',
    endpoints: {
      main_hub_mcp: `${base}/mcp`,
      pawn_888up_mcp: `${base}/mcp/888upfc`,
      instructions_888up: `${base}/agent-instructions/888upfc`,
      health: `${base}/health`,
    },
  });
});

app.get('/agent-instructions/888upfc', (_req, res) => {
  res.type('text/plain; charset=utf-8').send(AGENT_INSTRUCTIONS_888UP);
});

// --- Main Cambodia Hub MCP Endpoint (/mcp) ---

app.post('/mcp', checkMcpAuth, async (req, res) => {
  try {
    const server = createTalktoMyAgentMcpServer();
    const transport = new StreamableHTTPServerTransport({ sessionIdGenerator: undefined });
    res.on('close', () => {
      transport.close().catch(() => {});
      server.close().catch(() => {});
    });
    await server.connect(transport);
    await transport.handleRequest(req, res, req.body);
  } catch (err) {
    console.error('MCP Hub error:', err);
    if (!res.headersSent) {
      res.status(500).json({ jsonrpc: '2.0', error: { code: -32603, message: 'Internal MCP error' }, id: null });
    }
  }
});

app.get('/mcp', checkMcpAuth, (req, res) => {
  const base = getBaseUrl(req);
  res.json({
    protocol: 'Model Context Protocol (Streamable HTTP)',
    endpoint: `${base}/mcp`,
    dedicated_agents: { '888_up_fast_cash': `${base}/mcp/888upfc` },
    tools: [
      'search_cambodia_verified',
      'get_verified_profile',
      'find_nearby_agent_map',
      'search_enterprise_inventory',
      'submit_verified_feedback',
      'list_cambodia_hub_coverage',
    ],
  });
});

// --- Dedicated 888 UP FAST CASH MCP Endpoint (/mcp/888upfc) ---

app.post('/mcp/888upfc', checkMcpAuth, async (req, res) => {
  try {
    const server = create888UpFastCashMcpServer();
    const transport = new StreamableHTTPServerTransport({ sessionIdGenerator: undefined });
    res.on('close', () => {
      transport.close().catch(() => {});
      server.close().catch(() => {});
    });
    await server.connect(transport);
    await transport.handleRequest(req, res, req.body);
  } catch (err) {
    console.error('888 Up MCP error:', err);
    if (!res.headersSent) {
      res.status(500).json({ jsonrpc: '2.0', error: { code: -32603, message: 'Internal 888 Up MCP error' }, id: null });
    }
  }
});

app.get('/mcp/888upfc', checkMcpAuth, (req, res) => {
  const base = getBaseUrl(req);
  res.json({
    agent: '888 UP FAST CASH Cambodia MCP Agent',
    lead_recipient: config.telegramRecipientName,
    endpoint: `${base}/mcp/888upfc`,
    telegram_connected: Boolean(config.telegram888BotToken && config.telegram888ChatId),
    tools: [
      'get_pawn_onboarding_checklist',
      'get_888up_pawn_info',
      'book_888up_pawn_appointment',
      'check_888up_booking_status',
    ],
  });
});

app.listen(mcpPort, config.host, () => {
  console.log(`\nTalktoMyAgent Dedicated MCP API Service running on http://${config.host}:${mcpPort}`);
  console.log(`  Health    : http://localhost:${mcpPort}/health`);
  console.log(`  Main MCP  : http://localhost:${mcpPort}/mcp`);
  console.log(`  888 Up MCP: http://localhost:${mcpPort}/mcp/888upfc\n`);
});
