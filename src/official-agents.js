// Official AI Agent Allowlist — Only official AI agents (ChatGPT, OpenAI Codex,
// Google Gemini, Anthropic Claude, Perplexity) may exchange auth tokens or access MCP.

export const ALLOWED_OFFICIAL_PLATFORMS = [
  'ChatGPT',
  'OpenAI Codex',
  'Google Gemini',
  'Google Antigravity',
  'Anthropic Claude',
  'Perplexity',
];

const OFFICIAL_PROVIDER_RULES = [
  {
    provider: 'OpenAI / ChatGPT',
    pattern: /(GPTBot|OAI-SearchBot|ChatGPT-User|ChatGPT|OpenAI|bingbot)/i,
  },
  {
    provider: 'OpenAI Codex',
    pattern: /(Codex|openai-codex|codex-cli)/i,
  },
  {
    provider: 'Google Gemini',
    pattern: /(Gemini|Google-Extended|Google-CloudVertexBot|GoogleOther|Googlebot|Google-Read-Aloud|Google-InspectionTool|Google-NotebookLM|GoogleProducer|APIs-Google|Google-Safety|Google-Agent)/i,
  },
  {
    provider: 'Google Antigravity',
    pattern: /(Antigravity|anti-gravity|antigravity-agent|agy-cli)/i,
  },
  {
    provider: 'Anthropic Claude',
    pattern: /(ClaudeBot|Claude-Web|Claude-User|Claude-SearchBot|ClaudeCode|Claude-Code|Claude-Desktop|Claude|anthropic-ai|Anthropic)/i,
  },
  {
    provider: 'Perplexity',
    pattern: /(PerplexityBot|Perplexity-User|Perplexity)/i,
  },
  {
    provider: 'Official AI Search Crawler',
    pattern: /(Applebot-Extended|Applebot|Meta-ExternalAgent|DuckAssistBot|YouBot)/i,
  },
];

const OFFICIAL_PLATFORM_VALUE_PATTERN =
  /^(chatgpt|openai|codex|openai\s*codex|gemini|google\s*gemini|antigravity|anti-gravity|google\s*antigravity|claude|anthropic|anthropic\s*claude|claude\s*code|perplexity)$/i;

const HUMAN_BROWSER_UA_PATTERN =
  /(Mozilla\/5\.0.*(Chrome|Safari|Firefox|Edg|Opera|OPR|Mobile))/i;

const UNOFFICIAL_HTTP_TOOL_PATTERN =
  /(curl\/|wget\/|python-requests|httpx|aiohttp|axios|node-fetch|undici|Go-http-client|okhttp|PostmanRuntime|Insomnia)/i;

const VALID_MCP_RPC_METHOD_PATTERN =
  /^(initialize|notifications\/[a-zA-Z0-9_/-]+|ping|tools\/(list|call)|resources\/(list|read|templates\/list|subscribe|unsubscribe)|prompts\/(list|get)|logging\/setLevel|completion\/complete)$/;

export function detectOfficialAiAgent(req) {
  const ua = String(req.headers['user-agent'] || '').trim();
  const clientHeader = String(req.headers['x-agent-client'] || '').trim();
  const mcpClientName = String(req.body?.params?.clientInfo?.name || '').trim();
  const candidates = [ua, clientHeader, mcpClientName].filter(Boolean);

  if (candidates.length === 0) return null;

  for (const text of candidates) {
    for (const rule of OFFICIAL_PROVIDER_RULES) {
      const match = text.match(rule.pattern);
      if (match) {
        return {
          allowed: true,
          provider: rule.provider,
          matched: match[0],
        };
      }
    }
  }

  return null;
}

export function isOfficialPlatformName(platform) {
  return OFFICIAL_PLATFORM_VALUE_PATTERN.test(String(platform || '').trim());
}

export function isHumanBrowser(req) {
  if (detectOfficialAiAgent(req)) return false;
  const ua = String(req.headers['user-agent'] || '');
  const secFetchMode = String(req.headers['sec-fetch-mode'] || '').toLowerCase();
  const secFetchDest = String(req.headers['sec-fetch-dest'] || '').toLowerCase();
  const secChUa = String(req.headers['sec-ch-ua'] || '').trim();
  if (secFetchMode === 'navigate' || secFetchDest === 'document' || Boolean(secChUa)) {
    return true;
  }
  return HUMAN_BROWSER_UA_PATTERN.test(ua);
}

export function isValidMcpJsonRpcRequest(req) {
  if (req.method !== 'POST') return false;
  if (isHumanBrowser(req)) return false;
  const body = req.body;
  if (!body || typeof body !== 'object') return false;
  if (body.jsonrpc !== '2.0' || typeof body.method !== 'string') return false;
  return VALID_MCP_RPC_METHOD_PATTERN.test(body.method);
}

export function isUnofficialTool(req) {
  if (detectOfficialAiAgent(req)) return false;
  const ua = String(req.headers['user-agent'] || '');
  return !ua.trim() || UNOFFICIAL_HTTP_TOOL_PATTERN.test(ua);
}
