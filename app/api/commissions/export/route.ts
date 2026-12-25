import ExcelJS from 'exceljs';
import { NextResponse } from 'next/server';
import { safeCsvCell } from '@/lib/commission-math';
import {
  checkRateLimit,
  getClientIp,
  getUserAgent,
  logSecurityEvent,
  rateLimitResponse,
} from '@/lib/security';
import { createUserSupabase, isAdmin, requireAuth } from '@/lib/server-auth';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

type ReportKey = 'bank' | 'urban_money' | 'employee' | 'sub_dsa' | 'monthly' | 'outstanding' | 'reconciliation';

export async function GET(req: Request) {
  const auth = requireAuth(req);
  if ('response' in auth) return auth.response;
  const { session } = auth;
  const adminCaller = isAdmin(session);

  const limit = checkRateLimit('export:commissions', session.uid, 20, 10 * 60 * 1000);
  if (!limit.allowed) return rateLimitResponse(limit, 'Export limit reached. Please wait a few minutes.');

  const url = new URL(req.url);
  const report = (url.searchParams.get('report') || 'bank') as ReportKey;
  const format = url.searchParams.get('format') === 'xlsx' ? 'xlsx' : 'csv';

  if (!adminCaller && report !== 'employee') {
    return NextResponse.json({ error: 'Main Admin access required for company commission reports.' }, { status: 403 });
  }

  const sb = createUserSupabase(session.sb_at);
  if (!sb) return NextResponse.json({ error: 'Database not configured.' }, { status: 503 });

  let headers: string[] = [];
  let rows: Array<Array<string | number>> = [];

  if (report === 'sub_dsa') {
    const { data } = await sb
      .from('sub_dsa_transactions')
      .select('*, sub_dsas(name, code)')
      .order('created_at', { ascending: false })
      .limit(5000);
    headers = ['Sub-DSA', 'Code', 'Customer / Note', 'Disbursed Amount', 'Share %', 'Commission Payable', 'Paid', 'Status', 'Date'];
    rows = (data || []).map((t: Record<string, unknown>) => {
      const s = (t.sub_dsas as { name?: string; code?: string } | null) || {};
      return [
        s.name || '',
        s.code || '',
        String(t.notes || t.description || ''),
        Number(t.disbursed_amount || t.amount || 0),
        Number(t.commission_pct || 0),
        Number(t.commission_amount || 0),
        Number(t.paid_amount || 0),
        String(t.status || ''),
        String(t.created_at || '').slice(0, 10),
      ];
    });
  } else if (report === 'reconciliation') {
    const { data } = await sb
      .from('commission_reconciliations')
      .select('*')
      .order('created_at', { ascending: false })
      .limit(5000);
    headers = [
      'Batch ID',
      'Partner',
      'Application Ref',
      'Customer',
      'Expected',
      'Claimed',
      'Approved',
      'Received',
      'TDS',
      'Difference',
      'Match Status',
      'Review Status',
      'Transaction Ref',
    ];
    rows = (data || []).map((r: Record<string, unknown>) => [
      String(r.batch_id || ''),
      String(r.partner_name || ''),
      String(r.application_ref || ''),
      String(r.customer_name || ''),
      Number(r.expected_amount || 0),
      Number(r.claimed_amount || 0),
      Number(r.approved_amount || 0),
      Number(r.received_amount || 0),
      Number(r.tds_amount || 0),
      Number(r.difference_amount || 0),
      String(r.match_status || ''),
      String(r.review_status || ''),
      String(r.transaction_ref || ''),
    ]);
  } else {
    let q = sb
      .from('commission_records')
      .select('*, loan_applications(bank_name, product_name, disbursement_date, leads(customer_name, loan_category)), team_members(name, employee_id)')
      .order('created_at', { ascending: false })
      .limit(5000);
    if (!adminCaller) {
      q = q.eq('salesperson_id', session.team_member_id || '00000000-0000-0000-0000-000000000000');
    }
    const { data } = await q;
    const all = (data || []) as Array<Record<string, unknown>>;

    const getPartner = (r: Record<string, unknown>) => {
      const app = r.loan_applications as { bank_name?: string } | null;
      return String(r.partner_name || app?.bank_name || 'Unknown');
    };
    const getCustomer = (r: Record<string, unknown>) => {
      const app = r.loan_applications as { leads?: { customer_name?: string } | Array<{ customer_name?: string }> } | null;
      const lead = Array.isArray(app?.leads) ? app?.leads[0] : app?.leads;
      return String(lead?.customer_name || '');
    };
    const getEmployee = (r: Record<string, unknown>) => {
      const tm = r.team_members as { name?: string } | null;
      return String(tm?.name || 'Unassigned');
    };

    if (report === 'urban_money') {
      headers = ['Customer', 'Partner', 'Loan Category', 'Disbursed Amount', 'Rate %', 'Expected', 'Approved', 'Received', 'TDS', 'Outstanding', 'Status', 'UTR / Ref'];
      rows = all
        .filter((r) => getPartner(r).toLowerCase().includes('urban'))
        .map((r) => {
          const exp = Number(r.expected_commission || 0);
          const rec = Number(r.received_commission ?? r.paid_commission ?? 0);
          const tds = Number(r.tds_deducted || 0);
          return [
            getCustomer(r),
            getPartner(r),
            String(r.loan_category || ''),
            Number(r.disbursed_amount || 0),
            Number(r.commission_pct || 0),
            exp,
            Number(r.approved_commission || 0),
            rec,
            tds,
            Math.max(0, Math.round((exp - rec - tds) * 100) / 100),
            String(r.status || ''),
            String(r.bank_reference || ''),
          ];
        });
    } else if (report === 'employee') {
      headers = ['Employee', 'Customer', 'Partner', 'Disbursed Amount', 'Expected Commission', 'Incentive', 'Employee Payable', 'Employee Paid', 'Status'];
      rows = all.map((r) => [
        getEmployee(r),
        getCustomer(r),
        getPartner(r),
        Number(r.disbursed_amount || 0),
        Number(r.expected_commission || 0),
        Number(r.incentive_amount || 0),
        Number(r.employee_commission_payable || 0),
        Number(r.employee_commission_paid || 0),
        String(r.status || ''),
      ]);
    } else if (report === 'monthly') {
      headers = ['Month', 'Cases', 'Disbursed Volume', 'Expected Commission', 'Received Commission', 'TDS Deducted', 'Outstanding'];
      const map = new Map<string, { cases: number; vol: number; exp: number; rec: number; tds: number }>();
      for (const r of all) {
        const app = r.loan_applications as { disbursement_date?: string } | null;
        const m = String(r.disbursement_date || app?.disbursement_date || r.created_at || '').slice(0, 7) || 'Unknown';
        const cur = map.get(m) || { cases: 0, vol: 0, exp: 0, rec: 0, tds: 0 };
        cur.cases += 1;
        cur.vol += Number(r.disbursed_amount || 0);
        cur.exp += Number(r.expected_commission || 0);
        cur.rec += Number(r.received_commission ?? r.paid_commission ?? 0);
        cur.tds += Number(r.tds_deducted || 0);
        map.set(m, cur);
      }
      rows = Array.from(map.entries())
        .sort(([a], [b]) => a.localeCompare(b))
        .map(([month, v]) => [month, v.cases, v.vol, v.exp, v.rec, v.tds, Math.max(0, v.exp - v.rec - v.tds)]);
    } else if (report === 'outstanding') {
      headers = ['Customer', 'Partner', 'Employee', 'Disbursed Amount', 'Expected', 'Received', 'TDS', 'Outstanding', 'Status'];
      rows = all
        .filter((r) => {
          const exp = Number(r.expected_commission || 0);
          const rec = Number(r.received_commission ?? r.paid_commission ?? 0);
          const tds = Number(r.tds_deducted || 0);
          return exp - rec - tds > 1 && r.status !== 'Not Eligible' && r.status !== 'Cancelled';
        })
        .map((r) => {
          const exp = Number(r.expected_commission || 0);
          const rec = Number(r.received_commission ?? r.paid_commission ?? 0);
          const tds = Number(r.tds_deducted || 0);
          return [getCustomer(r), getPartner(r), getEmployee(r), Number(r.disbursed_amount || 0), exp, rec, tds, Math.round((exp - rec - tds) * 100) / 100, String(r.status || '')];
        });
    } else {
      // Bank / lender-wise
      headers = ['Partner / Bank', 'Cases', 'Disbursed Volume', 'Expected', 'Approved', 'Received', 'TDS', 'Outstanding'];
      const map = new Map<string, { cases: number; vol: number; exp: number; app: number; rec: number; tds: number }>();
      for (const r of all) {
        const p = getPartner(r);
        const cur = map.get(p) || { cases: 0, vol: 0, exp: 0, app: 0, rec: 0, tds: 0 };
        cur.cases += 1;
        cur.vol += Number(r.disbursed_amount || 0);
        cur.exp += Number(r.expected_commission || 0);
        cur.app += Number(r.approved_commission || 0);
        cur.rec += Number(r.received_commission ?? r.paid_commission ?? 0);
        cur.tds += Number(r.tds_deducted || 0);
        map.set(p, cur);
      }
      rows = Array.from(map.entries()).map(([partner, v]) => [partner, v.cases, v.vol, v.exp, v.app, v.rec, v.tds, Math.max(0, v.exp - v.rec - v.tds)]);
    }
  }

  await logSecurityEvent({
    db: sb,
    actorUserId: session.uid,
    actorEmail: session.email,
    actorRole: session.role,
    action: 'commission.export',
    resourceType: 'commission_report',
    resourceId: report,
    result: 'success',
    ipAddress: getClientIp(req),
    userAgent: getUserAgent(req),
    metadata: { format, row_count: rows.length },
  });

  const stamp = new Date().toISOString().slice(0, 10);
  if (format === 'xlsx') {
    const wb = new ExcelJS.Workbook();
    const ws = wb.addWorksheet(report.slice(0, 31));
    ws.addRow(headers);
    ws.getRow(1).font = { bold: true };
    for (const r of rows) ws.addRow(r);
    const buffer = await wb.xlsx.writeBuffer();
    return new NextResponse(buffer, {
      status: 200,
      headers: {
        'Content-Type': 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
        'Content-Disposition': `attachment; filename="vidhata_commission_${report}_${stamp}.xlsx"`,
        'Cache-Control': 'no-store',
      },
    });
  }

  const csvLines = [headers.map(safeCsvCell).join(','), ...rows.map((r) => r.map(safeCsvCell).join(','))];
  return new NextResponse(csvLines.join('\n'), {
    status: 200,
    headers: {
      'Content-Type': 'text/csv; charset=utf-8',
      'Content-Disposition': `attachment; filename="vidhata_commission_${report}_${stamp}.csv"`,
      'Cache-Control': 'no-store',
    },
  });
}
