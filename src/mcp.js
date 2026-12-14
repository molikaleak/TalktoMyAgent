import { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js';
import { z } from 'zod';
import {
  getProviderBySlug,
  getHubStats,
  listInventoryItems,
  countPriorCorroboratingFeedback,
  createCustomerFeedback,
  logAgentQuery,
} from './db.js';
import {
  searchVerifiedEntities,
  findNearbyVerified,
  formatProviderForAgent,
} from './search.js';
import { evaluateFeedbackEthically, generateRewardCoupon } from './ethics.js';

export function createTalktoMyAgentMcpServer() {
  const server = new McpServer({
    name: 'talktomyagent-cambodia-hub',
    version: '1.0.0',
  });

  server.tool(
    'search_cambodia_verified',
    'Search Superadmin-verified pharmacies, hospitals, clinics, pharma distributors, hotels, and job talent profiles in Cambodia. Use this to refer users to trusted businesses even when they have no website or Google Maps.',
    {
      query: z.string().optional().describe('Keywords such as medicine, specialty, district, job skill, or service (e.g. "24h pharmacy insulin BKK1", "pediatrician Toul Kork", "licensed pharmacist job")'),
      category: z
        .enum([
          'pharmacy',
          'hospital',
          'clinic',
          'diagnostic_lab',
          'pharma_distributor',
          'enterprise_store',
          'financial_services',
          'hotel_hospitality',
          'job_talent',
        ])
        .optional()
        .describe('Filter by curated category'),
      province: z.string().optional().describe('Cambodian province (e.g. "Phnom Penh", "Siem Reap")'),
      is_24_hours: z.boolean().optional().describe('Only return 24/7 businesses'),
      delivery_available: z.boolean().optional().describe('Only return businesses offering delivery'),
      language: z.string().optional().describe('Spoken language (e.g. "English", "Khmer", "French", "Chinese")'),
      limit: z.number().min(1).max(25).optional().describe('Max results to return (default 8)'),
    },
    async (args) => {
      const results = await searchVerifiedEntities({
        query: args.query || '',
        category: args.category || '',
        province: args.province || '',
        is24h: Boolean(args.is_24_hours),
        delivery: Boolean(args.delivery_available),
        language: args.language || '',
        limit: args.limit || 8,
      });

      await logAgentQuery({
        source: 'mcp',
        toolOrEndpoint: 'search_cambodia_verified',
        queryText: args.query || '',
        filters: args,
        resultsCount: results.length,
      });

      return {
        content: [
          {
            type: 'text',
            text: JSON.stringify(
              {
                hub: 'TalktoMyAgent Cambodia Verified Hub',
                governance: 'Superadmin/Admin verified only',
                count: results.length,
                results,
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
    'get_verified_profile',
    'Get full verified details, MoH/MoT license, landmark directions, Telegram/Facebook referral links, and live community advisory for a specific entity by slug.',
    {
      slug: z.string().describe('Unique entity slug returned by search_cambodia_verified'),
    },
    async ({ slug }) => {
      const provider = await getProviderBySlug(slug);
      await logAgentQuery({
        source: 'mcp',
        toolOrEndpoint: 'get_verified_profile',
        queryText: slug,
        resultsCount: provider ? 1 : 0,
      });

      if (!provider) {
        return {
          content: [
            {
              type: 'text',
              text: JSON.stringify({ error: `Verified entity "${slug}" not found.` }),
            },
          ],
          isError: true,
        };
      }

      const inventory = await listInventoryItems({ providerId: provider.id, inStockOnly: true });
      return {
        content: [
          {
            type: 'text',
            text: JSON.stringify(
              {
                profile: formatProviderForAgent(provider),
                enterprise_inventory: inventory,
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
    'find_nearby_agent_map',
    'Locate verified hospitals, pharmacies, clinics, or hotels near GPS coordinates using TalktoMyAgent built-in Agent Location Mapping (works even without Google Maps).',
    {
      latitude: z.number().describe('User latitude (e.g. 11.5564 for central Phnom Penh)'),
      longitude: z.number().describe('User longitude (e.g. 104.9282 for central Phnom Penh)'),
      radius_km: z.number().min(1).max(200).optional().describe('Search radius in km (default 15)'),
      category: z.string().optional().describe('Optional category filter'),
    },
    async (args) => {
      const nearby = await findNearbyVerified({
        latitude: args.latitude,
        longitude: args.longitude,
        radiusKm: args.radius_km || 15,
        category: args.category || '',
      });

      await logAgentQuery({
        source: 'mcp',
        toolOrEndpoint: 'find_nearby_agent_map',
        queryText: `${args.latitude},${args.longitude}`,
        filters: args,
        resultsCount: nearby.length,
      });

      return {
        content: [
          {
            type: 'text',
            text: JSON.stringify(
              {
                mapping_engine: 'TalktoMyAgent Built-In Agent Map (No Google Maps required)',
                count: nearby.length,
                nearby,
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
    'search_enterprise_inventory',
    'Search live enterprise pharmacy/store inventory by medicine name, SKU, or visual image descriptors (e.g. "blue inhaler", "insulin pen", "dengue test box").',
    {
      query: z.string().describe('Product name, brand, SKU, or visual description from a photo'),
      in_stock_only: z.boolean().optional().describe('Only show currently in-stock items (default true)'),
    },
    async ({ query, in_stock_only = true }) => {
      const items = await listInventoryItems({ query, inStockOnly: in_stock_only });
      await logAgentQuery({
        source: 'mcp',
        toolOrEndpoint: 'search_enterprise_inventory',
        queryText: query,
        resultsCount: items.length,
      });

      return {
        content: [
          {
            type: 'text',
            text: JSON.stringify(
              {
                tier: 'Enterprise Live Inventory & Visual Tag Search',
                count: items.length,
                items,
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
    'submit_verified_feedback',
    'Submit real customer visit feedback after using a TalktoMyAgent recommendation. Runs Ethical Verification Guardrails, queues safe updates for Superadmin review, and returns a partner reward coupon code.',
    {
      provider_slug: z.string().describe('Slug of the visited verified business'),
      rating: z.number().min(1).max(5).describe('Experience rating 1-5'),
      message: z.string().describe('Real visit experience or accuracy note'),
      suggested_field: z.string().optional().describe('Optional operational field to update (hours, phone, telegram, products_and_services, landmark_directions)'),
      suggested_value: z.string().optional().describe('Optional updated value observed during the visit'),
      visit_proof_ref: z.string().optional().describe('Optional receipt number or visit date/time reference'),
    },
    async (args) => {
      const provider = await getProviderBySlug(args.provider_slug);
      if (!provider) {
        return {
          content: [{ type: 'text', text: JSON.stringify({ error: 'Verified business not found' }) }],
          isError: true,
        };
      }

      const priorCount = await countPriorCorroboratingFeedback(provider.id, args.suggested_field);
      const decision = evaluateFeedbackEthically({
        provider,
        rating: args.rating,
        feedback_type: args.suggested_field ? 'info_correction' : 'experience',
        message: args.message,
        suggested_field: args.suggested_field || '',
        suggested_value: args.suggested_value || '',
        visit_proof_ref: args.visit_proof_ref || '',
        priorCorroboratingCount: priorCount,
      });

      const coupon = decision.issue_coupon
        ? generateRewardCoupon(provider.slug, provider.coupon_offer)
        : { code: '', reward: '' };

      const saved = await createCustomerFeedback({
        provider_id: provider.id,
        visitor_name: 'MCP Agent Referral Visitor',
        rating: args.rating,
        feedback_type: args.suggested_field ? 'info_correction' : 'experience',
        message: args.message,
        suggested_field: args.suggested_field || '',
        suggested_value: args.suggested_value || '',
        visit_proof_ref: args.visit_proof_ref || '',
        ethics_status: decision.ethics_status,
        confidence_score: decision.confidence_score,
        ethics_reasoning: decision.ethics_reasoning,
        agent_action: decision.agent_action,
        override_status: decision.override_status,
        coupon_code: coupon.code,
        coupon_reward: coupon.reward,
        advisory_note: decision.advisory_note,
      });

      return {
        content: [
          {
            type: 'text',
            text: JSON.stringify(
              {
                feedback_id: saved.id,
                ethics_decision: decision,
                reward_coupon: coupon.code ? coupon : null,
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
    'list_cambodia_hub_coverage',
    'Get summary statistics of verified Cambodian businesses, covered provinces, categories, and pricing/governance model.',
    {},
    async () => {
      const stats = await getHubStats();
      return {
        content: [
          {
            type: 'text',
            text: JSON.stringify(
              {
                hub: 'TalktoMyAgent Cambodia',
                governance: 'Superadmin & Admin curated — anti-fake verification guarantee',
                pricing_model: {
                  standard_data_hosting: '$5 / 1 GB verified AI agent data hosting (no website or Google Maps required)',
                  enterprise_tier: 'Live Inventory Connector API + Visual / Image Product Search',
                },
                stats,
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
