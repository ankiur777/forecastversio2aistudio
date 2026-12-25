import ExcelJS from 'exceljs';
import { jsPDF } from 'jspdf';
import autoTable from 'jspdf-autotable';
import { NextResponse } from 'next/server';
import { loadAnalyticsPayload, parseAnalyticsFilters } from '@/lib/analytics-data';
import type { AnalyticsResponse, ReportPermissions } from '@/lib/analytics-types';
import {
  checkRateLimit,
  getClientIp,
  getUserAgent,
  logSecurityEvent,
  rateLimitResponse,
} from '@/lib/security';
import { createUserSupabase, requireAuth } from '@/lib/server-auth';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

type ReportKey =
  | 'monthly'
  | 'banks'
  | 'employees'
  | 'commissions'
  | 'rejections'
  | 'branches'
  | 'sub_dsas'
  | 'lead_sources'
  | 'products'
  | 'pending'
  | 'cac'
  | 'funnel';

const REPORT_PERM_MAP: Record<ReportKey, keyof ReportPermissions> = {
  monthly: 'can_view_monthly',
  banks: 'can_view_banks',
  employees: 'can_view_employees',
  commissions: 'can_view_commissions',
  rejections: 'can_view_rejections',
  branches: 'can_view_branches',
  sub_dsas: 'can_view_sub_dsas',
  lead_sources: 'can_view_lead_sources',
  products: 'can_view_products',
  pending: 'can_view_pending',
  cac: 'can_view_cac',
  funnel: 'can_view_funnel',
};

function sanitizeCsvCell(val: unknown): string {
  let s = String(val ?? '');
  // Neutralize spreadsheet formula injection
  if (/^[=+\-@\t\r]/.test(s)) {
    s = `'${s}`;
  }
  return `"${s.replace(/"/g, '""')}"`;
}

function buildTable(report: ReportKey, data: AnalyticsResponse): {
  title: string;
  headers: string[];
  rows: (string | number)[][];
} {
  switch (report) {
    case 'monthly':
      return {
        title: 'Monthly Disbursement Report',
        headers: ['Month', 'Disbursements', 'Disbursement Amount (INR)', 'Avg Loan Amount (INR)', 'Revenue (INR)', 'Commission (INR)'],
        rows: (data.monthly || []).map((m) => [m.label, m.disbursement_count, m.disbursement_amount, m.avg_loan_amount, m.revenue, m.commission]),
      };
    case 'banks':
      return {
        title: 'Bank-Wise Conversion Report',
        headers: ['Bank Name', 'Applications', 'Under Process', 'Sanctions', 'Rejections', 'Disbursements', 'Sanction Amount', 'Disbursement Amount', 'Approval %', 'Rejection %', 'Avg Days'],
        rows: (data.banks || []).map((b) => [b.bank_name, b.applications, b.under_process, b.sanctions, b.rejections, b.disbursements, b.sanction_amount, b.disbursement_amount, b.approval_rate, b.rejection_rate, b.avg_processing_days ?? 'N/A']),
      };
    case 'employees':
      return {
        title: 'Employee-Wise Revenue Report',
        headers: ['Employee ID', 'Employee Name', 'Branch', 'Leads', 'Calls', 'Qualified', 'Applications', 'Sanctions', 'Disbursements', 'Disbursement Amount', 'Commission', 'Revenue', 'Conv %', 'Target %'],
        rows: (data.employees || []).map((e) => [e.employee_id || '', e.name, e.branch_name || '', e.leads_assigned, e.calls_made, e.qualified_leads, e.applications, e.sanctions, e.disbursements, e.disbursement_amount, e.commission_generated, e.revenue_generated, e.conversion_rate, e.target_achievement_pct]),
      };
    case 'commissions':
      return {
        title: 'Commission Reconciliation Report',
        headers: ['Employee', 'Customer', 'Bank', 'Category', 'Disbursed Amt', 'Rate %', 'Expected', 'Approved', 'Received', 'Paid', 'Pending', 'Disputed', 'Variance', 'Status', 'Payment Date'],
        rows: (data.commissions?.records || []).map((c) => [c.employee_name, c.customer_name, c.bank_name, c.loan_category, c.disbursed_amount, c.commission_pct, c.expected_commission, c.approved_commission, c.received_commission, c.paid_commission, c.pending_commission, c.disputed_amount, c.variance, c.status, c.payment_date || '']),
      };
    case 'rejections':
      return {
        title: 'Rejection Analysis Report',
        headers: ['Date', 'Customer', 'Bank', 'Loan Category', 'Employee', 'Recorded Reason'],
        rows: (data.rejections?.records || []).map((r) => [r.rejected_date, r.customer_name, r.bank_name, r.loan_category, r.employee_name, r.reason]),
      };
    case 'branches':
      return {
        title: 'Branch Performance Report',
        headers: ['Branch', 'Code', 'City', 'Employees', 'Leads', 'Applications', 'Sanctions', 'Disbursements', 'Disbursement Amount', 'Revenue', 'Commission', 'Conv %'],
        rows: (data.branches || []).map((b) => [b.name, b.code || '', b.city, b.employee_count, b.total_leads, b.applications, b.sanctions, b.disbursements, b.disbursement_amount, b.revenue, b.commission, b.conversion_rate]),
      };
    case 'sub_dsas':
      return {
        title: 'Sub-DSA Profitability Report',
        headers: ['Sub-DSA', 'Code', 'City', 'Manager', 'Apps', 'Sanctions', 'Disbursed', 'Disbursement Amt', 'Bank Comm Received', 'Sub-DSA Payable', 'Other Expenses', 'Net Profit', 'Margin %'],
        rows: (data.sub_dsas?.by_dsa || []).map((d) => [d.name, d.code || '', d.city || '', d.manager_name, d.applications, d.sanctions, d.disbursements, d.disbursement_amount, d.bank_commission_received, d.sub_dsa_commission_payable, d.other_expenses, d.net_profit, d.profit_margin_pct]),
      };
    case 'lead_sources':
      return {
        title: 'Lead Source Performance Report',
        headers: ['Source', 'Leads', 'Qualified', 'Apps', 'Sanctions', 'Disbursed', 'Disbursement Amt', 'Conv %', 'Expense', 'Acquired Customers', 'CAC'],
        rows: (data.lead_sources || []).map((s) => [s.source, s.leads, s.qualified, s.applications, s.sanctions, s.disbursements, s.disbursement_amount, s.conversion_rate, s.expense, s.acquired_customers, s.cac ?? 'N/A']),
      };
    case 'products':
      return {
        title: 'Loan Product Performance Report',
        headers: ['Category', 'Leads', 'Apps', 'Sanctions', 'Disbursed', 'Disbursement Amt', 'Revenue', 'Avg Loan Amt', 'Conv %'],
        rows: (data.products || []).map((p) => [p.category, p.leads, p.applications, p.sanctions, p.disbursements, p.disbursement_amount, p.revenue, p.avg_loan_amount, p.conversion_rate]),
      };
    case 'pending':
      return {
        title: 'Pending Applications Report',
        headers: ['Customer', 'Category', 'Bank', 'Amount', 'App Date', 'Salesperson', 'Status', 'Pending Days', 'Last Updated', 'Next Action'],
        rows: (data.pending || []).map((p) => [p.customer_name, p.loan_category, p.bank_name, p.application_amount, p.application_date, p.assigned_salesperson, p.current_status, p.pending_days, p.last_updated_date, p.next_action]),
      };
    case 'cac':
      return {
        title: 'Customer Acquisition Cost (CAC) Report',
        headers: ['Lead Source', 'Expense (INR)', 'Leads', 'Qualified', 'Acquired Customers', 'Cost Per Lead', 'CAC'],
        rows: (data.cac?.by_source || []).map((c) => [c.lead_source, c.expense, c.leads, c.qualified, c.acquired_customers, c.cpl ?? 'N/A', c.cac ?? 'N/A']),
      };
    case 'funnel':
      return {
        title: 'Lead-to-Disbursement Conversion Funnel',
        headers: ['Stage', 'Count', 'Stage Conv %', 'Overall %', 'Drop-Off Count', 'Drop-Off %'],
        rows: (data.funnel?.stages || []).map((s) => [s.stage, s.count, s.stage_conversion_pct, s.overall_pct, s.drop_off_count, s.drop_off_pct]),
      };
  }
}

export async function GET(req: Request) {
  const auth = requireAuth(req);
  if ('response' in auth) return auth.response;

  const limit = checkRateLimit('export:analytics', auth.session.uid, 20, 10 * 60 * 1000);
  if (!limit.allowed) return rateLimitResponse(limit, 'Export limit reached. Please wait a few minutes.');

  const url = new URL(req.url);
  const report = (url.searchParams.get('report') || 'monthly') as ReportKey;
  const format = (url.searchParams.get('format') || 'csv').toLowerCase();

  if (!(report in REPORT_PERM_MAP)) {
    return NextResponse.json({ error: 'Invalid report type.' }, { status: 400 });
  }
  if (!['csv', 'xlsx', 'pdf'].includes(format)) {
    return NextResponse.json({ error: 'Invalid export format.' }, { status: 400 });
  }

  const filters = parseAnalyticsFilters(url);
  const result = await loadAnalyticsPayload(auth.session, filters);
  if (result.error || !result.data) {
    return NextResponse.json({ error: result.error || 'Could not load report data.' }, { status: result.status || 400 });
  }

  const payload = result.data;
  if (!payload.is_admin && !payload.permissions.can_export) {
    return NextResponse.json({ error: 'Export permission is required.' }, { status: 403 });
  }
  if (!payload.is_admin && !payload.permissions[REPORT_PERM_MAP[report]]) {
    return NextResponse.json({ error: 'You are not authorized to export this report.' }, { status: 403 });
  }

  const { title, headers, rows } = buildTable(report, payload);
  const dateStamp = new Date().toISOString().slice(0, 10);
  const baseName = `vidhata-${report}-${dateStamp}`;

  await logSecurityEvent({
    db: createUserSupabase(auth.session.sb_at),
    actorUserId: auth.session.uid,
    actorEmail: auth.session.email,
    actorRole: auth.session.role,
    action: 'report.export',
    resourceType: 'analytics_report',
    resourceId: report,
    result: 'success',
    ipAddress: getClientIp(req),
    userAgent: getUserAgent(req),
    metadata: { format, row_count: rows.length },
  });

  if (format === 'csv') {
    const csvLines = [
      headers.map(sanitizeCsvCell).join(','),
      ...rows.map((r) => r.map(sanitizeCsvCell).join(',')),
    ];
    const body = '\uFEFF' + csvLines.join('\n');
    return new NextResponse(body, {
      status: 200,
      headers: {
        'Content-Type': 'text/csv; charset=utf-8',
        'Content-Disposition': `attachment; filename="${baseName}.csv"`,
        'Cache-Control': 'no-store',
      },
    });
  }

  if (format === 'xlsx') {
    const wb = new ExcelJS.Workbook();
    wb.creator = 'Vidhata Finance';
    wb.created = new Date();
    const ws = wb.addWorksheet(title.slice(0, 31));
    ws.addRow([`VIDHATA FINANCE — ${title}`]);
    ws.getRow(1).font = { bold: true, size: 13 };
    ws.addRow([`Date Range: ${payload.range.from} to ${payload.range.to} | Generated: ${dateStamp}`]);
    ws.getRow(2).font = { italic: true, size: 10, color: { argb: 'FF475569' } };
    ws.addRow([]);
    const hdrRow = ws.addRow(headers);
    hdrRow.font = { bold: true, color: { argb: 'FFFFFFFF' } };
    hdrRow.eachCell((cell) => {
      cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FF0F172A' } };
    });
    for (const r of rows) {
      ws.addRow(r);
    }
    headers.forEach((h, i) => {
      ws.getColumn(i + 1).width = Math.max(14, Math.min(32, h.length + 5));
    });
    const buffer = await wb.xlsx.writeBuffer();
    return new NextResponse(Buffer.from(buffer), {
      status: 200,
      headers: {
        'Content-Type': 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
        'Content-Disposition': `attachment; filename="${baseName}.xlsx"`,
        'Cache-Control': 'no-store',
      },
    });
  }

  // PDF export via jsPDF + autotable
  const doc = new jsPDF({ orientation: headers.length > 7 ? 'landscape' : 'portrait', unit: 'pt', format: 'a4' });
  doc.setFontSize(15);
  doc.text(`VIDHATA FINANCE — ${title}`, 36, 38);
  doc.setFontSize(9);
  doc.setTextColor(80, 90, 105);
  doc.text(`Period: ${payload.range.from} to ${payload.range.to}   |   Generated: ${dateStamp}   |   Rows: ${rows.length}`, 36, 54);
  autoTable(doc, {
    startY: 68,
    head: [headers],
    body: rows.map((r) => r.map((v) => String(v ?? ''))),
    styles: { fontSize: 7.5, cellPadding: 4 },
    headStyles: { fillColor: [15, 23, 42], textColor: 255, fontStyle: 'bold' },
    alternateRowStyles: { fillColor: [248, 250, 252] },
    margin: { left: 28, right: 28 },
  });
  const pdfArrayBuffer = doc.output('arraybuffer');
  return new NextResponse(Buffer.from(pdfArrayBuffer), {
    status: 200,
    headers: {
      'Content-Type': 'application/pdf',
      'Content-Disposition': `attachment; filename="${baseName}.pdf"`,
      'Cache-Control': 'no-store',
    },
  });
}
