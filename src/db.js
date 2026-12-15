import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import pg from 'pg';
import { config } from './config.js';
import { SEED_PROVIDERS, SEED_INVENTORY } from './seed.js';

const { Pool } = pg;

let pgPool = null;
let sqliteDb = null;
let initPromise = null;

export const dbEngine = config.databaseUrl ? 'postgresql' : 'sqlite';

export function slugify(text) {
  return (
    String(text || '')
      .toLowerCase()
      .trim()
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-+|-+$/g, '')
      .slice(0, 72) || `entity-${Date.now()}`
  );
}

function safeJsonParse(value, fallback = []) {
  if (Array.isArray(value)) return value;
  if (value && typeof value === 'object') return value;
  if (!value) return fallback;
  try {
    const parsed = JSON.parse(value);
    return parsed ?? fallback;
  } catch {
    return fallback;
  }
}

export function hydrateProvider(row, { includePrivate = false } = {}) {
  if (!row) return null;
  const provider = {
    id: Number(row.id),
    slug: row.slug,
    business_name: row.business_name,
    khmer_name: row.khmer_name || '',
    logo_url: row.logo_url || '',
    category: row.category,
    moh_license_number: row.moh_license_number || '',
    verification_status: row.verification_status,
    verification_notes: row.verification_notes || '',
    province: row.province,
    district: row.district || '',
    address: row.address || '',
    latitude: row.latitude !== null && row.latitude !== undefined ? Number(row.latitude) : null,
    longitude: row.longitude !== null && row.longitude !== undefined ? Number(row.longitude) : null,
    landmark_directions: row.landmark_directions || '',
    google_maps_url: row.google_maps_url || '',
    phone: row.phone || '',
    telegram: row.telegram || '',
    facebook_page: row.facebook_page || '',
    website: row.website || '',
    email: row.email || '',
    hours: row.hours || '',
    is_24_hours: Boolean(row.is_24_hours),
    delivery_available: Boolean(row.delivery_available),
    languages: safeJsonParse(row.languages, ['Khmer']),
    specialties: safeJsonParse(row.specialties, []),
    products_and_services: row.products_and_services || '',
    agent_context: row.agent_context || '',
    knowledge_base: safeJsonParse(row.knowledge_base, {}),
    insurance_accepted: row.insurance_accepted || '',
    plan_tier: row.plan_tier || 'standard_5usd_1gb',
    storage_used_mb: Number(row.storage_used_mb || 0),
    coupon_offer: row.coupon_offer || '',
    community_advisory: row.community_advisory || '',
    verified_at: row.verified_at || null,
    created_at: row.created_at,
    updated_at: row.updated_at,
  };

  if (includePrivate) {
    provider.submitted_by_contact = row.submitted_by_contact || '';
  }

  return provider;
}

function toPgSql(sql) {
  let idx = 0;
  return sql.replace(/\?/g, () => `$${++idx}`);
}

async function queryAll(sql, params = []) {
  await initDb();
  if (pgPool) {
    const res = await pgPool.query(toPgSql(sql), params);
    return res.rows;
  }
  return sqliteDb.prepare(sql).all(...params);
}

async function queryOne(sql, params = []) {
  const rows = await queryAll(sql, params);
  return rows[0] || null;
}

async function execRun(sql, params = []) {
  await initDb();
  if (pgPool) {
    const res = await pgPool.query(toPgSql(sql), params);
    return { changes: res.rowCount || 0, rows: res.rows };
  }
  const res = sqliteDb.prepare(sql).run(...params);
  return { changes: res.changes || 0, lastInsertRowid: Number(res.lastInsertRowid || 0) };
}

async function insertReturningId(sql, params = []) {
  await initDb();
  if (pgPool) {
    const res = await pgPool.query(`${toPgSql(sql)} RETURNING id`, params);
    return Number(res.rows[0]?.id);
  }
  const res = sqliteDb.prepare(sql).run(...params);
  return Number(res.lastInsertRowid);
}

const PG_SCHEMA = `
  CREATE TABLE IF NOT EXISTS providers (
    id SERIAL PRIMARY KEY,
    slug TEXT NOT NULL UNIQUE,
    business_name TEXT NOT NULL,
    khmer_name TEXT DEFAULT '',
    logo_url TEXT DEFAULT '',
    category TEXT NOT NULL,
    moh_license_number TEXT DEFAULT '',
    verification_status TEXT NOT NULL DEFAULT 'pending',
    verification_notes TEXT DEFAULT '',
    province TEXT NOT NULL,
    district TEXT DEFAULT '',
    address TEXT DEFAULT '',
    latitude DOUBLE PRECISION DEFAULT NULL,
    longitude DOUBLE PRECISION DEFAULT NULL,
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
    languages TEXT DEFAULT '["Khmer"]',
    specialties TEXT DEFAULT '[]',
    products_and_services TEXT DEFAULT '',
    agent_context TEXT DEFAULT '',
    knowledge_base TEXT DEFAULT '{}',
    insurance_accepted TEXT DEFAULT '',
    plan_tier TEXT DEFAULT 'standard_5usd_1gb',
    storage_used_mb INTEGER DEFAULT 10,
    coupon_offer TEXT DEFAULT '',
    community_advisory TEXT DEFAULT '',
    submitted_by_contact TEXT DEFAULT '',
    verified_at TEXT DEFAULT NULL,
    created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
  );

  CREATE TABLE IF NOT EXISTS pawn_leads (
    id SERIAL PRIMARY KEY,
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
    estimated_loan_usd DOUBLE PRECISION DEFAULT NULL,
    preferred_visit_time TEXT DEFAULT '',
    notes TEXT DEFAULT '',
    telegram_sent INTEGER DEFAULT 0,
    telegram_status TEXT DEFAULT '',
    created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
  );

  CREATE TABLE IF NOT EXISTS inventory_items (
    id SERIAL PRIMARY KEY,
    provider_id INTEGER NOT NULL REFERENCES providers(id) ON DELETE CASCADE,
    sku TEXT NOT NULL,
    product_name TEXT NOT NULL,
    brand TEXT DEFAULT '',
    price_usd DOUBLE PRECISION DEFAULT 0,
    in_stock INTEGER DEFAULT 1,
    stock_qty INTEGER DEFAULT 0,
    image_tags TEXT DEFAULT '[]',
    image_url TEXT DEFAULT '',
    notes TEXT DEFAULT '',
    updated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
  );

  CREATE TABLE IF NOT EXISTS customer_feedback (
    id SERIAL PRIMARY KEY,
    provider_id INTEGER NOT NULL REFERENCES providers(id) ON DELETE CASCADE,
    visitor_name TEXT DEFAULT 'Verified Visitor',
    rating INTEGER NOT NULL DEFAULT 5,
    feedback_type TEXT NOT NULL DEFAULT 'accuracy_check',
    message TEXT NOT NULL,
    suggested_field TEXT DEFAULT '',
    suggested_value TEXT DEFAULT '',
    visit_proof_ref TEXT DEFAULT '',
    ethics_status TEXT NOT NULL,
    confidence_score DOUBLE PRECISION DEFAULT 0.5,
    ethics_reasoning TEXT NOT NULL,
    agent_action TEXT NOT NULL,
    override_status TEXT NOT NULL DEFAULT 'none',
    coupon_code TEXT DEFAULT '',
    coupon_reward TEXT DEFAULT '',
    created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
  );

  CREATE TABLE IF NOT EXISTS agent_queries (
    id SERIAL PRIMARY KEY,
    source TEXT NOT NULL,
    tool_or_endpoint TEXT NOT NULL,
    query_text TEXT DEFAULT '',
    filters_json TEXT DEFAULT '{}',
    results_count INTEGER DEFAULT 0,
    created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
  );

  CREATE TABLE IF NOT EXISTS audit_log (
    id SERIAL PRIMARY KEY,
    actor_role TEXT NOT NULL,
    action TEXT NOT NULL,
    target_type TEXT NOT NULL,
    target_id TEXT NOT NULL,
    summary TEXT NOT NULL,
    created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
  );

  CREATE TABLE IF NOT EXISTS verified_agents (
    id SERIAL PRIMARY KEY,
    agent_id TEXT NOT NULL UNIQUE,
    agent_name TEXT NOT NULL,
    agent_platform TEXT NOT NULL DEFAULT 'custom',
    access_token TEXT NOT NULL UNIQUE,
    verification_method TEXT NOT NULL DEFAULT 'handshake',
    status TEXT NOT NULL DEFAULT 'active',
    request_count INTEGER DEFAULT 0,
    last_seen_at TEXT DEFAULT NULL,
    created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
  );

  CREATE TABLE IF NOT EXISTS business_action_configs (
    id SERIAL PRIMARY KEY,
    provider_id INTEGER NOT NULL REFERENCES providers(id) ON DELETE CASCADE,
    action_type TEXT NOT NULL,
    enabled INTEGER NOT NULL DEFAULT 1,
    dispatch_channel TEXT NOT NULL DEFAULT 'telegram',
    recipient_name TEXT DEFAULT '',
    telegram_chat_id TEXT DEFAULT '',
    webhook_url TEXT DEFAULT '',
    required_fields_json TEXT DEFAULT '[]',
    instructions TEXT DEFAULT '',
    updated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
    UNIQUE(provider_id, action_type)
  );

  CREATE TABLE IF NOT EXISTS action_bookings (
    id SERIAL PRIMARY KEY,
    booking_ref TEXT NOT NULL UNIQUE,
    provider_id INTEGER REFERENCES providers(id) ON DELETE SET NULL,
    provider_slug TEXT DEFAULT '',
    business_name TEXT DEFAULT '',
    action_type TEXT NOT NULL,
    customer_name TEXT NOT NULL,
    customer_phone TEXT NOT NULL,
    payload_json TEXT NOT NULL DEFAULT '{}',
    source_agent TEXT DEFAULT 'mcp',
    dispatch_channel TEXT DEFAULT 'telegram',
    dispatch_status TEXT DEFAULT 'pending',
    dispatch_message_id TEXT DEFAULT '',
    created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
  );

  CREATE INDEX IF NOT EXISTS idx_providers_status ON providers(verification_status);
  CREATE INDEX IF NOT EXISTS idx_providers_province ON providers(province);
  CREATE INDEX IF NOT EXISTS idx_providers_category ON providers(category);
  CREATE INDEX IF NOT EXISTS idx_inventory_provider ON inventory_items(provider_id);
  CREATE INDEX IF NOT EXISTS idx_feedback_provider ON customer_feedback(provider_id);
  CREATE INDEX IF NOT EXISTS idx_verified_agents_token ON verified_agents(access_token);
  CREATE INDEX IF NOT EXISTS idx_action_configs_provider ON business_action_configs(provider_id);
  CREATE INDEX IF NOT EXISTS idx_action_bookings_ref ON action_bookings(booking_ref);
`;

const SQLITE_SCHEMA = PG_SCHEMA
  .replace(/SERIAL PRIMARY KEY/g, 'INTEGER PRIMARY KEY AUTOINCREMENT')
  .replace(/DOUBLE PRECISION/g, 'REAL')
  .replace(/DEFAULT CURRENT_TIMESTAMP/g, "DEFAULT (datetime('now'))");

export async function initDb() {
  if (initPromise) return initPromise;

  initPromise = (async () => {
    if (config.databaseUrl) {
      const useSsl = !/localhost|127\.0\.0\.1|railway\.internal/i.test(config.databaseUrl);
      pgPool = new Pool({
        connectionString: config.databaseUrl,
        ssl: useSsl ? { rejectUnauthorized: false } : false,
      });
      await pgPool.query(PG_SCHEMA);
      const countRes = await pgPool.query('SELECT COUNT(*)::int AS count FROM providers');
      if (Number(countRes.rows[0]?.count || 0) === 0) {
        await seedInitialData();
      } else {
        await syncSeedCatalog();
      }
      console.log('Database ready: PostgreSQL (DATABASE_URL)');
    } else {
      const dir = path.dirname(config.dbPath);
      if (!fs.existsSync(dir)) {
        fs.mkdirSync(dir, { recursive: true });
      }
      sqliteDb = new DatabaseSync(config.dbPath);
      sqliteDb.exec('PRAGMA journal_mode = WAL;');
      sqliteDb.exec('PRAGMA foreign_keys = ON;');
      sqliteDb.exec(SQLITE_SCHEMA);
      const countRow = sqliteDb.prepare('SELECT COUNT(*) AS count FROM providers').get();
      if (Number(countRow?.count || 0) === 0) {
        await seedInitialData();
      } else {
        await syncSeedCatalog();
      }
      console.log(`Database ready: SQLite (${config.dbPath})`);
    }
  })();

  return initPromise;
}

export const getDb = initDb;

const PROVIDER_INSERT_SQL = `
  INSERT INTO providers (
    slug, business_name, khmer_name, logo_url, category, moh_license_number,
    verification_status, verification_notes, province, district, address,
    latitude, longitude, landmark_directions,
    google_maps_url, phone, telegram, facebook_page, website, email,
    hours, is_24_hours, delivery_available, languages, specialties,
    products_and_services, agent_context, knowledge_base, insurance_accepted,
    plan_tier, storage_used_mb, coupon_offer, community_advisory,
    submitted_by_contact, verified_at
  ) VALUES (
    ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?
  )
`;

const INVENTORY_INSERT_SQL = `
  INSERT INTO inventory_items (
    provider_id, sku, product_name, brand, price_usd,
    in_stock, stock_qty, image_tags, image_url, notes
  ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
`;

function buildProviderSeedParams(item) {
  return [
    item.slug,
    item.business_name,
    item.khmer_name || '',
    item.logo_url || '',
    item.category,
    item.moh_license_number || '',
    item.verification_status,
    item.verification_notes || '',
    item.province,
    item.district || '',
    item.address || '',
    item.latitude ?? null,
    item.longitude ?? null,
    item.landmark_directions || '',
    item.google_maps_url || '',
    item.phone || '',
    item.telegram || '',
    item.facebook_page || '',
    item.website || '',
    item.email || '',
    item.hours || '',
    item.is_24_hours ? 1 : 0,
    item.delivery_available ? 1 : 0,
    JSON.stringify(item.languages || ['Khmer']),
    JSON.stringify(item.specialties || []),
    item.products_and_services || '',
    item.agent_context || '',
    JSON.stringify(item.knowledge_base || {}),
    item.insurance_accepted || '',
    item.plan_tier || 'standard_5usd_1gb',
    Number(item.storage_used_mb || 15),
    item.coupon_offer || '',
    item.community_advisory || '',
    item.submitted_by_contact || '',
    item.verification_status === 'verified' ? new Date().toISOString() : null,
  ];
}

function buildInventorySeedParams(providerId, inv) {
  return [
    providerId,
    inv.sku,
    inv.product_name,
    inv.brand || '',
    Number(inv.price_usd || 0),
    inv.in_stock ? 1 : 0,
    Number(inv.stock_qty || 0),
    JSON.stringify(inv.image_tags || []),
    inv.image_url || '',
    inv.notes || '',
  ];
}

async function seedInitialData() {
  const slugToId = new Map();

  for (const item of SEED_PROVIDERS) {
    const params = buildProviderSeedParams(item);
    let id;
    if (pgPool) {
      const res = await pgPool.query(`${toPgSql(PROVIDER_INSERT_SQL)} ON CONFLICT (slug) DO NOTHING RETURNING id`, params);
      id = res.rows[0]?.id ? Number(res.rows[0].id) : null;
    } else {
      const res = sqliteDb.prepare(PROVIDER_INSERT_SQL).run(...params);
      id = Number(res.lastInsertRowid);
    }
    if (id) slugToId.set(item.slug, id);
  }

  for (const inv of SEED_INVENTORY) {
    const providerId = slugToId.get(inv.provider_slug);
    if (!providerId) continue;
    const params = buildInventorySeedParams(providerId, inv);
    if (pgPool) {
      await pgPool.query(toPgSql(INVENTORY_INSERT_SQL), params);
    } else {
      sqliteDb.prepare(INVENTORY_INSERT_SQL).run(...params);
    }
  }
}

async function syncSeedCatalog() {
  const existingProviders = pgPool
    ? (await pgPool.query('SELECT id, slug FROM providers')).rows
    : sqliteDb.prepare('SELECT id, slug FROM providers').all();
  const slugToId = new Map(existingProviders.map((r) => [r.slug, Number(r.id)]));

  for (const item of SEED_PROVIDERS) {
    if (slugToId.has(item.slug)) {
      if (item.slug === '888-up-fast-cash-cambodia') {
        const updateSql =
          'UPDATE providers SET district = ?, address = ?, landmark_directions = ?, languages = ?, products_and_services = ?, agent_context = ?, knowledge_base = ?, updated_at = ? WHERE slug = ?';
        const uParams = [
          item.district || '',
          item.address || '',
          item.landmark_directions || '',
          JSON.stringify(item.languages || ['Khmer', 'English', 'Chinese']),
          item.products_and_services || '',
          item.agent_context || '',
          JSON.stringify(item.knowledge_base || {}),
          new Date().toISOString(),
          item.slug,
        ];
        if (pgPool) {
          await pgPool.query(toPgSql(updateSql), uParams);
        } else {
          sqliteDb.prepare(updateSql).run(...uParams);
        }
      }
      continue;
    }
    const params = buildProviderSeedParams(item);
    if (pgPool) {
      const res = await pgPool.query(`${toPgSql(PROVIDER_INSERT_SQL)} ON CONFLICT (slug) DO NOTHING RETURNING id`, params);
      if (res.rows[0]?.id) slugToId.set(item.slug, Number(res.rows[0].id));
    } else {
      const res = sqliteDb.prepare(PROVIDER_INSERT_SQL).run(...params);
      slugToId.set(item.slug, Number(res.lastInsertRowid));
    }
  }

  const existingSkus = pgPool
    ? (await pgPool.query('SELECT sku FROM inventory_items')).rows
    : sqliteDb.prepare('SELECT sku FROM inventory_items').all();
  const skuSet = new Set(existingSkus.map((r) => String(r.sku || '').trim().toUpperCase()));

  for (const inv of SEED_INVENTORY) {
    const normSku = String(inv.sku || '').trim().toUpperCase();
    if (!normSku || skuSet.has(normSku)) continue;
    const providerId = slugToId.get(inv.provider_slug);
    if (!providerId) continue;
    const params = buildInventorySeedParams(providerId, inv);
    if (pgPool) {
      await pgPool.query(toPgSql(INVENTORY_INSERT_SQL), params);
    } else {
      sqliteDb.prepare(INVENTORY_INSERT_SQL).run(...params);
    }
    skuSet.add(normSku);
  }
}

export async function listProviders({
  status = 'verified',
  category = '',
  province = '',
  is24h = false,
  delivery = false,
  includePrivate = false,
} = {}) {
  const clauses = [];
  const params = [];

  if (status && status !== 'all') {
    clauses.push('verification_status = ?');
    params.push(status);
  }
  if (category) {
    clauses.push('LOWER(category) = LOWER(?)');
    params.push(category);
  }
  if (province) {
    clauses.push('LOWER(province) = LOWER(?)');
    params.push(province);
  }
  if (is24h) {
    clauses.push('is_24_hours = 1');
  }
  if (delivery) {
    clauses.push('delivery_available = 1');
  }

  const where = clauses.length > 0 ? `WHERE ${clauses.join(' AND ')}` : '';
  const rows = await queryAll(
    `SELECT * FROM providers ${where} ORDER BY CASE WHEN verification_status = 'verified' THEN 0 ELSE 1 END, updated_at DESC`,
    params
  );
  return rows.map((row) => hydrateProvider(row, { includePrivate }));
}

export async function getProviderBySlug(slug, { includeUnverified = false, includePrivate = false } = {}) {
  const sql = includeUnverified
    ? 'SELECT * FROM providers WHERE slug = ?'
    : "SELECT * FROM providers WHERE slug = ? AND verification_status = 'verified'";
  const row = await queryOne(sql, [slug]);
  return hydrateProvider(row, { includePrivate });
}

export async function getProviderById(id, { includePrivate = false } = {}) {
  const row = await queryOne('SELECT * FROM providers WHERE id = ?', [Number(id)]);
  return hydrateProvider(row, { includePrivate });
}

export async function createProvider(payload, { initialStatus = 'pending', verificationNotes = '' } = {}) {
  const baseSlug = slugify(`${payload.business_name}-${payload.province}`);
  let slug = baseSlug;
  let counter = 2;
  while (await queryOne('SELECT id FROM providers WHERE slug = ?', [slug])) {
    slug = `${baseSlug}-${counter}`;
    counter += 1;
  }

  const lat = payload.latitude !== '' && payload.latitude !== undefined && payload.latitude !== null ? Number(payload.latitude) : null;
  const lng = payload.longitude !== '' && payload.longitude !== undefined && payload.longitude !== null ? Number(payload.longitude) : null;

  const id = await insertReturningId(
    `INSERT INTO providers (
      slug, business_name, khmer_name, logo_url, category, moh_license_number,
      verification_status, verification_notes, province, district, address,
      latitude, longitude, landmark_directions,
      google_maps_url, phone, telegram, facebook_page, website, email,
      hours, is_24_hours, delivery_available, languages, specialties,
      products_and_services, agent_context, knowledge_base, insurance_accepted,
      plan_tier, storage_used_mb, coupon_offer, community_advisory,
      submitted_by_contact, verified_at
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    [
      slug,
      payload.business_name.trim(),
      (payload.khmer_name || '').trim(),
      (payload.logo_url || '').trim(),
      payload.category,
      (payload.moh_license_number || '').trim(),
      initialStatus,
      verificationNotes.trim(),
      payload.province.trim(),
      (payload.district || '').trim(),
      (payload.address || '').trim(),
      Number.isFinite(lat) ? lat : null,
      Number.isFinite(lng) ? lng : null,
      (payload.landmark_directions || '').trim(),
      (payload.google_maps_url || '').trim(),
      (payload.phone || '').trim(),
      (payload.telegram || '').trim(),
      (payload.facebook_page || '').trim(),
      (payload.website || '').trim(),
      (payload.email || '').trim(),
      (payload.hours || '').trim(),
      payload.is_24_hours ? 1 : 0,
      payload.delivery_available ? 1 : 0,
      JSON.stringify(payload.languages || ['Khmer']),
      JSON.stringify(payload.specialties || []),
      (payload.products_and_services || '').trim(),
      (payload.agent_context || '').trim(),
      JSON.stringify(payload.knowledge_base || {}),
      (payload.insurance_accepted || '').trim(),
      payload.plan_tier || 'standard_5usd_1gb',
      Number(payload.storage_used_mb || 15),
      (payload.coupon_offer || '5% off next visit with verified TalktoMyAgent feedback code').trim(),
      '',
      (payload.submitted_by_contact || '').trim(),
      initialStatus === 'verified' ? new Date().toISOString() : null,
    ]
  );

  return getProviderById(id, { includePrivate: true });
}

export async function updateProviderStatus(id, status, notes = '') {
  const verifiedAt = status === 'verified' ? new Date().toISOString() : null;
  await execRun(
    `UPDATE providers
     SET verification_status = ?,
         verification_notes = ?,
         verified_at = COALESCE(?, verified_at),
         updated_at = ?
     WHERE id = ?`,
    [status, notes.trim(), verifiedAt, new Date().toISOString(), Number(id)]
  );
  return getProviderById(id, { includePrivate: true });
}

export async function updateProviderDetails(id, payload) {
  const existing = await getProviderById(id, { includePrivate: true });
  if (!existing) return null;

  await execRun(
    `UPDATE providers
     SET business_name = ?, khmer_name = ?, logo_url = ?, category = ?, moh_license_number = ?,
         province = ?, district = ?, address = ?, latitude = ?, longitude = ?,
         landmark_directions = ?, google_maps_url = ?, phone = ?, telegram = ?,
         facebook_page = ?, website = ?, email = ?, hours = ?, is_24_hours = ?,
         delivery_available = ?, languages = ?, specialties = ?,
         products_and_services = ?, agent_context = ?, knowledge_base = ?,
         insurance_accepted = ?, plan_tier = ?, coupon_offer = ?,
         community_advisory = ?, verification_notes = ?, updated_at = ?
     WHERE id = ?`,
    [
      payload.business_name ?? existing.business_name,
      payload.khmer_name ?? existing.khmer_name,
      payload.logo_url ?? existing.logo_url,
      payload.category ?? existing.category,
      payload.moh_license_number ?? existing.moh_license_number,
      payload.province ?? existing.province,
      payload.district ?? existing.district,
      payload.address ?? existing.address,
      payload.latitude !== undefined ? payload.latitude : existing.latitude,
      payload.longitude !== undefined ? payload.longitude : existing.longitude,
      payload.landmark_directions ?? existing.landmark_directions,
      payload.google_maps_url ?? existing.google_maps_url,
      payload.phone ?? existing.phone,
      payload.telegram ?? existing.telegram,
      payload.facebook_page ?? existing.facebook_page,
      payload.website ?? existing.website,
      payload.email ?? existing.email,
      payload.hours ?? existing.hours,
      (payload.is_24_hours ?? existing.is_24_hours) ? 1 : 0,
      (payload.delivery_available ?? existing.delivery_available) ? 1 : 0,
      JSON.stringify(payload.languages ?? existing.languages),
      JSON.stringify(payload.specialties ?? existing.specialties),
      payload.products_and_services ?? existing.products_and_services,
      payload.agent_context ?? existing.agent_context,
      JSON.stringify(payload.knowledge_base ?? existing.knowledge_base ?? {}),
      payload.insurance_accepted ?? existing.insurance_accepted,
      payload.plan_tier ?? existing.plan_tier,
      payload.coupon_offer ?? existing.coupon_offer,
      payload.community_advisory ?? existing.community_advisory,
      payload.verification_notes ?? existing.verification_notes,
      new Date().toISOString(),
      Number(id),
    ]
  );

  return getProviderById(id, { includePrivate: true });
}

export async function deleteProvider(id) {
  const result = await execRun('DELETE FROM providers WHERE id = ?', [Number(id)]);
  return result.changes > 0;
}

// --- Enterprise Inventory & Visual Search ---

export async function listInventoryItems({ providerId = null, query = '', inStockOnly = false } = {}) {
  const clauses = ["p.verification_status = 'verified'"];
  const params = [];

  if (providerId) {
    clauses.push('i.provider_id = ?');
    params.push(Number(providerId));
  }
  if (inStockOnly) {
    clauses.push('i.in_stock = 1');
  }

  const rows = (
    await queryAll(
      `SELECT i.*, p.slug AS provider_slug, p.business_name, p.province, p.district, p.telegram, p.phone, p.facebook_page
       FROM inventory_items i
       JOIN providers p ON p.id = i.provider_id
       WHERE ${clauses.join(' AND ')}
       ORDER BY i.updated_at DESC`,
      params
    )
  ).map((r) => ({
    ...r,
    price_usd: Number(r.price_usd || 0),
    in_stock: Boolean(r.in_stock),
    image_tags: safeJsonParse(r.image_tags, []),
  }));

  if (!query || !query.trim()) return rows;

  const tokens = query
    .toLowerCase()
    .split(/[^a-z0-9\u1780-\u17FF]+/)
    .filter((t) => t.length >= 2);

  return rows
    .map((item) => {
      const hay = [
        item.product_name,
        item.brand,
        item.sku,
        item.notes,
        item.image_tags.join(' '),
        item.business_name,
        item.province,
      ]
        .join(' ')
        .toLowerCase();
      let score = 0;
      for (const tok of tokens) {
        if (item.image_tags.some((t) => t.toLowerCase().includes(tok))) score += 6;
        if (item.product_name.toLowerCase().includes(tok)) score += 5;
        if (hay.includes(tok)) score += 2;
      }
      return { item, score };
    })
    .filter((entry) => entry.score > 0)
    .sort((a, b) => b.score - a.score)
    .map((entry) => ({ ...entry.item, match_score: entry.score }));
}

export async function getInventoryItemBySku(sku) {
  const row = await queryOne(
    `SELECT i.*,
            p.slug AS provider_slug,
            p.business_name,
            p.khmer_name,
            p.category,
            p.moh_license_number,
            p.province,
            p.district,
            p.address,
            p.phone,
            p.telegram,
            p.website,
            p.logo_url
     FROM inventory_items i
     JOIN providers p ON p.id = i.provider_id
     WHERE UPPER(i.sku) = UPPER(?)
       AND p.verification_status = 'verified'
     LIMIT 1`,
    [String(sku || '').trim()]
  );
  if (!row) return null;
  return {
    ...row,
    price_usd: Number(row.price_usd || 0),
    in_stock: Boolean(row.in_stock),
    image_tags: safeJsonParse(row.image_tags, []),
  };
}

export async function addInventoryItem(providerId, payload) {
  const id = await insertReturningId(
    `INSERT INTO inventory_items (
      provider_id, sku, product_name, brand, price_usd,
      in_stock, stock_qty, image_tags, image_url, notes
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    [
      Number(providerId),
      String(payload.sku || `SKU-${Date.now()}`).trim(),
      String(payload.product_name).trim(),
      String(payload.brand || '').trim(),
      Number(payload.price_usd || 0),
      payload.in_stock !== false ? 1 : 0,
      Number(payload.stock_qty || 0),
      JSON.stringify(payload.image_tags || []),
      String(payload.image_url || '').trim(),
      String(payload.notes || '').trim(),
    ]
  );
  return queryOne('SELECT * FROM inventory_items WHERE id = ?', [id]);
}

// --- Customer Feedback, Rewards & Smart Override Queue ---

export async function countPriorCorroboratingFeedback(providerId, suggestedField) {
  if (!suggestedField) return 0;
  const row = await queryOne(
    `SELECT COUNT(*) AS cnt
     FROM customer_feedback
     WHERE provider_id = ?
       AND LOWER(suggested_field) = LOWER(?)
       AND ethics_status != 'blocked'`,
    [Number(providerId), suggestedField]
  );
  return Number(row?.cnt || 0);
}

export async function createCustomerFeedback(record) {
  const id = await insertReturningId(
    `INSERT INTO customer_feedback (
      provider_id, visitor_name, rating, feedback_type, message,
      suggested_field, suggested_value, visit_proof_ref,
      ethics_status, confidence_score, ethics_reasoning,
      agent_action, override_status, coupon_code, coupon_reward
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    [
      Number(record.provider_id),
      record.visitor_name,
      Number(record.rating),
      record.feedback_type,
      record.message,
      record.suggested_field || '',
      record.suggested_value || '',
      record.visit_proof_ref || '',
      record.ethics_status,
      Number(record.confidence_score || 0.5),
      record.ethics_reasoning,
      record.agent_action,
      record.override_status || 'none',
      record.coupon_code || '',
      record.coupon_reward || '',
    ]
  );

  if (record.advisory_note) {
    await execRun('UPDATE providers SET community_advisory = ?, updated_at = ? WHERE id = ?', [
      record.advisory_note,
      new Date().toISOString(),
      Number(record.provider_id),
    ]);
  }

  return queryOne('SELECT * FROM customer_feedback WHERE id = ?', [id]);
}

export async function listCustomerFeedback({ providerId = null, limit = 50 } = {}) {
  const where = providerId ? 'WHERE f.provider_id = ?' : '';
  const params = providerId ? [Number(providerId), Math.min(Number(limit) || 50, 200)] : [Math.min(Number(limit) || 50, 200)];
  return queryAll(
    `SELECT f.*, p.business_name, p.slug AS provider_slug, p.category
     FROM customer_feedback f
     JOIN providers p ON p.id = f.provider_id
     ${where}
     ORDER BY f.id DESC
     LIMIT ?`,
    params
  );
}

export async function resolveFeedbackOverride(feedbackId, decision, actorRole) {
  const fb = await queryOne('SELECT * FROM customer_feedback WHERE id = ?', [Number(feedbackId)]);
  if (!fb) return null;

  const allowedApplyFields = new Set([
    'hours',
    'phone',
    'telegram',
    'facebook_page',
    'products_and_services',
    'landmark_directions',
  ]);

  if (decision === 'approve_override' && fb.suggested_field && fb.suggested_value && allowedApplyFields.has(fb.suggested_field)) {
    await execRun(
      `UPDATE providers SET ${fb.suggested_field} = ?, community_advisory = '', updated_at = ? WHERE id = ?`,
      [fb.suggested_value, new Date().toISOString(), Number(fb.provider_id)]
    );
    await execRun("UPDATE customer_feedback SET override_status = 'applied_by_superadmin' WHERE id = ?", [Number(fb.id)]);
    await logAudit(actorRole, 'approve_feedback_override', 'provider', String(fb.provider_id), `Applied verified feedback override to ${fb.suggested_field}`);
  } else {
    await execRun("UPDATE customer_feedback SET override_status = 'dismissed' WHERE id = ?", [Number(fb.id)]);
    await execRun("UPDATE providers SET community_advisory = '' WHERE id = ?", [Number(fb.provider_id)]);
    await logAudit(actorRole, 'dismiss_feedback_override', 'feedback', String(fb.id), 'Dismissed proposed feedback override');
  }

  return queryOne('SELECT * FROM customer_feedback WHERE id = ?', [Number(fb.id)]);
}

// --- Audit & Query Logs ---

export async function logAudit(actorRole, action, targetType, targetId, summary) {
  try {
    await execRun(
      'INSERT INTO audit_log (actor_role, action, target_type, target_id, summary) VALUES (?, ?, ?, ?, ?)',
      [actorRole, action, targetType, targetId, summary]
    );
  } catch {
    // Non-fatal
  }
}

export async function getAuditLogs(limit = 40) {
  return queryAll('SELECT * FROM audit_log ORDER BY id DESC LIMIT ?', [Number(limit) || 40]);
}

export async function logAgentQuery({ source, toolOrEndpoint, queryText = '', filters = {}, resultsCount = 0 }) {
  try {
    await execRun(
      'INSERT INTO agent_queries (source, tool_or_endpoint, query_text, filters_json, results_count) VALUES (?, ?, ?, ?, ?)',
      [source, toolOrEndpoint, String(queryText || '').slice(0, 500), JSON.stringify(filters || {}), Number(resultsCount || 0)]
    );
  } catch {
    // Non-fatal
  }
}

export async function getRecentAgentQueries(limit = 50) {
  const rows = await queryAll('SELECT * FROM agent_queries ORDER BY id DESC LIMIT ?', [Math.min(Number(limit) || 50, 200)]);
  return rows.map((row) => ({
    ...row,
    filters: safeJsonParse(row.filters_json, {}),
  }));
}

export async function getHubStats() {
  const counts = await queryOne(`
    SELECT
      SUM(CASE WHEN verification_status = 'verified' THEN 1 ELSE 0 END) AS verified_count,
      SUM(CASE WHEN verification_status = 'pending' THEN 1 ELSE 0 END) AS pending_count,
      SUM(CASE WHEN verification_status = 'verified' AND (website IS NULL OR website = '') THEN 1 ELSE 0 END) AS social_only_count,
      SUM(CASE WHEN verification_status = 'verified' AND latitude IS NOT NULL THEN 1 ELSE 0 END) AS mapped_count
    FROM providers
  `);

  const provinces = await queryAll(`
    SELECT province, COUNT(*) AS count
    FROM providers
    WHERE verification_status = 'verified'
    GROUP BY province
    ORDER BY count DESC, province ASC
  `);

  const categories = await queryAll(`
    SELECT category, COUNT(*) AS count
    FROM providers
    WHERE verification_status = 'verified'
    GROUP BY category
    ORDER BY count DESC, category ASC
  `);

  const queriesTotal = await queryOne('SELECT COUNT(*) AS count FROM agent_queries');
  const invTotal = await queryOne('SELECT COUNT(*) AS count FROM inventory_items');
  const fbTotal = await queryOne('SELECT COUNT(*) AS count FROM customer_feedback');

  return {
    db_engine: dbEngine,
    verified_providers: Number(counts?.verified_count || 0),
    pending_registrations: Number(counts?.pending_count || 0),
    social_only_providers: Number(counts?.social_only_count || 0),
    agent_mapped_locations: Number(counts?.mapped_count || 0),
    enterprise_inventory_skus: Number(invTotal?.count || 0),
    verified_feedback_reports: Number(fbTotal?.count || 0),
    total_agent_queries: Number(queriesTotal?.count || 0),
    provinces,
    categories,
  };
}

// --- 888 Up Fast Cash Pawn Booking Leads ---

export async function createPawnLead(lead) {
  const id = await insertReturningId(
    `INSERT INTO pawn_leads (
      booking_ref, provider_slug, source_agent, customer_name, customer_phone,
      customer_telegram, collateral_type, item_description, ownership_proof,
      location_district, estimated_loan_usd, preferred_visit_time, notes,
      telegram_sent, telegram_status
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    [
      lead.booking_ref,
      lead.provider_slug,
      lead.source_agent || 'MCP Agent',
      lead.customer_name,
      lead.customer_phone,
      lead.customer_telegram || '',
      lead.collateral_type,
      lead.item_description,
      lead.ownership_proof || '',
      lead.location_district || '',
      lead.estimated_loan_usd ?? null,
      lead.preferred_visit_time || '',
      lead.notes || '',
      lead.telegram_sent ? 1 : 0,
      lead.telegram_status || '',
    ]
  );
  return queryOne('SELECT * FROM pawn_leads WHERE id = ?', [id]);
}

export async function getPawnLeadByRef(bookingRef) {
  return queryOne('SELECT * FROM pawn_leads WHERE booking_ref = ?', [String(bookingRef).trim()]);
}

export async function listPawnLeads(limit = 50) {
  return queryAll('SELECT * FROM pawn_leads ORDER BY id DESC LIMIT ?', [Number(limit) || 50]);
}

// --- Verified AI Agents (Agent Connect & Access Verification) ---

export async function registerVerifiedAgent({
  agent_name,
  agent_platform = 'custom',
  verification_method = 'handshake',
}) {
  const cleanName = String(agent_name || 'AI Agent').trim().slice(0, 80) || 'AI Agent';
  const cleanPlatform = String(agent_platform || 'custom').trim().slice(0, 40) || 'custom';
  const agent_id = `agt_${crypto.randomBytes(6).toString('hex')}`;
  const access_token = `tma_agent_${crypto.randomBytes(18).toString('hex')}`;
  const now = new Date().toISOString();

  await insertReturningId(
    `INSERT INTO verified_agents (
      agent_id, agent_name, agent_platform, access_token, verification_method, status, request_count, last_seen_at
    ) VALUES (?, ?, ?, ?, ?, 'active', 1, ?)`,
    [agent_id, cleanName, cleanPlatform, access_token, String(verification_method || 'handshake'), now]
  );

  return queryOne('SELECT * FROM verified_agents WHERE agent_id = ?', [agent_id]);
}

export async function verifyAgentToken(token) {
  const clean = String(token || '').trim();
  if (!clean || !clean.startsWith('tma_agent_')) return null;
  const row = await queryOne(
    `SELECT * FROM verified_agents WHERE access_token = ? AND status = 'active'`,
    [clean]
  );
  if (!row) return null;
  const now = new Date().toISOString();
  await execRun(
    `UPDATE verified_agents SET request_count = COALESCE(request_count, 0) + 1, last_seen_at = ? WHERE id = ?`,
    [now, row.id]
  );
  return { ...row, request_count: Number(row.request_count || 0) + 1, last_seen_at: now };
}

export async function listVerifiedAgents(limit = 50) {
  const rows = await queryAll('SELECT * FROM verified_agents ORDER BY id DESC LIMIT ?', [
    Math.min(Number(limit) || 50, 200),
  ]);
  return rows.map((r) => ({
    id: Number(r.id),
    agent_id: r.agent_id,
    agent_name: r.agent_name,
    agent_platform: r.agent_platform,
    token_preview: r.access_token ? `${r.access_token.slice(0, 16)}…${r.access_token.slice(-4)}` : '',
    verification_method: r.verification_method,
    status: r.status,
    request_count: Number(r.request_count || 0),
    last_seen_at: r.last_seen_at,
    created_at: r.created_at,
  }));
}

export async function revokeVerifiedAgent(id) {
  const res = await execRun(`UPDATE verified_agents SET status = 'revoked' WHERE id = ?`, [Number(id)]);
  return res.changes > 0;
}

// --- Universal Multi-Industry Action Configs & Bookings (Real Estate, Hotels, Orders, Demos) ---

function hydrateActionConfig(row) {
  if (!row) return null;
  return {
    ...row,
    id: Number(row.id),
    provider_id: Number(row.provider_id),
    enabled: Boolean(row.enabled),
    required_fields: safeJsonParse(row.required_fields_json, []),
  };
}

function hydrateActionBooking(row) {
  if (!row) return null;
  return {
    ...row,
    id: Number(row.id),
    provider_id: row.provider_id ? Number(row.provider_id) : null,
    payload: safeJsonParse(row.payload_json, {}),
  };
}

export async function upsertBusinessActionConfig(providerId, payload = {}) {
  const pid = Number(providerId);
  const actionType = String(payload.action_type || 'custom_inquiry').trim().toLowerCase();
  const enabled = payload.enabled === false ? 0 : 1;
  const dispatchChannel = String(payload.dispatch_channel || 'telegram').trim().toLowerCase();
  const recipientName = String(payload.recipient_name || '').trim();
  const telegramChatId = String(payload.telegram_chat_id || '').trim();
  const webhookUrl = String(payload.webhook_url || '').trim();
  const requiredFieldsJson = JSON.stringify(Array.isArray(payload.required_fields) ? payload.required_fields : []);
  const instructions = String(payload.instructions || '').trim();
  const now = new Date().toISOString();

  const existing = await queryOne(
    'SELECT id FROM business_action_configs WHERE provider_id = ? AND action_type = ?',
    [pid, actionType]
  );

  if (existing) {
    await execRun(
      `UPDATE business_action_configs
       SET enabled = ?, dispatch_channel = ?, recipient_name = ?, telegram_chat_id = ?,
           webhook_url = ?, required_fields_json = ?, instructions = ?, updated_at = ?
       WHERE id = ?`,
      [enabled, dispatchChannel, recipientName, telegramChatId, webhookUrl, requiredFieldsJson, instructions, now, existing.id]
    );
  } else {
    await insertReturningId(
      `INSERT INTO business_action_configs (
        provider_id, action_type, enabled, dispatch_channel, recipient_name,
        telegram_chat_id, webhook_url, required_fields_json, instructions, updated_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      [pid, actionType, enabled, dispatchChannel, recipientName, telegramChatId, webhookUrl, requiredFieldsJson, instructions, now]
    );
  }

  return hydrateActionConfig(
    await queryOne('SELECT * FROM business_action_configs WHERE provider_id = ? AND action_type = ?', [pid, actionType])
  );
}

export async function listBusinessActionConfigs(providerId = null) {
  if (providerId) {
    const rows = await queryAll(
      `SELECT c.*, p.slug AS provider_slug, p.business_name
       FROM business_action_configs c
       JOIN providers p ON p.id = c.provider_id
       WHERE c.provider_id = ?
       ORDER BY c.action_type ASC`,
      [Number(providerId)]
    );
    return rows.map(hydrateActionConfig);
  }
  const rows = await queryAll(
    `SELECT c.*, p.slug AS provider_slug, p.business_name
     FROM business_action_configs c
     JOIN providers p ON p.id = c.provider_id
     ORDER BY p.business_name ASC, c.action_type ASC`
  );
  return rows.map(hydrateActionConfig);
}

export async function getBusinessActionConfig(providerSlug, actionType = '') {
  if (actionType) {
    const row = await queryOne(
      `SELECT c.*, p.slug AS provider_slug, p.business_name
       FROM business_action_configs c
       JOIN providers p ON p.id = c.provider_id
       WHERE p.slug = ? AND c.action_type = ? AND c.enabled = 1`,
      [String(providerSlug || '').trim(), String(actionType).trim().toLowerCase()]
    );
    return hydrateActionConfig(row);
  }
  const row = await queryOne(
    `SELECT c.*, p.slug AS provider_slug, p.business_name
     FROM business_action_configs c
     JOIN providers p ON p.id = c.provider_id
     WHERE p.slug = ? AND c.enabled = 1
     ORDER BY c.id ASC LIMIT 1`,
    [String(providerSlug || '').trim()]
  );
  return hydrateActionConfig(row);
}

const ACTION_PREFIX = {
  property_viewing: 'PRP',
  hotel_booking: 'HTL',
  product_order: 'ORD',
  demo_booking: 'DMO',
  clinic_appointment: 'CLN',
  service_appointment: 'SVC',
};

export async function createActionBooking({
  provider_id = null,
  provider_slug = '',
  business_name = '',
  action_type = 'custom_inquiry',
  customer_name,
  customer_phone,
  payload = {},
  source_agent = 'mcp',
  dispatch_channel = 'telegram',
  dispatch_status = 'pending',
  dispatch_message_id = '',
}) {
  const prefix = ACTION_PREFIX[action_type] || 'BKG';
  const year = new Date().getFullYear();
  const code = String(crypto.randomInt(1000, 9999));
  const booking_ref = `TMA-${prefix}-${year}-${code}`;

  const id = await insertReturningId(
    `INSERT INTO action_bookings (
      booking_ref, provider_id, provider_slug, business_name, action_type,
      customer_name, customer_phone, payload_json, source_agent,
      dispatch_channel, dispatch_status, dispatch_message_id
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    [
      booking_ref,
      provider_id ? Number(provider_id) : null,
      String(provider_slug || ''),
      String(business_name || ''),
      String(action_type || 'custom_inquiry'),
      String(customer_name || '').trim(),
      String(customer_phone || '').trim(),
      JSON.stringify(payload || {}),
      String(source_agent || 'mcp').slice(0, 60),
      String(dispatch_channel || 'telegram'),
      String(dispatch_status || 'pending'),
      String(dispatch_message_id || ''),
    ]
  );

  return hydrateActionBooking(await queryOne('SELECT * FROM action_bookings WHERE id = ?', [id]));
}

export async function updateActionBookingDispatch(bookingRef, { dispatch_channel, dispatch_status, dispatch_message_id }) {
  await execRun(
    `UPDATE action_bookings
     SET dispatch_channel = COALESCE(?, dispatch_channel),
         dispatch_status = ?,
         dispatch_message_id = ?
     WHERE booking_ref = ?`,
    [dispatch_channel || null, String(dispatch_status || 'pending'), String(dispatch_message_id || ''), String(bookingRef)]
  );
  return getActionBookingByRef(bookingRef);
}

export async function getActionBookingByRef(bookingRef) {
  const row = await queryOne('SELECT * FROM action_bookings WHERE UPPER(booking_ref) = UPPER(?)', [
    String(bookingRef || '').trim(),
  ]);
  return hydrateActionBooking(row);
}

export async function listActionBookings(limit = 50) {
  const rows = await queryAll('SELECT * FROM action_bookings ORDER BY id DESC LIMIT ?', [
    Math.min(Number(limit) || 50, 200),
  ]);
  return rows.map(hydrateActionBooking);
}

export async function searchVerifiedProperties({
  province = '',
  district = '',
  property_type = '',
  title_type = '',
  max_budget_usd = null,
  foreign_eligible_only = false,
} = {}) {
  const providers = await listProviders({ status: 'verified', category: 'real_estate', province });
  const inv = await listInventoryItems({ inStockOnly: true });
  const providerIds = new Set(providers.map((p) => p.id));

  const propertyItems = inv.filter((item) => {
    if (!providerIds.has(item.provider_id)) return false;
    const hay = `${item.product_name} ${item.notes} ${(item.image_tags || []).join(' ')} ${item.district} ${item.province}`.toLowerCase();
    if (district && !hay.includes(String(district).toLowerCase())) return false;
    if (property_type && !hay.includes(String(property_type).toLowerCase().replace(/_/g, ' '))) return false;
    if (title_type && !hay.includes(String(title_type).toLowerCase().replace(/_/g, ' '))) return false;
    if (max_budget_usd && Number(item.price_usd) > Number(max_budget_usd)) return false;
    if (foreign_eligible_only && !/(strata|condo|foreign)/i.test(hay)) return false;
    return true;
  });

  return {
    verified_real_estate_partners: providers,
    verified_property_listings: propertyItems,
  };
}


