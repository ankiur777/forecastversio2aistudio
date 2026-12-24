import ExcelJS from 'exceljs';
import { NextResponse } from 'next/server';
import { parseCsvText } from '@/lib/commission-math';
import { createUserSupabase, requireAdmin } from '@/lib/server-auth';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

function numVal(v: string | undefined): number {
  if (!v) return 0;
  const cleaned = String(v).replace(/[^0-9.-]/g, '');
  const n = Number(cleaned);
  return Number.isFinite(n) ? Math.max(0, n) : 0;
}

function findCol(headers: string[], patterns: RegExp[]): number {
  return headers.findIndex((h) => patterns.some((p) => p.test(h)));
}

export async function GET(req: Request) {
  const auth = requireAdmin(req);
  if ('response' in auth) return auth.response;

  const sb = createUserSupabase(auth.session.sb_at);
  if (!sb) return NextResponse.json({ error: 'Database not configured.' }, { status: 503 });

  const { data, error } = await sb
    .from('commission_reconciliations')
    .select('*')
    .order('created_at', { ascending: false })
    .limit(500);

  if (error) {
    const missing = error.code === '42P01' || error.code === 'PGRST205';
    return NextResponse.json({ rows: [], migration_pending: missing, error: missing ? undefined : error.message });
  }

  return NextResponse.json({ rows: data || [], migration_pending: false });
}

export async function POST(req: Request) {
  const auth = requireAdmin(req);
  if ('response' in auth) return auth.response;
  const { session } = auth;

  const formData = await req.formData().catch(() => null);
  if (!formData) return NextResponse.json({ error: 'Multipart file upload expected.' }, { status: 400 });

  const file = formData.get('file') as File | null;
  const partnerName = String(formData.get('partner_name') || 'Urban Money').trim().slice(0, 120);
  if (!file) return NextResponse.json({ error: 'Upload an Excel (.xlsx) or CSV statement file.' }, { status: 400 });
  if (file.size > 5 * 1024 * 1024) {
    return NextResponse.json({ error: 'Statement file must be under 5 MB.' }, { status: 400 });
  }

  const fileName = (file.name || 'statement.csv').slice(0, 160);
  const lower = fileName.toLowerCase();
  let tableRows: string[][] = [];

  try {
    if (lower.endsWith('.xlsx')) {
      const buf = Buffer.from(await file.arrayBuffer());
      const wb = new ExcelJS.Workbook();
      await wb.xlsx.load(buf as unknown as ExcelJS.Buffer);
      const sheet = wb.worksheets[0];
      if (!sheet) return NextResponse.json({ error: 'Excel file has no worksheet.' }, { status: 400 });
      sheet.eachRow((row) => {
        const vals = (row.values as unknown[]).slice(1).map((v) => {
          if (v === null || v === undefined) return '';
          if (typeof v === 'object' && v && 'text' in v) return String((v as { text?: unknown }).text ?? '').trim();
          if (typeof v === 'object' && v && 'result' in v) return String((v as { result?: unknown }).result ?? '').trim();
          return String(v).trim();
        });
        if (vals.some(Boolean)) tableRows.push(vals);
      });
    } else if (lower.endsWith('.csv')) {
      const text = await file.text();
      tableRows = parseCsvText(text);
    } else {
      return NextResponse.json({ error: 'Only .xlsx and .csv files are supported.' }, { status: 400 });
    }
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : 'Unable to parse statement file.' },
      { status: 400 }
    );
  }

  if (tableRows.length < 2) {
    return NextResponse.json({ error: 'File must contain a header row and at least one data row.' }, { status: 400 });
  }

  const headers = tableRows[0].map((h) => h.toLowerCase().trim());
  const dataRows = tableRows.slice(1, 501);

  const colRef = findCol(headers, [/app.*id|application|case.*id|ref.*no|utr|lan/i]);
  const colCust = findCol(headers, [/customer|applicant|borrower|name/i]);
  const colBank = findCol(headers, [/bank|lender|nbfc|partner/i]);
  const colLoanAmt = findCol(headers, [/disburs.*amt|loan.*amt|amount.*disb/i]);
  const colClaimed = findCol(headers, [/claim|bill|invoice|expected/i]);
  const colApproved = findCol(headers, [/approv|eligible|sanction.*comm|gross/i]);
  const colReceived = findCol(headers, [/receiv|paid|net.*pay|payout|settled|credit/i]);
  const colTds = findCol(headers, [/tds|tax|deduct/i]);
  const colTxn = findCol(headers, [/utr|txn|transaction|cheque|ref/i]);

  const sb = createUserSupabase(session.sb_at);
  if (!sb) return NextResponse.json({ error: 'Database not configured.' }, { status: 503 });

  const [commRes, prevReconRes] = await Promise.all([
    sb
      .from('commission_records')
      .select(
        'id, loan_application_id, partner_name, disbursed_amount, expected_commission, received_commission, paid_commission, bank_reference, loan_applications(id, bank_name, leads(customer_name))'
      ),
    sb.from('commission_reconciliations').select('transaction_ref, application_ref, partner_name'),
  ]);

  const commRecords = (commRes.data || []) as unknown as Array<{
    id: string;
    loan_application_id: string;
    partner_name: string | null;
    disbursed_amount: number;
    expected_commission: number;
    received_commission: number | null;
    paid_commission: number;
    bank_reference: string | null;
    loan_applications:
      | {
          id: string;
          bank_name: string;
          leads: { customer_name: string } | Array<{ customer_name: string }> | null;
        }
      | Array<{
          id: string;
          bank_name: string;
          leads: { customer_name: string } | Array<{ customer_name: string }> | null;
        }>
      | null;
  }>;

  const seenRefs = new Set<string>(
    (prevReconRes.data || [])
      .map((r: { transaction_ref?: string | null; application_ref?: string | null }) =>
        `${(r.application_ref || '').toLowerCase()}|${(r.transaction_ref || '').toLowerCase()}`
      )
      .filter((k) => k !== '|')
  );

  const batchId = `REC_${Date.now()}`;
  const toInsert: Array<Record<string, unknown>> = [];
  const counts = { matched: 0, mismatched: 0, unmatched: 0, duplicate: 0 };

  for (const r of dataRows) {
    const appRef = colRef >= 0 ? r[colRef] || '' : '';
    const custName = colCust >= 0 ? r[colCust] || '' : '';
    const rowPartner = (colBank >= 0 && r[colBank]) || partnerName;
    const txnRef = colTxn >= 0 ? r[colTxn] || '' : '';
    const loanAmt = numVal(colLoanAmt >= 0 ? r[colLoanAmt] : '');
    const claimedAmt = numVal(colClaimed >= 0 ? r[colClaimed] : '');
    const approvedAmt = numVal(colApproved >= 0 ? r[colApproved] : '');
    const receivedAmt = numVal(colReceived >= 0 ? r[colReceived] : '');
    const tdsAmt = numVal(colTds >= 0 ? r[colTds] : '');

    const dupKey = `${appRef.toLowerCase()}|${txnRef.toLowerCase()}`;
    const isDuplicate = Boolean((appRef || txnRef) && seenRefs.has(dupKey));
    if (appRef || txnRef) seenRefs.add(dupKey);

    // Match against existing commission_records (prefer app id / reference, then customer name)
    const matched = commRecords.find((c) => {
      if (appRef && (c.loan_application_id.toLowerCase() === appRef.toLowerCase() || (c.bank_reference || '').toLowerCase() === appRef.toLowerCase())) {
        return true;
      }
      const appObj = Array.isArray(c.loan_applications) ? c.loan_applications[0] : c.loan_applications;
      const lead = Array.isArray(appObj?.leads) ? appObj?.leads[0] : appObj?.leads;
      if (custName && lead?.customer_name && lead.customer_name.trim().toLowerCase() === custName.trim().toLowerCase()) {
        return true;
      }
      return false;
    });

    const expectedAmt = Number(matched?.expected_commission || 0);
    const referenceBase = approvedAmt > 0 ? approvedAmt : expectedAmt;
    const difference = Math.round((expectedAmt - receivedAmt - tdsAmt) * 100) / 100;

    let matchStatus: 'matched' | 'mismatched' | 'unmatched' | 'duplicate' = 'unmatched';
    if (isDuplicate) {
      matchStatus = 'duplicate';
    } else if (!matched) {
      matchStatus = 'unmatched';
    } else if (Math.abs(referenceBase - (receivedAmt + tdsAmt)) <= 5) {
      matchStatus = 'matched';
    } else {
      matchStatus = 'mismatched';
    }
    counts[matchStatus] += 1;

    toInsert.push({
      batch_id: batchId,
      partner_name: rowPartner,
      source_file_name: fileName,
      application_ref: appRef || null,
      customer_name: custName || null,
      loan_amount: loanAmt,
      claimed_amount: claimedAmt,
      approved_amount: approvedAmt,
      received_amount: receivedAmt,
      tds_amount: tdsAmt,
      expected_amount: expectedAmt,
      difference_amount: difference,
      transaction_ref: txnRef || null,
      commission_record_id: matched?.id || null,
      match_status: matchStatus,
      review_status: 'pending_review',
      notes: null,
      uploaded_by: session.login_id,
    });
  }

  const { error } = await sb.from('commission_reconciliations').insert(toInsert);
  if (error) return NextResponse.json({ error: error.message }, { status: 400 });

  await sb.from('audit_logs').insert({
    actor_user_id: session.uid,
    actor_login_id: session.login_id,
    action: 'Commission Statement Uploaded for Reconciliation',
    entity: 'commission_reconciliations',
    entity_id: batchId,
    details: { partner_name: partnerName, file_name: fileName, total_rows: toInsert.length, ...counts },
  });

  // Never auto-mark unverified payments as received — all rows require manual Admin confirmation
  return NextResponse.json({ ok: true, batch_id: batchId, total_rows: toInsert.length, counts });
}

export async function PATCH(req: Request) {
  const auth = requireAdmin(req);
  if ('response' in auth) return auth.response;
  const { session } = auth;

  const body = (await req.json().catch(() => null)) as {
    id?: string;
    review_status?: 'pending_review' | 'confirmed' | 'disputed' | 'ignored';
    notes?: string;
    apply_to_commission?: boolean;
  } | null;

  if (!body?.id || !UUID_RE.test(body.id)) {
    return NextResponse.json({ error: 'Valid reconciliation row ID required.' }, { status: 400 });
  }
  const reviewStatus = body.review_status && ['pending_review', 'confirmed', 'disputed', 'ignored'].includes(body.review_status)
    ? body.review_status
    : 'pending_review';

  const sb = createUserSupabase(session.sb_at);
  if (!sb) return NextResponse.json({ error: 'Database not configured.' }, { status: 503 });

  const { data: recon, error: updErr } = await sb
    .from('commission_reconciliations')
    .update({
      review_status: reviewStatus,
      notes: body.notes ? String(body.notes).trim().slice(0, 1000) : null,
      reviewed_by: session.login_id,
      reviewed_at: new Date().toISOString(),
    })
    .eq('id', body.id)
    .select('*')
    .single();

  if (updErr || !recon) return NextResponse.json({ error: updErr?.message || 'Not found.' }, { status: 400 });

  // Only update the linked commission_records row when Admin EXPLICITLY confirms and clicks Apply
  if (body.apply_to_commission === true && reviewStatus === 'confirmed' && recon.commission_record_id) {
    const rec = Number(recon.received_amount || 0);
    const tds = Number(recon.tds_amount || 0);
    const expected = Number(recon.expected_amount || 0);
    const nextStatus = rec + tds >= expected && expected > 0 ? 'Received' : 'Partially Received';

    await sb
      .from('commission_records')
      .update({
        received_commission: rec,
        paid_commission: rec,
        tds_deducted: tds,
        bank_reference: recon.transaction_ref || null,
        bank_received_date: new Date().toISOString().slice(0, 10),
        reconciliation_notes: recon.notes || `Confirmed via batch ${recon.batch_id}`,
        status: nextStatus,
        status_updated_at: new Date().toISOString(),
        updated_at: new Date().toISOString(),
      })
      .eq('id', recon.commission_record_id);
  }

  await sb.from('audit_logs').insert({
    actor_user_id: session.uid,
    actor_login_id: session.login_id,
    action: 'Commission Reconciliation Reviewed',
    entity: 'commission_reconciliations',
    entity_id: body.id,
    details: { review_status: reviewStatus, apply_to_commission: Boolean(body.apply_to_commission) },
  });

  return NextResponse.json({ ok: true, row: recon });
}
