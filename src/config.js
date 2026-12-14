import dotenv from 'dotenv';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

dotenv.config();

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const ROOT_DIR = path.resolve(__dirname, '..');

const rawPublicUrl = (process.env.PUBLIC_BASE_URL || '').trim().replace(/\/+$/, '');
const isProdEnv = Boolean(
  process.env.RAILWAY_PUBLIC_DOMAIN ||
    process.env.RAILWAY_ENVIRONMENT ||
    process.env.DATABASE_URL
);
const sanitizedPublicUrl =
  rawPublicUrl && !(isProdEnv && /localhost|127\.0\.0\.1/i.test(rawPublicUrl))
    ? rawPublicUrl
    : '';

export const config = {
  rootDir: ROOT_DIR,
  port: Number(process.env.PORT || 3000),
  host: process.env.HOST || '0.0.0.0',
  publicBaseUrl: (
    sanitizedPublicUrl ||
    (isProdEnv
      ? 'https://khmer24agent.site'
      : `http://localhost:${process.env.PORT || 3000}`)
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
