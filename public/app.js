const state = {
  activeCategory: '',
  adminPassword: '',
  adminRole: '',
  adminProviders: [],
  adminFeedback: [],
  selectedId: null,
  activeModalSlug: null,
  activePatchFeedbackId: null,
};

const CAT_ICONS = {
  real_estate: '🏡',
  pharmacy: '💊',
  hospital: '🏥',
  clinic: '🩺',
  diagnostic_lab: '🧪',
  pharma_distributor: '📦',
  hotel_hospitality: '🏨',
  salon_spa_service: '💆',
  job_talent: '💼',
  enterprise_store: '🛍️',
  financial_services: '💰',
  installment_shop: '💳',
};

function esc(str) {
  return String(str ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

function showToast(msg) {
  const el = document.getElementById('toast');
  el.textContent = msg;
  el.classList.add('show');
  setTimeout(() => el.classList.remove('show'), 2200);
}

// --- Portal Switching (ONLY accessible after Superadmin / Admin login) ---
function switchPortal(name) {
  if (!state.adminPassword && name !== 'manage') {
    return;
  }
  document.querySelectorAll('.portal-view').forEach((v) => v.classList.remove('active'));
  document.getElementById(`portal-${name}`).classList.add('active');
  if (name === 'connect') loadMarketplace();
  if (name === 'manage' && state.adminPassword) loadAdminData();
}

document.getElementById('brand-home').addEventListener('click', (e) => {
  e.preventDefault();
  switchPortal('connect');
});
document.getElementById('btn-portal-connect').addEventListener('click', () => switchPortal('connect'));
document.getElementById('btn-portal-manage').addEventListener('click', () => switchPortal('manage'));
document.getElementById('btn-logout')?.addEventListener('click', () => {
  state.adminEmail = '';
  state.adminPassword = '';
  state.adminRole = '';
  document.getElementById('main-header').style.display = 'none';
  document.getElementById('admin-workspace').style.display = 'none';
  document.getElementById('admin-login-box').style.display = 'block';
  document.getElementById('admin-login-form').reset();
  switchPortal('manage');
});

// Connection link
const connectUrl = `${window.location.origin}/mcp`;
document.getElementById('agent-connect-url').textContent = connectUrl;
document.getElementById('copy-connect-btn').addEventListener('click', async () => {
  try {
    await navigator.clipboard.writeText(connectUrl);
  } catch {
    // fallback
  }
  showToast('AI Agent connection link copied!');
});

async function loadAgentInstructions() {
  try {
    const res = await fetch('/agent-instructions/888upfc');
    state.agentInstructions888 = await res.text();
  } catch {
    state.agentInstructions888 = '';
  }
}

loadAgentInstructions();

// --- Portal 1: Khmer24-style Verified Marketplace ---
async function loadMarketplace(nearby = null) {
  const grid = document.getElementById('marketplace-grid');
  const heading = document.getElementById('listings-heading');
  let providers = [];

  if (nearby) {
    const res = await fetch(`/api/v1/providers/nearby?lat=${nearby.lat}&lng=${nearby.lng}&radius_km=25`);
    const data = await res.json();
    providers = data.providers || [];
    heading.textContent = `Verified Businesses Near ${nearby.label} (${providers.length})`;
  } else {
    const q = document.getElementById('global-search-input').value.trim();
    const province = document.getElementById('global-province').value;
    const params = new URLSearchParams();
    if (q) params.set('q', q);
    if (province) params.set('province', province);
    if (state.activeCategory) params.set('category', state.activeCategory);
    const res = await fetch(`/api/v1/providers?${params.toString()}`);
    const data = await res.json();
    providers = data.providers || [];
    heading.textContent = `Verified Businesses Ready for AI Agents (${providers.length})`;
  }

  if (providers.length === 0) {
    grid.innerHTML = '<div class="section-card" style="grid-column:1/-1; color:var(--muted);">No verified businesses matched your search.</div>';
    return;
  }

  grid.innerHTML = providers
    .map((p) => {
      const icon = CAT_ICONS[p.category] || '🛡️';
      const logoHtml = p.logo_url
        ? `<div class="biz-logo-box"><img src="${esc(p.logo_url)}" alt="${esc(p.business_name)} logo" onerror="this.parentElement.innerHTML='${icon}'" /></div>`
        : `<span style="font-size:1.35rem;">${icon}</span>`;
      const dist = p.location_agent_map.distance_km !== undefined ? `<span class="badge badge-brand">${p.location_agent_map.distance_km} km</span>` : '';
      const primaryContact = p.referral_channels?.[0]?.value || 'Verified Contact';
      const is888 = p.slug === '888-up-fast-cash-cambodia';
      return `
      <article class="listing-card" onclick="openListingModal('${esc(p.slug)}')">
        <div class="listing-banner">
          ${logoHtml}
          <div style="display:flex; gap:0.35rem; flex-wrap:wrap; justify-content:flex-end;">
            ${dist}
            <span class="badge badge-verified">✓ Verified</span>
            <span class="badge">${esc(p.category_label)}</span>
          </div>
        </div>
        <div class="listing-body">
          <h3 class="listing-title">${esc(p.business_name)}</h3>
          ${p.khmer_name ? `<div class="listing-kh">${esc(p.khmer_name)}</div>` : ''}
          <div class="listing-meta">
            <div>📍 ${esc(p.location_agent_map.district ? `${p.location_agent_map.district}, ` : '')}${esc(p.location_agent_map.province)}</div>
            <div>🕒 ${esc(p.operations.hours || 'Contact for hours')}</div>
            <div>💬 ${esc(primaryContact)}</div>
          </div>
          <div class="listing-footer">
            <span style="font-size:0.75rem; color:var(--verified); font-weight:700;">${is888 ? 'MCP Booking Agent Active' : 'Verified Listing'}</span>
            <span style="font-size:0.78rem; color:var(--brand); font-weight:700;">${is888 ? 'Book Pawn / Details →' : 'View Details →'}</span>
          </div>
        </div>
      </article>`;
    })
    .join('');
}

document.getElementById('global-search-form').addEventListener('submit', (e) => {
  e.preventDefault();
  switchPortal('connect');
  loadMarketplace();
});

document.querySelectorAll('.cat-tile').forEach((tile) => {
  tile.addEventListener('click', () => {
    document.querySelectorAll('.cat-tile').forEach((t) => t.classList.remove('active'));
    tile.classList.add('active');
    state.activeCategory = tile.dataset.cat || '';
    loadMarketplace();
  });
});

document.getElementById('reset-category-btn').addEventListener('click', () => {
  state.activeCategory = '';
  document.getElementById('global-search-input').value = '';
  document.getElementById('global-province').value = '';
  document.querySelectorAll('.cat-tile').forEach((t) => t.classList.remove('active'));
  document.querySelector('.cat-tile[data-cat=""]').classList.add('active');
  loadMarketplace();
});

document.getElementById('btn-near-pp').addEventListener('click', () => loadMarketplace({ lat: 11.5564, lng: 104.9282, label: 'Phnom Penh' }));
document.getElementById('btn-near-sr').addEventListener('click', () => loadMarketplace({ lat: 13.3633, lng: 103.8564, label: 'Siem Reap' }));

// Listing Detail & Visitor Feedback / 888 Pawn Booking Modal
window.openListingModal = async (slug) => {
  state.activeModalSlug = slug;
  const res = await fetch(`/api/v1/providers/${encodeURIComponent(slug)}`);
  const data = await res.json();
  const p = data.provider;
  if (!p) return;

  const is888 = p.slug === '888-up-fast-cash-cambodia';
  document.getElementById('m-title').textContent = p.business_name;
  document.getElementById('m-khmer').textContent = p.khmer_name || '';

  const bookingBlock = is888
    ? `<div style="background:var(--brand-soft); border:1px solid var(--border-strong); border-radius:10px; padding:0.9rem; margin-top:0.4rem;">
        <div style="font-weight:800; color:var(--brand-dark); margin-bottom:0.25rem;">🤖 888 Up Fast Cash MCP Booking Agent</div>
        <div style="font-size:0.8rem; color:var(--muted); margin-bottom:0.55rem;">ChatGPT / Gemini MCP Link: <code>${esc(window.location.origin)}/mcp/888upfc</code></div>
        <form id="book-888-form" style="display:grid; grid-template-columns:1fr 1fr; gap:0.5rem;">
          <input id="b888-name" class="input" placeholder="Customer Name *" required />
          <input id="b888-phone" class="input" placeholder="Phone Number *" required />
          <select id="b888-type" class="select">
            <option value="vehicle_or_card">Vehicle / Reg Card (កាតគ្រី)</option>
            <option value="super_car">Super Car (រថយន្តទំនើប)</option>
            <option value="real_estate_title">Real Estate Title (ប្លង់ដី/ផ្ទះ)</option>
            <option value="luxury_watch">Luxury Watch (នាឡិកាដៃ)</option>
            <option value="jewelry">Jewelry (គ្រឿងអលង្ការ)</option>
            <option value="electronics">Electronics (អេឡិចត្រូនិច)</option>
          </select>
          <input id="b888-usd" type="number" class="input" placeholder="Requested Cash (USD) *" required />
          <input id="b888-item" class="input" style="grid-column:1/-1;" placeholder="Item details (e.g. 2023 Toyota Alphard) *" required />
          <input id="b888-proof" class="input" placeholder="Ownership Proof (e.g. Original Reg Card) *" required />
          <input id="b888-loc" class="input" placeholder="District / Province *" required />
          <input id="b888-time" class="input" style="grid-column:1/-1;" placeholder="Preferred Visit / Call Time *" required />
          <button type="submit" class="btn btn-brand btn-sm" style="grid-column:1/-1;">Book Pawn &amp; Send Lead to Leak Chanmolika (Telegram)</button>
        </form>
        <div id="b888-result" style="margin-top:0.5rem;"></div>
      </div>
      <div style="background:var(--surface-soft); border:1px solid var(--border); border-radius:10px; padding:0.9rem; margin-top:0.55rem;">
        <div style="display:flex; justify-content:space-between; align-items:center; gap:0.5rem; margin-bottom:0.45rem;">
          <strong style="font-size:0.86rem;">Agent Instructions (ChatGPT / Gemini / Claude)</strong>
          <button type="button" class="btn btn-brand btn-sm" id="modal-copy-888-inst">Copy Instructions</button>
        </div>
        <pre id="modal-888-inst-text" style="white-space:pre-wrap; margin:0; font-family:var(--font-sans); font-size:0.78rem; line-height:1.5; max-height:200px; overflow-y:auto;">${esc(state.agentInstructions888 || 'Connect to /mcp/888upfc')}</pre>
      </div>`
    : '';

  document.getElementById('m-details').innerHTML = `
    ${p.logo_url ? `<div class="biz-logo-box" style="margin-bottom:0.35rem;"><img src="${esc(p.logo_url)}" alt="${esc(p.business_name)} logo" /></div>` : ''}
    <div><strong>Category:</strong> ${esc(p.category_label)} · <strong>License:</strong> ${esc(p.trust_verification.license_or_credential_id)}</div>
    <div><strong>Location:</strong> ${esc(p.location_agent_map.district ? `${p.location_agent_map.district}, ` : '')}${esc(p.location_agent_map.province)}</div>
    ${p.location_agent_map.landmark_directions ? `<div><strong>Directions:</strong> ${esc(p.location_agent_map.landmark_directions)}</div>` : ''}
    <div><strong>Hours:</strong> ${esc(p.operations.hours)}</div>
    <div><strong>Direct Contact:</strong> ${p.referral_channels.map((c) => `${esc(c.channel)}: ${esc(c.value)}`).join(' · ')}</div>
    <div style="background:var(--surface-soft); padding:0.75rem; border-radius:8px; margin-top:0.2rem;">${esc(p.products_and_services || p.agent_context)}</div>
    ${bookingBlock}
    ${p.community_advisory ? `<div class="patch-alert" style="margin:0.2rem 0;">${esc(p.community_advisory)}</div>` : ''}
  `;

  if (is888) {
    document.getElementById('modal-copy-888-inst')?.addEventListener('click', async () => {
      try {
        await navigator.clipboard.writeText(document.getElementById('modal-888-inst-text')?.textContent || '');
      } catch {
        // fallback
      }
      showToast('888 UP FAST CASH Agent Instructions copied!');
    });
    document.getElementById('book-888-form').addEventListener('submit', async (ev) => {
      ev.preventDefault();
      const bRes = await fetch('/api/v1/888up/book-pawn', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          customer_name: document.getElementById('b888-name').value.trim(),
          customer_phone: document.getElementById('b888-phone').value.trim(),
          collateral_type: document.getElementById('b888-type').value,
          estimated_loan_usd: Number(document.getElementById('b888-usd').value),
          item_description: document.getElementById('b888-item').value.trim(),
          ownership_proof: document.getElementById('b888-proof').value.trim(),
          location_district: document.getElementById('b888-loc').value.trim(),
          preferred_visit_time: document.getElementById('b888-time').value.trim(),
          source_agent: 'Khmer24Agent Portal',
        }),
      });
      const bData = await bRes.json();
      document.getElementById('b888-result').innerHTML = bRes.ok
        ? `<div class="coupon-box"><strong>Booking Ref: ${esc(bData.booking_ref)}</strong><div style="font-size:0.78rem; color:var(--muted);">${esc(bData.telegram_delivery?.message || 'Lead recorded.')}</div></div>`
        : `<div style="color:var(--danger); font-size:0.8rem;">${esc(bData.error)}</div>`;
    });
  }

  document.getElementById('mfb-result').innerHTML = '';
  document.getElementById('modal-fb-form').reset();
  document.getElementById('listing-modal').classList.add('open');
};

document.getElementById('m-close').addEventListener('click', () => document.getElementById('listing-modal').classList.remove('open'));
document.getElementById('listing-modal').addEventListener('click', (e) => {
  if (e.target.id === 'listing-modal') document.getElementById('listing-modal').classList.remove('open');
});

document.getElementById('modal-fb-form').addEventListener('submit', async (e) => {
  e.preventDefault();
  const hoursVal = document.getElementById('mfb-hours').value.trim();
  const res = await fetch('/api/v1/feedback', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      provider_slug: state.activeModalSlug,
      rating: 5,
      visit_proof_ref: document.getElementById('mfb-proof').value.trim(),
      suggested_field: hoursVal ? 'hours' : '',
      suggested_value: hoursVal,
      message: document.getElementById('mfb-msg').value.trim(),
    }),
  });
  const data = await res.json();
  const out = document.getElementById('mfb-result');
  if (!res.ok) {
    out.innerHTML = `<div style="color:var(--danger); font-size:0.84rem; margin-top:0.5rem;">${esc(data.error)}</div>`;
    return;
  }
  out.innerHTML = data.reward_coupon
    ? `<div class="coupon-box"><strong>Coupon Issued: ${esc(data.reward_coupon.code)}</strong><div style="font-size:0.8rem; color:var(--muted);">${esc(data.reward_coupon.reward)}</div></div>`
    : `<div style="font-size:0.82rem; color:var(--muted); margin-top:0.5rem;">${esc(data.ethics_decision?.ethics_reasoning || 'Feedback recorded.')}</div>`;
});

// --- Portal 2: Superadmin / Admin Listing & Edit / Patch ---
function adminHeaders() {
  return {
    'Content-Type': 'application/json',
    'x-admin-email': state.adminEmail || '',
    'x-admin-password': state.adminPassword,
  };
}

document.getElementById('admin-login-form').addEventListener('submit', async (e) => {
  e.preventDefault();
  const email = (document.getElementById('admin-email-input')?.value || '').trim();
  const pw = document.getElementById('admin-pw-input').value.trim();
  const res = await fetch('/api/admin/auth', {
    method: 'POST',
    headers: { 'x-admin-email': email, 'x-admin-password': pw },
  });
  const data = await res.json();
  if (!res.ok) {
    document.getElementById('admin-login-err').textContent = data.error || 'Invalid email or password.';
    return;
  }
  state.adminEmail = email;
  state.adminPassword = pw;
  state.adminRole = data.role;
  document.getElementById('main-header').style.display = 'block';
  document.getElementById('admin-login-box').style.display = 'none';
  document.getElementById('admin-workspace').style.display = 'block';
  document.getElementById('admin-role-label').textContent = `Signed in as ${data.role.toUpperCase()} (${email})`;
  loadAdminData();
});

async function loadAdminData() {
  const [pRes, fRes] = await Promise.all([
    fetch('/api/admin/providers', { headers: adminHeaders() }),
    fetch('/api/admin/feedback', { headers: adminHeaders() }),
  ]);
  const pData = await pRes.json();
  const fData = await fRes.json();
  state.adminProviders = pData.providers || [];
  state.adminFeedback = fData.items || [];
  renderAdminList();
  if (!state.selectedId && state.adminProviders.length > 0) {
    selectAdminBiz(state.adminProviders[0].id);
  } else if (state.selectedId) {
    selectAdminBiz(state.selectedId);
  }
}

function renderAdminList() {
  const q = (document.getElementById('admin-search').value || '').toLowerCase();
  const cat = document.getElementById('admin-cat-filter').value;
  const filtered = state.adminProviders.filter((p) => {
    if (cat && p.category !== cat) return false;
    if (q && !`${p.business_name} ${p.khmer_name} ${p.province} ${p.district}`.toLowerCase().includes(q)) return false;
    return true;
  });

  const listEl = document.getElementById('admin-biz-list');
  listEl.innerHTML =
    filtered
      .map((p) => {
        const hasPendingPatch = state.adminFeedback.some((f) => f.provider_id === p.id && f.override_status === 'pending_superadmin');
        return `
      <div class="biz-row ${p.id === state.selectedId ? 'selected' : ''}" onclick="selectAdminBiz(${p.id})">
        <div>
          <div style="font-weight:700; font-size:0.92rem;">${esc(p.business_name)}</div>
          <div style="font-size:0.78rem; color:var(--muted);">${esc(p.category)} · ${esc(p.district ? `${p.district}, ` : '')}${esc(p.province)}</div>
        </div>
        <div style="display:flex; gap:0.35rem; align-items:center;">
          ${hasPendingPatch ? '<span class="badge badge-warn">1 Patch</span>' : ''}
          <span class="badge ${p.verification_status === 'verified' ? 'badge-verified' : 'badge-warn'}">${esc(p.verification_status)}</span>
        </div>
      </div>`;
      })
      .join('') || '<div style="padding:1.25rem; color:var(--muted);">No matching businesses.</div>';
}

window.selectAdminBiz = (id) => {
  state.selectedId = id;
  const p = state.adminProviders.find((x) => x.id === id);
  if (!p) return;
  renderAdminList();

  document.getElementById('editor-title').textContent = p.business_name;
  document.getElementById('editor-subtitle').textContent = `${p.category} · ${p.province}`;
  const badge = document.getElementById('editor-badge');
  badge.textContent = p.verification_status;
  badge.className = `badge ${p.verification_status === 'verified' ? 'badge-verified' : 'badge-warn'}`;

  document.getElementById('e-name').value = p.business_name || '';
  document.getElementById('e-khmer').value = p.khmer_name || '';
  document.getElementById('e-category').value = p.category || 'pharmacy';
  document.getElementById('e-status').value = p.verification_status || 'verified';
  document.getElementById('e-license').value = p.moh_license_number || '';
  document.getElementById('e-province').value = p.province || '';
  document.getElementById('e-district').value = p.district || '';
  document.getElementById('e-landmark').value = p.landmark_directions || '';
  document.getElementById('e-telegram').value = p.telegram || '';
  document.getElementById('e-phone').value = p.phone || '';
  document.getElementById('e-facebook').value = p.facebook_page || '';
  document.getElementById('e-hours').value = p.hours || '';
  document.getElementById('e-context').value = p.agent_context || p.products_and_services || '';
  document.getElementById('e-coupon').value = p.coupon_offer || '';

  document.getElementById('btn-delete-biz').style.display = state.adminRole === 'superadmin' ? 'inline-flex' : 'none';

  const pendingFb = state.adminFeedback.find((f) => f.provider_id === p.id && f.override_status === 'pending_superadmin');
  const patchBox = document.getElementById('visitor-patch-box');
  if (pendingFb && state.adminRole === 'superadmin') {
    state.activePatchFeedbackId = pendingFb.id;
    patchBox.style.display = 'block';
    document.getElementById('visitor-patch-msg').textContent = `${pendingFb.suggested_field || 'note'} → "${pendingFb.suggested_value || pendingFb.message}"`;
  } else {
    state.activePatchFeedbackId = null;
    patchBox.style.display = 'none';
  }
};

document.getElementById('admin-search').addEventListener('input', renderAdminList);
document.getElementById('admin-cat-filter').addEventListener('change', renderAdminList);

document.getElementById('btn-add-new').addEventListener('click', () => {
  state.selectedId = null;
  state.activePatchFeedbackId = null;
  renderAdminList();
  document.getElementById('editor-title').textContent = 'Add New Verified Business';
  document.getElementById('editor-subtitle').textContent = 'Published immediately to AI assistants';
  document.getElementById('editor-badge').textContent = 'New';
  document.getElementById('visitor-patch-box').style.display = 'none';
  document.getElementById('btn-delete-biz').style.display = 'none';
  document.getElementById('editor-form').reset();
  document.getElementById('e-province').value = 'Phnom Penh';
});

document.getElementById('editor-form').addEventListener('submit', async (e) => {
  e.preventDefault();
  const payload = {
    business_name: document.getElementById('e-name').value.trim(),
    khmer_name: document.getElementById('e-khmer').value.trim(),
    category: document.getElementById('e-category').value,
    moh_license_number: document.getElementById('e-license').value.trim(),
    province: document.getElementById('e-province').value.trim(),
    district: document.getElementById('e-district').value.trim(),
    landmark_directions: document.getElementById('e-landmark').value.trim(),
    telegram: document.getElementById('e-telegram').value.trim(),
    phone: document.getElementById('e-phone').value.trim(),
    facebook_page: document.getElementById('e-facebook').value.trim(),
    hours: document.getElementById('e-hours').value.trim(),
    agent_context: document.getElementById('e-context').value.trim(),
    products_and_services: document.getElementById('e-context').value.trim(),
    coupon_offer: document.getElementById('e-coupon').value.trim(),
  };
  const newStatus = document.getElementById('e-status').value;

  if (state.selectedId === null) {
    const res = await fetch('/api/admin/providers', { method: 'POST', headers: adminHeaders(), body: JSON.stringify(payload) });
    if (res.ok) {
      const data = await res.json();
      state.selectedId = data.provider.id;
      showToast('New business added!');
      await loadAdminData();
    }
  } else {
    await fetch(`/api/admin/providers/${state.selectedId}`, { method: 'PUT', headers: adminHeaders(), body: JSON.stringify(payload) });
    await fetch(`/api/admin/providers/${state.selectedId}/status`, {
      method: 'PATCH',
      headers: adminHeaders(),
      body: JSON.stringify({ status: newStatus, verification_notes: `Updated by ${state.adminRole}` }),
    });
    showToast('Business info patched!');
    await loadAdminData();
  }
});

document.getElementById('btn-delete-biz').addEventListener('click', async () => {
  if (!state.selectedId) return;
  await fetch(`/api/admin/providers/${state.selectedId}`, { method: 'DELETE', headers: adminHeaders() });
  state.selectedId = null;
  showToast('Business deleted.');
  await loadAdminData();
});

document.getElementById('btn-apply-patch').addEventListener('click', async () => {
  if (!state.activePatchFeedbackId) return;
  await fetch(`/api/admin/feedback/${state.activePatchFeedbackId}/override`, {
    method: 'PATCH',
    headers: adminHeaders(),
    body: JSON.stringify({ decision: 'approve_override' }),
  });
  showToast('Visitor patch applied!');
  await loadAdminData();
});

document.getElementById('btn-dismiss-patch').addEventListener('click', async () => {
  if (!state.activePatchFeedbackId) return;
  await fetch(`/api/admin/feedback/${state.activePatchFeedbackId}/override`, {
    method: 'PATCH',
    headers: adminHeaders(),
    body: JSON.stringify({ decision: 'dismiss' }),
  });
  showToast('Suggested patch dismissed.');
  await loadAdminData();
});

// Initial load — stay locked on Superadmin Sign In until authenticated
switchPortal('manage');
