import { config } from './config.js';

const COLLATERAL_LABELS = {
  super_car: 'Super Car (រថយន្តទំនើប)',
  vehicle_or_card: 'Vehicle / Registration Card (យានយន្ត / កាតគ្រី)',
  real_estate_title: 'Real Estate Title (ប្លង់ដី / ប្លង់ផ្ទះ / ប្លង់តូប)',
  luxury_watch: 'Luxury Watch (នាឡិកាដៃប្រណិត)',
  jewelry: 'Jewelry (គ្រឿងអលង្ការ)',
  electronics: 'Electronic Devices (គ្រឿងអេឡិចត្រូនិច)',
  other: 'Other Asset',
};

export const REQUIRED_PAWN_ONBOARDING_FIELDS = [
  { key: 'customer_name', label: 'Full Name (ឈ្មោះពេញ)', minLen: 2 },
  { key: 'customer_phone', label: 'Cambodia Phone Number (លេខទូរស័ព្ទ)', minLen: 6 },
  { key: 'collateral_type', label: 'Collateral Type (ប្រភេទទ្រព្យបញ្ចាំ)', minLen: 2 },
  { key: 'item_description', label: 'Item Details — Brand, Model, Year, Condition (ព័ត៌មានលម្អិតទ្រព្យ)', minLen: 4 },
  { key: 'ownership_proof', label: 'Ownership / Legal Document Available (ឯកសារបញ្ជាក់កម្មសិទ្ធិ)', minLen: 2 },
  { key: 'estimated_loan_usd', label: 'Requested Cash Amount in USD (ចំនួនទឹកប្រាក់ត្រូវការជា USD)', isNumber: true },
  { key: 'location_district', label: 'Customer District / Province (ទីតាំងខណ្ឌ / ខេត្ត)', minLen: 2 },
  { key: 'preferred_visit_time', label: 'Preferred Visit or Call Time (ម៉ោងងាយស្រួលទាក់ទង ឬមកសាខា)', minLen: 2 },
];

export function validatePawnOnboardingLead(data = {}) {
  const missing = [];
  for (const field of REQUIRED_PAWN_ONBOARDING_FIELDS) {
    const val = data[field.key];
    if (field.isNumber) {
      const num = Number(val);
      if (!Number.isFinite(num) || num <= 0) {
        missing.push({ field: field.key, prompt: field.label });
      }
    } else if (!val || String(val).trim().length < (field.minLen || 1)) {
      missing.push({ field: field.key, prompt: field.label });
    }
  }
  return {
    complete: missing.length === 0,
    missing,
  };
}

export function format888TelegramLeadMessage(lead) {
  const recipient = config.telegramRecipientName || 'Leak Chanmolika';
  const lines = [
    `🔔 *NEW VERIFIED PAWN ONBOARDING LEAD*`,
    `👩‍💼 *Assigned To:* ${recipient} (888 Up Fast Cash)`,
    `🆔 *Booking Ref:* \`${lead.booking_ref}\``,
    `🤖 *Source AI Agent:* ${lead.source_agent || 'ChatGPT / Gemini MCP'}`,
    ``,
    `👤 *Customer Name:* ${lead.customer_name}`,
    `📞 *Phone:* ${lead.customer_phone}`,
    lead.customer_telegram ? `💬 *Customer Telegram:* ${lead.customer_telegram}` : null,
    `📍 *Location:* ${lead.location_district}`,
    ``,
    `🏷️ *Collateral Type:* ${COLLATERAL_LABELS[lead.collateral_type] || lead.collateral_type}`,
    `📝 *Item Details:* ${lead.item_description}`,
    `📄 *Ownership Proof:* ${lead.ownership_proof}`,
    `💵 *Requested Cash:* $${Number(lead.estimated_loan_usd).toLocaleString()} USD`,
    `🕒 *Preferred Visit/Call:* ${lead.preferred_visit_time}`,
    lead.notes ? `📌 *Notes:* ${lead.notes}` : null,
    ``,
    `✅ _All 8 onboarding questions completed. Ready for 15-minute evaluation._`,
  ];
  return lines.filter(Boolean).join('\n');
}

export async function send888LeadToTelegram(lead) {
  const token = config.telegram888BotToken;
  const chatId = config.telegram888ChatId;
  const recipient = config.telegramRecipientName || 'Leak Chanmolika';
  const formattedText = format888TelegramLeadMessage(lead);

  if (!token || !chatId) {
    return {
      sent: false,
      recipient,
      status: 'pending_local_bot_config',
      message: `Onboarding lead saved locally for ${recipient}. Set TELEGRAM_888UP_BOT_TOKEN and TELEGRAM_888UP_CHAT_ID in your local .env (uncommitted) to deliver live Telegram alerts.`,
      preview: formattedText,
    };
  }

  try {
    const res = await fetch(`https://api.telegram.org/bot${token}/sendMessage`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        chat_id: chatId,
        text: formattedText,
        parse_mode: 'Markdown',
      }),
    });
    const data = await res.json();
    if (!res.ok || !data.ok) {
      return {
        sent: false,
        recipient,
        status: 'telegram_api_error',
        message: data.description || `Telegram HTTP ${res.status}`,
        preview: formattedText,
      };
    }
    return {
      sent: true,
      recipient,
      status: 'delivered_to_telegram',
      telegram_message_id: data.result?.message_id || null,
      message: `Complete pawn onboarding lead sent to ${recipient} on Telegram.`,
    };
  } catch (err) {
    return {
      sent: false,
      recipient,
      status: 'network_error',
      message: err.message,
      preview: formattedText,
    };
  }
}

export async function verifyTelegramBotConnection() {
  const token = config.telegram888BotToken;
  const chatId = config.telegram888ChatId;
  if (!token || !chatId) {
    return {
      ok: false,
      status: 'missing_local_env',
      message: 'Please set TELEGRAM_888UP_BOT_TOKEN and TELEGRAM_888UP_CHAT_ID in your local .env file.',
    };
  }
  try {
    const meRes = await fetch(`https://api.telegram.org/bot${token}/getMe`);
    const meData = await meRes.json();
    if (!meData.ok) {
      return { ok: false, status: 'invalid_bot_token', message: meData.description || 'Invalid bot token.' };
    }
    const sendRes = await fetch(`https://api.telegram.org/bot${token}/sendMessage`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        chat_id: chatId,
        text: `✅ TalktoMyAgent MCP Bot (@${meData.result.username}) is connected and ready to send verified pawn onboarding leads to ${config.telegramRecipientName}.`,
      }),
    });
    const sendData = await sendRes.json();
    return {
      ok: Boolean(sendData.ok),
      bot_username: meData.result.username,
      recipient: config.telegramRecipientName,
      status: sendData.ok ? 'connected' : 'send_failed',
      message: sendData.ok ? 'Test message delivered on Telegram!' : sendData.description,
    };
  } catch (err) {
    return { ok: false, status: 'network_error', message: err.message };
  }
}
