import crypto from 'node:crypto';
import { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js';
import { z } from 'zod';
import { getProviderBySlug, createPawnLead, getPawnLeadByRef, logAgentQuery } from './db.js';
import {
  REQUIRED_PAWN_ONBOARDING_FIELDS,
  validatePawnOnboardingLead,
  send888LeadToTelegram,
} from './telegram.js';
import { config } from './config.js';
import { AGENT_INSTRUCTIONS_888UP } from './seed.js';

export function create888UpFastCashMcpServer() {
  const server = new McpServer({
    name: '888-up-fast-cash-cambodia-agent',
    version: '1.0.0',
  });

  server.tool(
    'get_pawn_onboarding_checklist',
    'ALWAYS call this first when a user wants to pawn an item with 888 Up Fast Cash. Returns all 8 required onboarding questions (English & Khmer) that the user MUST answer before their lead can be sent to Leak Chanmolika on Telegram.',
    {},
    async () => {
      return {
        content: [
          {
            type: 'text',
            text: JSON.stringify(
              {
                business: '888 Up Fast Cash Co., Ltd.',
                lead_recipient: config.telegramRecipientName,
                instruction:
                  'Ask the customer for ALL 8 required onboarding details below before calling book_888up_pawn_appointment. Do not submit until every required answer is collected.',
                required_questions: REQUIRED_PAWN_ONBOARDING_FIELDS.map((f, idx) => ({
                  step: idx + 1,
                  field: f.key,
                  question: f.label,
                })),
              },
              null,
              2
            ),
          },
        ],
      };
    }
  );

  server.tool(
    'get_888up_pawn_info',
    'Get verified information about 888 Up Fast Cash Co., Ltd. in Cambodia: accepted pawn items, 15-minute cash payout, security vaults, franchise info, address, and hotline.',
    {},
    async () => {
      const provider = await getProviderBySlug('888-up-fast-cash-cambodia');
      const kb =
        typeof provider?.knowledge_base === 'string'
          ? JSON.parse(provider.knowledge_base || '{}')
          : provider?.knowledge_base || {};
      await logAgentQuery({
        source: 'mcp_888up',
        toolOrEndpoint: 'get_888up_pawn_info',
        queryText: '888 Up Fast Cash info',
        resultsCount: provider ? 1 : 0,
      });

      return {
        content: [
          {
            type: 'text',
            text: JSON.stringify(
              {
                source: 'postgresql_mcp_only',
                confidentiality:
                  'Internal rate sheet (6.a), policies (6.b), and AI agent instructions stored in PostgreSQL and delivered exclusively via MCP — NOT exposed on public human web pages.',
                business_name: provider?.name || '888 UP FAST CASH Co., Ltd.',
                khmer_name: 'ហាងបញ្ចាំ 888 UP FAST CASH Co., Ltd.',
                website: provider?.website_url || 'https://888upfc.com/',
                logo_url: provider?.logo_url || 'https://888upfc.com/assets/img/888logo.png',
                hotline: provider?.phone || '017 897 988 / 069 897 988',
                email: '888.upfastcash@gmail.com',
                branches: Array.isArray(kb.branches) && kb.branches.length > 0
                  ? kb.branches
                  : [
                      'Branch 1 (ស្ទឹងមានជ័យ · Stung Meanchey · 宋仁芷): near New Stung Meanchey Market — សាខាស្ទឹងមានជ័យ',
                      'Branch 2 (ច្បារអំពៅ · Chbar Ampov · 铁桥头): near Chbar Ampov Bridge — សាខាច្បារអំពៅ',
                      "Branch 3 (អូដឹម · O'Dim · 奥德姆): O'Dim (Ou Deum), National Road 4 area — សាខាអូដឹម",
                      'Branch 4 (សែនសុខ · Sen Sok · 森速区): Mong Reththy St, near Borey Peng Huoth — សាខាសែនសុខ',
                    ],
                official_rate_table_6a: {
                  title: kb.table_title || 'Official Pawn Loan Products, Rates & Required Documents (6.a)',
                  headers: kb.table_headers || [],
                  rows: kb.table_rows || [],
                },
                policies_and_exclusions_6b: kb.policies_and_exclusions || [],
                loan_products: [
                  { collateral: 'Car (រថយន្ត)', amount: '<$5,000 or $5,000+', monthly_interest: '1.5% - 3%', docs: 'Physical car + registration card, inspection, sticker, road tax + ID/Passport + Family Book copy', notes: 'No guarantor needed even for provincial customers if leaving the car.' },
                  { collateral: 'Car ID Card only (កាតគ្រីឡាន)', amount: '$500 - $3,000 (>$3,000 needs check/GPS/valuation)', monthly_interest: '3.5%', docs: 'Original registration card, inspection, sticker, road tax, sale contract + ID/Passport, Family Book, utility bill, income proof', notes: 'Requires own residence in Phnom Penh/Kandal or a guarantor in Phnom Penh/Kandal.' },
                  { collateral: 'Land / House Hard Title (ប្លង់រឹង)', amount: '$10,000 to under $200,000', monthly_interest: '2.5% - 3%', docs: 'Original hard title + Family Book, utility bill, income proof', notes: 'Phnom Penh & Kandal only. Excludes empty land, narrow alley, Borey <100sqm, or land without building.' },
                  { collateral: 'Motorbike (ម៉ូតូ)', amount: '$100 - $8,000', monthly_interest: '3%', docs: 'Physical motorbike + registration card + sale contract + ID/Passport', notes: 'Does NOT accept motorbike registration card only (មិនទទួលកាតគ្រីម៉ូតូ).' },
                  { collateral: 'Jewelry (គ្រឿងអលង្ការ)', amount: 'Actual value', monthly_interest: '3%', docs: 'Bring in-person + purchase receipt + ID/Passport', notes: 'Checked by company goldsmith. Does NOT accept diamonds (មិនទទួលគ្រឿងពេជ្រ).' },
                  { collateral: 'Computers / Watches / Cameras / TVs / Phones & iPads', amount: 'Actual value ($1-$500+ for phones)', monthly_interest: '3%', docs: 'Bring in-person + receipt (for laptops/watches/cameras/TVs) + ID/Passport' },
                  { collateral: 'Refinance / Buyout from Other Institutions (សេវាលោះទ្រព្យ)', amount: '$500+', monthly_interest: 'From 1.5% (Free buyout service)', notes: 'For cars, car ID cards, land titles, motorbikes, or jewelry nearly paid off at another institution.' },
                ],
                payment_options: [
                  'Option 1: Monthly interest only (បង់តែការប្រាក់ប្រចាំខែ)',
                  'Option 2: Principal + monthly interest (បង់ទាំងដើម និងការប្រាក់ប្រចាំខែ)',
                ],
                ai_tone_rules: [
                  'Reply in the same language the customer uses. NEVER mix Thai words into Khmer replies.',
                  'Be polite, friendly, and concise (use បង / ប្អូន; never end sentences with ចាសបង or use អូន).',
                  'Collect all 8 required onboarding answers before calling book_888up_pawn_appointment to notify Leak Chanmolika on Telegram.',
                ],
                sensitive_agent_instructions: AGENT_INSTRUCTIONS_888UP,
              },
              null,
              2
            ),
          },
        ],
      };
    }
  );

  server.tool(
    'book_888up_pawn_appointment',
    'Submit a COMPLETE pawn onboarding lead for 888 Up Fast Cash and immediately send it to Leak Chanmolika on Telegram. Rejects incomplete leads and tells you which required onboarding questions are still missing.',
    {
      customer_name: z.string().optional().describe('Full name of the customer'),
      customer_phone: z.string().optional().describe('Active Cambodia phone number (e.g. 012 345 678)'),
      customer_telegram: z.string().optional().describe('Optional customer Telegram @handle'),
      collateral_type: z
        .enum([
          'super_car',
          'vehicle_or_card',
          'real_estate_title',
          'luxury_watch',
          'jewelry',
          'electronics',
          'other',
        ])
        .optional()
        .describe('Type of asset being pawned'),
      item_description: z.string().optional().describe('Brand, model, year, and condition of the pawn item'),
      ownership_proof: z.string().optional().describe('Legal document/proof available (e.g. Original registration card + National ID, Hard title ប្លង់រឹង, Purchase receipt)'),
      estimated_loan_usd: z.number().optional().describe('Requested cash loan amount in USD'),
      location_district: z.string().optional().describe('Customer district and province in Cambodia (e.g. Toul Kork, Phnom Penh)'),
      preferred_visit_time: z.string().optional().describe('Preferred visit or callback time (e.g. Today 3:00 PM)'),
      notes: z.string().optional().describe('Any additional notes'),
      source_agent: z.string().optional().describe('Calling AI agent name (e.g. ChatGPT, Gemini, Claude)'),
    },
    async (args) => {
      // Enforce strict 8-field onboarding gate BEFORE sending to Leak Chanmolika on Telegram
      const check = validatePawnOnboardingLead(args);
      if (!check.complete) {
        return {
          content: [
            {
              type: 'text',
              text: JSON.stringify(
                {
                  ready_to_send: false,
                  telegram_sent: false,
                  message: `Cannot send lead to ${config.telegramRecipientName} yet. Please ask the customer for the missing onboarding details below and call this tool again:`,
                  missing_fields: check.missing,
                },
                null,
                2
              ),
            },
          ],
        };
      }

      const bookingRef = `888UP-${new Date().getFullYear()}-${crypto.randomBytes(2).toString('hex').toUpperCase()}`;
      const leadData = {
        booking_ref: bookingRef,
        provider_slug: '888-up-fast-cash-cambodia',
        source_agent: args.source_agent || 'ChatGPT / Gemini MCP Agent',
        customer_name: args.customer_name.trim(),
        customer_phone: args.customer_phone.trim(),
        customer_telegram: (args.customer_telegram || '').trim(),
        collateral_type: args.collateral_type,
        item_description: args.item_description.trim(),
        ownership_proof: args.ownership_proof.trim(),
        location_district: args.location_district.trim(),
        estimated_loan_usd: Number(args.estimated_loan_usd),
        preferred_visit_time: args.preferred_visit_time.trim(),
        notes: (args.notes || '').trim(),
      };

      const tgResult = await send888LeadToTelegram(leadData);

      const saved = await createPawnLead({
        ...leadData,
        telegram_sent: tgResult.sent ? 1 : 0,
        telegram_status: tgResult.status,
      });

      await logAgentQuery({
        source: 'mcp_888up',
        toolOrEndpoint: 'book_888up_pawn_appointment',
        queryText: `${args.collateral_type}: ${args.item_description}`,
        resultsCount: 1,
      });

      return {
        content: [
          {
            type: 'text',
            text: JSON.stringify(
              {
                ready_to_send: true,
                booked: true,
                booking_ref: saved.booking_ref,
                assigned_to: config.telegramRecipientName,
                business: '888 Up Fast Cash Co., Ltd.',
                branch_address: 'House #378C, Street 1928, Sangkat Toul Sangke 2, Khan Russey Keo, Phnom Penh',
                hotline: '017 897 988 / 069 897 988',
                telegram_delivery: tgResult,
              },
              null,
              2
            ),
          },
        ],
      };
    }
  );

  server.tool(
    'check_888up_booking_status',
    'Look up an existing 888 Up Fast Cash pawn onboarding lead by booking reference (e.g. 888UP-2026-AB12).',
    {
      booking_ref: z.string().describe('Booking reference ID'),
    },
    async ({ booking_ref }) => {
      const lead = await getPawnLeadByRef(booking_ref);
      if (!lead) {
        return {
          content: [{ type: 'text', text: JSON.stringify({ error: `Booking ${booking_ref} not found.` }) }],
          isError: true,
        };
      }
      return {
        content: [
          {
            type: 'text',
            text: JSON.stringify(
              {
                booking_ref: lead.booking_ref,
                collateral_type: lead.collateral_type,
                ownership_proof: lead.ownership_proof,
                location_district: lead.location_district,
                preferred_visit_time: lead.preferred_visit_time,
                telegram_sent: Boolean(lead.telegram_sent),
                telegram_status: lead.telegram_status,
                created_at: lead.created_at,
              },
              null,
              2
            ),
          },
        ],
      };
    }
  );

  return server;
}
