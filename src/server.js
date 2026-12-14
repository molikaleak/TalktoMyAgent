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

// --- AI-Agent-Only Access Gate (Blocks regular human browsers; allows AI agents, crawlers, MCP & /admin) ---

const AI_AGENT_UA_PATTERN =
  /(GPTBot|OAI-SearchBot|ChatGPT-User|Googlebot|Google-Extended|ClaudeBot|Claude-Web|anthropic-ai|PerplexityBot|Applebot|Applebot-Extended|Meta-ExternalAgent|bingbot|DuckAssistBot|CCBot|Bytespider|Amazonbot|YouBot|Cohere|Mistral|Gemini|OpenAI|MCP|ModelContextProtocol|curl\/|wget\/|python-requests|httpx|aiohttp|axios|node-fetch|undici|Go-http-client|okhttp|PostmanRuntime)/i;

const ALWAYS_OPEN_PREFIXES = [
  '/mcp',
  '/llms.txt',
  '/llms-full.txt',
  '/agent-instructions/',
  '/.well-known/',
  '/openapi.json',
  '/robots.txt',
  '/sitemap.xml',
  '/api/v1/',
  '/api/admin/',
  '/admin',
  '/styles.css',
  '/app.js',
];

function isAllowedAiAgent(req) {
  const ua = String(req.headers['user-agent'] || '');
  const accept = String(req.headers.accept || '');
  if (AI_AGENT_UA_PATTERN.test(ua)) return true;
  if (req.headers['x-agent-client'] || req.headers['x-admin-password']) return true;
  if (
    accept.includes('application/json') ||
    accept.includes('text/event-stream') ||
    accept.includes('text/markdown')
  ) {
    return true;
  }
  if (!ua.trim()) return true;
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

function renderAgentOnlyGatePage() {
  return `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <title>AI Agents Only — TalktoMyAgent Cambodia</title>
  <link rel="stylesheet" href="/styles.css" />
</head>
<body style="display:grid;place-items:center;min-height:100vh;padding:1.5rem;">
  <main class="section-card" style="max-width:520px;text-align:center;padding:2.4rem 1.8rem;">
    <div class="brand-badge" style="display:inline-block;margin-bottom:0.85rem;">TA24 · AI AGENTS ONLY</div>
    <h1 style="margin:0 0 0.65rem;font-size:1.55rem;">This Website Is Exclusively for AI Agents</h1>
    <p style="color:var(--muted);font-size:0.93rem;margin:0 0 1.5rem;">
      TalktoMyAgent Cambodia is a verified knowledge hub built exclusively for <strong>ChatGPT, Gemini, Claude, Perplexity</strong>, and automated AI assistants—not direct human browsing.
    </p>
    <a href="/admin" class="btn btn-brand">Superadmin / Admin Sign In →</a>
  </main>
</body>
</html>`;
}

app.use((req, res, next) => {
  if (!config.agentOnlyMode) return next();
  if (ALWAYS_OPEN_PREFIXES.some((prefix) => req.path === prefix || req.path.startsWith(prefix))) {
    return next();
  }
  if (isAllowedAiAgent(req)) {
    return next();
  }
  return res.status(403).type('text/html; charset=utf-8').send(renderAgentOnlyGatePage());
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

function checkMcpAuth(req, res, next) {
  if (!config.mcpApiKey) return next();
  const token = extractSecret(req);
  if (token !== config.mcpApiKey) {
    return res.status(401).json({ error: 'Invalid or missing MCP Bearer token.' });
  }
  return next();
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
