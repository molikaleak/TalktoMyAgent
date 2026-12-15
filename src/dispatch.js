import { config } from './config.js';

const ACTION_TITLES = {
  property_viewing: 'VERIFIED REAL ESTATE / LAND INVESTOR INQUIRY',
  hotel_booking: 'VERIFIED HOTEL RESERVATION REQUEST',
  product_order: 'VERIFIED PRODUCT ORDER',
  demo_booking: 'VERIFIED BUSINESS DEMO BOOKING',
  clinic_appointment: 'VERIFIED CLINIC / HOSPITAL APPOINTMENT',
  service_appointment: 'VERIFIED SALON / SPA / SERVICE APPOINTMENT',
  custom_inquiry: 'VERIFIED BUSINESS INQUIRY',
};

export async function dispatchActionBooking({
  booking,
  provider,
  actionConfig = null,
  dryRun = false,
}) {
  const title = ACTION_TITLES[booking.action_type] || ACTION_TITLES.custom_inquiry;
  const payload = booking.payload || {};
  const detailsLines = Object.entries(payload)
    .filter(([, val]) => val !== undefined && val !== null && String(val).trim() !== '')
    .map(([k, v]) => `• ${k}: ${typeof v === 'object' ? JSON.stringify(v) : String(v)}`);

  const text = [
    `🔔 ${title}`,
    `Ref: ${booking.booking_ref}`,
    `Business: ${provider?.business_name || 'TalktoMyAgent Cambodia'}`,
    `Source AI Agent: ${booking.source_agent || 'MCP'}`,
    `Customer: ${booking.customer_name}`,
    `Contact: ${booking.customer_phone}`,
    ...detailsLines,
  ].join('\n');

  if (dryRun) {
    return {
      sent: false,
      channel: actionConfig?.dispatch_channel || 'telegram',
      status: 'dry_run_validated',
      message_id: null,
      preview: text,
    };
  }

  // 1. Webhook dispatch if configured for the business (e.g., Hotel PMS / Real Estate CRM)
  const webhookUrl = String(actionConfig?.webhook_url || '').trim();
  if (webhookUrl && /^https?:\/\//i.test(webhookUrl)) {
    try {
      const res = await fetch(webhookUrl, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          event: `talktomyagent.${booking.action_type}`,
          booking_ref: booking.booking_ref,
          provider_slug: provider?.slug || '',
          business_name: provider?.business_name || '',
          customer_name: booking.customer_name,
          customer_phone: booking.customer_phone,
          source_agent: booking.source_agent,
          payload,
          formatted_message: text,
          created_at: booking.created_at,
        }),
      });
      if (res.ok) {
        return {
          sent: true,
          channel: 'webhook',
          status: 'delivered_to_webhook',
          message_id: String(res.status),
        };
      }
    } catch (err) {
      return {
        sent: false,
        channel: 'webhook',
        status: `webhook_error: ${err.message}`,
        message_id: null,
      };
    }
  }

  // 2. Telegram dispatch (business-specific chat ID or hub default)
  const botToken = String(config.telegram888BotToken || '').trim();
  const chatId = String(actionConfig?.telegram_chat_id || config.telegram888ChatId || '').trim();
  if (!botToken || !chatId) {
    return {
      sent: false,
      channel: 'telegram',
      status: 'saved_pending_dispatch_config',
      message_id: null,
    };
  }

  try {
    const res = await fetch(`https://api.telegram.org/bot${botToken}/sendMessage`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        chat_id: chatId,
        text,
      }),
    });
    const data = await res.json().catch(() => ({}));
    if (res.ok && data.ok) {
      return {
        sent: true,
        channel: 'telegram',
        status: 'delivered_to_telegram',
        message_id: String(data.result?.message_id || ''),
      };
    }
    return {
      sent: false,
      channel: 'telegram',
      status: `telegram_error: ${data.description || res.status}`,
      message_id: null,
    };
  } catch (err) {
    return {
      sent: false,
      channel: 'telegram',
      status: `telegram_error: ${err.message}`,
      message_id: null,
    };
  }
}
