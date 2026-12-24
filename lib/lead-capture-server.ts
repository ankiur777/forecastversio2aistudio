import crypto from 'crypto';
import type { SupabaseClient } from '@supabase/supabase-js';
import { createServiceSupabase } from './cashfree';
import { decryptSecret, triggerWhatsAppAutomation } from './whatsapp-server';

export type LeadProvider = 'website' | 'meta' | 'google' | 'whatsapp' | 'landing_page' | 'partner';

export type IncomingLeadInput = {
  provider: LeadProvider;
  idempotencyKey?: string | null;
  customerName?: string | null;
  mobile?: string | null;
  email?: string | null;
  city?: string | null;
  state?: string | null;
  pincode?: string | null;
  loanCategory?: string | null;
  requiredLoanAmount?: number | string | null;
  employmentType?: string | null;
  monthlyIncome?: number | string | null;
  cibilScore?: number | string | null;
  leadSource?: string | null;
  campaignName?: string | null;
  campaignId?: string | null;
  adSetId?: string | null;
  adId?: string | null;
  externalLeadId?: string | null;
  externalPageId?: string | null;
  externalFormId?: string | null;
  landingPage?: string | null;
  utmSource?: string | null;
  utmMedium?: string | null;
  utmCampaign?: string | null;
  consentGiven?: boolean;
  notes?: string | null;
  submittedAt?: string | null;
  rawPayload?: Record<string, unknown>;
  ipAddress?: string | null;
  skipEventLogId?: string | null;
};

export type IngestLeadResult = {
  ok: boolean;
  status: 'created' | 'duplicate' | 'flagged_review' | 'already_processed' | 'failed' | 'spam_blocked';
  leadId?: string;
  assignedTo?: string | null;
  eventId?: string | null;
  message?: string;
};

const PROVIDER_DEFAULT_SOURCE: Record<LeadProvider, string> = {
  website: 'Website',
  meta: 'Facebook Ads',
  google: 'Google Ads',
  whatsapp: 'WhatsApp',
  landing_page: 'Landing Page',
  partner: 'Partner Reference',
};

// Lightweight server-memory rate limiter (per IP hash, 30 submissions / 10 min)
const rateBuckets = new Map<string, { count: number; resetAt: number }>();

export function hashIp(ip: string | null | undefined): string {
  if (!ip) return 'unknown';
  return crypto.createHash('sha256').update(`vf-ip:${ip.trim()}`).digest('hex').slice(0, 20);
}

export function checkPublicRateLimit(ip: string | null | undefined, maxRequests = 30, windowMs = 600_000): boolean {
  const key = hashIp(ip);
  const now = Date.now();
  const bucket = rateBuckets.get(key);
  if (!bucket || now > bucket.resetAt) {
    rateBuckets.set(key, { count: 1, resetAt: now + windowMs });
    return true;
  }
  if (bucket.count >= maxRequests) return false;
  bucket.count += 1;
  return true;
}

export function normalizeIndianMobile10(raw: string | null | undefined): string | null {
  if (!raw) return null;
  const digits = String(raw).replace(/\D/g, '');
  if (digits.length === 10 && /^[6-9]/.test(digits)) return digits;
  if (digits.length === 12 && digits.startsWith('91') && /^[6-9]/.test(digits.slice(2))) return digits.slice(2);
  if (digits.length === 11 && digits.startsWith('0') && /^[6-9]/.test(digits.slice(1))) return digits.slice(1);
  if (digits.length > 10 && /^[6-9]/.test(digits.slice(-10))) return digits.slice(-10);
  return null;
}

export function hashApiKey(rawKey: string): string {
  return crypto.createHash('sha256').update(rawKey.trim()).digest('hex');
}

export function timingSafeEqualStr(a: string | null | undefined, b: string | null | undefined): boolean {
  if (!a || !b) return false;
  const ba = Buffer.from(a.trim(), 'utf8');
  const bb = Buffer.from(b.trim(), 'utf8');
  if (ba.length !== bb.length) return false;
  return crypto.timingSafeEqual(ba, bb);
}

export function applyFieldMapping(
  rawFields: Record<string, unknown>,
  fieldMap: Record<string, string> | null | undefined
): Partial<IncomingLeadInput> {
  const mapped: Record<string, unknown> = {};
  const mapObj = fieldMap && typeof fieldMap === 'object' ? fieldMap : {};

  // Apply explicit Admin field mapping first (external_field -> crm_field)
  for (const [extKey, crmKey] of Object.entries(mapObj)) {
    const val = rawFields[extKey];
    if (val !== undefined && val !== null && String(val).trim() !== '') {
      mapped[crmKey] = val;
    }
  }

  // Helpful fallback lookup by normalized common keys (only fills unmapped gaps)
  const lowerEntries = new Map<string, unknown>();
  for (const [k, v] of Object.entries(rawFields)) {
    lowerEntries.set(k.toLowerCase().replace(/[^a-z0-9]/g, ''), v);
  }
  const pick = (target: string, aliases: string[]) => {
    if (mapped[target] !== undefined) return;
    for (const a of aliases) {
      const val = lowerEntries.get(a);
      if (val !== undefined && val !== null && String(val).trim() !== '') {
        mapped[target] = val;
        return;
      }
    }
  };

  pick('customerName', ['fullname', 'name', 'customername', 'firstname', 'userfullname']);
  pick('mobile', ['phonenumber', 'mobile', 'phone', 'mobilenumber', 'contact', 'whatsappnumber']);
  pick('email', ['email', 'emailaddress', 'useremail']);
  pick('city', ['city', 'location', 'town']);
  pick('state', ['state', 'region']);
  pick('pincode', ['pincode', 'zip', 'zipcode', 'postalcode']);
  pick('loanCategory', ['loancategory', 'loantype', 'product', 'loanproduct']);
  pick('requiredLoanAmount', ['requiredloanamount', 'loanamount', 'amount', 'desiredamount']);
  pick('employmentType', ['employmenttype', 'employment', 'occupation', 'jobtype']);
  pick('monthlyIncome', ['monthlyincome', 'income', 'salary', 'monthlysalary']);
  pick('cibilScore', ['cibilscore', 'cibil', 'creditscore']);

  return mapped as Partial<IncomingLeadInput>;
}

export async function getLeadIntegrationConfig(provider: LeadProvider): Promise<{
  isEnabled: boolean;
  status: string;
  accessToken: string;
  webhookVerifyToken: string;
  appSecret: string;
  apiKeyHash: string;
  config: Record<string, unknown>;
}> {
  const svc = createServiceSupabase();
  let row: Record<string, unknown> | null = null;
  if (svc) {
    const { data } = await svc.from('lead_integrations').select('*').eq('provider', provider).maybeSingle();
    row = data as Record<string, unknown> | null;
  }

  const envToken =
    provider === 'meta'
      ? process.env.META_LEAD_ACCESS_TOKEN || ''
      : provider === 'google'
        ? process.env.GOOGLE_ADS_WEBHOOK_KEY || ''
        : '';
  const envVerify = provider === 'meta' ? process.env.META_LEAD_VERIFY_TOKEN || '' : '';
  const envSecret =
    provider === 'meta'
      ? process.env.META_LEAD_APP_SECRET || process.env.WHATSAPP_APP_SECRET || ''
      : provider === 'google'
        ? process.env.GOOGLE_ADS_WEBHOOK_KEY || ''
        : provider === 'partner'
          ? process.env.PARTNER_LEAD_API_KEY || ''
          : '';

  return {
    isEnabled: row ? Boolean(row.is_enabled) : provider === 'website' || provider === 'landing_page',
    status: String(row?.status || 'disconnected'),
    accessToken: decryptSecret(row?.access_token_enc as string | null) || envToken.trim(),
    webhookVerifyToken: decryptSecret(row?.webhook_verify_token_enc as string | null) || envVerify.trim(),
    appSecret: decryptSecret(row?.app_secret_enc as string | null) || envSecret.trim(),
    apiKeyHash: String(row?.api_key_hash || ''),
    config: (row?.config && typeof row.config === 'object' ? row.config : {}) as Record<string, unknown>,
  };
}

async function pickAssigneeFromRules(
  db: SupabaseClient,
  ctx: { city: string | null; loanCategory: string; leadSource: string }
): Promise<{
  employeeId: string | null;
  ruleId: string | null;
  reason: string;
  createFollowup: boolean;
  sendWhatsApp: boolean;
  slaHours: number;
}> {
  const { data: rules } = await db
    .from('lead_assignment_rules')
    .select('*')
    .eq('is_active', true)
    .order('priority', { ascending: true });

  const cNorm = (ctx.city || '').trim().toLowerCase();
  const catNorm = (ctx.loanCategory || '').trim().toLowerCase();
  const srcNorm = (ctx.leadSource || '').trim().toLowerCase();

  const matched = ((rules || []) as Array<Record<string, unknown>>).find((r) => {
    const mc = String(r.match_city || '').trim().toLowerCase();
    const mcat = String(r.match_loan_category || '').trim().toLowerCase();
    const msrc = String(r.match_lead_source || '').trim().toLowerCase();
    if (mc && mc !== 'all' && !cNorm.includes(mc)) return false;
    if (mcat && mcat !== 'all' && !catNorm.includes(mcat)) return false;
    if (msrc && msrc !== 'all' && !srcNorm.includes(msrc)) return false;
    return true;
  });

  if (!matched) {
    // Fallback: round-robin across active non-Super-Admin employees
    const { data: activeMembers } = await db
      .from('team_members')
      .select('id, name')
      .eq('is_active', true)
      .neq('role', 'Super Admin')
      .order('created_at', { ascending: true });

    const list = (activeMembers || []) as Array<{ id: string; name: string }>;
    if (list.length === 0) {
      return {
        employeeId: null,
        ruleId: null,
        reason: 'No active employees available for auto-assignment',
        createFollowup: true,
        sendWhatsApp: false,
        slaHours: 2,
      };
    }
    const { count } = await db.from('leads').select('id', { count: 'exact', head: true });
    const pick = list[(count || 0) % list.length];
    return {
      employeeId: pick.id,
      ruleId: null,
      reason: `Default round-robin (${pick.name})`,
      createFollowup: true,
      sendWhatsApp: false,
      slaHours: 2,
    };
  }

  let candidates: string[] = Array.isArray(matched.team_member_ids)
    ? (matched.team_member_ids as string[]).filter(Boolean)
    : [];

  if (matched.strategy === 'team' && matched.team_name && candidates.length === 0) {
    const { data: teamRows } = await db
      .from('team_members')
      .select('id')
      .eq('is_active', true)
      .eq('department', String(matched.team_name));
    candidates = ((teamRows || []) as Array<{ id: string }>).map((t) => t.id);
  }

  if (candidates.length === 0) {
    return {
      employeeId: null,
      ruleId: String(matched.id),
      reason: `Rule "${String(matched.name)}" has no eligible employees`,
      createFollowup: matched.create_followup_task !== false,
      sendWhatsApp: Boolean(matched.send_whatsapp_welcome),
      slaHours: Number(matched.sla_uncontacted_hours) || 2,
    };
  }

  let chosenId = candidates[0];
  if (matched.strategy === 'round_robin' || matched.strategy === 'team') {
    const nextIdx = (Number(matched.last_assigned_index ?? -1) + 1) % candidates.length;
    chosenId = candidates[nextIdx];
    await db
      .from('lead_assignment_rules')
      .update({ last_assigned_index: nextIdx, updated_at: new Date().toISOString() })
      .eq('id', String(matched.id));
  }

  return {
    employeeId: chosenId,
    ruleId: String(matched.id),
    reason: `Rule: ${String(matched.name)} (${String(matched.strategy)})`,
    createFollowup: matched.create_followup_task !== false,
    sendWhatsApp: Boolean(matched.send_whatsapp_welcome),
    slaHours: Number(matched.sla_uncontacted_hours) || 2,
  };
}

function cleanAmount(val: unknown): number {
  if (typeof val === 'number' && Number.isFinite(val)) return Math.max(0, val);
  if (typeof val === 'string') {
    const cleaned = val.replace(/[^0-9.]/g, '');
    const n = Number(cleaned);
    return Number.isFinite(n) ? Math.max(0, n) : 0;
  }
  return 0;
}

export async function ingestCapturedLead(input: IncomingLeadInput): Promise<IngestLeadResult> {
  const svc = createServiceSupabase();
  if (!svc) {
    return { ok: false, status: 'failed', message: 'Database service client is not configured.' };
  }

  const nowIso = new Date().toISOString();
  const submittedAt = input.submittedAt && !Number.isNaN(Date.parse(input.submittedAt)) ? input.submittedAt : nowIso;
  const mobile10 = normalizeIndianMobile10(input.mobile);
  const emailNorm = (input.email || '').trim().toLowerCase() || null;
  const validEmail = emailNorm && /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(emailNorm) ? emailNorm : null;
  const customerName = String(input.customerName || '').trim().slice(0, 140) || 'Enquiry Lead';
  const loanCategory = String(input.loanCategory || 'Personal Loan').trim().slice(0, 100);
  const leadSource = String(input.leadSource || PROVIDER_DEFAULT_SOURCE[input.provider]).trim().slice(0, 80);
  const requiredAmount = cleanAmount(input.requiredLoanAmount);
  const monthlyIncome = input.monthlyIncome !== undefined && input.monthlyIncome !== null && input.monthlyIncome !== '' ? cleanAmount(input.monthlyIncome) : null;
  const cibilScore = input.cibilScore ? Math.max(300, Math.min(900, Math.round(cleanAmount(input.cibilScore)))) : null;

  const idempotencyKey =
    input.idempotencyKey?.trim() ||
    (input.externalLeadId ? `${input.provider}:${input.externalLeadId}` : null);

  // Idempotency guard against duplicate webhook deliveries
  if (idempotencyKey && !input.skipEventLogId) {
    const { data: existingEvt } = await svc
      .from('lead_capture_events')
      .select('id, status, lead_id')
      .eq('idempotency_key', idempotencyKey)
      .maybeSingle();
    if (existingEvt && existingEvt.status !== 'failed') {
      return {
        ok: true,
        status: 'already_processed',
        leadId: (existingEvt.lead_id as string) || undefined,
        eventId: String(existingEvt.id),
      };
    }
  }

  let eventId: string | null = input.skipEventLogId || null;
  if (!eventId) {
    const { data: ev } = await svc
      .from('lead_capture_events')
      .insert({
        provider: input.provider,
        idempotency_key: idempotencyKey,
        external_lead_id: input.externalLeadId || null,
        event_type: 'lead_submitted',
        status: 'received',
        payload: input.rawPayload || { customerName, mobile: mobile10, email: validEmail, loanCategory },
        ip_hash: hashIp(input.ipAddress),
      })
      .select('id')
      .maybeSingle();
    eventId = (ev?.id as string) || null;
  }

  // Require at least a valid mobile OR valid email
  if (!mobile10 && !validEmail) {
    const errMsg = 'Valid 10-digit Indian mobile number or email address is required.';
    if (eventId) {
      await svc.from('lead_capture_events').update({ status: 'failed', error_message: errMsg, processed_at: nowIso }).eq('id', eventId);
    }
    return { ok: false, status: 'failed', eventId, message: errMsg };
  }

  // Duplicate detection: primary normalized mobile, secondary email
  let existingLead: Record<string, unknown> | null = null;
  let matchType: 'new' | 'exact_mobile' | 'email_uncertain' = 'new';

  if (mobile10) {
    const byNorm = await svc
      .from('leads')
      .select('id, customer_name, mobile, email, assigned_to, enquiry_count, status')
      .or(`normalized_mobile.eq.${mobile10},mobile.eq.${mobile10}`)
      .order('created_at', { ascending: false })
      .limit(1)
      .maybeSingle();
    if (byNorm.data) {
      existingLead = byNorm.data as Record<string, unknown>;
      matchType = 'exact_mobile';
    }
  }

  if (!existingLead && validEmail) {
    const byEmail = await svc
      .from('leads')
      .select('id, customer_name, mobile, email, assigned_to, enquiry_count, status')
      .ilike('email', validEmail)
      .order('created_at', { ascending: false })
      .limit(1)
      .maybeSingle();
    if (byEmail.data) {
      existingLead = byEmail.data as Record<string, unknown>;
      matchType = 'email_uncertain';
    }
  }

  // If existing lead matched -> preserve history, attach enquiry, notify owner
  if (existingLead) {
    const leadId = String(existingLead.id);
    const prevCount = Number(existingLead.enquiry_count || 1);
    const uncertain = matchType === 'email_uncertain';

    await svc.from('lead_enquiries').insert({
      lead_id: leadId,
      source_provider: input.provider,
      lead_source: leadSource,
      match_type: matchType,
      needs_manual_review: uncertain,
      campaign_name: input.campaignName || null,
      campaign_id: input.campaignId || null,
      ad_set_id: input.adSetId || null,
      ad_id: input.adId || null,
      external_lead_id: input.externalLeadId || null,
      external_form_id: input.externalFormId || null,
      landing_page: input.landingPage || null,
      utm_source: input.utmSource || null,
      utm_medium: input.utmMedium || null,
      utm_campaign: input.utmCampaign || null,
      loan_category: loanCategory,
      required_loan_amount: requiredAmount,
      notes: input.notes ? String(input.notes).slice(0, 1000) : null,
      raw_meta: input.rawPayload || {},
      submitted_at: submittedAt,
    });

    await svc
      .from('leads')
      .update({
        last_enquiry_at: submittedAt,
        enquiry_count: prevCount + 1,
        ...(uncertain ? { duplicate_review_required: true } : {}),
        updated_at: nowIso,
      })
      .eq('id', leadId);

    await svc.from('crm_activity_logs').insert({
      lead_id: leadId,
      activity_type: uncertain ? 'Possible Duplicate Enquiry (Review)' : 'Repeat Enquiry Captured',
      description: `New ${leadSource} enquiry attached${input.campaignName ? ` (${input.campaignName})` : ''}. Existing calls, follow-ups, and applications preserved.`,
      performed_by: 'Lead Capture',
    });

    await svc.from('lead_notifications').upsert(
      {
        lead_id: leadId,
        recipient_employee_id: (existingLead.assigned_to as string) || null,
        recipient_role: existingLead.assigned_to ? 'employee' : 'admin',
        notification_type: uncertain ? 'duplicate_review' : 'new_lead',
        dedupe_key: `dup:${eventId || `${leadId}:${Date.now()}`}`,
        title: uncertain ? 'Review possible duplicate enquiry' : 'Repeat customer enquiry received',
        message: `${customerName} submitted a ${loanCategory} enquiry via ${leadSource}.`,
      },
      { onConflict: 'dedupe_key' }
    );

    const evtStatus = uncertain ? 'flagged_review' : 'duplicate';
    if (eventId) {
      await svc.from('lead_capture_events').update({ status: evtStatus, lead_id: leadId, processed_at: nowIso }).eq('id', eventId);
    }
    await svc.from('lead_integrations').update({ last_sync_at: nowIso, last_lead_at: nowIso, status: 'connected' }).eq('provider', input.provider);

    return {
      ok: true,
      status: evtStatus,
      leadId,
      assignedTo: (existingLead.assigned_to as string) || null,
      eventId,
      message: uncertain ? 'Possible duplicate matched by email; flagged for manual review.' : 'Repeat enquiry attached to existing customer record.',
    };
  }

  // New Lead -> Run assignment rules
  const assignment = await pickAssigneeFromRules(svc, {
    city: input.city || null,
    loanCategory,
    leadSource,
  });

  const leadPayload = {
    customer_name: customerName,
    mobile: mobile10 || '',
    normalized_mobile: mobile10,
    email: validEmail,
    city: input.city ? String(input.city).trim().slice(0, 80) : null,
    state: input.state ? String(input.state).trim().slice(0, 80) : null,
    pincode: input.pincode ? String(input.pincode).replace(/\D/g, '').slice(0, 6) || null : null,
    lead_source: leadSource,
    capture_channel: input.provider,
    loan_category: loanCategory,
    required_loan_amount: requiredAmount,
    employment_type: input.employmentType ? String(input.employmentType).trim().slice(0, 60) : null,
    monthly_income: monthlyIncome,
    cibil_score: cibilScore,
    assigned_to: assignment.employeeId,
    priority: requiredAmount >= 2500000 ? 'Hot' : 'Warm',
    status: 'New Lead',
    next_follow_up_date: nowIso.slice(0, 10),
    campaign_name: input.campaignName ? String(input.campaignName).slice(0, 160) : null,
    campaign_id: input.campaignId ? String(input.campaignId).slice(0, 100) : null,
    ad_set_id: input.adSetId ? String(input.adSetId).slice(0, 100) : null,
    ad_id: input.adId ? String(input.adId).slice(0, 100) : null,
    external_lead_id: input.externalLeadId ? String(input.externalLeadId).slice(0, 120) : null,
    external_page_id: input.externalPageId ? String(input.externalPageId).slice(0, 120) : null,
    external_form_id: input.externalFormId ? String(input.externalFormId).slice(0, 120) : null,
    landing_page: input.landingPage ? String(input.landingPage).slice(0, 300) : null,
    utm_source: input.utmSource ? String(input.utmSource).slice(0, 100) : null,
    utm_medium: input.utmMedium ? String(input.utmMedium).slice(0, 100) : null,
    utm_campaign: input.utmCampaign ? String(input.utmCampaign).slice(0, 160) : null,
    consent_given: Boolean(input.consentGiven),
    consent_timestamp: input.consentGiven ? submittedAt : null,
    whatsapp_opt_in: input.consentGiven !== false,
    submitted_at: submittedAt,
    last_enquiry_at: submittedAt,
    enquiry_count: 1,
    is_archived: false,
  };

  const { data: created, error: insErr } = await svc.from('leads').insert(leadPayload).select('id').single();
  if (insErr || !created) {
    const errMsg = insErr?.message || 'Failed to insert captured lead.';
    if (eventId) {
      await svc.from('lead_capture_events').update({ status: 'failed', error_message: errMsg, processed_at: nowIso }).eq('id', eventId);
    }
    await svc.from('lead_integrations').update({ last_error: errMsg, status: 'error' }).eq('provider', input.provider);
    return { ok: false, status: 'failed', eventId, message: errMsg };
  }

  const leadId = String(created.id);

  // Record original enquiry, assignment history, activity log, and employee notification
  await Promise.all([
    svc.from('lead_enquiries').insert({
      lead_id: leadId,
      source_provider: input.provider,
      lead_source: leadSource,
      match_type: 'new',
      needs_manual_review: false,
      campaign_name: input.campaignName || null,
      campaign_id: input.campaignId || null,
      ad_set_id: input.adSetId || null,
      ad_id: input.adId || null,
      external_lead_id: input.externalLeadId || null,
      external_form_id: input.externalFormId || null,
      landing_page: input.landingPage || null,
      utm_source: input.utmSource || null,
      utm_medium: input.utmMedium || null,
      utm_campaign: input.utmCampaign || null,
      loan_category: loanCategory,
      required_loan_amount: requiredAmount,
      notes: input.notes ? String(input.notes).slice(0, 1000) : null,
      raw_meta: input.rawPayload || {},
      submitted_at: submittedAt,
    }),
    svc.from('lead_assignment_history').insert({
      lead_id: leadId,
      rule_id: assignment.ruleId,
      from_employee_id: null,
      to_employee_id: assignment.employeeId,
      assigned_reason: assignment.reason,
      assigned_by: 'Auto-Distribution',
    }),
    svc.from('crm_activity_logs').insert({
      lead_id: leadId,
      activity_type: 'Lead Auto-Captured',
      description: `Captured via ${leadSource}${input.campaignName ? ` · Campaign: ${input.campaignName}` : ''}. ${assignment.reason}`,
      performed_by: 'Lead Capture',
    }),
    svc.from('lead_notifications').upsert(
      {
        lead_id: leadId,
        recipient_employee_id: assignment.employeeId,
        recipient_role: assignment.employeeId ? 'employee' : 'admin',
        notification_type: 'new_lead',
        dedupe_key: `new:${leadId}`,
        title: `New ${leadSource} lead assigned`,
        message: `${customerName} — ${loanCategory}${requiredAmount ? ` (₹${Math.round(requiredAmount).toLocaleString('en-IN')})` : ''}`,
      },
      { onConflict: 'dedupe_key' }
    ),
  ]);

  if (assignment.createFollowup) {
    await svc.from('follow_up_reminders').insert({
      lead_id: leadId,
      due_date: nowIso.slice(0, 10),
      follow_up_type: 'Call',
      description: `First contact SLA (${assignment.slaHours}h) — ${leadSource} enquiry${input.notes ? `: ${String(input.notes).slice(0, 160)}` : ''}`,
      status: 'Pending',
      assigned_to: assignment.employeeId,
    });
  }

  // Trigger optional official WhatsApp welcome template (only if rule enabled + opt-in + Meta APPROVED)
  if (assignment.sendWhatsApp && input.consentGiven !== false && mobile10) {
    let empName = 'Vidhata Finance Advisor';
    if (assignment.employeeId) {
      const { data: tm } = await svc.from('team_members').select('name').eq('id', assignment.employeeId).maybeSingle();
      if (tm?.name) empName = String(tm.name);
    }
    await triggerWhatsAppAutomation(svc, {
      triggerEvent: 'new_lead_created',
      leadId,
      dedupeKey: `wa_welcome:${leadId}`,
      variables: {
        customer_name: customerName,
        loan_type: loanCategory,
        loan_amount: requiredAmount ? `Rs. ${Math.round(requiredAmount).toLocaleString('en-IN')}` : 'your requested amount',
        employee_name: empName,
        application_status: 'New Lead',
      },
      actorName: 'Lead Capture',
    }).catch(() => {});
  }

  if (eventId) {
    await svc.from('lead_capture_events').update({ status: 'created', lead_id: leadId, processed_at: nowIso }).eq('id', eventId);
  }
  await svc.from('lead_integrations').update({ last_sync_at: nowIso, last_lead_at: nowIso, last_error: null, status: 'connected' }).eq('provider', input.provider);

  return {
    ok: true,
    status: 'created',
    leadId,
    assignedTo: assignment.employeeId,
    eventId,
    message: 'Lead captured and assigned successfully.',
  };
}
