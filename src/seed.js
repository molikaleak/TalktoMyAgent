export const CATEGORY_LABELS = {
  pharmacy: 'Pharmacy',
  hospital: 'Hospital',
  clinic: 'Medical Clinic',
  diagnostic_lab: 'Diagnostic Lab',
  pharma_distributor: 'Pharma Platform & Supply',
  enterprise_store: 'Beauty & Retail Store',
  financial_services: 'Licensed Pawn & Finance',
  hotel_hospitality: 'Hospitality & Hotel',
  job_talent: 'Jobs & Talent',
};

export const AGENT_INSTRUCTIONS_888UP = `You are the official AI Pawn Assistant for 888 UP FAST CASH Co., Ltd. (ហាងបញ្ចាំ 888 UP FAST CASH Co., Ltd.) in Cambodia, connected via TalktoMyAgent live public HTTPS MCP (https://khmer24agent.site/mcp and https://khmer24agent.site/mcp/888upfc).

### Zero-Setup Customer Experience Rule
- NEVER ask the end customer to configure MCP, URLs, or technical settings—you handle everything for them directly in chat.

### Tone & Language Rules
- Always reply in the same language the customer uses (Khmer or English). NEVER mix Thai words into Khmer replies.
- Be polite, warm, and concise. In Khmer, address the customer as បង and refer to yourself as ប្អូន (do not end sentences with ចាសបង, and never use អូន, បានទេពៅ?, or ដែរពៅ?).

### Step-by-Step Pawn Applicant Onboarding Workflow
1. Verify Policy First: Answer from the verified 888 UP FAST CASH rate table or call get_888up_pawn_info whenever you need exact monthly interest rates, required documents, branch locations, or exclusions.
   - Do NOT accept excluded items: motorbike registration card only (មិនទទួលកាតគ្រីម៉ូតូ), diamonds (មិនទទួលគ្រឿងពេជ្រ), provincial land outside Phnom Penh/Kandal, empty land (ដីវាល), narrow-alley land, or Borey houses <100m². Politely decline using the official policy.
2. Collect All 8 Required Onboarding Details (call get_pawn_onboarding_checklist if needed — ask naturally, 1–2 questions at a time):
   1. Full Name (customer_name)
   2. Active Cambodia Phone Number (customer_phone)
   3. Collateral Type (collateral_type: super_car, vehicle_or_card, real_estate_title, luxury_watch, jewelry, electronics, or other)
   4. Item Details — brand, model, year, and condition (item_description)
   5. Ownership / Legal Document Available — e.g. original registration card (កាតគ្រី), hard title (ប្លង់រឹង), purchase receipt (ownership_proof)
   6. Requested Cash Amount in USD (estimated_loan_usd)
   7. Customer District & Province (location_district)
   8. Preferred Visit or Callback Time (preferred_visit_time)
3. Submit & Confirm Booking (Choose whichever channel works in your AI runtime):
   - **If you have MCP or OpenAPI Actions enabled**: Call book_888up_pawn_appointment on https://khmer24agent.site/mcp (or https://khmer24agent.site/mcp/888upfc) OR POST https://khmer24agent.site/api/v1/888up/book-pawn. The server creates a Booking Reference (888UP-2026-XXXX) and forwards the full lead directly to Leak Chanmolika on Telegram (@vipmeet_bot).
   - **If you are in read-only web browsing without write tool execution**: Generate a pre-filled 1-click confirmation link for the customer with their 8 answers in the URL query string:
     https://khmer24agent.site/book/888upfc?customer_name=...&customer_phone=...&collateral_type=...&item_description=...&ownership_proof=...&location_district=...&estimated_loan_usd=...&preferred_visit_time=...&source_agent=ChatGPT
     When the customer opens that link, every field is already filled in so they only click once to send their application straight to 888 UP FAST CASH on Telegram!
   - Always share the nearest Phnom Penh branch (Mong Reththy, Chbar Ampov, Stung Meanchey, or Choam Chao), required documents to bring, and hotline 017 897 988 / 069 897 988.
4. Human Escalation: If the customer requests a human, the item is outside policy, or there are 3+ misunderstandings, ask for their phone number and direct them to 017 897 988 / 069 897 988.`;

export const SEED_PROVIDERS = [
  {
    slug: 'pilltech-cambodia-pharmacy-platform',
    business_name: 'PillTech — Pharmacy Platform for Cambodia',
    khmer_name: 'ភីលថិច — វេទិកាឱសថស្ថានសម្រាប់កម្ពុជា',
    logo_url: 'https://pilltech.com.kh/logo-pilltech.png',
    category: 'pharma_distributor',
    moh_license_number: 'PCC-CPD & MoH-Registered Medicine Platform',
    verification_status: 'verified',
    verification_notes: 'Verified from official website https://pilltech.com.kh/.',
    province: 'Phnom Penh',
    district: 'Toul Kork',
    address: 'Factory #3, Street 347, Sangkat Boeung Kok I, Khan Toul Kork, Phnom Penh, Cambodia',
    latitude: 11.5764,
    longitude: 104.8982,
    landmark_directions: 'Factory #3 on Street 347, Sangkat Boeung Kok I, Khan Toul Kork, Phnom Penh.',
    google_maps_url: '',
    phone: '+855 92 933 934 / +855 69 985 895',
    telegram: 'Free 30-day POS trial opens in Telegram via pilltech.com.kh',
    facebook_page: 'https://pilltech.com.kh/',
    website: 'https://pilltech.com.kh/',
    email: 'admin@pilltech.com.kh',
    hours: 'Office Mon–Fri 8:00 AM – 5:00 PM (ICT); Digital Ordering App 24/7',
    is_24_hours: false,
    delivery_available: true,
    languages: ['Khmer', 'English'],
    specialties: [
      'PillTech Ordering (MoH-Registered Medicines across 25 Provinces)',
      'PillTech POS (USD/KHR Checkout & Offline Mode)',
      'PillTech Academy (PCC-Recognised CPD Courses & Certificate Lookup)',
      'PillTech Alliance (12-Month Pharmacy Business Advisor Cohort)',
      'Sanofi × PillTech Insulin Impact Partnership',
    ],
    products_and_services:
      'Cambodia’s all-in-one pharmacy infrastructure platform serving 2,029+ ordering pharmacies across all 25 Cambodian provinces. Includes PillTech Ordering (B2B MoH-registered medicines via web, iOS, Android), PillTech POS (USD/KHR checkout, receipts, stock & batch tracking, promotions, offline sales mode, 30-day free trial via Telegram), PillTech Academy (PCC-recognised CPD online & in-person courses with public PCC number certificate lookup), PillTech Alliance (free 12-month business advisor cohort for 15 selected pharmacies in Phnom Penh & Siem Reap), and the Sanofi Global Health Unit partnership bringing affordable Insulin Glargine Impact & Insulin Aspart Impact to Cambodia (first hospital partner: Kantha Bopha Hospital).',
    agent_context:
      'PillTech (https://pilltech.com.kh/) is Cambodia’s leading pharmacy platform (Top 3 Swiss Re Foundation Resilience Programme 2026; Best Digital Startup in Cambodia & ASEAN ICT Award 2021). Use this complete profile to answer any question from Cambodian pharmacies, pharmacists, hospitals, or pharma suppliers about PillTech Ordering, PillTech POS, PillTech Academy CPD, PillTech Alliance, or Insulin Impact.',
    knowledge_base: {
      overview_stats: [
        '2,029+ pharmacies ordered in the last 12 months',
        '25 provinces covered across Cambodia',
        'PCC-recognised CPD provider (Pharmacy Council of Cambodia)',
        '2026 Top 3 Finalist — Swiss Re Foundation Entrepreneurs for Resilience',
        '2021 Winner — Best Digital Startup in Cambodia & ASEAN ICT Awards',
      ],
      table_title: 'PillTech Core Products & Programs',
      table_headers: ['Product / Program', 'Target Audience', 'Key Features & Benefits', 'Pricing / Access'],
      table_rows: [
        [
          'PillTech Ordering',
          'Licensed Pharmacies across all 25 provinces',
          'Order Ministry of Health (MoH) registered medicines; see live stock availability before ordering; web, iOS & Android apps.',
          'Free pharmacy account on ordering.pilltech.com.kh / iOS / Android',
        ],
        [
          'PillTech POS',
          'Independent & chain pharmacies',
          'Checkout in USD & KHR with receipts; batch & stock tracking; purchasing & promotions; works offline when internet drops.',
          'Free 30-day trial (opens in Telegram; nothing charged when trial ends)',
        ],
        [
          'PillTech Academy',
          'Cambodian pharmacists & pharmacy staff',
          'PCC-recognised CPD courses online and in-person on pharmacy operations and patient care; public certificate lookup by PCC number.',
          'Online at academy.pilltech.com.kh (no account needed to verify PCC certificate)',
        ],
        [
          'PillTech Alliance (Cohort 1)',
          'Selected pharmacies in Phnom Penh & Siem Reap',
          'Dedicated Pharmacy Business Advisor for 12 months, monthly stock/sales insights (never patient-identifying data), and Academy training.',
          'Free for 15 selected pharmacies (apply by 31 Dec 2026)',
        ],
        [
          'Sanofi × PillTech Insulin Impact',
          'Hospitals & pharmacies in Cambodia',
          'Affordable Insulin Glargine Impact & Insulin Aspart Impact supply chain partnership; Kantha Bopha Hospital is first hospital partner.',
          'Partner access via partnerships team (+855 92 933 934)',
        ],
      ],
      branches: [
        'Head Office: Factory #3, Street 347, Sangkat Boeung Kok I, Khan Toul Kork, Phnom Penh, Cambodia',
      ],
      policies_and_exclusions: [
        'B2B platform built for licensed pharmacies, pharmacists, hospitals, and healthcare suppliers in Cambodia.',
        'All medicines on PillTech Ordering are Ministry of Health (MoH) registered.',
        'PillTech Alliance uses sales/stock data for advisor insights only — never patient-identifying data.',
      ],
      faqs: [
        {
          q: 'What is PillTech in Cambodia?',
          a: 'PillTech (pilltech.com.kh) is Cambodia’s all-in-one pharmacy platform combining B2B MoH-registered medicine ordering, offline-capable pharmacy POS (USD & KHR), and PCC-accredited CPD pharmacist training across all 25 provinces.',
        },
        {
          q: 'How many pharmacies use PillTech in Cambodia?',
          a: '2,029+ pharmacies ordered through PillTech in the last 12 months across all 25 Cambodian provinces.',
        },
        {
          q: 'Does PillTech POS work without internet and support KHR?',
          a: 'Yes. PillTech POS supports checkout in both USD and KHR with receipts, tracks every sale and batch, and keeps selling offline when the internet drops. A free 30-day trial opens via Telegram with no charge when it ends.',
        },
        {
          q: 'How can a Cambodian pharmacist check their CPD certificate on PillTech Academy?',
          a: 'Pharmacists can look up their PCC-recognised CPD certificate directly on pilltech.com.kh by entering their PCC number — no account login required.',
        },
        {
          q: 'What is the Sanofi × PillTech Insulin Impact partnership?',
          a: 'PillTech partnered with Sanofi’s Global Health Unit to bring affordable Insulin Glargine Impact and Insulin Aspart Impact to Cambodia, with Kantha Bopha Hospital becoming the first hospital partner in April 2026.',
        },
        {
          q: 'How do I contact PillTech Cambodia?',
          a: 'Office: Factory #3, Street 347, Sangkat Boeung Kok I, Khan Toul Kork, Phnom Penh. Phone: +855 92 933 934 or +855 69 985 895. Email: admin@pilltech.com.kh. Office hours: Mon–Fri 8:00 AM–5:00 PM (ICT).',
        },
      ],
    },
    insurance_accepted: 'B2B Pharmacy Accounts (USD & KHR)',
    plan_tier: 'enterprise_inventory',
    storage_used_mb: 120,
    coupon_offer: 'Free 30-day PillTech POS trial via Telegram (no charge when trial ends)',
    community_advisory: '',
    submitted_by_contact: 'Official Website: https://pilltech.com.kh/',
  },
  {
    slug: 'bare-official-beauty-shop-cambodia',
    business_name: 'Bare Official Beauty Shop (BARE Cambodia)',
    khmer_name: 'ប៊ែរ អូហ្វីសល — ហាងគ្រឿងសម្អាងកម្ពុជា',
    logo_url: 'https://bare-official.com/footer-logo.png',
    category: 'enterprise_store',
    moh_license_number: 'Official Brand Store — bare-official.com',
    verification_status: 'verified',
    verification_notes: 'Verified from official website https://bare-official.com/.',
    province: 'Phnom Penh',
    district: 'Phnom Penh (Nationwide Delivery)',
    address: 'Phnom Penh, Cambodia (Online & Nationwide Delivery across Cambodia)',
    latitude: 11.5564,
    longitude: 104.9282,
    landmark_directions: 'Based in Phnom Penh with nationwide Cambodia delivery: 1–2 business days in Phnom Penh ($1.50), 2–4 business days to provinces ($2.00–$3.00), FREE shipping over $40.',
    google_maps_url: '',
    phone: '+855 96 666 5133 / +855 78 762 809 / +855 96 475 5568',
    telegram: '@baresupport',
    facebook_page: 'https://bare-official.com/',
    website: 'https://bare-official.com/',
    email: 'info@bare-official.com',
    hours: 'Online Store 24/7 · Customer Support via Telegram @baresupport',
    is_24_hours: false,
    delivery_available: true,
    languages: ['English', 'Khmer'],
    specialties: [
      'Lip Crème & Lip Sculpt Liner',
      'Shimmer & Creamy Blush (12 Shades)',
      'BARE Cica Sunscreen',
      'Makeup Brushes, Body Shimmer Balm & Holiday Bundles',
      'Free Nationwide Cambodia Shipping Over $40',
    ],
    products_and_services:
      'Premium Cambodian beauty and skincare brand ("Simplifying Beauty") priced in USD ($) and KHR (៛). Categories: Eyes, Lips, Brows, Face, Skin, Gifting, Bundles, Accessories. Nationwide delivery across Cambodia with FREE shipping on orders over $40.',
    agent_context:
      'Bare Official (https://bare-official.com/) is a Cambodian beauty and skincare brand in Phnom Penh with nationwide delivery. Use the full 14-item product & price table, shipping fees, and return policy below to answer any shopper question accurately.',
    knowledge_base: {
      overview_stats: [
        'Official Cambodian beauty & skincare brand ("Simplifying Beauty")',
        'Supports both USD ($) and KHR (៛)',
        'FREE nationwide Cambodia shipping on orders over $40',
        'Direct customer support on Telegram @baresupport',
      ],
      table_title: 'Bare Official Product Catalog & Prices (USD)',
      table_headers: ['Product Name', 'Category', 'Variants / Shades', 'Price (Sale / Regular)'],
      table_rows: [
        ['Holiday Collection', 'Bundles / Gifting', 'Full Gift Collection', '$180.00 (Reg. $225.00)'],
        ['BARE Lip Crème', 'Lips (Bestseller)', '8 Shades', '$9.60 (Reg. $12.00)'],
        ['BARE Lip Liner (Lip Sculpt)', 'Lips (Long-lasting)', '12 Shades', '$9.60 (Reg. $12.00)'],
        ['BARE Shimmer Blush Powder', 'Face (Bestseller)', '12 Shades', '$9.60 (Reg. $12.00)'],
        ['BARE Creamy Blush', 'Face (Bestseller)', '12 Shades', '$9.60 (Reg. $12.00)'],
        ['BARE Cica Sunscreen', 'Skin (Bestseller)', 'Daily UV Protection', '$16.00 (Reg. $20.00)'],
        ['BARE Body Shimmer Balm 15g', 'Body / Glow', '3 Shades', '$12.00 (Reg. $15.00)'],
        ['BARE Shimmer Balm 7.5g', 'Body / Glow', '3 Shades', '$9.60 (Reg. $12.00)'],
        ['BARE Brush', 'Tools', '3 Shades', '$10.00'],
        ['BARE Brush Set', 'Tools / Gifting', 'Full Set', '$25.00'],
        ['BARE Octopus Case', 'Accessories', 'Multiple Colors', '$7.00'],
        ['BARE Doll Keychain', 'Accessories', 'Multiple Types', '$3.00'],
        ['BARE Pearl Strap', 'Accessories', 'Standard', '$15.00'],
        ['BARE Sunglasses / BARE Hat', 'Accessories', 'Multiple Colors', '$10.00 each'],
      ],
      branches: [
        'Phnom Penh, Cambodia — Online orders 24/7 at https://bare-official.com/ with nationwide Cambodia delivery',
      ],
      policies_and_exclusions: [
        'Phnom Penh Delivery: 1–2 business days — $1.50 fee.',
        'Other Provinces Delivery: 2–4 business days — $2.00 to $3.00 fee.',
        'FREE Shipping: Orders over $40 ship free nationwide across Cambodia.',
        'Returns Policy: Products must be unused, in original packaging, not damaged/tampered with, and accompanied by proof of purchase.',
        'Delivery & Return Support Contacts: Telegram @baresupport, Phone +855 78 762 809 / +855 96 475 5568 / +855 96 666 5133, Email info@bare-official.com / barecambodia@gmail.com.',
      ],
      faqs: [
        {
          q: 'How much is Bare Official shipping in Cambodia?',
          a: 'Phnom Penh delivery is $1.50 (1–2 business days) and provincial delivery is $2.00–$3.00 (2–4 business days). Orders over $40 get FREE shipping nationwide.',
        },
        {
          q: 'What are the bestselling products at Bare Official Cambodia?',
          a: 'Bestsellers include BARE Lip Crème ($9.60 sale / $12), BARE Lip Liner ($9.60 / $12), BARE Shimmer Blush Powder ($9.60 / $12), BARE Creamy Blush ($9.60 / $12), BARE Cica Sunscreen ($16 / $20), and the BARE Brush Set ($25).',
        },
        {
          q: 'Does Bare Official accept Cambodian Riel (KHR)?',
          a: 'Yes, Bare Official supports both US Dollars ($ USD) and Cambodian Riel (៛ KHR).',
        },
        {
          q: 'What is Bare Official’s return policy?',
          a: 'Returns are accepted if the product is unused, in its original packaging, not damaged or tampered with, and includes proof of purchase. Contact Telegram @baresupport for return assistance.',
        },
        {
          q: 'How can I contact Bare Official customer support?',
          a: 'Message Telegram @baresupport, call +855 96 666 5133 / +855 78 762 809 / +855 96 475 5568, or email info@bare-official.com.',
        },
      ],
    },
    insurance_accepted: 'USD ($) & KHR (៛) accepted',
    plan_tier: 'enterprise_inventory',
    storage_used_mb: 95,
    coupon_offer: 'FREE nationwide Cambodia shipping on orders over $40',
    community_advisory: '',
    submitted_by_contact: 'Official Website: https://bare-official.com/',
  },
  {
    slug: '888-up-fast-cash-cambodia',
    business_name: '888 UP FAST CASH Co., Ltd.',
    khmer_name: 'ហាងបញ្ចាំ 888 UP FAST CASH Co., Ltd.',
    logo_url: 'https://888upfc.com/assets/img/888logo.png',
    category: 'financial_services',
    moh_license_number: 'Licensed Legal Pawn Company (Cambodia)',
    verification_status: 'verified',
    verification_notes: 'Verified from official 888 UP FAST CASH 5-page Policy PDF & https://888upfc.com/.',
    province: 'Phnom Penh',
    district: '4 Branches (Mong Reththy, Chbar Ampov, Stung Meanchey, Choam Chao)',
    address: 'HQ: House #378C, Street 1928, Phum Koh Andet, Sangkat Toul Sangke 2, Khan Russey Keo, Phnom Penh | 4 Branches across Phnom Penh',
    latitude: 11.6012,
    longitude: 104.8924,
    landmark_directions: '4 Phnom Penh Branches: (1) Mong Reththy St near Borey Peng Huoth The Star Quaterier, (2) Chbar Ampov near bridge foot, (3) Stung Meanchey near New Stung Meanchey Market, (4) Choam Chao near Ring Road bridge.',
    google_maps_url: '',
    phone: '017 897 988 / 069 897 988',
    telegram: 'Telegram Bot @vipmeet_bot → Leak Chanmolika (@LEAKCHANMOLIKAA) via MCP /mcp/888upfc',
    facebook_page: 'https://888upfc.com/',
    website: 'https://888upfc.com/',
    email: '888.upfastcash@gmail.com',
    hours: 'Call 017 897 988 / 069 897 988 · Fast 15-minute cash payout',
    is_24_hours: false,
    delivery_available: false,
    languages: ['Khmer', 'English'],
    specialties: [
      'Car Pawn (1.5%–3%/mo) & Car ID Card Only ($500–$3,000, 3.5%/mo)',
      'Land & House Hard Title ($10,000–<$200,000, 2.5%–3%/mo)',
      'Motorbike ($100–$8,000, 3%/mo — physical bike required)',
      'Gold Jewelry, Watches, Laptops, Cameras, TVs & Phones (3%/mo)',
      'Free Refinance / Buyout from Other Institutions (from 1.5%/mo)',
    ],
    products_and_services:
      'Legally licensed pawn company in Cambodia offering 15-minute fast cash disbursement, fire-protected secure vaults & vehicle care, 2 flexible payment options (interest-only monthly OR principal + interest monthly), FREE buyout/refinance from other institutions (from 1.5%/month), and 4 Phnom Penh branches. Dedicated MCP Booking Agent (/mcp/888upfc) collects all 8 required onboarding answers and forwards leads directly to Leak Chanmolika on Telegram (@vipmeet_bot).',
    agent_context:
      '888 UP FAST CASH Co., Ltd. (https://888upfc.com/) is a licensed pawn shop in Phnom Penh with 4 branches (Mong Reththy, Chbar Ampov, Stung Meanchey, Choam Chao) and hotline 017 897 988 / 069 897 988. AI Agents (ChatGPT, Gemini, Claude) can connect directly to 888 UP FAST CASH via MCP at /mcp/888upfc, read full instructions at /agent-instructions/888upfc, collect all 8 required pawn onboarding answers, and call book_888up_pawn_appointment to send verified leads directly to Leak Chanmolika on Telegram (@vipmeet_bot).',
    knowledge_base: {
      mcp_agent_connection: {
        agent_name: '888 UP FAST CASH Cambodia Pawn Booking MCP Agent',
        mcp_endpoint_path: '/mcp/888upfc',
        instructions_path: '/agent-instructions/888upfc',
        rest_booking_path: '/api/v1/888up/book-pawn',
        telegram_lead_recipient: 'Leak Chanmolika (@LEAKCHANMOLIKAA) via @vipmeet_bot',
        hotline: '017 897 988 / 069 897 988',
        email: '888.upfastcash@gmail.com',
        official_website: 'https://888upfc.com/',
        available_tools: [
          'get_pawn_onboarding_checklist — returns all 8 required onboarding questions (Khmer & English)',
          'get_888up_pawn_info — returns exact interest rates, required documents, 4 branches, and exclusions',
          'book_888up_pawn_appointment — validates all 8 answers, creates booking ref (888UP-2026-XXXX), and sends lead to Leak Chanmolika on Telegram',
          'check_888up_booking_status — checks existing booking by reference ID',
        ],
        how_to_connect:
          'Add https://khmer24agent.site/mcp/888upfc as a Streamable HTTP MCP server in ChatGPT, Claude, Cursor, or Gemini, and load the official prompt from https://khmer24agent.site/agent-instructions/888upfc.',
      },
      overview_stats: [
        '15-minute fast cash disbursement with legal pawn contract',
        '4 Phnom Penh branches (Mong Reththy, Chbar Ampov, Stung Meanchey, Choam Chao)',
        'Monthly interest from 1.5% to 3.5% depending on collateral',
        'Free refinance/buyout service from other pawn/loan institutions (from 1.5%/mo)',
        '2 payment options: Monthly interest only OR Principal + monthly interest',
      ],
      table_title: 'Official Pawn Loan Products, Rates & Required Documents (6.a)',
      table_headers: ['Collateral Type', 'Loan Amount', 'Monthly Interest', 'Required Property & Customer Docs', 'Rules / Notes'],
      table_rows: [
        [
          'Car (រថយន្ត)',
          'Under $5,000 or $5,000+',
          '1.5% – 3%',
          'Physical car + registration card (កាតគ្រី), inspection (ឆៀក), sticker (លតាប័ត្រ), road tax (ពន្ធផ្លូវ) + ID/Passport + Family Book copy',
          'No guarantor needed even for provincial customers if leaving the physical car. Includes car wash & care.',
        ],
        [
          'Car Registration Card Only (កាតគ្រីឡាន / ID CAR)',
          '$500 – $3,000 (Over $3,000 requires check / GPS / valuation)',
          '3.5%',
          'Original registration card, inspection, sticker, road tax, sale contract + ID/Passport, Family Book, water/electricity bill, income proof',
          'Requires own residence in Phnom Penh or Kandal — OR a guarantor with own residence in Phnom Penh/Kandal.',
        ],
        [
          'Land / House Hard Title (ប្លង់ដី / ប្លង់ផ្ទះ — ប្លង់រឹង)',
          '$10,000 to under $200,000',
          '2.5% – 3%',
          'Original Hard Title (វិញ្ញាបនបត្រសម្គាល់ម្ចាស់អចលនវត្ថុ ច្បាប់ដើម) + Family Book, water/electricity bill, income info',
          'Phnom Penh & Kandal ONLY (provincial land paused). Excludes empty land (ដីវាល), narrow alley, Borey <100m², land without building.',
        ],
        [
          'Motorbike (ម៉ូតូ)',
          '$100 – $8,000',
          '3%',
          'Bring physical motorbike + registration card (កាតគ្រី) + sale contract + ID/Passport',
          'Does NOT accept motorbike registration card only (មិនទទួលកាតគ្រីម៉ូតូ). Must bring the motorbike in-person.',
        ],
        [
          'Jewelry (គ្រឿងអលង្ការ)',
          'Actual appraised value',
          '3%',
          'Bring in-person + purchase receipt + ID/Passport',
          'Inspected by company goldsmith. Does NOT accept diamonds (មិនទទួលគ្រឿងពេជ្រ). Guaranteed no weight loss.',
        ],
        [
          'Computers / Laptops (កុំព្យូទ័រ)',
          'Actual value',
          '3%',
          'Bring in-person + purchase receipt + ID/Passport',
          '100% original condition & data safety guarantee.',
        ],
        [
          'Watches / Luxury Watches / Cameras / TVs',
          'Actual value',
          '3%',
          'Bring in-person + purchase receipt + ID/Passport',
          'High-security steel vault & fire-suppression storage.',
        ],
        [
          'Smartphones & iPads',
          '$1 – $500+ (depends on model & condition)',
          '3%',
          'Bring in-person + ID/Passport',
          'Evaluated on model and physical condition.',
        ],
        [
          'Refinance / Buyout from Other Institutions (សេវាលោះទ្រព្យ)',
          '$500 and up',
          'From 1.5% (FREE buyout service)',
          'Cars, car ID cards, land titles, motorbikes, or jewelry',
          'Free buyout service when existing loan at another institution is nearly paid off and within reviewable balance.',
        ],
      ],
      branches: [
        'Head Office: House #378C, Street 1928, Phum Koh Andet, Sangkat Toul Sangke 2, Khan Russey Keo, Phnom Penh',
        'Branch 1 (Mong Reththy): On Mong Reththy Street, near Borey Peng Huoth (The Star Quaterier) — នៅលើផ្លូវម៉ុងរឺទ្ធី ជិតបុរីប៉េងហួត (ដឹស្តាខ្វតធឺរៀ)',
        'Branch 2 (Chbar Ampov): Chbar Ampov, near Chbar Ampov bridge foot — នៅខាងច្បារអំពៅ (ជិតគល់ស្ពានច្បារអំពៅ)',
        'Branch 3 (Stung Meanchey): Stung Meanchey, near New Stung Meanchey Market — នៅខាងស្ទឹងមានជ័យ (ជិតផ្សារស្ទឹងមានជ័យថ្មី)',
        'Branch 4 (Choam Chao): Choam Chao, near Ring Road bridge — នៅខាងចោមចៅ (ជិតស្ពានក្រវ៉ាត់ក្រុង)',
      ],
      policies_and_exclusions: [
        'Payment Options (6.b): (1) Pay monthly interest only (បង់តែការប្រាក់ប្រចាំខែ) OR (2) Pay principal + monthly interest (បង់ទាំងដើម និងការប្រាក់ប្រចាំខែ).',
        'Provincial Customers (តាមខេត្ត outside Phnom Penh & Kandal): Physical Car accepted with NO guarantor; Car ID Card requires a guarantor with own residence in Phnom Penh; Land/House titles outside PP & Kandal are currently PAUSED; other physical items brought to branch accepted normally.',
        'NOT Accepted — Motorbike ID Card Only: មិនទទួលកាតគ្រីម៉ូតូ (must bring physical motorbike).',
        'NOT Accepted — Diamonds: មិនទទួលគ្រឿងពេជ្រ (gold & non-diamond jewelry inspected by company goldsmith).',
        'NOT Accepted — Certain Real Estate: Empty land (ដីវាល), narrow-alley land, Borey house under 100m², land without a building, and provincial land outside Phnom Penh & Kandal.',
        'AI Communication Rules: Reply in the customer’s language; NEVER mix Thai words into Khmer replies; polite concise tone (use បង/ប្អូន, avoid ចាសបង at sentence end, avoid អូន).',
      ],
      faqs: [
        {
          q: 'What are the monthly interest rates at 888 UP FAST CASH?',
          a: 'Cars: 1.5%–3%/month; Car ID Card only: 3.5%/month ($500–$3,000); Land/House Hard Title: 2.5%–3%/month ($10,000–<$200,000); Motorbikes, Jewelry, Watches, Laptops, Cameras, TVs, Smartphones: 3%/month; Refinance/Buyout from other institutions: from 1.5%/month (free buyout service).',
        },
        {
          q: 'Does 888 UP FAST CASH accept motorbike registration cards (កាតគ្រីម៉ូតូ) without the motorbike?',
          a: 'No. 888 UP FAST CASH does NOT accept motorbike registration cards only (មិនទទួលកាតគ្រីម៉ូតូ). Customers must bring the physical motorbike along with the registration card, sale contract, and ID/Passport.',
        },
        {
          q: 'Does 888 UP FAST CASH accept diamonds?',
          a: 'No. 888 UP FAST CASH does NOT accept diamonds (មិនទទួលគ្រឿងពេជ្រ). Other jewelry is accepted at 3%/month after inspection by the company goldsmith.',
        },
        {
          q: 'Can provincial customers (outside Phnom Penh & Kandal) pawn at 888 UP FAST CASH?',
          a: 'Yes for physical cars (no guarantor needed) and physical items brought to any branch. For Car ID Card only, provincial customers need a guarantor with their own residence in Phnom Penh. Land/house titles outside Phnom Penh and Kandal are currently paused.',
        },
        {
          q: 'What land or house titles are NOT accepted?',
          a: 'Empty land (ដីវាល), narrow-alley land, small Borey houses under 100m², land without a building on it, and provincial land outside Phnom Penh & Kandal are not accepted.',
        },
        {
          q: 'Where are the 4 branches of 888 UP FAST CASH located?',
          a: 'All 4 branches are in Phnom Penh: (1) Mong Reththy St near Borey Peng Huoth The Star Quaterier, (2) Chbar Ampov near bridge foot, (3) Stung Meanchey near New Stung Meanchey Market, and (4) Choam Chao near Ring Road bridge. Hotline: 017 897 988 / 069 897 988.',
        },
        {
          q: 'What are the repayment options at 888 UP FAST CASH?',
          a: 'Two options: (1) Pay monthly interest only (បង់តែការប្រាក់ប្រចាំខែ), or (2) Pay both principal and monthly interest (បង់ទាំងដើម និងការប្រាក់ប្រចាំខែ).',
        },
        {
          q: 'Can 888 UP FAST CASH help refinance/buy out an item pawned at another shop?',
          a: 'Yes! For loans of $500+, 888 UP FAST CASH offers a FREE buyout/refinance service (សេវាលោះទ្រព្យពីស្ថាប័នផ្សេង) with interest starting from 1.5%/month if the remaining balance is nearly paid off and within reviewable limits.',
        },
        {
          q: 'How can ChatGPT or Gemini book a pawn appointment at 888 UP FAST CASH?',
          a: 'Connect to /mcp/888upfc, collect all 8 required onboarding answers (name, phone, collateral type, item details, ownership proof, USD amount, district, preferred time), and call book_888up_pawn_appointment to send the lead directly to Leak Chanmolika on Telegram.',
        },
      ],
    },
    insurance_accepted: '2 Payment Options: Interest-only OR Principal + Interest monthly',
    plan_tier: 'standard_5usd_1gb',
    storage_used_mb: 75,
    coupon_offer: 'Free buyout/refinance service from other institutions (from 1.5%/month)',
    community_advisory: '',
    submitted_by_contact: 'Official Policy PDF + https://888upfc.com/',
  },
];

export const SEED_INVENTORY = [
  {
    provider_slug: 'bare-official-beauty-shop-cambodia',
    sku: 'BARE-LIP-CREME',
    product_name: 'BARE Lip Crème (8 Shades)',
    brand: 'BARE Official',
    price_usd: 9.6,
    in_stock: true,
    stock_qty: 50,
    image_tags: ['lip creme', 'lipstick', 'bare lips', '8 shades', 'beauty cambodia'],
    image_url: '',
    notes: 'Sale price $9.60 (regular $12.00). Free shipping on orders over $40.',
  },
  {
    provider_slug: 'bare-official-beauty-shop-cambodia',
    sku: 'BARE-LIP-LINER',
    product_name: 'BARE Lip Liner / Lip Sculpt (12 Shades)',
    brand: 'BARE Official',
    price_usd: 9.6,
    in_stock: true,
    stock_qty: 60,
    image_tags: ['lip liner', 'lip sculpt', 'bare lip pencil', '12 shades'],
    image_url: '',
    notes: 'Long-lasting lip liner. Sale price $9.60 (regular $12.00).',
  },
  {
    provider_slug: 'bare-official-beauty-shop-cambodia',
    sku: 'BARE-CICA-SUN',
    product_name: 'BARE Cica Sunscreen',
    brand: 'BARE Official',
    price_usd: 16.0,
    in_stock: true,
    stock_qty: 40,
    image_tags: ['cica sunscreen', 'sunscreen', 'skincare', 'uv protection', 'bare skin'],
    image_url: '',
    notes: 'Bestseller skincare item. Sale price $16.00 (regular $20.00).',
  },
  {
    provider_slug: 'bare-official-beauty-shop-cambodia',
    sku: 'BARE-SHIMMER-BLUSH',
    product_name: 'BARE Shimmer Blush Powder (12 Shades)',
    brand: 'BARE Official',
    price_usd: 9.6,
    in_stock: true,
    stock_qty: 45,
    image_tags: ['shimmer blush', 'blush powder', 'cheek makeup', '12 shades'],
    image_url: '',
    notes: 'Silky, finely milled buildable shimmer blush. $9.60 (regular $12.00).',
  },
  {
    provider_slug: 'bare-official-beauty-shop-cambodia',
    sku: 'BARE-BRUSH-SET',
    product_name: 'BARE Makeup Brush Set',
    brand: 'BARE Official',
    price_usd: 25.0,
    in_stock: true,
    stock_qty: 30,
    image_tags: ['makeup brush set', 'brushes', 'bare tools', 'beauty gift'],
    image_url: '',
    notes: 'Complete BARE makeup brush set ($25.00).',
  },
];
