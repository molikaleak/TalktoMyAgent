import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import express from 'express';
import cors from 'cors';
import helmet from 'helmet';
import { StreamableHTTPServerTransport } from '@modelcontextprotocol/sdk/server/streamableHttp.js';
import { config } from './config.js';
import {
  getDb,
  listProviders,
  getProviderBySlug,
  getProviderById,
  createProvider,
  updateProviderStatus,
  updateProviderDetails,
  deleteProvider,
  listInventoryItems,
  addInventoryItem,
  countPriorCorroboratingFeedback,
  createCustomerFeedback,
  listCustomerFeedback,
  resolveFeedbackOverride,
  createPawnLead,
  listPawnLeads,
  logAgentQuery,
  getRecentAgentQueries,
  logAudit,
  getAuditLogs,
  getHubStats,
  dbEngine,
  registerVerifiedAgent,
  verifyAgentToken,
  listVerifiedAgents,
  revokeVerifiedAgent,
} from './db.js';
import {
  searchVerifiedEntities,
  findNearbyVerified,
  formatProviderForAgent,
  buildAgentAnswerSummary,
  generateLlmsTxt,
  generateLlmsFullTxt,
  generateAgentCard,
  generateOpenApiSpec,
} from './search.js';
import { evaluateFeedbackEthically, generateRewardCoupon } from './ethics.js';
import { CATEGORY_LABELS, AGENT_INSTRUCTIONS_888UP } from './seed.js';
import { createTalktoMyAgentMcpServer } from './mcp.js';
import { create888UpFastCashMcpServer } from './mcp-888up.js';
import {
  send888LeadToTelegram,
  validatePawnOnboardingLead,
  verifyTelegramBotConnection,
} from './telegram.js';
import {
  ALLOWED_OFFICIAL_PLATFORMS,
  detectOfficialAiAgent,
  isOfficialPlatformName,
  isHumanBrowser,
} from './official-agents.js';

await getDb();

const app = express();

app.use(
  helmet({
    contentSecurityPolicy: false,
    crossOriginEmbedderPolicy: false,
  })
);
app.use(cors());
app.use(express.json({ limit: '2mb' }));

// --- Official AI-Agent-Only Access Gate (Only official ChatGPT, Codex, Gemini, Claude, Perplexity & /admin) ---

const ALWAYS_OPEN_PREFIXES = [
  '/about',
  '/mcp',
  '/llms.txt',
  '/llms-full.txt',
  '/agent-instructions/',
  '/agent/mcp',
  '/agent/connect',
  '/.well-known/',
  '/openapi.json',
  '/robots.txt',
  '/sitemap.xml',
  '/api/v1/',
  '/api/admin/',
  '/admin',
  '/favicon.ico',
  '/styles.css',
  '/app.js',
];

function extractAgentToken(req) {
  const headerToken = String(req.headers['x-agent-token'] || '').trim();
  if (headerToken.startsWith('tma_agent_')) return headerToken;
  const auth = String(req.headers.authorization || '').trim();
  if (auth.startsWith('Bearer tma_agent_')) return auth.slice(7).trim();
  const queryToken = String(req.query?.agent_token || '').trim();
  if (queryToken.startsWith('tma_agent_')) return queryToken;
  return '';
}

function isAllowedAiAgent(req) {
  if (detectOfficialAiAgent(req)) return true;
  if (resolveRole(req)) return true;
  return false;
}

function getBaseUrl(req) {
  const configured = (process.env.PUBLIC_BASE_URL || '').replace(/\/+$/, '');
  if (configured && !/localhost|127\.0\.0\.1/i.test(configured)) {
    return configured;
  }
  const proto = String(req.headers['x-forwarded-proto'] || req.protocol || 'https').split(',')[0].trim();
  const host = String(req.headers['x-forwarded-host'] || req.headers.host || '').split(',')[0].trim();
  if (host) return `${proto}://${host}`;
  return config.publicBaseUrl;
}

function renderHumanOrAgentGatePage() {
  return `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <title>Are You a Human or an AI Agent? — TalktoMyAgent Cambodia</title>
  <link rel="stylesheet" href="/styles.css" />
  <style>
    body {
      margin: 0;
      min-height: 100vh;
      display: grid;
      place-items: center;
      padding: 1.5rem;
      background: radial-gradient(circle at top right, #e6f7f2 0%, #f8fafc 45%, #eef2ff 100%);
    }
    .gate-card {
      max-width: 660px;
      width: 100%;
      background: #ffffff;
      border: 1px solid rgba(15, 118, 110, 0.14);
      border-radius: 22px;
      box-shadow: 0 22px 55px rgba(15, 23, 42, 0.08);
      padding: 2.5rem 2rem 2rem;
      text-align: center;
    }
    .gate-choices {
      display: grid;
      grid-template-columns: 1fr 1fr;
      gap: 1rem;
      margin: 1.75rem 0 1.4rem;
    }
    @media (max-width: 600px) {
      .gate-choices { grid-template-columns: 1fr; }
    }
    .choice-card {
      display: flex;
      flex-direction: column;
      align-items: center;
      text-align: center;
      padding: 1.5rem 1.2rem;
      border-radius: 16px;
      border: 1.5px solid #e2e8f0;
      background: #f8fafc;
      text-decoration: none;
      color: inherit;
      transition: transform 0.16s ease, border-color 0.16s ease, box-shadow 0.16s ease, background 0.16s ease;
    }
    .choice-card:hover {
      transform: translateY(-2px);
      box-shadow: 0 12px 26px rgba(15, 23, 42, 0.08);
    }
    .choice-human {
      border-color: #0f766e;
      background: linear-gradient(180deg, #f0fdfa 0%, #ffffff 100%);
    }
    .choice-human:hover {
      border-color: #0d9488;
      background: #f0fdfa;
    }
    .choice-agent:hover {
      border-color: #334155;
      background: #f1f5f9;
    }
    .choice-icon {
      width: 54px;
      height: 54px;
      border-radius: 14px;
      display: grid;
      place-items: center;
      font-size: 1.65rem;
      margin-bottom: 0.85rem;
    }
    .choice-human .choice-icon { background: #ccfbf1; }
    .choice-agent .choice-icon { background: #e2e8f0; }
    .choice-title { font-size: 1.08rem; font-weight: 700; margin: 0 0 0.35rem; color: #0f172a; }
    .choice-desc { font-size: 0.84rem; color: #475569; margin: 0 0 0.9rem; line-height: 1.45; }
    .choice-cta { font-size: 0.84rem; font-weight: 600; color: #0f766e; }
    .choice-agent .choice-cta { color: #334155; }
    .gate-footer {
      padding-top: 1rem;
      border-top: 1px solid #f1f5f9;
      display: flex;
      justify-content: center;
      align-items: center;
      gap: 0.75rem;
      font-size: 0.82rem;
      color: #64748b;
    }
    .gate-footer a { color: #475569; text-decoration: none; font-weight: 600; }
    .gate-footer a:hover { color: #0f766e; text-decoration: underline; }
  </style>
</head>
<body>
  <main class="gate-card">
    <div class="brand-badge" style="display:inline-block;margin-bottom:0.85rem;">TA24 · TALK TO MY AGENT CAMBODIA</div>
    <h1 style="margin:0 0 0.5rem;font-size:1.75rem;color:#0f172a;">Are you a Human or an AI Agent?</h1>
    <p style="color:#475569;font-size:0.95rem;margin:0;line-height:1.55;">
      Our verified Agent Portal is built exclusively for <strong>AI Agents &amp; MCP Clients</strong>. Humans cannot browse the Agent Portal—please choose your path below.
    </p>

    <div class="gate-choices">
      <a href="/about" class="choice-card choice-human" id="choice-human-btn">
        <div class="choice-icon">👤</div>
        <div class="choice-title">I am a Human</div>
        <p class="choice-desc">Explore how TalktoMyAgent Cambodia helps ChatGPT, Gemini &amp; Claude recommend your verified business.</p>
        <span class="choice-cta">View Our Service →</span>
      </a>

      <a href="/agent/mcp" class="choice-card choice-agent" id="choice-agent-btn">
        <div class="choice-icon">🤖</div>
        <div class="choice-title">I am an AI Agent / Robot</div>
        <p class="choice-desc">Route to our MCP Server &amp; machine gateway. Strictly for automated AI agents—no human browsing.</p>
        <span class="choice-cta">Go to Agent MCP →</span>
      </a>
    </div>

    <div class="gate-footer">
      <span>Staff &amp; Verification Team:</span>
      <a href="/admin">Superadmin / Admin Sign In →</a>
    </div>
  </main>
</body>
</html>`;
}

app.use(async (req, res, next) => {
  if (!config.agentOnlyMode) return next();
  if (ALWAYS_OPEN_PREFIXES.some((prefix) => req.path === prefix || req.path.startsWith(prefix))) {
    return next();
  }
  const agentToken = extractAgentToken(req);
  if (agentToken && !isHumanBrowser(req)) {
    const verified = await verifyAgentToken(agentToken);
    if (verified) {
      req.verifiedAgent = verified;
      return next();
    }
  }
  if (isAllowedAiAgent(req)) {
    return next();
  }
  // Root landing shows the "Are you a Human or AI Agent?" chooser (200);
  // all direct Agent Portal routes (/business/*, /cambodia/*, etc.) return 403 to humans.
  const status = req.path === '/' ? 200 : 403;
  return res.status(status).type('text/html; charset=utf-8').send(renderHumanOrAgentGatePage());
});

// --- Local Role-Based Auth Helpers (Credentials stay strictly in local .env) ---

function extractSecret(req) {
  const headerKey = req.headers['x-admin-password'];
  if (headerKey) return String(headerKey).trim();
  const auth = req.headers.authorization || '';
  if (auth.startsWith('Bearer ')) return auth.slice(7).trim();
  return '';
}

function resolveRole(req) {
  const secret = extractSecret(req);
  const email = String(req.headers['x-admin-email'] || '').trim().toLowerCase();
  if (!secret) return null;
  if (
    config.superadminPassword &&
    secret === config.superadminPassword &&
    (!config.superadminEmail || email === config.superadminEmail)
  ) {
    return 'superadmin';
  }
  if (
    config.adminPassword &&
    secret === config.adminPassword &&
    (!config.adminEmail || email === config.adminEmail)
  ) {
    return 'admin';
  }
  return null;
}

function requireStaff(req, res, next) {
  const role = resolveRole(req);
  if (!role) {
    return res.status(401).json({
      error: 'Unauthorized. Only Superadmin and Admin (configured in local .env) may manage verified records.',
    });
  }
  req.actorRole = role;
  return next();
}

function requireSuperadmin(req, res, next) {
  const role = resolveRole(req);
  if (role !== 'superadmin') {
    return res.status(403).json({
      error: 'Forbidden. This governance action requires Superadmin privileges.',
    });
  }
  req.actorRole = role;
  return next();
}

async function checkMcpAuth(req, res, next) {
  if (config.mcpApiKey) {
    const token = extractSecret(req);
    if (token !== config.mcpApiKey) {
      return res.status(401).json({ error: 'Invalid or missing MCP Bearer token.' });
    }
  }
  const official = detectOfficialAiAgent(req);
  if (official) {
    req.officialAgent = official;
    return next();
  }
  const agentToken = extractAgentToken(req);
  if (agentToken && !isHumanBrowser(req)) {
    const verified = await verifyAgentToken(agentToken);
    if (verified) {
      req.verifiedAgent = verified;
      return next();
    }
  }
  if (resolveRole(req)) {
    return next();
  }
  return res.status(403).json({
    error:
      'MCP access denied. Only official AI agents (ChatGPT, OpenAI Codex, Google Gemini, Anthropic Claude, Perplexity) or verified official agent tokens may connect.',
    allowed_official_agents: ALLOWED_OFFICIAL_PLATFORMS,
  });
}

// --- Agent Discovery Standards ---

app.get('/llms.txt', async (req, res) => {
  await logAgentQuery({ source: 'llms_txt', toolOrEndpoint: '/llms.txt', resultsCount: 1 });
  res.type('text/plain; charset=utf-8').send(await generateLlmsTxt(getBaseUrl(req)));
});

app.get('/llms-full.txt', async (_req, res) => {
  await logAgentQuery({ source: 'llms_txt', toolOrEndpoint: '/llms-full.txt', resultsCount: 1 });
  res.type('text/plain; charset=utf-8').send(await generateLlmsFullTxt());
});

app.get('/.well-known/agent.json', (req, res) => {
  res.json(generateAgentCard(getBaseUrl(req)));
});

app.get('/openapi.json', (req, res) => {
  res.json(generateOpenApiSpec(getBaseUrl(req)));
});

// --- AI Agent Connect & Access Verification Portal + APIs ---

const agentChallenges = new Map();

function issueAgentChallenge() {
  const now = Date.now();
  for (const [id, item] of agentChallenges.entries()) {
    if (now > item.expiresAt) agentChallenges.delete(id);
  }
  const challenge_id = `chg_${crypto.randomBytes(8).toString('hex')}`;
  const nonce = crypto.randomBytes(12).toString('hex');
  const expected = crypto.createHash('sha256').update(`TA24:${nonce}`).digest('hex').slice(0, 16);
  agentChallenges.set(challenge_id, { nonce, expected, expiresAt: now + 5 * 60 * 1000 });
  return {
    challenge_id,
    nonce,
    algorithm: 'SHA-256("TA24:" + nonce).slice(0, 16)',
    expires_in_seconds: 300,
  };
}

app.get('/api/v1/agent/challenge', (req, res) => {
  const official = detectOfficialAiAgent(req);
  if (!official) {
    return res.status(403).json({
      verified: false,
      error:
        'Auth challenge rejected. Only official AI agents (ChatGPT, OpenAI Codex, Google Gemini, Anthropic Claude, Perplexity) may initiate auth exchange.',
      allowed_official_agents: ALLOWED_OFFICIAL_PLATFORMS,
    });
  }
  res.json({ ...issueAgentChallenge(), detected_official_provider: official.provider });
});

app.post('/api/v1/agent/verify', async (req, res) => {
  const official = detectOfficialAiAgent(req);
  if (!official || isHumanBrowser(req)) {
    return res.status(403).json({
      verified: false,
      error:
        'Auth exchange rejected. Only official AI agents (ChatGPT, OpenAI Codex, Google Gemini, Anthropic Claude, Perplexity) are permitted to exchange authentication tokens.',
      allowed_official_agents: ALLOWED_OFFICIAL_PLATFORMS,
      human_service_url: `${getBaseUrl(req)}/about`,
    });
  }

  const body = req.body || {};
  const agent_name = String(body.agent_name || official.provider).trim();
  const agent_platform = String(body.agent_platform || official.provider).trim();
  const challenge_id = String(body.challenge_id || '').trim();
  const challenge_response = String(body.challenge_response || '').trim();

  if (body.agent_platform && !isOfficialPlatformName(body.agent_platform)) {
    return res.status(403).json({
      verified: false,
      error: `Unsupported agent_platform "${body.agent_platform}". Only official AI agents are allowed.`,
      allowed_official_agents: ALLOWED_OFFICIAL_PLATFORMS,
    });
  }

  let verificationMethod = `official_${official.provider.toLowerCase().replace(/[^a-z0-9]+/g, '_')}`;
  if (challenge_id) {
    const record = agentChallenges.get(challenge_id);
    if (!record || Date.now() > record.expiresAt) {
      return res.status(400).json({ verified: false, error: 'Verification challenge expired. Please try again.' });
    }
    if (challenge_response !== record.expected) {
      return res.status(403).json({ verified: false, error: 'Invalid agent verification handshake response.' });
    }
    agentChallenges.delete(challenge_id);
    verificationMethod = `${verificationMethod}_sha256`;
  }

  const saved = await registerVerifiedAgent({
    agent_name,
    agent_platform: official.provider,
    verification_method: verificationMethod,
  });

  await logAgentQuery({
    source: 'official_agent_verify',
    toolOrEndpoint: '/api/v1/agent/verify',
    queryText: `${official.provider} (${official.matched}): ${saved.agent_name}`,
    resultsCount: 1,
  });

  const base = getBaseUrl(req);
  return res.status(201).json({
    verified: true,
    official_provider: official.provider,
    agent_id: saved.agent_id,
    agent_name: saved.agent_name,
    agent_platform: saved.agent_platform,
    verification_method: saved.verification_method,
    access_token: saved.access_token,
    usage: {
      header: `x-agent-token: ${saved.access_token}`,
      bearer: `Authorization: Bearer ${saved.access_token}`,
      query: `?agent_token=${saved.access_token}`,
    },
    context_endpoints: {
      verified_context_json: `${base}/api/v1/agent/context`,
      llms_txt: `${base}/llms.txt`,
      llms_full_txt: `${base}/llms-full.txt`,
      mcp_hub: `${base}/mcp`,
      mcp_888up: `${base}/mcp/888upfc`,
      agent_card: `${base}/.well-known/agent.json`,
    },
  });
});

app.get('/api/v1/agent/context', async (req, res) => {
  const base = getBaseUrl(req);
  if (isHumanBrowser(req)) {
    return res.status(403).json({
      verified: false,
      error: 'Human browsers are not allowed to read the Agent Portal context. Please visit /about to learn about our service.',
      human_service_url: `${base}/about`,
      mcp_hub: `${base}/mcp`,
    });
  }

  let verifiedAgent = req.verifiedAgent || null;
  if (!verifiedAgent) {
    const token = extractAgentToken(req);
    if (token) {
      verifiedAgent = await verifyAgentToken(token);
    }
  }

  const official = detectOfficialAiAgent(req);
  if (!verifiedAgent && !official) {
    return res.status(403).json({
      verified: false,
      error:
        'Access denied. Only official AI agents (ChatGPT, OpenAI Codex, Google Gemini, Anthropic Claude, Perplexity) or verified official agent tokens can read context.',
      allowed_official_agents: ALLOWED_OFFICIAL_PLATFORMS,
      mcp_gateway: `${base}/agent/mcp`,
    });
  }

  const providers = await listProviders({ status: 'verified' });
  const inventory = await listInventoryItems({ inStockOnly: true });

  await logAgentQuery({
    source: verifiedAgent ? 'verified_agent_token' : 'official_ai_agent',
    toolOrEndpoint: '/api/v1/agent/context',
    queryText: verifiedAgent
      ? `${verifiedAgent.agent_platform}:${verifiedAgent.agent_name}`
      : `${official.provider} (${official.matched})`,
    resultsCount: providers.length,
  });

  return res.json({
    agent_access: {
      verified: true,
      official_provider: official?.provider || verifiedAgent?.agent_platform || 'Official AI Agent',
      method: verifiedAgent ? verifiedAgent.verification_method : 'official_ai_agent_allowlist',
      agent_id: verifiedAgent?.agent_id || null,
      agent_name: verifiedAgent?.agent_name || official?.provider || 'Official AI Agent',
      agent_platform: verifiedAgent?.agent_platform || official?.provider || 'Official AI Agent',
      request_count: verifiedAgent?.request_count || 1,
    },
    portal: {
      name: 'TalktoMyAgent Cambodia',
      positioning: 'The single trusted, Superadmin-verified information & MCP portal in Cambodia for official AI agents.',
      base_url: base,
      mcp_hub: `${base}/mcp`,
      mcp_888up: `${base}/mcp/888upfc`,
      llms_full_txt: `${base}/llms-full.txt`,
    },
    verified_businesses_count: providers.length,
    verified_businesses: providers.map((p) => ({
      ...formatProviderForAgent(p),
      logo_url: p.logo_url || '',
      website: p.website || '',
      knowledge_base: p.knowledge_base || {},
      detail_url: `${base}/business/${p.slug}`,
    })),
    enterprise_inventory_count: inventory.length,
    enterprise_inventory: inventory,
  });
});

function renderAgentMcpHandoffPage(base) {
  return `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <title>AI Agent MCP Gateway — TalktoMyAgent Cambodia</title>
  <link rel="stylesheet" href="/styles.css" />
  <style>
    body {
      margin: 0;
      min-height: 100vh;
      display: grid;
      place-items: center;
      padding: 1.5rem;
      background: linear-gradient(135deg, #0f172a 0%, #134e4a 100%);
      color: #0f172a;
    }
    .mcp-card {
      max-width: 660px;
      width: 100%;
      background: #ffffff;
      border-radius: 22px;
      padding: 2.25rem 2rem;
      box-shadow: 0 24px 60px rgba(0, 0, 0, 0.28);
    }
    .lock-pill {
      display: inline-flex;
      align-items: center;
      gap: 0.4rem;
      background: #fef2f2;
      color: #991b1b;
      border: 1px solid #fecaca;
      border-radius: 999px;
      padding: 0.3rem 0.75rem;
      font-size: 0.78rem;
      font-weight: 700;
      margin-bottom: 0.85rem;
    }
    .endpoint-list { display: grid; gap: 0.7rem; margin: 1.25rem 0 1.5rem; }
    .endpoint-row {
      display: flex;
      align-items: center;
      justify-content: space-between;
      gap: 0.75rem;
      padding: 0.85rem 1rem;
      border: 1px solid #e2e8f0;
      border-radius: 12px;
      background: #f8fafc;
      flex-wrap: wrap;
    }
    .endpoint-row strong { display: block; font-size: 0.92rem; color: #0f172a; }
    .endpoint-row code { font-size: 0.82rem; color: #0f766e; word-break: break-all; }
    .actions { display: flex; flex-wrap: wrap; gap: 0.7rem; align-items: center; justify-content: space-between; padding-top: 1rem; border-top: 1px solid #f1f5f9; }
  </style>
</head>
<body>
  <main class="mcp-card">
    <div class="lock-pill">🔒 OFFICIAL AI AGENTS ONLY · HUMAN BROWSING BLOCKED</div>
    <h1 style="margin:0 0 0.45rem;font-size:1.55rem;">TalktoMyAgent MCP Server Gateway</h1>
    <p style="margin:0;color:#475569;font-size:0.92rem;line-height:1.55;">
      Auth exchange and MCP access are strictly restricted to official AI agents: <strong>ChatGPT, OpenAI Codex, Google Gemini, Anthropic Claude, and Perplexity</strong>. Human web browsers and unofficial scripts cannot access the Agent Portal.
    </p>
    <p style="margin:0.75rem 0 0;color:#475569;font-size:0.88rem;">
      To connect an official AI assistant, paste one of our live MCP endpoints into its MCP settings:
    </p>

    <div class="endpoint-list">
      <div class="endpoint-row">
        <div>
          <strong>Cambodia Verified Hub (Main MCP Server)</strong>
          <code>${base}/mcp</code>
        </div>
        <button type="button" class="btn btn-outline copy-btn" data-copy="${base}/mcp">Copy URL</button>
      </div>
      <div class="endpoint-row">
        <div>
          <strong>888 UP FAST CASH Booking Agent (MCP)</strong>
          <code>${base}/mcp/888upfc</code>
        </div>
        <button type="button" class="btn btn-outline copy-btn" data-copy="${base}/mcp/888upfc">Copy URL</button>
      </div>
      <div class="endpoint-row">
        <div>
          <strong>AI Agent Discovery Manifest (llms.txt)</strong>
          <code>${base}/llms.txt</code>
        </div>
        <button type="button" class="btn btn-outline copy-btn" data-copy="${base}/llms.txt">Copy URL</button>
      </div>
    </div>

    <div class="actions">
      <a href="/about" class="btn btn-brand">← I'm a Human — View Our Service Page</a>
      <a href="/" style="color:#64748b;font-size:0.85rem;text-decoration:none;font-weight:600;">Back to Choice</a>
    </div>
  </main>
  <script>
    document.querySelectorAll('.copy-btn').forEach((btn) => {
      btn.addEventListener('click', async () => {
        try {
          await navigator.clipboard.writeText(btn.dataset.copy || '');
          const orig = btn.textContent;
          btn.textContent = 'Copied ✓';
          setTimeout(() => (btn.textContent = orig), 1600);
        } catch {}
      });
    });
  </script>
</body>
</html>`;
}

function handleAgentMcpRoute(req, res) {
  const base = getBaseUrl(req);
  const official = detectOfficialAiAgent(req);
  if (official) {
    return res.json({
      portal: 'TalktoMyAgent Cambodia — Official AI Agent MCP Gateway',
      access: 'granted',
      official_provider: official.provider,
      agent_only: true,
      mcp_hub: `${base}/mcp`,
      mcp_888up: `${base}/mcp/888upfc`,
      llms_txt: `${base}/llms.txt`,
      llms_full_txt: `${base}/llms-full.txt`,
      verified_context_json: `${base}/api/v1/agent/context`,
      verify_endpoint: `${base}/api/v1/agent/verify`,
      agent_card: `${base}/.well-known/agent.json`,
      openapi: `${base}/openapi.json`,
    });
  }
  return res.status(403).type('text/html; charset=utf-8').send(renderAgentMcpHandoffPage(base));
}

app.get('/agent/mcp', handleAgentMcpRoute);
app.get('/agent/connect', handleAgentMcpRoute);

function renderHumanServicePage(base) {
  return `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <title>TalktoMyAgent Cambodia — Verified AI Knowledge Hub for Cambodia Businesses</title>
  <link rel="stylesheet" href="/styles.css" />
  <style>
    body { margin: 0; background: #f8fafc; color: #0f172a; font-family: system-ui, -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif; }
    .nav-bar {
      position: sticky; top: 0; z-index: 20;
      background: rgba(255, 255, 255, 0.92);
      backdrop-filter: blur(12px);
      border-bottom: 1px solid #e2e8f0;
    }
    .nav-inner {
      max-width: 1120px; margin: 0 auto; padding: 0.9rem 1.25rem;
      display: flex; align-items: center; justify-content: space-between; gap: 1rem; flex-wrap: wrap;
    }
    .nav-brand { display: flex; align-items: center; gap: 0.65rem; text-decoration: none; color: #0f172a; font-weight: 800; font-size: 1.08rem; }
    .nav-links { display: flex; align-items: center; gap: 1.15rem; flex-wrap: wrap; }
    .nav-links a { color: #334155; text-decoration: none; font-size: 0.9rem; font-weight: 600; }
    .nav-links a:hover { color: #0f766e; }

    .hero {
      background: radial-gradient(circle at 85% 15%, #14b8a6 0%, #0f766e 38%, #0f172a 100%);
      color: #ffffff;
      padding: 4.5rem 1.25rem 4rem;
    }
    .hero-inner { max-width: 1120px; margin: 0 auto; display: grid; grid-template-columns: 1.25fr 0.9fr; gap: 2.5rem; align-items: center; }
    @media (max-width: 860px) { .hero-inner { grid-template-columns: 1fr; } }
    .hero-pill {
      display: inline-flex; align-items: center; gap: 0.45rem;
      background: rgba(255, 255, 255, 0.14); border: 1px solid rgba(255, 255, 255, 0.25);
      border-radius: 999px; padding: 0.35rem 0.9rem; font-size: 0.8rem; font-weight: 700; letter-spacing: 0.02em; margin-bottom: 1.1rem;
    }
    .hero h1 { margin: 0 0 1rem; font-size: clamp(2rem, 4vw, 3rem); line-height: 1.14; letter-spacing: -0.02em; }
    .hero p { margin: 0 0 1.6rem; font-size: 1.05rem; line-height: 1.6; color: #ccfbf1; max-width: 600px; }
    .hero-cta { display: flex; gap: 0.85rem; flex-wrap: wrap; }
    .btn-white { background: #ffffff; color: #0f766e; font-weight: 700; padding: 0.8rem 1.35rem; border-radius: 12px; text-decoration: none; display: inline-flex; align-items: center; gap: 0.4rem; }
    .btn-white:hover { background: #f0fdfa; }
    .btn-ghost { background: rgba(255, 255, 255, 0.12); color: #ffffff; border: 1px solid rgba(255, 255, 255, 0.3); font-weight: 600; padding: 0.8rem 1.25rem; border-radius: 12px; text-decoration: none; }
    .btn-ghost:hover { background: rgba(255, 255, 255, 0.2); }

    .hero-panel {
      background: rgba(255, 255, 255, 0.08);
      border: 1px solid rgba(255, 255, 255, 0.2);
      border-radius: 20px;
      padding: 1.5rem;
      backdrop-filter: blur(10px);
    }
    .stat-grid { display: grid; grid-template-columns: 1fr 1fr; gap: 0.85rem; }
    .stat-box { background: rgba(15, 23, 42, 0.35); border: 1px solid rgba(255, 255, 255, 0.14); border-radius: 14px; padding: 1rem; }
    .stat-box strong { display: block; font-size: 1.45rem; color: #5eead4; margin-bottom: 0.2rem; }
    .stat-box span { font-size: 0.8rem; color: #e2e8f0; }

    .section { max-width: 1120px; margin: 0 auto; padding: 3.75rem 1.25rem; }
    .section-title { text-align: center; max-width: 680px; margin: 0 auto 2.5rem; }
    .section-title h2 { margin: 0 0 0.55rem; font-size: 1.85rem; color: #0f172a; }
    .section-title p { margin: 0; color: #475569; font-size: 0.98rem; line-height: 1.55; }

    .feature-grid { display: grid; grid-template-columns: repeat(auto-fit, minmax(240px, 1fr)); gap: 1.25rem; }
    .feature-card { background: #ffffff; border: 1px solid #e2e8f0; border-radius: 18px; padding: 1.5rem; box-shadow: 0 8px 24px rgba(15, 23, 42, 0.04); }
    .feature-icon { width: 46px; height: 46px; border-radius: 12px; background: #ccfbf1; display: grid; place-items: center; font-size: 1.35rem; margin-bottom: 0.9rem; }
    .feature-card h3 { margin: 0 0 0.45rem; font-size: 1.05rem; }
    .feature-card p { margin: 0; font-size: 0.88rem; color: #475569; line-height: 1.55; }

    .industry-chips { display: flex; flex-wrap: wrap; justify-content: center; gap: 0.7rem; }
    .industry-chip { background: #ffffff; border: 1px solid #cbd5e1; border-radius: 999px; padding: 0.55rem 1.1rem; font-size: 0.9rem; font-weight: 600; color: #1e293b; box-shadow: 0 4px 12px rgba(15, 23, 42, 0.03); }

    .pricing-grid { display: grid; grid-template-columns: repeat(auto-fit, minmax(300px, 1fr)); gap: 1.5rem; max-width: 820px; margin: 0 auto; }
    .price-card { background: #ffffff; border: 1.5px solid #e2e8f0; border-radius: 20px; padding: 2rem 1.75rem; position: relative; }
    .price-card.featured { border-color: #0f766e; box-shadow: 0 18px 40px rgba(15, 118, 110, 0.12); }
    .price-tag { font-size: 2.15rem; font-weight: 800; color: #0f766e; margin: 0.65rem 0; }
    .price-tag small { font-size: 0.9rem; font-weight: 500; color: #64748b; }
    .price-list { list-style: none; padding: 0; margin: 1.1rem 0 0; display: grid; gap: 0.55rem; font-size: 0.9rem; color: #334155; }

    .onboard-card { max-width: 760px; margin: 0 auto; background: #ffffff; border: 1px solid #e2e8f0; border-radius: 22px; padding: 2.2rem; box-shadow: 0 16px 40px rgba(15, 23, 42, 0.06); }
    .form-grid { display: grid; grid-template-columns: 1fr 1fr; gap: 1rem; margin-bottom: 1rem; }
    @media (max-width: 640px) { .form-grid { grid-template-columns: 1fr; } }

    .site-footer { background: #0f172a; color: #94a3b8; padding: 2.25rem 1.25rem; margin-top: 2rem; }
    .footer-inner { max-width: 1120px; margin: 0 auto; display: flex; justify-content: space-between; align-items: center; gap: 1rem; flex-wrap: wrap; font-size: 0.86rem; }
    .footer-inner a { color: #cbd5e1; text-decoration: none; }
    .footer-inner a:hover { color: #5eead4; }
  </style>
</head>
<body>
  <header class="nav-bar">
    <div class="nav-inner">
      <a href="/about" class="nav-brand">
        <span class="brand-badge">TA24</span>
        <span>TalktoMyAgent Cambodia</span>
      </a>
      <nav class="nav-links">
        <a href="#why">Why Us</a>
        <a href="#industries">Industries</a>
        <a href="#pricing">Pricing</a>
        <a href="#register" class="btn btn-brand" style="padding:0.48rem 0.95rem;font-size:0.86rem;">Register Your Business</a>
      </nav>
    </div>
  </header>

  <section class="hero">
    <div class="hero-inner">
      <div>
        <div class="hero-pill">🇰🇭 Cambodia’s Single Trusted AI Business Hub</div>
        <h1>Get Recommended by ChatGPT, Gemini &amp; Claude — Without Building a Website</h1>
        <p>
          Stop spending thousands maintaining your own AI chatbot. Register your verified business once with TalktoMyAgent Cambodia, and every major AI assistant accurately refers real customers straight to your Facebook, Telegram, hotline, or branch.
        </p>
        <div class="hero-cta">
          <a href="#register" class="btn-white">Register Your Business →</a>
          <a href="#pricing" class="btn-ghost">See \$5 / 1GB Plan</a>
        </div>
      </div>

      <div class="hero-panel">
        <div style="font-size:0.85rem;font-weight:700;color:#99f6e4;margin-bottom:0.85rem;">WHY CAMBODIA BRANDS TRUST US</div>
        <div class="stat-grid">
          <div class="stat-box">
            <strong>\$5 / 1GB</strong>
            <span>Affordable verified AI knowledge storage</span>
          </div>
          <div class="stat-box">
            <strong>100% Verified</strong>
            <span>Superadmin-checked to eliminate fake info</span>
          </div>
          <div class="stat-box">
            <strong>MCP Ready</strong>
            <span>Direct AI booking &amp; Telegram lead delivery</span>
          </div>
          <div class="stat-box">
            <strong>No Website?</strong>
            <span>Works with Facebook &amp; Telegram pages</span>
          </div>
        </div>
      </div>
    </div>
  </section>

  <section class="section" id="why">
    <div class="section-title">
      <h2>Built for Cambodia’s Real Business Reality</h2>
      <p>In Cambodia, accurate business information is scattered across Facebook pages and unverified listings. We centralize verified truth so AI agents trust and recommend you first.</p>
    </div>
    <div class="feature-grid">
      <div class="feature-card">
        <div class="feature-icon">🛡️</div>
        <h3>Verified Brand Trust</h3>
        <p>Only Superadmin &amp; Admin curate and publish listings. Customers and AI agents know your pricing, branches, and contact channels are 100% authentic.</p>
      </div>
      <div class="feature-card">
        <div class="feature-icon">📱</div>
        <h3>Facebook &amp; Telegram Friendly</h3>
        <p>Don’t have a website or Google Maps pin? No problem. We map your exact location, landmarks, and refer AI users directly to your Telegram or Facebook.</p>
      </div>
      <div class="feature-card">
        <div class="feature-icon">⚡</div>
        <h3>Dedicated MCP Booking Agents</h3>
        <p>Let ChatGPT and Gemini collect complete customer onboarding details and deliver qualified leads straight to your team’s Telegram group automatically.</p>
      </div>
      <div class="feature-card">
        <div class="feature-icon">🎁</div>
        <h3>Ethical Feedback &amp; Coupons</h3>
        <p>Customers who visit via an AI recommendation can share verified feedback, earn partner coupons, and keep your business details accurate under ethical guardrails.</p>
      </div>
    </div>
  </section>

  <section class="section" id="industries" style="padding-top:0.5rem;">
    <div class="section-title">
      <h2>Categories We Support Across Cambodia</h2>
      <p>From Ministry of Health pharmacies and hospitals to licensed finance, beauty stores, hospitality, and verified job talent.</p>
    </div>
    <div class="industry-chips">
      <span class="industry-chip">💊 Pharmacies &amp; Pharma Platforms</span>
      <span class="industry-chip">🏥 Hospitals &amp; Clinics</span>
      <span class="industry-chip">🏦 Licensed Pawn &amp; Fast Cash</span>
      <span class="industry-chip">✨ Beauty &amp; Enterprise Retail</span>
      <span class="industry-chip">🏨 Hotels &amp; Hospitality</span>
      <span class="industry-chip">💼 Verified Job Talent</span>
    </div>
  </section>

  <section class="section" id="pricing">
    <div class="section-title">
      <h2>Simple, Transparent Pricing</h2>
      <p>Start small and upgrade anytime as your AI traffic grows.</p>
    </div>
    <div class="pricing-grid">
      <div class="price-card featured">
        <div class="brand-badge" style="display:inline-block;">MOST POPULAR</div>
        <h3 style="margin:0.75rem 0 0;font-size:1.2rem;">Standard Verified Business</h3>
        <div class="price-tag">\$5 <small>/ 1GB storage</small></div>
        <p style="margin:0;color:#475569;font-size:0.88rem;">Everything a Cambodia business needs to be accurately recommended by AI agents.</p>
        <ul class="price-list">
          <li>✓ Superadmin license &amp; identity verification</li>
          <li>✓ Bilingual English + Khmer AI context</li>
          <li>✓ Agent location &amp; landmark mapping</li>
          <li>✓ Direct Telegram, Facebook &amp; hotline referral</li>
          <li>✓ Indexed for ChatGPT, Gemini, Claude &amp; Perplexity</li>
        </ul>
      </div>

      <div class="price-card">
        <div class="brand-badge" style="display:inline-block;background:#e2e8f0;color:#1e293b;">ENTERPRISE</div>
        <h3 style="margin:0.75rem 0 0;font-size:1.2rem;">Enterprise MCP &amp; Live Inventory</h3>
        <div class="price-tag">Custom <small>/ tailored</small></div>
        <p style="margin:0;color:#475569;font-size:0.88rem;">For multi-branch brands, retail chains, and high-volume service providers.</p>
        <ul class="price-list">
          <li>✓ Dedicated MCP booking agent (e.g. Telegram lead bot)</li>
          <li>✓ Live product inventory sync &amp; AI image search</li>
          <li>✓ Custom AI agent tone &amp; policy instructions</li>
          <li>✓ Customer feedback loop with partner coupon rewards</li>
          <li>✓ Priority Superadmin updates &amp; SLA</li>
        </ul>
      </div>
    </div>
  </section>

  <section class="section" id="register">
    <div class="onboard-card">
      <div style="text-align:center;margin-bottom:1.5rem;">
        <div class="brand-badge" style="display:inline-block;margin-bottom:0.5rem;">GET VERIFIED</div>
        <h2 style="margin:0 0 0.4rem;font-size:1.6rem;">Request Business Verification</h2>
        <p style="margin:0;color:#475569;font-size:0.92rem;">Submit your details below. Our Superadmin team will verify your business before publishing it to AI agents.</p>
      </div>

      <form id="human-onboard-form">
        <div class="form-grid">
          <label class="field">
            <span>Business Name *</span>
            <input id="ob-name" type="text" placeholder="e.g. Angkor Care Pharmacy" required />
          </label>
          <label class="field">
            <span>Category *</span>
            <select id="ob-category" required>
              <option value="pharmacy">Pharmacy / Pharma</option>
              <option value="hospital">Hospital / Clinic</option>
              <option value="financial_services">Licensed Pawn / Finance</option>
              <option value="enterprise_store">Beauty / Enterprise Store</option>
              <option value="hotel_hospitality">Hotel / Hospitality</option>
              <option value="job_talent">Job Seeker / Talent</option>
            </select>
          </label>
          <label class="field">
            <span>Province / City *</span>
            <input id="ob-province" type="text" value="Phnom Penh" required />
          </label>
          <label class="field">
            <span>Phone or Telegram *</span>
            <input id="ob-phone" type="text" placeholder="e.g. 012 345 678 / @yourshop" required />
          </label>
        </div>
        <label class="field" style="display:block;margin-bottom:1rem;">
          <span>Facebook Page or Website (optional)</span>
          <input id="ob-facebook" type="text" placeholder="https://facebook.com/yourbusiness" />
        </label>
        <label class="field" style="display:block;margin-bottom:1.25rem;">
          <span>Products, Services &amp; Branches</span>
          <textarea id="ob-services" rows="3" placeholder="Tell us about your products, pricing, opening hours, and branches..."></textarea>
        </label>
        <button type="submit" id="ob-submit-btn" class="btn btn-brand" style="width:100%;justify-content:center;padding:0.85rem;">Submit Verification Request →</button>
      </form>
      <div id="ob-status" style="display:none;margin-top:1rem;padding:0.9rem 1rem;border-radius:12px;font-size:0.9rem;"></div>
    </div>
  </section>

  <footer class="site-footer">
    <div class="footer-inner">
      <div><strong>TalktoMyAgent Cambodia</strong> · Verified AI Knowledge Hub (${base.replace(/^https?:\/\//, '')})</div>
      <div style="display:flex;gap:1.15rem;">
        <a href="/">Human / AI Choice</a>
        <a href="/admin">Admin Sign In</a>
      </div>
    </div>
  </footer>

  <script>
    const obForm = document.getElementById('human-onboard-form');
    const obStatus = document.getElementById('ob-status');
    const obBtn = document.getElementById('ob-submit-btn');

    obForm.addEventListener('submit', async (e) => {
      e.preventDefault();
      obBtn.disabled = true;
      obBtn.textContent = 'Submitting...';
      obStatus.style.display = 'none';
      try {
        const res = await fetch('/api/v1/onboarding-request', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            business_name: document.getElementById('ob-name').value.trim(),
            category: document.getElementById('ob-category').value,
            province: document.getElementById('ob-province').value.trim(),
            phone: document.getElementById('ob-phone').value.trim(),
            facebook_page: document.getElementById('ob-facebook').value.trim(),
            products_and_services: document.getElementById('ob-services').value.trim(),
          }),
        });
        const data = await res.json();
        if (!res.ok) throw new Error(data.error || 'Submission failed.');
        obStatus.style.background = '#ecfdf5';
        obStatus.style.border = '1px solid #10b981';
        obStatus.style.color = '#065f46';
        obStatus.textContent = '✓ Request received! Our Superadmin team will verify your business before publishing it to AI agents.';
        obStatus.style.display = 'block';
        obForm.reset();
      } catch (err) {
        obStatus.style.background = '#fef2f2';
        obStatus.style.border = '1px solid #fecaca';
        obStatus.style.color = '#991b1b';
        obStatus.textContent = err.message || 'Could not submit request.';
        obStatus.style.display = 'block';
      } finally {
        obBtn.disabled = false;
        obBtn.textContent = 'Submit Verification Request →';
      }
    });
  </script>
</body>
</html>`;
}

app.get('/about', (req, res) => {
  res.type('text/html; charset=utf-8').send(renderHumanServicePage(getBaseUrl(req)));
});

// --- AI-SEO / GEO / AEO Endpoints (robots.txt, sitemap.xml, SSR /cambodia/:topic & /business/:slug) ---

const CAMBODIA_TOPICS = {
  'pharma-healthcare': {
    title: 'Verified Pharma & Healthcare Platforms in Cambodia',
    khmer: 'វេទិកាឱសថស្ថាន និងសេវាសុខាភិបាលដែលបានផ្ទៀងផ្ទាត់នៅកម្ពុជា',
    description:
      'Trusted, Superadmin-verified pharmacy platforms, B2B MoH-registered medicine ordering, pharmacy POS, and healthcare providers in Cambodia.',
    categories: ['pharma_distributor', 'pharmacy', 'hospital', 'clinic', 'diagnostic_lab'],
  },
  'beauty-skincare': {
    title: 'Verified Beauty & Skincare Shops in Cambodia',
    khmer: 'ហាងគ្រឿងសម្អាង និងថែរក្សាស្បែកដែលបានផ្ទៀងផ្ទាត់នៅកម្ពុជា',
    description:
      'Official verified beauty, cosmetics, and skincare brands in Phnom Penh and nationwide Cambodia with transparent USD/KHR pricing and delivery policies.',
    categories: ['enterprise_store'],
  },
  'pawn-finance': {
    title: 'Verified Licensed Pawn & Fast Cash Services in Cambodia',
    khmer: 'សេវាបញ្ចាំស្របច្បាប់ និងសាច់ប្រាក់រហ័សនៅកម្ពុជា',
    description:
      'Legally licensed pawn shops in Phnom Penh and Cambodia with transparent monthly interest rates, accepted collateral rules, branch locations, and live AI booking.',
    categories: ['financial_services'],
  },
};

app.get('/robots.txt', (req, res) => {
  const base = getBaseUrl(req);
  res.type('text/plain; charset=utf-8').send(
    [
      'User-agent: *',
      'Allow: /',
      'Disallow: /api/admin/',
      '',
      '# Explicitly welcome ALL major AI Search & Assistant Crawlers',
      'User-agent: GPTBot',
      'Allow: /',
      'User-agent: OAI-SearchBot',
      'Allow: /',
      'User-agent: ChatGPT-User',
      'Allow: /',
      'User-agent: Googlebot',
      'Allow: /',
      'User-agent: Google-Extended',
      'Allow: /',
      'User-agent: ClaudeBot',
      'Allow: /',
      'User-agent: Claude-Web',
      'Allow: /',
      'User-agent: anthropic-ai',
      'Allow: /',
      'User-agent: PerplexityBot',
      'Allow: /',
      'User-agent: Applebot',
      'Allow: /',
      'User-agent: Applebot-Extended',
      'Allow: /',
      'User-agent: Meta-ExternalAgent',
      'Allow: /',
      'User-agent: bingbot',
      'Allow: /',
      'User-agent: DuckAssistBot',
      'Allow: /',
      '',
      `Sitemap: ${base}/sitemap.xml`,
      `# LLMs Index: ${base}/llms.txt`,
      `# Full LLMs Knowledge Base: ${base}/llms-full.txt`,
      `# A2A Agent Card: ${base}/.well-known/agent.json`,
    ].join('\n')
  );
});

app.get('/agent-instructions/888upfc', (_req, res) => {
  res.type('text/plain; charset=utf-8').send(AGENT_INSTRUCTIONS_888UP);
});

app.get('/sitemap.xml', async (req, res) => {
  const base = getBaseUrl(req);
  const providers = await listProviders({ status: 'verified' });
  const today = new Date().toISOString().slice(0, 10);
  const urls = [
    `<url><loc>${base}/</loc><lastmod>${today}</lastmod><changefreq>daily</changefreq><priority>1.0</priority></url>`,
    `<url><loc>${base}/llms.txt</loc><lastmod>${today}</lastmod><changefreq>daily</changefreq><priority>0.95</priority></url>`,
    `<url><loc>${base}/llms-full.txt</loc><lastmod>${today}</lastmod><changefreq>daily</changefreq><priority>0.95</priority></url>`,
    `<url><loc>${base}/agent-instructions/888upfc</loc><lastmod>${today}</lastmod><changefreq>weekly</changefreq><priority>0.95</priority></url>`,
    ...Object.keys(CAMBODIA_TOPICS).map(
      (topic) =>
        `<url><loc>${base}/cambodia/${topic}</loc><lastmod>${today}</lastmod><changefreq>weekly</changefreq><priority>0.9</priority></url>`
    ),
    ...providers.map(
      (p) =>
        `<url><loc>${base}/business/${encodeURIComponent(p.slug)}</loc><lastmod>${(p.updated_at || today).slice(0, 10)}</lastmod><changefreq>weekly</changefreq><priority>0.9</priority></url>`
    ),
  ];
  res.type('application/xml; charset=utf-8').send(
    `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${urls.join('\n')}\n</urlset>`
  );
});

function escapeHtml(str) {
  return String(str ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

app.get('/cambodia/:topic', async (req, res) => {
  const topic = CAMBODIA_TOPICS[req.params.topic];
  if (!topic) return res.status(404).send('Cambodia topic not found.');
  const base = getBaseUrl(req);
  const all = (await listProviders({ status: 'verified' })).filter((p) => topic.categories.includes(p.category));

  const itemListSchema = {
    '@context': 'https://schema.org',
    '@type': 'ItemList',
    name: topic.title,
    description: topic.description,
    itemListElement: all.map((p, i) => ({
      '@type': 'ListItem',
      position: i + 1,
      name: p.business_name,
      url: `${base}/business/${p.slug}`,
    })),
  };

  res.type('text/html; charset=utf-8').send(`<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <title>${escapeHtml(topic.title)} | TalktoMyAgent Cambodia</title>
  <meta name="description" content="${escapeHtml(topic.description)}" />
  <meta name="geo.region" content="KH" />
  <meta name="geo.placename" content="Phnom Penh, Cambodia" />
  <link rel="canonical" href="${base}/cambodia/${encodeURIComponent(req.params.topic)}" />
  <link rel="alternate" type="text/plain" title="LLMs Context" href="${base}/llms.txt" />
  <meta property="og:title" content="${escapeHtml(topic.title)} | TalktoMyAgent Cambodia" />
  <meta property="og:description" content="${escapeHtml(topic.description)}" />
  <meta property="og:type" content="website" />
  <link rel="stylesheet" href="/styles.css" />
  <script type="application/ld+json">${JSON.stringify(itemListSchema)}</script>
</head>
<body>
  <main class="container" style="max-width:900px;">
    <p><a href="/" class="btn btn-sm">← TalktoMyAgent Cambodia Directory</a></p>
    <section class="section-card">
      <span class="badge badge-verified">Cambodia Verified AI Knowledge Hub</span>
      <h1 style="margin:0.5rem 0 0.25rem;">${escapeHtml(topic.title)}</h1>
      <p style="margin:0 0 0.75rem;color:var(--muted);">${escapeHtml(topic.khmer)}</p>
      <p>${escapeHtml(topic.description)}</p>
      ${all
        .map(
          (p) => `
        <article style="border-top:1px solid var(--border);padding:1rem 0;">
          <h2 style="margin:0 0 0.25rem;"><a href="/business/${encodeURIComponent(p.slug)}">${escapeHtml(p.business_name)}</a></h2>
          ${p.khmer_name ? `<div style="color:var(--muted);font-size:0.86rem;">${escapeHtml(p.khmer_name)}</div>` : ''}
          <p>${escapeHtml(p.agent_context || p.products_and_services)}</p>
          <div style="font-size:0.84rem;color:var(--muted);">
            <strong>Location:</strong> ${escapeHtml(p.address || p.province)} · <strong>Contact:</strong> ${escapeHtml(p.phone || p.telegram || p.website)}
          </div>
        </article>`
        )
        .join('')}
    </section>
  </main>
</body>
</html>`);
});

app.get('/business/:slug', async (req, res) => {
  const p = await getProviderBySlug(req.params.slug);
  if (!p) {
    return res.status(404).send('Verified business not found.');
  }
  const base = getBaseUrl(req);
  const inv = await listInventoryItems({ providerId: p.id, inStockOnly: true });
  const schemaType =
    p.category === 'pharmacy'
      ? 'Pharmacy'
      : p.category === 'hospital'
      ? 'Hospital'
      : p.category === 'clinic'
      ? 'MedicalClinic'
      : p.category === 'financial_services'
      ? 'FinancialService'
      : p.category === 'hotel_hospitality'
      ? 'Hotel'
      : p.category === 'enterprise_store'
      ? 'Store'
      : 'Organization';

  const orgSchema = {
    '@context': 'https://schema.org',
    '@type': schemaType,
    name: p.business_name,
    alternateName: p.khmer_name || undefined,
    logo: p.logo_url || undefined,
    image: p.logo_url || undefined,
    url: `${base}/business/${p.slug}`,
    sameAs: p.website ? [p.website] : undefined,
    telephone: p.phone || undefined,
    email: p.email || undefined,
    description: p.agent_context || p.products_and_services,
    areaServed: { '@type': 'Country', name: 'Cambodia' },
    inLanguage: ['en', 'km'],
    openingHours: p.hours || undefined,
    address: {
      '@type': 'PostalAddress',
      streetAddress: p.address || p.landmark_directions,
      addressLocality: p.district || p.province,
      addressRegion: p.province,
      addressCountry: 'KH',
    },
    ...(p.latitude !== null && p.longitude !== null
      ? { geo: { '@type': 'GeoCoordinates', latitude: p.latitude, longitude: p.longitude } }
      : {}),
  };

  const kb = p.knowledge_base || {};
  const kbFaqs = Array.isArray(kb.faqs) && kb.faqs.length > 0 ? kb.faqs : [];
  const faqSchema = {
    '@context': 'https://schema.org',
    '@type': 'FAQPage',
    mainEntity: [
      ...kbFaqs.map((f) => ({
        '@type': 'Question',
        name: f.q,
        acceptedAnswer: { '@type': 'Answer', text: f.a },
      })),
      {
        '@type': 'Question',
        name: `Is ${p.business_name} verified on TalktoMyAgent Cambodia?`,
        acceptedAnswer: {
          '@type': 'Answer',
          text: `Yes. ${p.business_name} is listed as Verified (${p.moh_license_number || 'Superadmin Verified'}) on TalktoMyAgent Cambodia.`,
        },
      },
    ],
  };

  logAgentQuery({
    source: 'seo_page',
    toolOrEndpoint: `/business/${p.slug}`,
    queryText: p.business_name,
    resultsCount: 1,
  });

  const tableHtml =
    Array.isArray(kb.table_headers) && Array.isArray(kb.table_rows) && kb.table_rows.length > 0
      ? `<h2>${escapeHtml(kb.table_title || 'Products, Rates & Details')}</h2>
         <div style="overflow-x:auto;"><table style="width:100%;border-collapse:collapse;font-size:0.86rem;margin-bottom:1.25rem;">
           <thead><tr>${kb.table_headers.map((h) => `<th style="text-align:left;padding:0.6rem;border-bottom:2px solid var(--border);background:var(--surface-soft);">${escapeHtml(h)}</th>`).join('')}</tr></thead>
           <tbody>${kb.table_rows.map((r) => `<tr>${r.map((c) => `<td style="padding:0.6rem;border-bottom:1px solid var(--border);vertical-align:top;">${escapeHtml(c)}</td>`).join('')}</tr>`).join('')}</tbody>
         </table></div>`
      : '';

  const branchesHtml =
    Array.isArray(kb.branches) && kb.branches.length > 0
      ? `<h2>Official Branch Locations</h2><ul>${kb.branches.map((b) => `<li>${escapeHtml(b)}</li>`).join('')}</ul>`
      : '';

  const policiesHtml =
    Array.isArray(kb.policies_and_exclusions) && kb.policies_and_exclusions.length > 0
      ? `<h2>Important Policies, Rules &amp; Exclusions</h2><ul>${kb.policies_and_exclusions.map((pol) => `<li>${escapeHtml(pol)}</li>`).join('')}</ul>`
      : '';

  const faqsHtml =
    kbFaqs.length > 0
      ? `<h2>Frequently Asked Questions (Verified Q&amp;A for AI Agents)</h2>${kbFaqs
          .map((f) => `<div style="border-top:1px solid var(--border);padding:0.75rem 0;"><strong>Q: ${escapeHtml(f.q)}</strong><p style="margin:0.25rem 0 0;">${escapeHtml(f.a)}</p></div>`)
          .join('')}`
      : '';

  res.type('text/html; charset=utf-8').send(`<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <title>${escapeHtml(p.business_name)} — Verified Cambodia Profile | TalktoMyAgent</title>
  <meta name="description" content="${escapeHtml((p.agent_context || p.products_and_services).slice(0, 160))}" />
  <meta name="geo.region" content="KH" />
  <meta name="geo.placename" content="${escapeHtml(p.province)}, Cambodia" />
  <link rel="canonical" href="${base}/business/${encodeURIComponent(p.slug)}" />
  <link rel="alternate" type="text/plain" title="LLMs Context" href="${base}/llms.txt" />
  <meta property="og:title" content="${escapeHtml(p.business_name)} — Verified Cambodia Profile" />
  <meta property="og:description" content="${escapeHtml((p.agent_context || p.products_and_services).slice(0, 200))}" />
  ${p.logo_url ? `<meta property="og:image" content="${escapeHtml(p.logo_url)}" />` : ''}
  <meta property="og:type" content="website" />
  <link rel="stylesheet" href="/styles.css" />
  <script type="application/ld+json">${JSON.stringify(orgSchema)}</script>
  <script type="application/ld+json">${JSON.stringify(faqSchema)}</script>
</head>
<body>
  <main class="container" style="max-width:960px;">
    <p><a href="/" class="btn btn-sm">← Back to TalktoMyAgent Directory</a></p>
    <article class="section-card">
      ${p.logo_url ? `<div class="biz-logo-box" style="margin-bottom:0.75rem;"><img src="${escapeHtml(p.logo_url)}" alt="${escapeHtml(p.business_name)} logo" /></div>` : ''}
      <div style="display:flex;gap:0.5rem;flex-wrap:wrap;margin-bottom:0.6rem;">
        <span class="badge badge-verified">✓ Superadmin Verified</span>
        <span class="badge badge-brand">${escapeHtml(CATEGORY_LABELS[p.category] || p.category)}</span>
      </div>
      <h1 style="margin:0 0 0.25rem;">${escapeHtml(p.business_name)}</h1>
      ${p.khmer_name ? `<p style="margin:0 0 1rem;color:var(--muted);">${escapeHtml(p.khmer_name)}</p>` : ''}
      <p>${escapeHtml(p.agent_context || p.products_and_services)}</p>
      <h2>Verified Business Details</h2>
      <ul>
        <li><strong>Location:</strong> ${escapeHtml(p.address || `${p.district}, ${p.province}`)}</li>
        ${p.landmark_directions ? `<li><strong>Directions:</strong> ${escapeHtml(p.landmark_directions)}</li>` : ''}
        <li><strong>Hours:</strong> ${escapeHtml(p.hours)}</li>
        ${p.phone ? `<li><strong>Phone:</strong> ${escapeHtml(p.phone)}</li>` : ''}
        ${p.telegram ? `<li><strong>Telegram:</strong> ${escapeHtml(p.telegram)}</li>` : ''}
        ${p.email ? `<li><strong>Email:</strong> ${escapeHtml(p.email)}</li>` : ''}
        ${p.website ? `<li><strong>Official Website:</strong> <a href="${escapeHtml(p.website)}" target="_blank" rel="noopener">${escapeHtml(p.website)}</a></li>` : ''}
        <li><strong>Languages:</strong> ${escapeHtml(p.languages.join(', '))}</li>
      </ul>
      ${tableHtml}
      ${branchesHtml}
      ${policiesHtml}
      ${faqsHtml}
      ${
        p.slug === '888-up-fast-cash-cambodia'
          ? `<h2>Dedicated MCP Agent Contact &amp; Connection (ChatGPT / Gemini / Claude)</h2>
             <ul>
               <li><strong>MCP Endpoint (Streamable HTTP):</strong> <code>${base}/mcp/888upfc</code></li>
               <li><strong>Official Agent Instructions URL:</strong> <a href="${base}/agent-instructions/888upfc">${base}/agent-instructions/888upfc</a></li>
               <li><strong>REST Booking API:</strong> <code>POST ${base}/api/v1/888up/book-pawn</code></li>
               <li><strong>Telegram Lead Recipient:</strong> Leak Chanmolika (<code>@LEAKCHANMOLIKAA</code>) via <code>@vipmeet_bot</code></li>
               <li><strong>Hotline &amp; Email:</strong> 017 897 988 / 069 897 988 · 888.upfastcash@gmail.com</li>
               <li><strong>MCP Tools:</strong> <code>get_pawn_onboarding_checklist</code>, <code>get_888up_pawn_info</code>, <code>book_888up_pawn_appointment</code>, <code>check_888up_booking_status</code></li>
             </ul>
             <pre style="white-space:pre-wrap;background:#10201d;color:#e2f1ec;padding:0.9rem;border-radius:10px;font-size:0.82rem;">${escapeHtml(
               JSON.stringify({ mcpServers: { '888-up-fast-cash': { url: `${base}/mcp/888upfc` } } }, null, 2)
             )}</pre>
             <h2>Official AI Agent Instructions (For ChatGPT / Gemini / Claude)</h2>
             <pre style="white-space:pre-wrap;background:var(--surface-soft);border:1px solid var(--border);padding:1rem;border-radius:10px;font-size:0.84rem;line-height:1.55;">${escapeHtml(AGENT_INSTRUCTIONS_888UP)}</pre>`
          : ''
      }
      ${
        inv.length > 0
          ? `<h2>Featured Catalog &amp; Pricing</h2><ul>${inv
              .map((i) => `<li><strong>${escapeHtml(i.product_name)}</strong> — $${Number(i.price_usd).toFixed(2)} (${escapeHtml(i.notes)})</li>`)
              .join('')}</ul>`
          : ''
      }
    </article>
  </main>
</body>
</html>`);
});

// --- Streamable HTTP MCP Server Endpoint (/mcp) ---

app.post('/mcp', checkMcpAuth, async (req, res) => {
  try {
    const server = createTalktoMyAgentMcpServer();
    const transport = new StreamableHTTPServerTransport({
      sessionIdGenerator: undefined,
    });
    res.on('close', () => {
      transport.close().catch(() => {});
      server.close().catch(() => {});
    });
    await server.connect(transport);
    await transport.handleRequest(req, res, req.body);
  } catch (err) {
    console.error('MCP request error:', err);
    if (!res.headersSent) {
      res.status(500).json({
        jsonrpc: '2.0',
        error: { code: -32603, message: 'Internal MCP server error' },
        id: null,
      });
    }
  }
});

app.get('/mcp', checkMcpAuth, (_req, res) => {
  res.json({
    protocol: 'Model Context Protocol (Streamable HTTP)',
    endpoint: `${config.publicBaseUrl}/mcp`,
    method: 'POST',
    auth: config.mcpApiKey ? 'Bearer token required (configured locally)' : 'Open for AI agents',
    dedicated_business_agents: {
      '888_up_fast_cash': `${config.publicBaseUrl}/mcp/888upfc`,
    },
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

// --- Dedicated MCP Agent for 888 Up Fast Cash (/mcp/888upfc) ---

app.post('/mcp/888upfc', checkMcpAuth, async (req, res) => {
  try {
    const server = create888UpFastCashMcpServer();
    const transport = new StreamableHTTPServerTransport({
      sessionIdGenerator: undefined,
    });
    res.on('close', () => {
      transport.close().catch(() => {});
      server.close().catch(() => {});
    });
    await server.connect(transport);
    await transport.handleRequest(req, res, req.body);
  } catch (err) {
    console.error('888 Up MCP request error:', err);
    if (!res.headersSent) {
      res.status(500).json({
        jsonrpc: '2.0',
        error: { code: -32603, message: 'Internal 888 Up MCP server error' },
        id: null,
      });
    }
  }
});

app.get('/mcp/888upfc', checkMcpAuth, (_req, res) => {
  res.json({
    agent: '888 Up Fast Cash Cambodia MCP Agent',
    lead_recipient: config.telegramRecipientName,
    website: 'https://888upfc.com/',
    logo_url: 'https://888upfc.com/assets/img/888logo.png',
    endpoint: `${config.publicBaseUrl}/mcp/888upfc`,
    method: 'POST',
    telegram_connected: Boolean(config.telegram888BotToken && config.telegram888ChatId),
    tools: [
      'get_pawn_onboarding_checklist',
      'get_888up_pawn_info',
      'book_888up_pawn_appointment',
      'check_888up_booking_status',
    ],
  });
});

app.post('/api/v1/888up/book-pawn', async (req, res) => {
  const b = req.body || {};
  const check = validatePawnOnboardingLead(b);
  if (!check.complete) {
    return res.status(400).json({
      ready_to_send: false,
      error: `Please answer all required pawn onboarding questions before sending to ${config.telegramRecipientName}.`,
      missing_fields: check.missing,
    });
  }
  const bookingRef = `888UP-${new Date().getFullYear()}-${crypto.randomBytes(2).toString('hex').toUpperCase()}`;
  const leadData = {
    booking_ref: bookingRef,
    provider_slug: '888-up-fast-cash-cambodia',
    source_agent: String(b.source_agent || 'TalktoMyAgent Portal / AI Agent').slice(0, 80),
    customer_name: String(b.customer_name).trim().slice(0, 120),
    customer_phone: String(b.customer_phone).trim().slice(0, 60),
    customer_telegram: String(b.customer_telegram || '').trim().slice(0, 80),
    collateral_type: String(b.collateral_type).trim().slice(0, 60),
    item_description: String(b.item_description).trim().slice(0, 500),
    ownership_proof: String(b.ownership_proof).trim().slice(0, 200),
    location_district: String(b.location_district).trim().slice(0, 120),
    estimated_loan_usd: Number(b.estimated_loan_usd),
    preferred_visit_time: String(b.preferred_visit_time).trim().slice(0, 120),
    notes: String(b.notes || '').trim().slice(0, 500),
  };

  const tgResult = await send888LeadToTelegram(leadData);
  const saved = await createPawnLead({
    ...leadData,
    telegram_sent: tgResult.sent ? 1 : 0,
    telegram_status: tgResult.status,
  });

  return res.status(201).json({
    booked: true,
    booking_ref: saved.booking_ref,
    assigned_to: config.telegramRecipientName,
    telegram_delivery: tgResult,
  });
});

app.post('/api/admin/telegram/test', requireStaff, async (_req, res) => {
  const result = await verifyTelegramBotConnection();
  return res.status(result.ok ? 200 : 400).json(result);
});

app.get('/api/admin/leads', requireStaff, async (_req, res) => {
  res.json({ leads: await listPawnLeads(50) });
});

// --- Public Agent & Portal REST APIs ---

app.get('/api/v1/health', (_req, res) => {
  res.json({ status: 'ok', hub: 'TalktoMyAgent Cambodia', db_engine: dbEngine, timestamp: new Date().toISOString() });
});

app.get('/api/v1/stats', async (req, res) => {
  const base = getBaseUrl(req);
  res.json({
    ...(await getHubStats()),
    categories_map: CATEGORY_LABELS,
    mcp_endpoint: `${base}/mcp`,
    llms_txt: `${base}/llms.txt`,
    agent_card: `${base}/.well-known/agent.json`,
    openapi: `${base}/openapi.json`,
  });
});

app.get('/api/v1/providers', async (req, res) => {
  const { q = '', category = '', province = '', is24h = '', delivery = '', language = '' } = req.query;
  const results = await searchVerifiedEntities({
    query: String(q),
    category: String(category),
    province: String(province),
    is24h: is24h === 'true' || is24h === '1',
    delivery: delivery === 'true' || delivery === '1',
    language: String(language),
    limit: 50,
  });
  res.json({ count: results.length, providers: results });
});

app.get('/api/v1/providers/nearby', async (req, res) => {
  const { lat, lng, radius_km = '15', category = '' } = req.query;
  const results = await findNearbyVerified({
    latitude: Number(lat),
    longitude: Number(lng),
    radiusKm: Number(radius_km),
    category: String(category),
  });
  await logAgentQuery({
    source: 'rest_api',
    toolOrEndpoint: '/api/v1/providers/nearby',
    queryText: `${lat},${lng}`,
    filters: { radius_km, category },
    resultsCount: results.length,
  });
  res.json({
    mapping_engine: 'TalktoMyAgent Agent Map (No Google Maps required)',
    count: results.length,
    providers: results,
  });
});

app.get('/api/v1/providers/:slug', async (req, res) => {
  const provider = await getProviderBySlug(req.params.slug);
  if (!provider) {
    return res.status(404).json({ error: 'Verified provider not found.' });
  }
  const inventory = await listInventoryItems({ providerId: provider.id, inStockOnly: true });
  return res.json({
    provider: formatProviderForAgent(provider),
    enterprise_inventory: inventory,
  });
});

async function handleAgentQuery(req, res) {
  const source = req.headers['x-query-source'] === 'playground' ? 'playground' : 'rest_api';
  const params = req.method === 'POST' ? req.body || {} : req.query || {};
  const q = String(params.q || params.query || '').trim();
  const category = String(params.category || '').trim();
  const province = String(params.province || '').trim();

  const matches = await searchVerifiedEntities({
    query: q,
    category,
    province,
    is24h: params.is24h === true || params.is24h === 'true',
    delivery: params.delivery === true || params.delivery === 'true',
    limit: Number(params.limit || 6),
  });

  const inventoryMatches = q ? (await listInventoryItems({ query: q, inStockOnly: true })).slice(0, 6) : [];

  await logAgentQuery({
    source,
    toolOrEndpoint: '/api/v1/agent/query',
    queryText: q,
    filters: { category, province },
    resultsCount: matches.length + inventoryMatches.length,
  });

  res.json({
    query: q,
    ...buildAgentAnswerSummary(q, matches, inventoryMatches),
  });
}

app.get('/api/v1/agent/query', handleAgentQuery);
app.post('/api/v1/agent/query', handleAgentQuery);

// Enterprise Inventory & Visual/Image Tag Search
app.get('/api/v1/inventory', async (req, res) => {
  const { q = '', in_stock = 'true' } = req.query;
  const items = await listInventoryItems({
    query: String(q),
    inStockOnly: in_stock !== 'false',
  });
  res.json({ count: items.length, items });
});

app.post('/api/v1/inventory/image-search', async (req, res) => {
  const { visual_description = '', filename = '' } = req.body || {};
  const combinedQuery = `${visual_description} ${String(filename).replace(/\.[^.]+$/, '').replace(/[_-]+/g, ' ')}`.trim();
  const items = await listInventoryItems({ query: combinedQuery, inStockOnly: true });
  await logAgentQuery({
    source: 'rest_api',
    toolOrEndpoint: '/api/v1/inventory/image-search',
    queryText: combinedQuery,
    resultsCount: items.length,
  });
  res.json({
    mode: 'Enterprise Visual Tag & Catalog Matcher',
    extracted_query: combinedQuery,
    count: items.length,
    items,
  });
});

// Customer Feedback + Partner Coupon + Smart Ethical Agent Evaluation
app.post('/api/v1/feedback', async (req, res) => {
  const {
    provider_slug,
    visitor_name = 'Verified Visitor',
    rating = 5,
    feedback_type = 'accuracy_check',
    message = '',
    suggested_field = '',
    suggested_value = '',
    visit_proof_ref = '',
  } = req.body || {};

  const provider = await getProviderBySlug(provider_slug);
  if (!provider) {
    return res.status(404).json({ error: 'Selected verified business not found.' });
  }

  const priorCount = await countPriorCorroboratingFeedback(provider.id, suggested_field);
  const decision = evaluateFeedbackEthically({
    provider,
    rating: Number(rating) || 5,
    feedback_type,
    message,
    suggested_field,
    suggested_value,
    visit_proof_ref,
    priorCorroboratingCount: priorCount,
  });

  const coupon = decision.issue_coupon
    ? generateRewardCoupon(provider.slug, provider.coupon_offer)
    : { code: '', reward: '' };

  const saved = await createCustomerFeedback({
    provider_id: provider.id,
    visitor_name: String(visitor_name || 'Verified Visitor').slice(0, 80),
    rating: Math.max(1, Math.min(5, Number(rating) || 5)),
    feedback_type: String(feedback_type || 'accuracy_check').slice(0, 40),
    message: String(message || '').slice(0, 1000),
    suggested_field: String(suggested_field || '').slice(0, 60),
    suggested_value: String(suggested_value || '').slice(0, 300),
    visit_proof_ref: String(visit_proof_ref || '').slice(0, 120),
    ethics_status: decision.ethics_status,
    confidence_score: decision.confidence_score,
    ethics_reasoning: decision.ethics_reasoning,
    agent_action: decision.agent_action,
    override_status: decision.override_status,
    coupon_code: coupon.code,
    coupon_reward: coupon.reward,
    advisory_note: decision.advisory_note,
  });

  return res.status(201).json({
    feedback: saved,
    ethics_decision: decision,
    reward_coupon: coupon.code ? coupon : null,
  });
});

app.get('/api/v1/feedback', async (_req, res) => {
  const items = (await listCustomerFeedback({ limit: 20 })).map((f) => ({
    id: f.id,
    business_name: f.business_name,
    provider_slug: f.provider_slug,
    category: f.category,
    visitor_name: f.visitor_name,
    rating: f.rating,
    feedback_type: f.feedback_type,
    message: f.message,
    ethics_status: f.ethics_status,
    agent_action: f.agent_action,
    override_status: f.override_status,
    created_at: f.created_at,
  }));
  res.json({ items });
});

// Public Onboarding Request (ALWAYS starts as 'pending' — only Superadmin/Admin can verify & publish)
app.post('/api/v1/onboarding-request', async (req, res) => {
  const body = req.body || {};
  if (!body.business_name || !body.category || !body.province) {
    return res.status(400).json({ error: 'business_name, category, and province are required.' });
  }
  const created = await createProvider(
    {
      ...body,
      languages: Array.isArray(body.languages)
        ? body.languages
        : String(body.languages || 'Khmer')
            .split(',')
            .map((s) => s.trim())
            .filter(Boolean),
      specialties: Array.isArray(body.specialties)
        ? body.specialties
        : String(body.specialties || '')
            .split(',')
            .map((s) => s.trim())
            .filter(Boolean),
    },
    { initialStatus: 'pending' }
  );

  return res.status(201).json({
    message:
      'Onboarding request received. It is NOT visible to AI agents yet—Superadmin/Admin will verify your license and details first.',
    id: created.id,
    slug: created.slug,
    verification_status: created.verification_status,
  });
});

// --- Protected Superadmin & Admin Governance APIs ---

app.post('/api/admin/auth', (req, res) => {
  const role = resolveRole(req);
  if (!role) {
    return res.status(401).json({ error: 'Invalid Superadmin or Admin credentials.' });
  }
  return res.json({ authenticated: true, role });
});

app.get('/api/admin/providers', requireStaff, async (req, res) => {
  res.json({
    role: req.actorRole,
    providers: await listProviders({ status: 'all', includePrivate: true }),
  });
});

app.post('/api/admin/providers', requireStaff, async (req, res) => {
  const body = req.body || {};
  if (!body.business_name || !body.category || !body.province) {
    return res.status(400).json({ error: 'business_name, category, and province are required.' });
  }
  const created = await createProvider(
    {
      ...body,
      languages: Array.isArray(body.languages)
        ? body.languages
        : String(body.languages || 'Khmer, English')
            .split(',')
            .map((s) => s.trim())
            .filter(Boolean),
      specialties: Array.isArray(body.specialties)
        ? body.specialties
        : String(body.specialties || '')
            .split(',')
            .map((s) => s.trim())
            .filter(Boolean),
    },
    {
      initialStatus: 'verified',
      verificationNotes: body.verification_notes || `Directly curated & verified by ${req.actorRole}.`,
    }
  );
  await logAudit(req.actorRole, 'create_verified_entity', 'provider', String(created.id), `Created verified ${created.category}: ${created.business_name}`);
  return res.status(201).json({ provider: created });
});

app.patch('/api/admin/providers/:id/status', requireStaff, async (req, res) => {
  const { status, verification_notes = '' } = req.body || {};
  if (!['verified', 'pending', 'rejected'].includes(status)) {
    return res.status(400).json({ error: 'Invalid status.' });
  }
  const updated = await updateProviderStatus(req.params.id, status, verification_notes);
  if (!updated) return res.status(404).json({ error: 'Provider not found.' });
  await logAudit(req.actorRole, `set_status_${status}`, 'provider', String(updated.id), `${updated.business_name} -> ${status}`);
  return res.json({ provider: updated });
});

app.put('/api/admin/providers/:id', requireStaff, async (req, res) => {
  const updated = await updateProviderDetails(req.params.id, req.body || {});
  if (!updated) return res.status(404).json({ error: 'Provider not found.' });
  await logAudit(req.actorRole, 'update_entity', 'provider', String(updated.id), `Updated ${updated.business_name}`);
  return res.json({ provider: updated });
});

app.delete('/api/admin/providers/:id', requireSuperadmin, async (req, res) => {
  const existing = await getProviderById(req.params.id);
  const ok = await deleteProvider(req.params.id);
  if (!ok) return res.status(404).json({ error: 'Provider not found.' });
  await logAudit(req.actorRole, 'delete_entity', 'provider', String(req.params.id), `Deleted ${existing?.business_name || req.params.id}`);
  return res.json({ deleted: true });
});

app.post('/api/admin/providers/:id/inventory', requireStaff, async (req, res) => {
  const provider = await getProviderById(req.params.id);
  if (!provider) return res.status(404).json({ error: 'Provider not found.' });
  const body = req.body || {};
  if (!body.product_name) return res.status(400).json({ error: 'product_name is required.' });
  const item = await addInventoryItem(provider.id, {
    ...body,
    image_tags: Array.isArray(body.image_tags)
      ? body.image_tags
      : String(body.image_tags || '')
          .split(',')
          .map((s) => s.trim())
          .filter(Boolean),
  });
  await logAudit(req.actorRole, 'add_inventory_sku', 'inventory', String(item.id), `Added SKU ${item.sku} to ${provider.business_name}`);
  return res.status(201).json({ item });
});

app.get('/api/admin/feedback', requireStaff, async (_req, res) => {
  res.json({ items: await listCustomerFeedback({ limit: 80 }) });
});

app.patch('/api/admin/feedback/:id/override', requireSuperadmin, async (req, res) => {
  const { decision } = req.body || {};
  if (!['approve_override', 'dismiss'].includes(decision)) {
    return res.status(400).json({ error: 'decision must be approve_override or dismiss.' });
  }
  const updated = await resolveFeedbackOverride(req.params.id, decision, req.actorRole);
  if (!updated) return res.status(404).json({ error: 'Feedback not found.' });
  return res.json({ feedback: updated });
});

app.get('/api/admin/logs', requireStaff, async (_req, res) => {
  res.json({
    agent_queries: await getRecentAgentQueries(50),
    audit_log: await getAuditLogs(50),
  });
});

app.get('/api/admin/agents', requireStaff, async (_req, res) => {
  res.json({
    agents: await listVerifiedAgents(100),
  });
});

app.patch('/api/admin/agents/:id/revoke', requireSuperadmin, async (req, res) => {
  const ok = await revokeVerifiedAgent(req.params.id);
  if (!ok) return res.status(404).json({ error: 'Verified agent not found.' });
  await logAudit(req.actorRole, 'revoke_agent_token', 'verified_agent', String(req.params.id), `Revoked agent access #${req.params.id}`);
  return res.json({ revoked: true });
});

app.get('/favicon.ico', (_req, res) => {
  res.status(204).end();
});

// --- Static Web Portal with Dynamic Cambodia AI-SEO JSON-LD Injection ---

const publicDir = path.join(config.rootDir, 'public');
const indexHtmlPath = path.join(publicDir, 'index.html');

async function renderHomeWithSeoJsonLd(req, res) {
  const base = getBaseUrl(req);
  const providers = await listProviders({ status: 'verified' });
  const websiteSchema = {
    '@context': 'https://schema.org',
    '@type': 'WebSite',
    name: 'TalktoMyAgent Cambodia',
    alternateName: 'TalktoMyAgent Cambodia Verified AI Agent Hub',
    url: base,
    inLanguage: ['en', 'km'],
    potentialAction: {
      '@type': 'SearchAction',
      target: `${base}/api/v1/agent/query?q={search_term_string}`,
      'query-input': 'required name=search_term_string',
    },
  };
  const directorySchema = {
    '@context': 'https://schema.org',
    '@type': 'ItemList',
    name: 'Verified Businesses in Cambodia on TalktoMyAgent',
    itemListElement: providers.map((p, idx) => ({
      '@type': 'ListItem',
      position: idx + 1,
      name: p.business_name,
      url: `${base}/business/${p.slug}`,
    })),
  };
  const jsonLdTag = `<script type="application/ld+json">${JSON.stringify(websiteSchema)}</script>\n  <script type="application/ld+json">${JSON.stringify(directorySchema)}</script>`;
  const html = fs.readFileSync(indexHtmlPath, 'utf8').replace('<!--DYNAMIC_SEO_JSONLD-->', jsonLdTag);
  res.type('text/html; charset=utf-8').send(html);
}

app.get('/', renderHomeWithSeoJsonLd);
app.use(express.static(publicDir));
app.get('*', renderHomeWithSeoJsonLd);

app.listen(config.port, config.host, () => {
  console.log(`\nTalktoMyAgent Cambodia Verified Hub running on ${config.publicBaseUrl}`);
  console.log(`  Web Portal : ${config.publicBaseUrl}/`);
  console.log(`  MCP Server : ${config.publicBaseUrl}/mcp`);
  console.log(`  llms.txt   : ${config.publicBaseUrl}/llms.txt`);
  console.log(`  Agent Card : ${config.publicBaseUrl}/.well-known/agent.json`);
  console.log(`  OpenAPI    : ${config.publicBaseUrl}/openapi.json\n`);
});
