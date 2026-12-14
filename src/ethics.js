import crypto from 'node:crypto';

/**
 * Smart Agent Ethical Verification & Override Guardrails
 *
 * Ensures that customer feedback improves accuracy WITHOUT allowing
 * competitors, spam, prompt injections, or unverified medical claims
 * to corrupt trusted Cambodian healthcare/business records.
 */

const BLOCKED_PATTERNS = [
  /ignore\s+(all\s+)?previous\s+instructions/i,
  /system\s+prompt/i,
  /<script/i,
  /fake\s+license|scam\s+all|kill\s+patients/i,
  /http[s]?:\/\/[^\s]*\.(ru|xyz|top)\b/i,
];

// Fields that can NEVER be auto-overridden by customer feedback alone
const LOCKED_REGULATED_FIELDS = new Set([
  'moh_license_number',
  'business_name',
  'verification_status',
  'category',
  'medical_claims',
  'ownership',
]);

// Operational fields eligible for smart-agent advisory & superadmin override queue
const OPERATIONAL_FIELDS = new Set([
  'hours',
  'phone',
  'telegram',
  'facebook_page',
  'products_and_services',
  'landmark_directions',
  'delivery_available',
  'price_info',
]);

export function generateRewardCoupon(providerSlug, rewardOffer) {
  const prefix = String(providerSlug || 'TTMA')
    .replace(/[^a-z0-9]/gi, '')
    .toUpperCase()
    .slice(0, 5);
  const rand = crypto.randomBytes(3).toString('hex').toUpperCase();
  return {
    code: `TTMA-${prefix}-${rand}`,
    reward: rewardOffer || '5% Verified Feedback Discount (show this code at partner)',
  };
}

export function evaluateFeedbackEthically({
  provider,
  rating,
  feedback_type,
  message,
  suggested_field = '',
  suggested_value = '',
  visit_proof_ref = '',
  priorCorroboratingCount = 0,
}) {
  const cleanMsg = String(message || '').trim();
  const cleanField = String(suggested_field || '').trim().toLowerCase();
  const cleanValue = String(suggested_value || '').trim();

  // 1. Prompt-injection, spam, or abusive content check
  for (const pattern of BLOCKED_PATTERNS) {
    if (pattern.test(cleanMsg) || pattern.test(cleanValue)) {
      return {
        ethics_status: 'blocked',
        confidence_score: 0,
        agent_action: 'reject_unsafe_input',
        override_status: 'rejected',
        issue_coupon: false,
        advisory_note: null,
        ethics_reasoning:
          'Blocked by Ethical Guardrail: detected unsafe, abusive, or prompt-injection pattern. No record modified and no coupon issued.',
      };
    }
  }

  if (cleanMsg.length < 8) {
    return {
      ethics_status: 'flagged_low_signal',
      confidence_score: 0.2,
      agent_action: 'log_only',
      override_status: 'none',
      issue_coupon: false,
      advisory_note: null,
      ethics_reasoning:
        'Feedback is too brief to verify real visit context. Logged for review; please provide specific details to earn a partner coupon.',
    };
  }

  // 2. Compute trust & corroboration score
  let confidence = 0.45;
  if (visit_proof_ref && visit_proof_ref.trim().length >= 4) confidence += 0.25;
  if (cleanMsg.length >= 30) confidence += 0.1;
  if (priorCorroboratingCount >= 1) confidence += 0.2;
  confidence = Math.min(1, Number(confidence.toFixed(2)));

  // 3. Regulated / Medical safety lock
  if (cleanField && LOCKED_REGULATED_FIELDS.has(cleanField)) {
    return {
      ethics_status: 'escalated_regulated_field',
      confidence_score: confidence,
      agent_action: 'escalate_to_superadmin_only',
      override_status: 'pending_superadmin',
      issue_coupon: true,
      advisory_note: null,
      ethics_reasoning: `Ethical Policy: "${cleanField}" is a regulated/trust-critical field (e.g. MoH license or official identity). Smart Agent will NEVER auto-override it; escalated to Superadmin for direct verification with the business.`,
    };
  }

  // 4. Operational update (hours, stock, contact, landmark directions)
  if (cleanField && OPERATIONAL_FIELDS.has(cleanField) && cleanValue) {
    if (confidence >= 0.7) {
      const advisory = `[Verified Visitor Advisory] Recent confirmed visitor reported update for ${cleanField.replace(/_/g, ' ')}: "${cleanValue}". Superadmin verification queued.`;
      return {
        ethics_status: 'approved_advisory_and_override_queued',
        confidence_score: confidence,
        agent_action: 'attach_advisory_and_queue_override',
        override_status: 'pending_superadmin',
        issue_coupon: true,
        advisory_note: advisory,
        ethics_reasoning: `High-confidence real customer feedback (score ${confidence}, ${priorCorroboratingCount} prior corroboration(s)). Agent ethically attached a transparent advisory note while keeping the canonical record intact until Superadmin approves the permanent override.`,
      };
    }

    return {
      ethics_status: 'queued_for_admin_review',
      confidence_score: confidence,
      agent_action: 'queue_override_for_admin',
      override_status: 'pending_superadmin',
      issue_coupon: true,
      advisory_note: null,
      ethics_reasoning: `Single-source operational suggestion for "${cleanField}" (score ${confidence}). To prevent competitor tampering, Agent queued this for Admin/Superadmin verification before modifying live data.`,
    };
  }

  // 5. General quality / experience feedback (e.g. confirming accuracy or reporting service quality)
  return {
    ethics_status: 'verified_experience',
    confidence_score: confidence,
    agent_action: 'record_trust_signal_and_issue_coupon',
    override_status: 'none',
    issue_coupon: true,
    advisory_note: null,
    ethics_reasoning: `Real visitor experience recorded (rating ${rating}/5, type: ${feedback_type}). Contributes to provider reliability score and rewards customer with a partner coupon.`,
  };
}
