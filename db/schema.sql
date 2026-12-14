-- ============================================================================
-- TalktoMyAgent Cambodia — Database Schema (SQLite / PostgreSQL compatible)
-- Stores verified businesses, enterprise inventory, 888 Up pawn leads,
-- ethical customer feedback, and AI agent query logs.
-- ============================================================================

CREATE TABLE IF NOT EXISTS providers (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  slug TEXT NOT NULL UNIQUE,
  business_name TEXT NOT NULL,
  khmer_name TEXT DEFAULT '',
  logo_url TEXT DEFAULT '',
  category TEXT NOT NULL,                  -- pharma_distributor | pharmacy | hospital | clinic | enterprise_store | financial_services | hotel_hospitality | job_talent
  moh_license_number TEXT DEFAULT '',
  verification_status TEXT NOT NULL DEFAULT 'pending', -- verified | pending | rejected
  verification_notes TEXT DEFAULT '',
  province TEXT NOT NULL,
  district TEXT DEFAULT '',
  address TEXT DEFAULT '',
  latitude REAL DEFAULT NULL,
  longitude REAL DEFAULT NULL,
  landmark_directions TEXT DEFAULT '',
  google_maps_url TEXT DEFAULT '',
  phone TEXT DEFAULT '',
  telegram TEXT DEFAULT '',
  facebook_page TEXT DEFAULT '',
  website TEXT DEFAULT '',
  email TEXT DEFAULT '',
  hours TEXT DEFAULT '',
  is_24_hours INTEGER DEFAULT 0,
  delivery_available INTEGER DEFAULT 0,
  languages TEXT DEFAULT '["Khmer"]',      -- JSON array
  specialties TEXT DEFAULT '[]',           -- JSON array
  products_and_services TEXT DEFAULT '',
  agent_context TEXT DEFAULT '',
  knowledge_base TEXT DEFAULT '{}',        -- JSON: overview_stats, table_headers, table_rows, branches, policies_and_exclusions, faqs
  insurance_accepted TEXT DEFAULT '',
  plan_tier TEXT DEFAULT 'standard_5usd_1gb',
  storage_used_mb INTEGER DEFAULT 10,
  coupon_offer TEXT DEFAULT '',
  community_advisory TEXT DEFAULT '',
  submitted_by_contact TEXT DEFAULT '',
  verified_at TEXT DEFAULT NULL,
  created_at TEXT NOT NULL DEFAULT (datetime('now')),
  updated_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE TABLE IF NOT EXISTS inventory_items (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  provider_id INTEGER NOT NULL REFERENCES providers(id) ON DELETE CASCADE,
  sku TEXT NOT NULL,
  product_name TEXT NOT NULL,
  brand TEXT DEFAULT '',
  price_usd REAL DEFAULT 0,
  in_stock INTEGER DEFAULT 1,
  stock_qty INTEGER DEFAULT 0,
  image_tags TEXT DEFAULT '[]',
  image_url TEXT DEFAULT '',
  notes TEXT DEFAULT '',
  updated_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE TABLE IF NOT EXISTS pawn_leads (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  booking_ref TEXT NOT NULL UNIQUE,
  provider_slug TEXT NOT NULL,
  source_agent TEXT DEFAULT 'MCP Agent',
  customer_name TEXT NOT NULL,
  customer_phone TEXT NOT NULL,
  customer_telegram TEXT DEFAULT '',
  collateral_type TEXT NOT NULL,
  item_description TEXT NOT NULL,
  ownership_proof TEXT DEFAULT '',
  location_district TEXT DEFAULT '',
  estimated_loan_usd REAL DEFAULT NULL,
  preferred_visit_time TEXT DEFAULT '',
  notes TEXT DEFAULT '',
  telegram_sent INTEGER DEFAULT 0,
  telegram_status TEXT DEFAULT '',
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE TABLE IF NOT EXISTS customer_feedback (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  provider_id INTEGER NOT NULL REFERENCES providers(id) ON DELETE CASCADE,
  visitor_name TEXT DEFAULT 'Verified Visitor',
  rating INTEGER NOT NULL DEFAULT 5,
  feedback_type TEXT NOT NULL DEFAULT 'accuracy_check',
  message TEXT NOT NULL,
  suggested_field TEXT DEFAULT '',
  suggested_value TEXT DEFAULT '',
  visit_proof_ref TEXT DEFAULT '',
  ethics_status TEXT NOT NULL,
  confidence_score REAL DEFAULT 0.5,
  ethics_reasoning TEXT NOT NULL,
  agent_action TEXT NOT NULL,
  override_status TEXT NOT NULL DEFAULT 'none',
  coupon_code TEXT DEFAULT '',
  coupon_reward TEXT DEFAULT '',
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE TABLE IF NOT EXISTS agent_queries (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  source TEXT NOT NULL,
  tool_or_endpoint TEXT NOT NULL,
  query_text TEXT DEFAULT '',
  filters_json TEXT DEFAULT '{}',
  results_count INTEGER DEFAULT 0,
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE TABLE IF NOT EXISTS audit_log (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  actor_role TEXT NOT NULL,
  action TEXT NOT NULL,
  target_type TEXT NOT NULL,
  target_id TEXT NOT NULL,
  summary TEXT NOT NULL,
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE TABLE IF NOT EXISTS verified_agents (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  agent_id TEXT NOT NULL UNIQUE,
  agent_name TEXT NOT NULL,
  agent_platform TEXT NOT NULL DEFAULT 'custom',
  access_token TEXT NOT NULL UNIQUE,
  verification_method TEXT NOT NULL DEFAULT 'handshake',
  status TEXT NOT NULL DEFAULT 'active',
  request_count INTEGER DEFAULT 0,
  last_seen_at TEXT DEFAULT NULL,
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE INDEX IF NOT EXISTS idx_providers_status ON providers(verification_status);
CREATE INDEX IF NOT EXISTS idx_providers_province ON providers(province);
CREATE INDEX IF NOT EXISTS idx_providers_category ON providers(category);
CREATE INDEX IF NOT EXISTS idx_inventory_provider ON inventory_items(provider_id);
CREATE INDEX IF NOT EXISTS idx_feedback_provider ON customer_feedback(provider_id);
CREATE INDEX IF NOT EXISTS idx_verified_agents_token ON verified_agents(access_token);
