import dotenv from 'dotenv';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

dotenv.config();

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const ROOT_DIR = path.resolve(__dirname, '..');

export const config = {
  rootDir: ROOT_DIR,
  port: Number(process.env.PORT || 3000),
  host: process.env.HOST || '0.0.0.0',
  publicBaseUrl: (
    process.env.PUBLIC_BASE_URL ||
    (process.env.RAILWAY_PUBLIC_DOMAIN ? `https://${process.env.RAILWAY_PUBLIC_DOMAIN}` : `http://localhost:${process.env.PORT || 3000}`)
  ).replace(/\/+$/, ''),
  agentOnlyMode: String(process.env.AGENT_ONLY_MODE || 'true').toLowerCase() !== 'false',
  databaseUrl: (process.env.DATABASE_URL || '').trim(),
  dbPath: path.resolve(ROOT_DIR, process.env.DB_PATH || './data/talktomyagent.db'),
  superadminEmail: (process.env.SUPERADMIN_EMAIL || '').trim().toLowerCase(),
  superadminPassword: process.env.SUPERADMIN_PASSWORD || '',
  adminEmail: (process.env.ADMIN_EMAIL || '').trim().toLowerCase(),
  adminPassword: process.env.ADMIN_PASSWORD || '',
  mcpApiKey: process.env.MCP_API_KEY || '',
  telegramRecipientName: process.env.TELEGRAM_RECIPIENT_NAME || 'Leak Chanmolika',
  telegram888BotToken: process.env.TELEGRAM_888UP_BOT_TOKEN || '',
  telegram888ChatId: process.env.TELEGRAM_888UP_CHAT_ID || '',
  geminiApiKey: process.env.GEMINI_API_KEY || '',
  openaiApiKey: process.env.OPENAI_API_KEY || '',
};
