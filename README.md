# TalktoMyAgent Cambodia — Verified AI Agent & MCP Hub

A centralized, **Superadmin & Admin curated** AI Agent and **Model Context Protocol (MCP)** hub focused on Cambodia's **Pharma & Healthcare** industry—with multi-category support for **Hospitality/Hotels**, **Jobs & Talent A2A transfer**, and **Enterprise Live Inventory + Visual Search**.

## Why TalktoMyAgent?
- **No Website or Google Maps Required**: Many Cambodian pharmacies, clinics, hospitals, and hotels operate only on Facebook or Telegram. TalktoMyAgent centralizes their verified context, GPS coordinates, and Khmer landmark directions so ChatGPT, Gemini, Claude, and MCP agents can find and refer them accurately.
- **Anti-Fake Trust Governance**: Only **Superadmin** and **Admin** (authenticated via local `.env` credentials) can verify and publish entities by category.
- **Affordable Hosting & Enterprise Ready**: Designed around a **\$5 / 1 GB** verified data hosting tier, plus an **Enterprise Tier** with live SKU inventory APIs and visual/image product tag matching.
- **Ethical Learning Loop & Partner Coupons**: Returning customers submit real visit feedback to earn a partner coupon code. Our **Ethical Verification Guardrail** (`src/ethics.js`) blocks spam/prompt injections, locks regulated MoH/MoT license fields for Superadmin-only review, and attaches transparent visitor advisories when corroborated.
- **100% Local Credentials**: All passwords, API keys, and the SQLite database stay strictly local (`.env` and `data/` are gitignored).

## Quick Start (Local)

```bash
cp .env.example .env
# Edit .env with your own local SUPERADMIN_PASSWORD and ADMIN_PASSWORD
npm install
npm start
```

Open `http://localhost:3000`.

## Connecting External AI Agents

### 1. Model Context Protocol (MCP — Streamable HTTP)
Add this to Claude Desktop, Cursor, or any MCP-compatible client:
```json
{
  "mcpServers": {
    "talktomyagent-cambodia": {
      "url": "http://localhost:3000/mcp"
    }
  }
}
```
Or run over local stdio:
```bash
npm run mcp:stdio
```

**Exposed MCP Tools**:
- `search_cambodia_verified` — search verified pharmacies, hospitals, clinics, distributors, hotels, and job talent
- `get_verified_profile` — full verified details, license ID, Telegram/Facebook referral links, and enterprise inventory
- `find_nearby_agent_map` — locate nearest verified entities by GPS + landmark directions (no Google Maps needed)
- `search_enterprise_inventory` — search live pharmacy/store stock by medicine name, SKU, or visual image descriptors
- `submit_verified_feedback` — submit real visit feedback, run ethical checks, and issue a partner reward coupon
- `list_cambodia_hub_coverage` — hub statistics and governance policy

### 2. ChatGPT, Gemini & Web AI Discovery
- `GET /llms.txt` — concise LLM-readable index
- `GET /llms-full.txt` — full verified Markdown knowledge base
- `GET /.well-known/agent.json` — A2A (Agent-to-Agent) Agent Card
- `GET /openapi.json` — OpenAPI 3.1 schema for ChatGPT Actions / Gemini Extensions
- `GET /api/v1/agent/query?q=...` — structured JSON referral query endpoint

## Security & Local Credentials
- Never commit `.env` or `data/*.db` (both are listed in `.gitignore`).
- Set strong `SUPERADMIN_PASSWORD` and `ADMIN_PASSWORD` values in your local `.env`.
- Optionally set `MCP_API_KEY` in `.env` if you want to require `Authorization: Bearer <key>` on `/mcp`.
