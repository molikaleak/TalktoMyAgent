-- ============================================================================
-- TalktoMyAgent Cambodia — Verified Businesses Seed Data
-- Includes: PillTech, Bare Official, and 888 UP FAST CASH Co., Ltd.
-- Run `npm run db:init` to automatically initialize & seed SQLite with full
-- JSON knowledge_base tables, branches, exclusions, and FAQs.
-- ============================================================================

INSERT OR IGNORE INTO providers (
  slug, business_name, khmer_name, logo_url, category, moh_license_number,
  verification_status, province, district, address, phone, telegram, website, email, hours, plan_tier
) VALUES
(
  'pilltech-cambodia-pharmacy-platform',
  'PillTech — Pharmacy Platform for Cambodia',
  'ភីលថិច — វេទិកាឱសថស្ថានសម្រាប់កម្ពុជា',
  'https://pilltech.com.kh/logo-pilltech.png',
  'pharma_distributor',
  'PCC-CPD & MoH-Registered Medicine Platform',
  'verified',
  'Phnom Penh',
  'Toul Kork',
  'Factory #3, Street 347, Sangkat Boeung Kok I, Khan Toul Kork, Phnom Penh, Cambodia',
  '+855 92 933 934 / +855 69 985 895',
  'Free 30-day POS trial opens in Telegram via pilltech.com.kh',
  'https://pilltech.com.kh/',
  'admin@pilltech.com.kh',
  'Office Mon-Fri 8:00 AM - 5:00 PM (ICT); Digital Ordering App 24/7',
  'enterprise_inventory'
),
(
  'bare-official-beauty-shop-cambodia',
  'Bare Official Beauty Shop (BARE Cambodia)',
  'ប៊ែរ អូហ្វីសល — ហាងគ្រឿងសម្អាងកម្ពុជា',
  'https://bare-official.com/footer-logo.png',
  'enterprise_store',
  'Official Brand Store — bare-official.com',
  'verified',
  'Phnom Penh',
  'Phnom Penh (Nationwide Delivery)',
  'Phnom Penh, Cambodia (Online & Nationwide Delivery across Cambodia)',
  '+855 96 666 5133 / +855 78 762 809 / +855 96 475 5568',
  '@baresupport',
  'https://bare-official.com/',
  'info@bare-official.com',
  'Online Store 24/7 · Customer Support via Telegram @baresupport',
  'enterprise_inventory'
),
(
  '888-up-fast-cash-cambodia',
  '888 UP FAST CASH Co., Ltd.',
  'ហាងបញ្ចាំ 888 UP FAST CASH Co., Ltd.',
  'https://888upfc.com/assets/img/888logo.png',
  'financial_services',
  'Licensed Legal Pawn Company (Cambodia)',
  'verified',
  'Phnom Penh',
  '4 Branches (Mong Reththy, Chbar Ampov, Stung Meanchey, Choam Chao)',
  'HQ: House #378C, Street 1928, Sangkat Toul Sangke 2, Khan Russey Keo, Phnom Penh',
  '017 897 988 / 069 897 988',
  'Live Pawn Booking MCP Agent (/mcp/888upfc) -> Leak Chanmolika',
  'https://888upfc.com/',
  '888.upfastcash@gmail.com',
  'Call 017 897 988 / 069 897 988 · Fast 15-minute cash payout',
  'standard_5usd_1gb'
);
