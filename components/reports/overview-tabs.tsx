'use client';

import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  Legend,
  Line,
  LineChart,
  Pie,
  PieChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { Award, TrendingDown, TrendingUp } from 'lucide-react';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { Progress } from '@/components/ui/progress';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import type { AnalyticsResponse } from '@/lib/analytics-types';
import { CHART_COLORS, inr, inrCompact, pctStr, type DrilldownFilter } from './format';

type Props = {
  data: AnalyticsResponse;
  onDrilldown: (filter: DrilldownFilter) => void;
};

export function OverviewTab({ data, onDrilldown }: Props) {
  const ov = data.overview;
  if (!ov) return <EmptyPermission label="Overview" />;

  const kpis = [
    { label: 'Total Leads', value: ov.total_leads.toLocaleString('en-IN'), sub: `${ov.total_qualified_leads} qualified` },
    { label: 'Qualified Leads', value: ov.total_qualified_leads.toLocaleString('en-IN'), sub: `${ov.total_leads > 0 ? ((ov.total_qualified_leads / ov.total_leads) * 100).toFixed(1) : 0}% of leads` },
    { label: 'Applications', value: ov.total_applications.toLocaleString('en-IN'), sub: `${ov.pending_applications} pending` },
    { label: 'Sanctions', value: ov.total_sanctions.toLocaleString('en-IN'), sub: `${ov.total_applications > 0 ? ((ov.total_sanctions / ov.total_applications) * 100).toFixed(1) : 0}% approval` },
    { label: 'Disbursements', value: ov.total_disbursements.toLocaleString('en-IN'), sub: inrCompact(ov.total_disbursement_amount) },
    { label: 'Disbursement Amount', value: inr(ov.total_disbursement_amount), sub: 'Actual disbursed' },
    { label: 'Total Commission', value: data.is_admin || data.permissions.can_view_commissions ? inr(ov.total_commission) : 'Restricted', sub: 'Expected / received' },
    { label: 'Business Revenue', value: data.is_admin ? inr(ov.total_business_revenue) : 'Restricted', sub: 'Bank payouts' },
    { label: 'Pending Apps', value: ov.pending_applications.toLocaleString('en-IN'), sub: 'In pipeline' },
    { label: 'Rejected Apps', value: ov.rejected_applications.toLocaleString('en-IN'), sub: 'Actual rejections' },
  ];

  const topProducts = (data.products || []).filter((p) => p.disbursement_amount > 0 || p.leads > 0);
  const topBanks = (data.banks || []).slice(0, 6);

  return (
    <div className="space-y-5">
      <div className="grid grid-cols-2 gap-3 md:grid-cols-5">
        {kpis.map((k) => (
          <Card key={k.label} className="border-border">
            <CardContent className="p-4">
              <div className="text-[11px] font-medium uppercase tracking-wide text-muted-foreground">{k.label}</div>
              <div className="mt-1 text-xl font-bold tracking-tight text-foreground">{k.value}</div>
              <div className="mt-0.5 text-xs text-muted-foreground">{k.sub}</div>
            </CardContent>
          </Card>
        ))}
      </div>

      <div className="grid gap-5 lg:grid-cols-2">
        <Card>
          <CardHeader className="pb-2">
            <CardTitle className="text-base">Loan Product Distribution</CardTitle>
            <CardDescription>Click a bar to inspect matching applications</CardDescription>
          </CardHeader>
          <CardContent className="h-72">
            {topProducts.length === 0 ? (
              <NoDataNote />
            ) : (
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={topProducts}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#E6ECE8" />
                  <XAxis dataKey="category" tick={{ fontSize: 11 }} />
                  <YAxis tickFormatter={(v) => inrCompact(v)} tick={{ fontSize: 11 }} />
                  <Tooltip formatter={(val: number) => inr(val)} />
                  <Bar
                    dataKey="disbursement_amount"
                    name="Disbursed"
                    fill="#0B3D2E"
                    radius={[4, 4, 0, 0]}
                    onClick={(entry) => entry?.category && onDrilldown({ title: `Category: ${entry.category}`, key: 'loan_category', value: entry.category })}
                    className="cursor-pointer"
                  />
                </BarChart>
              </ResponsiveContainer>
            )}
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="pb-2">
            <CardTitle className="text-base">Top Banks by Disbursement</CardTitle>
            <CardDescription>Click a slice to inspect matching bank records</CardDescription>
          </CardHeader>
          <CardContent className="h-72">
            {topBanks.length === 0 ? (
              <NoDataNote />
            ) : (
              <ResponsiveContainer width="100%" height="100%">
                <PieChart>
                  <Pie
                    data={topBanks.map((b) => ({ name: b.bank_name, value: b.disbursement_amount || b.applications }))}
                    dataKey="value"
                    nameKey="name"
                    cx="50%"
                    cy="50%"
                    outerRadius={90}
                    label={(e) => e.name}
                    onClick={(entry) => entry?.name && onDrilldown({ title: `Bank: ${entry.name}`, key: 'bank_name', value: entry.name })}
                    className="cursor-pointer"
                  >
                    {topBanks.map((_, idx) => (
                      <Cell key={idx} fill={CHART_COLORS[idx % CHART_COLORS.length]} />
                    ))}
                  </Pie>
                  <Tooltip formatter={(val: number) => inr(val)} />
                  <Legend wrapperStyle={{ fontSize: 11 }} />
                </PieChart>
              </ResponsiveContainer>
            )}
          </CardContent>
        </Card>
      </div>
    </div>
  );
}

export function LeadSourcesTab({ data, onDrilldown }: Props) {
  const rows = data.lead_sources;
  if (!rows) return <EmptyPermission label="Lead Source Performance" />;
  const chartData = rows.filter((r) => r.leads > 0 || r.expense > 0);

  return (
    <div className="space-y-5">
      <div className="grid gap-5 lg:grid-cols-2">
        <Card>
          <CardHeader className="pb-2">
            <CardTitle className="text-base">Leads vs Disbursements by Source</CardTitle>
            <CardDescription>Click any bar to view underlying applications</CardDescription>
          </CardHeader>
          <CardContent className="h-80">
            {chartData.length === 0 ? <NoDataNote /> : (
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={chartData}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#E6ECE8" />
                  <XAxis dataKey="source" tick={{ fontSize: 10 }} angle={-20} textAnchor="end" height={55} />
                  <YAxis tick={{ fontSize: 11 }} />
                  <Tooltip />
                  <Legend wrapperStyle={{ fontSize: 11 }} />
                  <Bar
                    dataKey="leads"
                    name="Leads"
                    fill="#0B3D2E"
                    radius={[3, 3, 0, 0]}
                    onClick={(e) => e?.source && onDrilldown({ title: `Source: ${e.source}`, key: 'lead_source', value: e.source })}
                    className="cursor-pointer"
                  />
                  <Bar
                    dataKey="disbursements"
                    name="Disbursed"
                    fill="#2DBF91"
                    radius={[3, 3, 0, 0]}
                    onClick={(e) => e?.source && onDrilldown({ title: `Source: ${e.source}`, key: 'lead_source', value: e.source })}
                    className="cursor-pointer"
                  />
                </BarChart>
              </ResponsiveContainer>
            )}
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="pb-2">
            <CardTitle className="text-base">Disbursement Amount by Source</CardTitle>
            <CardDescription>Marketing channels generating the highest loan value</CardDescription>
          </CardHeader>
          <CardContent className="h-80">
            {chartData.length === 0 ? <NoDataNote /> : (
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={chartData} layout="vertical">
                  <CartesianGrid strokeDasharray="3 3" stroke="#E6ECE8" />
                  <XAxis type="number" tickFormatter={(v) => inrCompact(v)} tick={{ fontSize: 11 }} />
                  <YAxis type="category" dataKey="source" width={115} tick={{ fontSize: 11 }} />
                  <Tooltip formatter={(val: number) => inr(val)} />
                  <Bar
                    dataKey="disbursement_amount"
                    name="Disbursement Amount"
                    fill="#0B3D2E"
                    radius={[0, 4, 4, 0]}
                    onClick={(e) => e?.source && onDrilldown({ title: `Source: ${e.source}`, key: 'lead_source', value: e.source })}
                    className="cursor-pointer"
                  />
                </BarChart>
              </ResponsiveContainer>
            )}
          </CardContent>
        </Card>
      </div>

      <Card>
        <CardHeader><CardTitle className="text-base">Lead Source Breakdown</CardTitle></CardHeader>
        <CardContent className="overflow-x-auto">
          <Table>
            <TableHeader>
              <TableRow className="bg-muted/40">
                <TableHead>Source</TableHead>
                <TableHead className="text-right">Leads</TableHead>
                <TableHead className="text-right">Qualified</TableHead>
                <TableHead className="text-right">Apps</TableHead>
                <TableHead className="text-right">Sanctions</TableHead>
                <TableHead className="text-right">Disbursed</TableHead>
                <TableHead className="text-right">Amount</TableHead>
                <TableHead className="text-right">Conv %</TableHead>
                {(data.is_admin || data.permissions.can_view_cac) ? (
                  <>
                    <TableHead className="text-right">Ad Expense</TableHead>
                    <TableHead className="text-right">CAC</TableHead>
                  </>
                ) : null}
              </TableRow>
            </TableHeader>
            <TableBody>
              {rows.map((r) => (
                <TableRow
                  key={r.source}
                  className="cursor-pointer hover:bg-accent/50"
                  onClick={() => onDrilldown({ title: `Source: ${r.source}`, key: 'lead_source', value: r.source })}
                >
                  <TableCell className="font-medium">{r.source}</TableCell>
                  <TableCell className="text-right">{r.leads}</TableCell>
                  <TableCell className="text-right">{r.qualified}</TableCell>
                  <TableCell className="text-right">{r.applications}</TableCell>
                  <TableCell className="text-right">{r.sanctions}</TableCell>
                  <TableCell className="text-right">{r.disbursements}</TableCell>
                  <TableCell className="text-right font-medium">{inr(r.disbursement_amount)}</TableCell>
                  <TableCell className="text-right">{pctStr(r.conversion_rate)}</TableCell>
                  {(data.is_admin || data.permissions.can_view_cac) ? (
                    <>
                      <TableCell className="text-right">{inr(r.expense)}</TableCell>
                      <TableCell className="text-right">{r.cac === null ? 'N/A' : inr(r.cac)}</TableCell>
                    </>
                  ) : null}
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </CardContent>
      </Card>
    </div>
  );
}

export function ProductsTab({ data, onDrilldown }: Props) {
  const rows = data.products;
  if (!rows) return <EmptyPermission label="Loan Product Performance" />;
  const top = rows[0];

  return (
    <div className="space-y-5">
      {top && top.disbursement_amount > 0 ? (
        <Card className="border-emerald-200 bg-emerald-50">
          <CardContent className="flex flex-wrap items-center justify-between gap-3 py-4">
            <div className="flex items-center gap-3">
              <Award className="h-6 w-6 text-[#16875D] dark:text-[#2DBF91]" />
              <div>
                <div className="text-xs font-medium uppercase tracking-wide text-[#16875D] dark:text-[#2DBF91]">Top Performing Loan Category</div>
                <div className="text-lg font-bold text-emerald-950">{top.category}</div>
              </div>
            </div>
            <div className="flex gap-6 text-sm">
              <div><div className="text-xs text-[#16875D] dark:text-[#2DBF91]">Disbursed</div><div className="font-bold text-emerald-950">{inr(top.disbursement_amount)}</div></div>
              <div><div className="text-xs text-[#16875D] dark:text-[#2DBF91]">Conversion</div><div className="font-bold text-emerald-950">{pctStr(top.conversion_rate)}</div></div>
            </div>
          </CardContent>
        </Card>
      ) : null}

      <Card>
        <CardHeader className="pb-2">
          <CardTitle className="text-base">Category Performance Comparison</CardTitle>
          <CardDescription>Click a bar to drill into matching loan applications</CardDescription>
        </CardHeader>
        <CardContent className="h-72">
          <ResponsiveContainer width="100%" height="100%">
            <BarChart data={rows}>
              <CartesianGrid strokeDasharray="3 3" stroke="#E6ECE8" />
              <XAxis dataKey="category" tick={{ fontSize: 11 }} />
              <YAxis tickFormatter={(v) => inrCompact(v)} tick={{ fontSize: 11 }} />
              <Tooltip formatter={(val: number) => inr(val)} />
              <Legend wrapperStyle={{ fontSize: 11 }} />
              <Bar
                dataKey="disbursement_amount"
                name="Disbursement Amount"
                fill="#0B3D2E"
                radius={[4, 4, 0, 0]}
                onClick={(e) => e?.category && onDrilldown({ title: `Category: ${e.category}`, key: 'loan_category', value: e.category })}
                className="cursor-pointer"
              />
              {data.is_admin ? (
                <Bar dataKey="revenue" name="Revenue" fill="#2DBF91" radius={[4, 4, 0, 0]} />
              ) : null}
            </BarChart>
          </ResponsiveContainer>
        </CardContent>
      </Card>

      <Card>
        <CardHeader><CardTitle className="text-base">Loan Category Metrics</CardTitle></CardHeader>
        <CardContent className="overflow-x-auto">
          <Table>
            <TableHeader>
              <TableRow className="bg-muted/40">
                <TableHead>Category</TableHead>
                <TableHead className="text-right">Leads</TableHead>
                <TableHead className="text-right">Apps</TableHead>
                <TableHead className="text-right">Sanctions</TableHead>
                <TableHead className="text-right">Disbursed</TableHead>
                <TableHead className="text-right">Total Amount</TableHead>
                <TableHead className="text-right">Avg Loan</TableHead>
                {data.is_admin ? <TableHead className="text-right">Revenue</TableHead> : null}
                <TableHead className="text-right">Conv %</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {rows.map((r) => (
                <TableRow
                  key={r.category}
                  className="cursor-pointer hover:bg-accent/50"
                  onClick={() => onDrilldown({ title: `Category: ${r.category}`, key: 'loan_category', value: r.category })}
                >
                  <TableCell className="font-medium">{r.category}</TableCell>
                  <TableCell className="text-right">{r.leads}</TableCell>
                  <TableCell className="text-right">{r.applications}</TableCell>
                  <TableCell className="text-right">{r.sanctions}</TableCell>
                  <TableCell className="text-right">{r.disbursements}</TableCell>
                  <TableCell className="text-right font-medium">{inr(r.disbursement_amount)}</TableCell>
                  <TableCell className="text-right">{inr(r.avg_loan_amount)}</TableCell>
                  {data.is_admin ? <TableCell className="text-right">{inr(r.revenue)}</TableCell> : null}
                  <TableCell className="text-right">{pctStr(r.conversion_rate)}</TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </CardContent>
      </Card>
    </div>
  );
}

export function BanksTab({ data, onDrilldown }: Props) {
  const rows = data.banks;
  if (!rows) return <EmptyPermission label="Bank-Wise Conversion" />;

  return (
    <div className="space-y-5">
      <Card>
        <CardHeader className="pb-2">
          <CardTitle className="text-base">Bank Approval vs Rejection Rates (%)</CardTitle>
          <CardDescription>Click a bank bar to view its applications</CardDescription>
        </CardHeader>
        <CardContent className="h-72">
          {rows.length === 0 ? <NoDataNote /> : (
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={rows}>
                <CartesianGrid strokeDasharray="3 3" stroke="#E6ECE8" />
                <XAxis dataKey="bank_name" tick={{ fontSize: 11 }} />
                <YAxis unit="%" domain={[0, 100]} tick={{ fontSize: 11 }} />
                <Tooltip formatter={(val: number) => `${val}%`} />
                <Legend wrapperStyle={{ fontSize: 11 }} />
                <Bar
                  dataKey="approval_rate"
                  name="Approval %"
                  fill="#2DBF91"
                  radius={[3, 3, 0, 0]}
                  onClick={(e) => e?.bank_name && onDrilldown({ title: `Bank: ${e.bank_name}`, key: 'bank_name', value: e.bank_name })}
                  className="cursor-pointer"
                />
                <Bar
                  dataKey="rejection_rate"
                  name="Rejection %"
                  fill="#D95353"
                  radius={[3, 3, 0, 0]}
                  onClick={(e) => e?.bank_name && onDrilldown({ title: `Bank: ${e.bank_name}`, key: 'bank_name', value: e.bank_name })}
                  className="cursor-pointer"
                />
              </BarChart>
            </ResponsiveContainer>
          )}
        </CardContent>
      </Card>

      <Card>
        <CardHeader><CardTitle className="text-base">Bank &amp; NBFC Performance Table</CardTitle></CardHeader>
        <CardContent className="overflow-x-auto">
          <Table>
            <TableHeader>
              <TableRow className="bg-muted/40">
                <TableHead>Bank Name</TableHead>
                <TableHead className="text-right">Apps</TableHead>
                <TableHead className="text-right">In Process</TableHead>
                <TableHead className="text-right">Sanctions</TableHead>
                <TableHead className="text-right">Rejected</TableHead>
                <TableHead className="text-right">Disbursed</TableHead>
                <TableHead className="text-right">Sanction Amt</TableHead>
                <TableHead className="text-right">Disbursed Amt</TableHead>
                <TableHead className="text-right">Approval %</TableHead>
                <TableHead className="text-right">Reject %</TableHead>
                <TableHead className="text-right">Avg Days</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {rows.length === 0 ? (
                <TableRow><TableCell colSpan={11} className="py-8 text-center text-sm text-muted-foreground">No loan applications match the current filters.</TableCell></TableRow>
              ) : rows.map((b) => (
                <TableRow
                  key={b.bank_name}
                  className="cursor-pointer hover:bg-accent/50"
                  onClick={() => onDrilldown({ title: `Bank: ${b.bank_name}`, key: 'bank_name', value: b.bank_name })}
                >
                  <TableCell className="font-medium">{b.bank_name}</TableCell>
                  <TableCell className="text-right">{b.applications}</TableCell>
                  <TableCell className="text-right">{b.under_process}</TableCell>
                  <TableCell className="text-right">{b.sanctions}</TableCell>
                  <TableCell className="text-right">{b.rejections}</TableCell>
                  <TableCell className="text-right">{b.disbursements}</TableCell>
                  <TableCell className="text-right">{inr(b.sanction_amount)}</TableCell>
                  <TableCell className="text-right font-semibold">{inr(b.disbursement_amount)}</TableCell>
                  <TableCell className="text-right text-[#16875D] dark:text-[#2DBF91]">{pctStr(b.approval_rate)}</TableCell>
                  <TableCell className="text-right text-red-600">{pctStr(b.rejection_rate)}</TableCell>
                  <TableCell className="text-right">{b.avg_processing_days === null ? '—' : `${b.avg_processing_days}d`}</TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </CardContent>
      </Card>
    </div>
  );
}

export function EmployeesTab({ data, onDrilldown }: Props) {
  const rows = data.employees;
  if (!rows) return <EmptyPermission label="Employee-Wise Revenue" />;

  return (
    <div className="space-y-5">
      <Card>
        <CardHeader className="pb-2">
          <CardTitle className="text-base">Employee Disbursement Ranking</CardTitle>
          <CardDescription>Computed from real CRM leads, call logs, and disbursed loan applications</CardDescription>
        </CardHeader>
        <CardContent className="h-72">
          {rows.length === 0 ? <NoDataNote /> : (
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={rows.slice(0, 12)}>
                <CartesianGrid strokeDasharray="3 3" stroke="#E6ECE8" />
                <XAxis dataKey="name" tick={{ fontSize: 11 }} />
                <YAxis tickFormatter={(v) => inrCompact(v)} tick={{ fontSize: 11 }} />
                <Tooltip formatter={(val: number) => inr(val)} />
                <Bar
                  dataKey="disbursement_amount"
                  name="Disbursed Amount"
                  fill="#0B3D2E"
                  radius={[4, 4, 0, 0]}
                  onClick={(e) => e?.name && onDrilldown({ title: `Employee: ${e.name}`, key: 'employee_name', value: e.name })}
                  className="cursor-pointer"
                />
              </BarChart>
            </ResponsiveContainer>
          )}
        </CardContent>
      </Card>

      <Card>
        <CardHeader><CardTitle className="text-base">Salesperson Revenue &amp; Target Table</CardTitle></CardHeader>
        <CardContent className="overflow-x-auto">
          <Table>
            <TableHeader>
              <TableRow className="bg-muted/40">
                <TableHead>#</TableHead>
                <TableHead>Employee</TableHead>
                <TableHead>Branch</TableHead>
                <TableHead className="text-right">Leads</TableHead>
                <TableHead className="text-right">Calls</TableHead>
                <TableHead className="text-right">Qualified</TableHead>
                <TableHead className="text-right">Apps</TableHead>
                <TableHead className="text-right">Sanctions</TableHead>
                <TableHead className="text-right">Disbursed</TableHead>
                <TableHead className="text-right">Amount</TableHead>
                <TableHead className="text-right">Commission</TableHead>
                <TableHead className="text-right">Revenue</TableHead>
                <TableHead className="text-right">Conv %</TableHead>
                <TableHead>Target</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {rows.length === 0 ? (
                <TableRow><TableCell colSpan={14} className="py-8 text-center text-sm text-muted-foreground">No employee records available.</TableCell></TableRow>
              ) : rows.map((e, i) => (
                <TableRow
                  key={e.id}
                  className="cursor-pointer hover:bg-accent/50"
                  onClick={() => onDrilldown({ title: `Employee: ${e.name}`, key: 'employee_name', value: e.name })}
                >
                  <TableCell>{i + 1}</TableCell>
                  <TableCell>
                    <div className="font-medium">{e.name}</div>
                    <div className="text-xs text-muted-foreground">{e.employee_id || e.role}</div>
                  </TableCell>
                  <TableCell className="text-xs text-muted-foreground">{e.branch_name || '—'}</TableCell>
                  <TableCell className="text-right">{e.leads_assigned}</TableCell>
                  <TableCell className="text-right">{e.calls_made}</TableCell>
                  <TableCell className="text-right">{e.qualified_leads}</TableCell>
                  <TableCell className="text-right">{e.applications}</TableCell>
                  <TableCell className="text-right">{e.sanctions}</TableCell>
                  <TableCell className="text-right">{e.disbursements}</TableCell>
                  <TableCell className="text-right font-semibold">{inr(e.disbursement_amount)}</TableCell>
                  <TableCell className="text-right">{inr(e.commission_generated)}</TableCell>
                  <TableCell className="text-right">{data.is_admin ? inr(e.revenue_generated) : '—'}</TableCell>
                  <TableCell className="text-right">{pctStr(e.conversion_rate)}</TableCell>
                  <TableCell className="min-w-[100px]">
                    <Progress value={Math.min(100, e.target_achievement_pct)} className="h-2" />
                    <span className="text-[11px] text-muted-foreground">{pctStr(e.target_achievement_pct)}</span>
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </CardContent>
      </Card>
    </div>
  );
}

export function MonthlyTab({ data }: Props) {
  const rows = data.monthly;
  if (!rows) return <EmptyPermission label="Monthly Disbursement" />;

  const yearlyMap = new Map<number, { year: number; count: number; amount: number; revenue: number; commission: number }>();
  for (const m of rows) {
    const cur = yearlyMap.get(m.year) || { year: m.year, count: 0, amount: 0, revenue: 0, commission: 0 };
    cur.count += m.disbursement_count;
    cur.amount += m.disbursement_amount;
    cur.revenue += m.revenue;
    cur.commission += m.commission;
    yearlyMap.set(m.year, cur);
  }
  const yearly = Array.from(yearlyMap.values()).sort((a, b) => a.year - b.year);

  return (
    <div className="space-y-5">
      <div className="grid gap-5 lg:grid-cols-2">
        <Card>
          <CardHeader className="pb-2">
            <CardTitle className="text-base">Monthly Disbursement Trend</CardTitle>
            <CardDescription>Amount disbursed over time</CardDescription>
          </CardHeader>
          <CardContent className="h-72">
            {rows.length === 0 ? <NoDataNote /> : (
              <ResponsiveContainer width="100%" height="100%">
                <LineChart data={rows}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#E6ECE8" />
                  <XAxis dataKey="label" tick={{ fontSize: 11 }} />
                  <YAxis tickFormatter={(v) => inrCompact(v)} tick={{ fontSize: 11 }} />
                  <Tooltip formatter={(val: number) => inr(val)} />
                  <Legend wrapperStyle={{ fontSize: 11 }} />
                  <Line type="monotone" dataKey="disbursement_amount" name="Disbursed" stroke="#0B3D2E" strokeWidth={2.5} dot={{ r: 3 }} />
                  {data.is_admin ? <Line type="monotone" dataKey="revenue" name="Revenue" stroke="#2DBF91" strokeWidth={2} /> : null}
                </LineChart>
              </ResponsiveContainer>
            )}
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="pb-2">
            <CardTitle className="text-base">Yearly Comparison</CardTitle>
            <CardDescription>Annual disbursement totals</CardDescription>
          </CardHeader>
          <CardContent className="h-72">
            {yearly.length === 0 ? <NoDataNote /> : (
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={yearly}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#E6ECE8" />
                  <XAxis dataKey="year" tick={{ fontSize: 11 }} />
                  <YAxis tickFormatter={(v) => inrCompact(v)} tick={{ fontSize: 11 }} />
                  <Tooltip formatter={(val: number) => inr(val)} />
                  <Bar dataKey="amount" name="Disbursed Amount" fill="#0B3D2E" radius={[4, 4, 0, 0]} />
                </BarChart>
              </ResponsiveContainer>
            )}
          </CardContent>
        </Card>
      </div>

      <Card>
        <CardHeader><CardTitle className="text-base">Monthly Performance Ledger</CardTitle></CardHeader>
        <CardContent className="overflow-x-auto">
          <Table>
            <TableHeader>
              <TableRow className="bg-muted/40">
                <TableHead>Month</TableHead>
                <TableHead className="text-right">Disbursements</TableHead>
                <TableHead className="text-right">Total Amount</TableHead>
                <TableHead className="text-right">Avg Loan</TableHead>
                {data.is_admin ? <TableHead className="text-right">Revenue</TableHead> : null}
                <TableHead className="text-right">Commission</TableHead>
                <TableHead>Top Category</TableHead>
                <TableHead>Top Bank</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {rows.length === 0 ? (
                <TableRow><TableCell colSpan={8} className="py-8 text-center text-sm text-muted-foreground">No disbursed loans recorded yet.</TableCell></TableRow>
              ) : [...rows].reverse().map((m) => {
                const topCat = Object.entries(m.by_category).sort((a, b) => b[1] - a[1])[0]?.[0] || '—';
                const topBank = Object.entries(m.by_bank).sort((a, b) => b[1] - a[1])[0]?.[0] || '—';
                return (
                  <TableRow key={m.month}>
                    <TableCell className="font-medium">{m.label}</TableCell>
                    <TableCell className="text-right">{m.disbursement_count}</TableCell>
                    <TableCell className="text-right font-semibold">{inr(m.disbursement_amount)}</TableCell>
                    <TableCell className="text-right">{inr(m.avg_loan_amount)}</TableCell>
                    {data.is_admin ? <TableCell className="text-right">{inr(m.revenue)}</TableCell> : null}
                    <TableCell className="text-right">{inr(m.commission)}</TableCell>
                    <TableCell className="text-xs text-muted-foreground">{topCat}</TableCell>
                    <TableCell className="text-xs text-muted-foreground">{topBank}</TableCell>
                  </TableRow>
                );
              })}
            </TableBody>
          </Table>
        </CardContent>
      </Card>
    </div>
  );
}

export function FunnelTab({ data }: Props) {
  const funnel = data.funnel;
  if (!funnel) return <EmptyPermission label="Conversion Funnel" />;
  const maxCount = Math.max(1, ...funnel.stages.map((s) => s.count));

  return (
    <div className="space-y-5">
      <div className="grid gap-3 sm:grid-cols-2">
        <Card className="border-emerald-200 bg-emerald-50">
          <CardContent className="flex items-center gap-3 py-4">
            <TrendingUp className="h-6 w-6 text-[#16875D] dark:text-[#2DBF91]" />
            <div>
              <div className="text-xs font-medium uppercase tracking-wide text-[#16875D] dark:text-[#2DBF91]">Overall Lead-to-Disbursement Rate</div>
              <div className="text-2xl font-bold text-emerald-950">{pctStr(funnel.overall_conversion_pct)}</div>
            </div>
          </CardContent>
        </Card>
        <Card className="border-amber-200 bg-amber-50">
          <CardContent className="flex items-center gap-3 py-4">
            <TrendingDown className="h-6 w-6 text-amber-700" />
            <div>
              <div className="text-xs font-medium uppercase tracking-wide text-amber-700">Biggest Drop-Off Stage</div>
              <div className="text-sm font-bold text-amber-950">
                {funnel.biggest_drop_stage ? `${funnel.biggest_drop_stage} (${funnel.biggest_drop_count} lost)` : 'No drop-offs yet'}
              </div>
            </div>
          </CardContent>
        </Card>
      </div>

      <Card>
        <CardHeader>
          <CardTitle className="text-base">8-Stage Sales Conversion Funnel</CardTitle>
          <CardDescription>Deduplicated by unique customer lead ID so multiple bank applications are counted once</CardDescription>
        </CardHeader>
        <CardContent className="space-y-3">
          {funnel.stages.map((s, idx) => {
            const widthPct = Math.max(4, Math.round((s.count / maxCount) * 100));
            return (
              <div key={s.stage} className="rounded-lg border p-3">
                <div className="mb-1.5 flex flex-wrap items-center justify-between gap-2 text-sm">
                  <div className="flex items-center gap-2">
                    <Badge variant="outline" className="font-mono text-xs">{idx + 1}</Badge>
                    <span className="font-medium text-foreground">{s.stage}</span>
                  </div>
                  <div className="flex flex-wrap items-center gap-3 text-xs">
                    <span className="font-bold text-foreground">{s.count.toLocaleString('en-IN')}</span>
                    <span className="text-[#16875D] dark:text-[#2DBF91]">Stage Conv: {pctStr(s.stage_conversion_pct)}</span>
                    <span className="text-slate-500">Overall: {pctStr(s.overall_pct)}</span>
                    {idx > 0 && s.drop_off_count > 0 ? (
                      <Badge className="bg-red-100 text-red-700 hover:bg-red-100">
                        -{s.drop_off_count} ({pctStr(s.drop_off_pct)})
                      </Badge>
                    ) : null}
                  </div>
                </div>
                <div className="h-5 w-full overflow-hidden rounded bg-muted">
                  <div
                    className="h-full rounded transition-all"
                    style={{ width: `${s.count === 0 ? 0 : widthPct}%`, backgroundColor: CHART_COLORS[idx % CHART_COLORS.length] }}
                  />
                </div>
              </div>
            );
          })}
        </CardContent>
      </Card>
    </div>
  );
}

export function EmptyPermission({ label }: { label: string }) {
  return (
    <Card className="border-border">
      <CardContent className="py-12 text-center text-sm text-muted-foreground">
        You do not have permission to view the <strong>{label}</strong> report. Contact the Main Admin if you need access.
      </CardContent>
    </Card>
  );
}

export function NoDataNote() {
  return (
    <div className="flex h-full items-center justify-center text-sm text-muted-foreground">
      No matching records for the selected date range and filters.
    </div>
  );
}
