import fs from 'node:fs';
import path from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import { config } from './config.js';
import { SEED_PROVIDERS, SEED_INVENTORY } from './seed.js';

let dbInstance = null;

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
  if (!value) return fallback;
  try {
    const parsed = JSON.parse(value);
    return Array.isArray(parsed) ? parsed : fallback;
  } catch {
    return fallback;
  }
}

export function hydrateProvider(row, { includePrivate = false } = {}) {
  if (!row) return null;
  const provider = {
    id: row.id,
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
    knowledge_base: (() => {
      if (!row.knowledge_base) return {};
      try {
        return JSON.parse(row.knowledge_base);
      } catch {
        return {};
      }
    })(),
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

export function getDb() {
  if (dbInstance) return dbInstance;

  const dir = path.dirname(config.dbPath);
  if (!fs.existsSync(dir)) {
    fs.mkdirSync(dir, { recursive: true });
  }

  const db = new DatabaseSync(config.dbPath);
  db.exec('PRAGMA journal_mode = WAL;');
  db.exec('PRAGMA foreign_keys = ON;');

  db.exec(`
    CREATE TABLE IF NOT EXISTS providers (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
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
      created_at TEXT NOT NULL DEFAULT (datetime('now')),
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

    CREATE INDEX IF NOT EXISTS idx_providers_status ON providers(verification_status);
    CREATE INDEX IF NOT EXISTS idx_providers_province ON providers(province);
    CREATE INDEX IF NOT EXISTS idx_providers_category ON providers(category);
    CREATE INDEX IF NOT EXISTS idx_inventory_provider ON inventory_items(provider_id);
    CREATE INDEX IF NOT EXISTS idx_feedback_provider ON customer_feedback(provider_id);
  `);

  const countRow = db.prepare('SELECT COUNT(*) AS count FROM providers').get();
  if (countRow.count === 0) {
    seedInitialData(db);
  }

  dbInstance = db;
  return db;
}

function seedInitialData(db) {
  const insertProvider = db.prepare(`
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
      @slug, @business_name, @khmer_name, @logo_url, @category, @moh_license_number,
      @verification_status, @verification_notes, @province, @district, @address,
      @latitude, @longitude, @landmark_directions,
      @google_maps_url, @phone, @telegram, @facebook_page, @website, @email,
      @hours, @is_24_hours, @delivery_available, @languages, @specialties,
      @products_and_services, @agent_context, @knowledge_base, @insurance_accepted,
      @plan_tier, @storage_used_mb, @coupon_offer, @community_advisory,
      @submitted_by_contact, @verified_at
    )
  `);

  const slugToId = new Map();
  for (const item of SEED_PROVIDERS) {
    const res = insertProvider.run({
      ...item,
      logo_url: item.logo_url || '',
      knowledge_base: JSON.stringify(item.knowledge_base || {}),
      is_24_hours: item.is_24_hours ? 1 : 0,
      delivery_available: item.delivery_available ? 1 : 0,
      languages: JSON.stringify(item.languages || ['Khmer']),
      specialties: JSON.stringify(item.specialties || []),
      verified_at: item.verification_status === 'verified' ? new Date().toISOString() : null,
    });
    slugToId.set(item.slug, Number(res.lastInsertRowid));
  }

  const insertInv = db.prepare(`
    INSERT INTO inventory_items (
      provider_id, sku, product_name, brand, price_usd,
      in_stock, stock_qty, image_tags, image_url, notes
    ) VALUES (
      @provider_id, @sku, @product_name, @brand, @price_usd,
      @in_stock, @stock_qty, @image_tags, @image_url, @notes
    )
  `);

  for (const inv of SEED_INVENTORY) {
    const providerId = slugToId.get(inv.provider_slug);
    if (!providerId) continue;
    insertInv.run({
      provider_id: providerId,
      sku: inv.sku,
      product_name: inv.product_name,
      brand: inv.brand || '',
      price_usd: Number(inv.price_usd || 0),
      in_stock: inv.in_stock ? 1 : 0,
      stock_qty: Number(inv.stock_qty || 0),
      image_tags: JSON.stringify(inv.image_tags || []),
      image_url: inv.image_url || '',
      notes: inv.notes || '',
    });
  }
}

export function listProviders({
  status = 'verified',
  category = '',
  province = '',
  is24h = false,
  delivery = false,
  includePrivate = false,
} = {}) {
  const db = getDb();
  const clauses = [];
  const params = {};

  if (status && status !== 'all') {
    clauses.push('verification_status = @status');
    params.status = status;
  }
  if (category) {
    clauses.push('LOWER(category) = LOWER(@category)');
    params.category = category;
  }
  if (province) {
    clauses.push('LOWER(province) = LOWER(@province)');
    params.province = province;
  }
  if (is24h) {
    clauses.push('is_24_hours = 1');
  }
  if (delivery) {
    clauses.push('delivery_available = 1');
  }

  const where = clauses.length > 0 ? `WHERE ${clauses.join(' AND ')}` : '';
  const rows = db
    .prepare(`SELECT * FROM providers ${where} ORDER BY verification_status = 'verified' DESC, updated_at DESC`)
    .all(params);
  return rows.map((row) => hydrateProvider(row, { includePrivate }));
}

export function getProviderBySlug(slug, { includeUnverified = false, includePrivate = false } = {}) {
  const db = getDb();
  const sql = includeUnverified
    ? 'SELECT * FROM providers WHERE slug = @slug'
    : "SELECT * FROM providers WHERE slug = @slug AND verification_status = 'verified'";
  const row = db.prepare(sql).get({ slug });
  return hydrateProvider(row, { includePrivate });
}

export function getProviderById(id, { includePrivate = false } = {}) {
  const db = getDb();
  const row = db.prepare('SELECT * FROM providers WHERE id = @id').get({ id: Number(id) });
  return hydrateProvider(row, { includePrivate });
}

export function createProvider(payload, { initialStatus = 'pending', verificationNotes = '' } = {}) {
  const db = getDb();
  const baseSlug = slugify(`${payload.business_name}-${payload.province}`);
  let slug = baseSlug;
  let counter = 2;
  while (db.prepare('SELECT id FROM providers WHERE slug = @slug').get({ slug })) {
    slug = `${baseSlug}-${counter}`;
    counter += 1;
  }

  const stmt = db.prepare(`
    INSERT INTO providers (
      slug, business_name, khmer_name, category, moh_license_number,
      verification_status, verification_notes, province, district, address,
      latitude, longitude, landmark_directions,
      google_maps_url, phone, telegram, facebook_page, website, email,
      hours, is_24_hours, delivery_available, languages, specialties,
      products_and_services, agent_context, insurance_accepted,
      plan_tier, storage_used_mb, coupon_offer, community_advisory,
      submitted_by_contact, verified_at
    ) VALUES (
      @slug, @business_name, @khmer_name, @category, @moh_license_number,
      @verification_status, @verification_notes, @province, @district, @address,
      @latitude, @longitude, @landmark_directions,
      @google_maps_url, @phone, @telegram, @facebook_page, @website, @email,
      @hours, @is_24_hours, @delivery_available, @languages, @specialties,
      @products_and_services, @agent_context, @insurance_accepted,
      @plan_tier, @storage_used_mb, @coupon_offer, '',
      @submitted_by_contact, @verified_at
    )
  `);

  const lat = payload.latitude !== '' && payload.latitude !== undefined && payload.latitude !== null ? Number(payload.latitude) : null;
  const lng = payload.longitude !== '' && payload.longitude !== undefined && payload.longitude !== null ? Number(payload.longitude) : null;

  const result = stmt.run({
    slug,
    business_name: payload.business_name.trim(),
    khmer_name: (payload.khmer_name || '').trim(),
    category: payload.category,
    moh_license_number: (payload.moh_license_number || '').trim(),
    verification_status: initialStatus,
    verification_notes: verificationNotes.trim(),
    province: payload.province.trim(),
    district: (payload.district || '').trim(),
    address: (payload.address || '').trim(),
    latitude: Number.isFinite(lat) ? lat : null,
    longitude: Number.isFinite(lng) ? lng : null,
    landmark_directions: (payload.landmark_directions || '').trim(),
    google_maps_url: (payload.google_maps_url || '').trim(),
    phone: (payload.phone || '').trim(),
    telegram: (payload.telegram || '').trim(),
    facebook_page: (payload.facebook_page || '').trim(),
    website: (payload.website || '').trim(),
    email: (payload.email || '').trim(),
    hours: (payload.hours || '').trim(),
    is_24_hours: payload.is_24_hours ? 1 : 0,
    delivery_available: payload.delivery_available ? 1 : 0,
    languages: JSON.stringify(payload.languages || ['Khmer']),
    specialties: JSON.stringify(payload.specialties || []),
    products_and_services: (payload.products_and_services || '').trim(),
    agent_context: (payload.agent_context || '').trim(),
    insurance_accepted: (payload.insurance_accepted || '').trim(),
    plan_tier: payload.plan_tier || 'standard_5usd_1gb',
    storage_used_mb: Number(payload.storage_used_mb || 15),
    coupon_offer: (payload.coupon_offer || '5% off next visit with verified TalktoMyAgent feedback code').trim(),
    submitted_by_contact: (payload.submitted_by_contact || '').trim(),
    verified_at: initialStatus === 'verified' ? new Date().toISOString() : null,
  });

  return getProviderById(result.lastInsertRowid, { includePrivate: true });
}

export function updateProviderStatus(id, status, notes = '') {
  const db = getDb();
  const verifiedAt = status === 'verified' ? new Date().toISOString() : null;
  db.prepare(`
    UPDATE providers
    SET verification_status = @status,
        verification_notes = @notes,
        verified_at = COALESCE(@verifiedAt, verified_at),
        updated_at = datetime('now')
    WHERE id = @id
  `).run({
    id: Number(id),
    status,
    notes: notes.trim(),
    verifiedAt,
  });

  return getProviderById(id, { includePrivate: true });
}

export function updateProviderDetails(id, payload) {
  const db = getDb();
  const existing = getProviderById(id, { includePrivate: true });
  if (!existing) return null;

  db.prepare(`
    UPDATE providers
    SET business_name = @business_name,
        khmer_name = @khmer_name,
        category = @category,
        moh_license_number = @moh_license_number,
        province = @province,
        district = @district,
        address = @address,
        latitude = @latitude,
        longitude = @longitude,
        landmark_directions = @landmark_directions,
        google_maps_url = @google_maps_url,
        phone = @phone,
        telegram = @telegram,
        facebook_page = @facebook_page,
        website = @website,
        email = @email,
        hours = @hours,
        is_24_hours = @is_24_hours,
        delivery_available = @delivery_available,
        languages = @languages,
        specialties = @specialties,
        products_and_services = @products_and_services,
        agent_context = @agent_context,
        insurance_accepted = @insurance_accepted,
        plan_tier = @plan_tier,
        coupon_offer = @coupon_offer,
        community_advisory = @community_advisory,
        verification_notes = @verification_notes,
        updated_at = datetime('now')
    WHERE id = @id
  `).run({
    id: Number(id),
    business_name: payload.business_name ?? existing.business_name,
    khmer_name: payload.khmer_name ?? existing.khmer_name,
    category: payload.category ?? existing.category,
    moh_license_number: payload.moh_license_number ?? existing.moh_license_number,
    province: payload.province ?? existing.province,
    district: payload.district ?? existing.district,
    address: payload.address ?? existing.address,
    latitude: payload.latitude !== undefined ? payload.latitude : existing.latitude,
    longitude: payload.longitude !== undefined ? payload.longitude : existing.longitude,
    landmark_directions: payload.landmark_directions ?? existing.landmark_directions,
    google_maps_url: payload.google_maps_url ?? existing.google_maps_url,
    phone: payload.phone ?? existing.phone,
    telegram: payload.telegram ?? existing.telegram,
    facebook_page: payload.facebook_page ?? existing.facebook_page,
    website: payload.website ?? existing.website,
    email: payload.email ?? existing.email,
    hours: payload.hours ?? existing.hours,
    is_24_hours: (payload.is_24_hours ?? existing.is_24_hours) ? 1 : 0,
    delivery_available: (payload.delivery_available ?? existing.delivery_available) ? 1 : 0,
    languages: JSON.stringify(payload.languages ?? existing.languages),
    specialties: JSON.stringify(payload.specialties ?? existing.specialties),
    products_and_services: payload.products_and_services ?? existing.products_and_services,
    agent_context: payload.agent_context ?? existing.agent_context,
    insurance_accepted: payload.insurance_accepted ?? existing.insurance_accepted,
    plan_tier: payload.plan_tier ?? existing.plan_tier,
    coupon_offer: payload.coupon_offer ?? existing.coupon_offer,
    community_advisory: payload.community_advisory ?? existing.community_advisory,
    verification_notes: payload.verification_notes ?? existing.verification_notes,
  });

  return getProviderById(id, { includePrivate: true });
}

export function deleteProvider(id) {
  const db = getDb();
  const result = db.prepare('DELETE FROM providers WHERE id = @id').run({ id: Number(id) });
  return result.changes > 0;
}

// --- Enterprise Inventory & Visual Search ---

export function listInventoryItems({ providerId = null, query = '', inStockOnly = false } = {}) {
  const db = getDb();
  const clauses = ["p.verification_status = 'verified'"];
  const params = {};

  if (providerId) {
    clauses.push('i.provider_id = @providerId');
    params.providerId = Number(providerId);
  }
  if (inStockOnly) {
    clauses.push('i.in_stock = 1');
  }

  const rows = db
    .prepare(`
      SELECT i.*, p.slug AS provider_slug, p.business_name, p.province, p.district, p.telegram, p.phone, p.facebook_page
      FROM inventory_items i
      JOIN providers p ON p.id = i.provider_id
      WHERE ${clauses.join(' AND ')}
      ORDER BY i.updated_at DESC
    `)
    .all(params)
    .map((r) => ({
      ...r,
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

export function addInventoryItem(providerId, payload) {
  const db = getDb();
  const res = db
    .prepare(`
      INSERT INTO inventory_items (
        provider_id, sku, product_name, brand, price_usd,
        in_stock, stock_qty, image_tags, image_url, notes
      ) VALUES (
        @provider_id, @sku, @product_name, @brand, @price_usd,
        @in_stock, @stock_qty, @image_tags, @image_url, @notes
      )
    `)
    .run({
      provider_id: Number(providerId),
      sku: String(payload.sku || `SKU-${Date.now()}`).trim(),
      product_name: String(payload.product_name).trim(),
      brand: String(payload.brand || '').trim(),
      price_usd: Number(payload.price_usd || 0),
      in_stock: payload.in_stock !== false ? 1 : 0,
      stock_qty: Number(payload.stock_qty || 0),
      image_tags: JSON.stringify(payload.image_tags || []),
      image_url: String(payload.image_url || '').trim(),
      notes: String(payload.notes || '').trim(),
    });
  return db.prepare('SELECT * FROM inventory_items WHERE id = @id').get({ id: Number(res.lastInsertRowid) });
}

// --- Customer Feedback, Rewards & Smart Override Queue ---

export function countPriorCorroboratingFeedback(providerId, suggestedField) {
  if (!suggestedField) return 0;
  const db = getDb();
  const row = db
    .prepare(`
      SELECT COUNT(*) AS cnt
      FROM customer_feedback
      WHERE provider_id = @providerId
        AND LOWER(suggested_field) = LOWER(@suggestedField)
        AND ethics_status != 'blocked'
    `)
    .get({ providerId: Number(providerId), suggestedField });
  return Number(row?.cnt || 0);
}

export function createCustomerFeedback(record) {
  const db = getDb();
  const res = db
    .prepare(`
      INSERT INTO customer_feedback (
        provider_id, visitor_name, rating, feedback_type, message,
        suggested_field, suggested_value, visit_proof_ref,
        ethics_status, confidence_score, ethics_reasoning,
        agent_action, override_status, coupon_code, coupon_reward
      ) VALUES (
        @provider_id, @visitor_name, @rating, @feedback_type, @message,
        @suggested_field, @suggested_value, @visit_proof_ref,
        @ethics_status, @confidence_score, @ethics_reasoning,
        @agent_action, @override_status, @coupon_code, @coupon_reward
      )
    `)
    .run(record);

  if (record.advisory_note) {
    db.prepare(`
      UPDATE providers
      SET community_advisory = @advisory, updated_at = datetime('now')
      WHERE id = @providerId
    `).run({
      advisory: record.advisory_note,
      providerId: Number(record.provider_id),
    });
  }

  return db.prepare('SELECT * FROM customer_feedback WHERE id = @id').get({ id: Number(res.lastInsertRowid) });
}

export function listCustomerFeedback({ providerId = null, limit = 50 } = {}) {
  const db = getDb();
  const where = providerId ? 'WHERE f.provider_id = @providerId' : '';
  return db
    .prepare(`
      SELECT f.*, p.business_name, p.slug AS provider_slug, p.category
      FROM customer_feedback f
      JOIN providers p ON p.id = f.provider_id
      ${where}
      ORDER BY f.id DESC
      LIMIT @limit
    `)
    .all({ providerId: providerId ? Number(providerId) : undefined, limit: Math.min(Number(limit) || 50, 200) });
}

export function resolveFeedbackOverride(feedbackId, decision, actorRole) {
  const db = getDb();
  const fb = db.prepare('SELECT * FROM customer_feedback WHERE id = @id').get({ id: Number(feedbackId) });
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
    db.prepare(`
      UPDATE providers
      SET ${fb.suggested_field} = @val,
          community_advisory = '',
          updated_at = datetime('now')
      WHERE id = @pid
    `).run({ val: fb.suggested_value, pid: fb.provider_id });

    db.prepare(`
      UPDATE customer_feedback
      SET override_status = 'applied_by_superadmin'
      WHERE id = @id
    `).run({ id: fb.id });

    logAudit(actorRole, 'approve_feedback_override', 'provider', String(fb.provider_id), `Applied verified feedback override to ${fb.suggested_field}`);
  } else {
    db.prepare(`
      UPDATE customer_feedback
      SET override_status = 'dismissed'
      WHERE id = @id
    `).run({ id: fb.id });
    db.prepare(`UPDATE providers SET community_advisory = '' WHERE id = @pid`).run({ pid: fb.provider_id });
    logAudit(actorRole, 'dismiss_feedback_override', 'feedback', String(fb.id), 'Dismissed proposed feedback override');
  }

  return db.prepare('SELECT * FROM customer_feedback WHERE id = @id').get({ id: fb.id });
}

// --- Audit & Query Logs ---

export function logAudit(actorRole, action, targetType, targetId, summary) {
  try {
    const db = getDb();
    db.prepare(`
      INSERT INTO audit_log (actor_role, action, target_type, target_id, summary)
      VALUES (@actorRole, @action, @targetType, @targetId, @summary)
    `).run({ actorRole, action, targetType, targetId, summary });
  } catch {
    // Non-fatal
  }
}

export function getAuditLogs(limit = 40) {
  const db = getDb();
  return db.prepare('SELECT * FROM audit_log ORDER BY id DESC LIMIT @limit').all({ limit: Number(limit) || 40 });
}

export function logAgentQuery({ source, toolOrEndpoint, queryText = '', filters = {}, resultsCount = 0 }) {
  try {
    const db = getDb();
    db.prepare(`
      INSERT INTO agent_queries (source, tool_or_endpoint, query_text, filters_json, results_count)
      VALUES (@source, @toolOrEndpoint, @queryText, @filtersJson, @resultsCount)
    `).run({
      source,
      toolOrEndpoint,
      queryText: String(queryText || '').slice(0, 500),
      filtersJson: JSON.stringify(filters || {}),
      resultsCount: Number(resultsCount || 0),
    });
  } catch {
    // Non-fatal
  }
}

export function getRecentAgentQueries(limit = 50) {
  const db = getDb();
  return db
    .prepare('SELECT * FROM agent_queries ORDER BY id DESC LIMIT @limit')
    .all({ limit: Math.min(Number(limit) || 50, 200) })
    .map((row) => ({
      ...row,
      filters: (() => {
        try {
          return JSON.parse(row.filters_json || '{}');
        } catch {
          return {};
        }
      })(),
    }));
}

export function getHubStats() {
  const db = getDb();
  const counts = db
    .prepare(`
      SELECT
        SUM(CASE WHEN verification_status = 'verified' THEN 1 ELSE 0 END) AS verified_count,
        SUM(CASE WHEN verification_status = 'pending' THEN 1 ELSE 0 END) AS pending_count,
        SUM(CASE WHEN verification_status = 'verified' AND (website IS NULL OR website = '') THEN 1 ELSE 0 END) AS social_only_count,
        SUM(CASE WHEN verification_status = 'verified' AND latitude IS NOT NULL THEN 1 ELSE 0 END) AS mapped_count
      FROM providers
    `)
    .get();

  const provinces = db
    .prepare(`
      SELECT province, COUNT(*) AS count
      FROM providers
      WHERE verification_status = 'verified'
      GROUP BY province
      ORDER BY count DESC, province ASC
    `)
    .all();

  const categories = db
    .prepare(`
      SELECT category, COUNT(*) AS count
      FROM providers
      WHERE verification_status = 'verified'
      GROUP BY category
      ORDER BY count DESC, category ASC
    `)
    .all();

  const queriesTotal = db.prepare('SELECT COUNT(*) AS count FROM agent_queries').get();
  const invTotal = db.prepare('SELECT COUNT(*) AS count FROM inventory_items').get();
  const fbTotal = db.prepare('SELECT COUNT(*) AS count FROM customer_feedback').get();

  return {
    verified_providers: counts.verified_count || 0,
    pending_registrations: counts.pending_count || 0,
    social_only_providers: counts.social_only_count || 0,
    agent_mapped_locations: counts.mapped_count || 0,
    enterprise_inventory_skus: invTotal.count || 0,
    verified_feedback_reports: fbTotal.count || 0,
    total_agent_queries: queriesTotal.count || 0,
    provinces,
    categories,
  };
}

// --- 888 Up Fast Cash Pawn Booking Leads ---

export function createPawnLead(lead) {
  const db = getDb();
  const res = db
    .prepare(`
      INSERT INTO pawn_leads (
        booking_ref, provider_slug, source_agent, customer_name, customer_phone,
        customer_telegram, collateral_type, item_description, ownership_proof,
        location_district, estimated_loan_usd, preferred_visit_time, notes,
        telegram_sent, telegram_status
      ) VALUES (
        @booking_ref, @provider_slug, @source_agent, @customer_name, @customer_phone,
        @customer_telegram, @collateral_type, @item_description, @ownership_proof,
        @location_district, @estimated_loan_usd, @preferred_visit_time, @notes,
        @telegram_sent, @telegram_status
      )
    `)
    .run({
      ownership_proof: '',
      location_district: '',
      ...lead,
    });
  return db.prepare('SELECT * FROM pawn_leads WHERE id = @id').get({ id: Number(res.lastInsertRowid) });
}

export function getPawnLeadByRef(bookingRef) {
  const db = getDb();
  return db.prepare('SELECT * FROM pawn_leads WHERE booking_ref = @bookingRef').get({ bookingRef: String(bookingRef).trim() });
}

export function listPawnLeads(limit = 50) {
  const db = getDb();
  return db.prepare('SELECT * FROM pawn_leads ORDER BY id DESC LIMIT @limit').all({ limit: Number(limit) || 50 });
}
