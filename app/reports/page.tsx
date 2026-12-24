'use client';

import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  BarChart3,
  Database,
  Download,
  FileSpreadsheet,
  FileText,
  Filter,
  Loader2,
  RefreshCw,
} from 'lucide-react';
import { toast } from 'sonner';
import { RequireAuth } from '@/components/auth-guard';
import { useAuth } from '@/lib/auth-context';
import type { AnalyticsResponse, DatePreset } from '@/lib/analytics-types';
import { Button } from '@/components/ui/button';
import { Card, CardContent } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Badge } from '@/components/ui/badge';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import {
  BanksTab,
  EmployeesTab,
  FunnelTab,
  LeadSourcesTab,
  MonthlyTab,
  OverviewTab,
  ProductsTab,
} from '@/components/reports/overview-tabs';
import { CommissionsTab, PendingTab, RejectionsTab } from '@/components/reports/operations-tabs';
import { BranchesTab, CacTab, PermissionsTab, SubDsasTab } from '@/components/reports/financial-tabs';
import { inr, type DrilldownFilter } from '@/components/reports/format';
import { AiReportsPanel } from '@/components/ai/ai-reports-panel';

const DATE_PRESETS: { value: DatePreset; label: string }[] = [
  { value: 'today', label: 'Today' },
  { value: 'week', label: 'This Week' },
  { value: 'month', label: 'This Month' },
  { value: 'last_month', label: 'Last Month' },
  { value: 'quarter', label: 'This Quarter' },
  { value: 'year', label: 'This Year' },
  { value: 'all', label: 'All Time' },
  { value: 'custom', label: 'Custom Range' },
];

const EXPORTABLE_TABS = new Set([
  'lead_sources',
  'products',
  'banks',
  'employees',
  'monthly',
  'pending',
  'rejections',
  'commissions',
  'cac',
  'funnel',
  'branches',
  'sub_dsas',
]);

function ReportsDashboard() {
  const { apiFetch } = useAuth();
  const [activeTab, setActiveTab] = useState('overview');
  const [preset, setPreset] = useState<DatePreset>('month');
  const [customFrom, setCustomFrom] = useState(new Date().toISOString().slice(0, 8) + '01');
  const [customTo, setCustomTo] = useState(new Date().toISOString().slice(0, 10));
  const [bank, setBank] = useState('All');
  const [employee, setEmployee] = useState('All');
  const [category, setCategory] = useState('All');
  const [source, setSource] = useState('All');
  const [branch, setBranch] = useState('All');
  const [status, setStatus] = useState('All');
  const [data, setData] = useState<AnalyticsResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [exporting, setExporting] = useState<string | null>(null);
  const [drilldown, setDrilldown] = useState<DrilldownFilter | null>(null);

  const queryString = useMemo(() => {
    const p = new URLSearchParams();
    p.set('preset', preset);
    if (preset === 'custom') {
      p.set('from', customFrom);
      p.set('to', customTo);
    }
    if (bank !== 'All') p.set('bank', bank);
    if (employee !== 'All') p.set('employee', employee);
    if (category !== 'All') p.set('category', category);
    if (source !== 'All') p.set('source', source);
    if (branch !== 'All') p.set('branch', branch);
    if (status !== 'All') p.set('status', status);
    return p.toString();
  }, [preset, customFrom, customTo, bank, employee, category, source, branch, status]);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const res = await apiFetch(`/api/analytics?${queryString}`, { cache: 'no-store' });
      const json = await res.json().catch(() => ({}));
      if (!res.ok) {
        setError(json?.error || 'Could not load analytics.');
        return;
      }
      setError(null);
      setData(json as AnalyticsResponse);
    } catch {
      setError('Network error loading reports.');
    } finally {
      setLoading(false);
    }
  }, [apiFetch, queryString]);

  useEffect(() => {
    load();
  }, [load]);

  async function handleExport(format: 'csv' | 'xlsx' | 'pdf') {
    const reportKey = EXPORTABLE_TABS.has(activeTab) ? activeTab : 'monthly';
    setExporting(format);
    try {
      const res = await apiFetch(`/api/analytics/export?report=${reportKey}&format=${format}&${queryString}`);
      if (!res.ok) {
        const j = await res.json().catch(() => ({}));
        throw new Error(j?.error || 'Export failed.');
      }
      const blob = await res.blob();
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `vidhata-${reportKey}-${new Date().toISOString().slice(0, 10)}.${format}`;
      a.click();
      URL.revokeObjectURL(url);
      toast.success(`Downloaded ${format.toUpperCase()} report.`);
    } catch (e) {
      toast.error(e instanceof Error ? e.message : 'Export failed');
    } finally {
      setExporting(null);
    }
  }

  function resetFilters() {
    setBank('All');
    setEmployee('All');
    setCategory('All');
    setSource('All');
    setBranch('All');
    setStatus('All');
    setPreset('month');
  }

  const drilldownRows = useMemo(() => {
    if (!drilldown || !data) return [];
    return data.drilldown_records.filter((r) => r[drilldown.key] === drilldown.value);
  }, [drilldown, data]);

  const canExport = Boolean(data?.is_admin || data?.permissions.can_export);

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h1 className="flex items-center gap-2 text-2xl font-bold tracking-tight text-foreground">
            <BarChart3 className="h-6 w-6 text-primary" /> Reports &amp; Analytics
          </h1>
          <p className="text-sm text-muted-foreground">
            Live business intelligence computed from actual Vidhata Finance CRM, application, employee, and commission records.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <Button size="sm" variant="outline" onClick={load} disabled={loading}>
            <RefreshCw className={`mr-1.5 h-3.5 w-3.5 ${loading ? 'animate-spin' : ''}`} /> Refresh
          </Button>
          {canExport ? (
            <>
              <Button size="sm" variant="outline" onClick={() => handleExport('xlsx')} disabled={Boolean(exporting)}>
                <FileSpreadsheet className="mr-1.5 h-3.5 w-3.5 text-[#16875D] dark:text-[#2DBF91]" /> {exporting === 'xlsx' ? '...' : 'Excel'}
              </Button>
              <Button size="sm" variant="outline" onClick={() => handleExport('csv')} disabled={Boolean(exporting)}>
                <Download className="mr-1.5 h-3.5 w-3.5" /> {exporting === 'csv' ? '...' : 'CSV'}
              </Button>
              <Button size="sm" variant="outline" onClick={() => handleExport('pdf')} disabled={Boolean(exporting)}>
                <FileText className="mr-1.5 h-3.5 w-3.5 text-red-700" /> {exporting === 'pdf' ? '...' : 'PDF'}
              </Button>
            </>
          ) : null}
        </div>
      </div>

      {data?.analytics_migration_required ? (
        <Card className="border-amber-200 bg-amber-50">
          <CardContent className="flex flex-wrap items-center justify-between gap-3 py-3 text-xs text-amber-900">
            <div className="flex items-center gap-2">
              <Database className="h-4 w-4 shrink-0" />
              <span>
                Core reports are active from existing tables. Run{' '}
                <code className="rounded bg-white px-1.5 py-0.5 font-mono text-[11px]">
                  supabase/migrations/20261221010000_reports_analytics_module.sql
                </code>{' '}
                in Supabase SQL Editor to enable Branches, Marketing Expenses (CAC), Sub-DSA Ledger, Custom Rejection Reasons, and per-user Report Permissions.
              </span>
            </div>
          </CardContent>
        </Card>
      ) : null}

      {/* Global Filter Bar */}
      <Card className="border-border">
        <CardContent className="space-y-3 p-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wide text-slate-600">
              <Filter className="h-3.5 w-3.5" /> Global Filters
              {data ? (
                <Badge variant="outline" className="ml-2 font-mono text-[10px]">
                  {data.range.from} → {data.range.to}
                </Badge>
              ) : null}
            </div>
            <button onClick={resetFilters} className="text-xs font-medium text-primary hover:underline">
              Reset Filters
            </button>
          </div>

          <div className="grid grid-cols-2 gap-2 md:grid-cols-4 lg:grid-cols-7">
            <Select value={preset} onValueChange={(v) => setPreset(v as DatePreset)}>
              <SelectTrigger className="h-9 text-xs"><SelectValue /></SelectTrigger>
              <SelectContent>
                {DATE_PRESETS.map((p) => (
                  <SelectItem key={p.value} value={p.value}>{p.label}</SelectItem>
                ))}
              </SelectContent>
            </Select>

            <Select value={category} onValueChange={setCategory}>
              <SelectTrigger className="h-9 text-xs"><SelectValue placeholder="Loan Category" /></SelectTrigger>
              <SelectContent>
                <SelectItem value="All">All Categories</SelectItem>
                {(data?.filter_options.categories || []).map((c) => <SelectItem key={c} value={c}>{c}</SelectItem>)}
              </SelectContent>
            </Select>

            <Select value={bank} onValueChange={setBank}>
              <SelectTrigger className="h-9 text-xs"><SelectValue placeholder="Bank" /></SelectTrigger>
              <SelectContent>
                <SelectItem value="All">All Banks</SelectItem>
                {(data?.filter_options.banks || []).map((b) => <SelectItem key={b} value={b}>{b}</SelectItem>)}
              </SelectContent>
            </Select>

            <Select value={source} onValueChange={setSource}>
              <SelectTrigger className="h-9 text-xs"><SelectValue placeholder="Lead Source" /></SelectTrigger>
              <SelectContent>
                <SelectItem value="All">All Sources</SelectItem>
                {(data?.filter_options.sources || []).map((s) => <SelectItem key={s} value={s}>{s}</SelectItem>)}
              </SelectContent>
            </Select>

            {data?.is_admin ? (
              <Select value={employee} onValueChange={setEmployee}>
                <SelectTrigger className="h-9 text-xs"><SelectValue placeholder="Employee" /></SelectTrigger>
                <SelectContent>
                  <SelectItem value="All">All Employees</SelectItem>
                  {(data?.filter_options.employees || []).map((e) => <SelectItem key={e.id} value={e.id}>{e.name}</SelectItem>)}
                </SelectContent>
              </Select>
            ) : null}

            <Select value={branch} onValueChange={setBranch}>
              <SelectTrigger className="h-9 text-xs"><SelectValue placeholder="Branch" /></SelectTrigger>
              <SelectContent>
                <SelectItem value="All">All Branches</SelectItem>
                {(data?.filter_options.branches || []).map((b) => <SelectItem key={b.id} value={b.id}>{b.name}</SelectItem>)}
              </SelectContent>
            </Select>

            <Select value={status} onValueChange={setStatus}>
              <SelectTrigger className="h-9 text-xs"><SelectValue placeholder="Status" /></SelectTrigger>
              <SelectContent>
                <SelectItem value="All">All Statuses</SelectItem>
                {(data?.filter_options.statuses || []).map((s) => <SelectItem key={s} value={s}>{s}</SelectItem>)}
              </SelectContent>
            </Select>
          </div>

          {preset === 'custom' ? (
            <div className="flex flex-wrap items-center gap-2 pt-1">
              <Input type="date" value={customFrom} onChange={(e) => setCustomFrom(e.target.value)} className="h-9 w-44 text-xs" />
              <span className="text-xs text-muted-foreground">to</span>
              <Input type="date" value={customTo} onChange={(e) => setCustomTo(e.target.value)} className="h-9 w-44 text-xs" />
            </div>
          ) : null}
        </CardContent>
      </Card>

      {error ? (
        <Card className="border-red-200 bg-red-50">
          <CardContent className="py-4 text-sm text-red-700">{error}</CardContent>
        </Card>
      ) : null}

      {data ? (
        <AiReportsPanel
          preset={preset}
          from={customFrom}
          to={customTo}
          bank={bank}
          employee={employee}
          category={category}
        />
      ) : null}

      {loading && !data ? (
        <div className="py-20 text-center">
          <Loader2 className="mx-auto h-8 w-8 animate-spin text-muted-foreground" />
        </div>
      ) : data ? (
        <Tabs value={activeTab} onValueChange={setActiveTab} className="space-y-4">
          <div className="overflow-x-auto pb-1">
            <TabsList className="inline-flex h-auto w-max flex-nowrap gap-1 bg-muted p-1">
              <TabsTrigger value="overview" className="text-xs">Overview</TabsTrigger>
              <TabsTrigger value="lead_sources" className="text-xs">Lead Sources</TabsTrigger>
              <TabsTrigger value="products" className="text-xs">Loan Products</TabsTrigger>
              <TabsTrigger value="banks" className="text-xs">Banks</TabsTrigger>
              <TabsTrigger value="employees" className="text-xs">Employees</TabsTrigger>
              <TabsTrigger value="monthly" className="text-xs">Monthly</TabsTrigger>
              <TabsTrigger value="pending" className="text-xs">Pending</TabsTrigger>
              <TabsTrigger value="rejections" className="text-xs">Rejections</TabsTrigger>
              <TabsTrigger value="commissions" className="text-xs">Commissions</TabsTrigger>
              <TabsTrigger value="cac" className="text-xs">CAC</TabsTrigger>
              <TabsTrigger value="funnel" className="text-xs">Funnel</TabsTrigger>
              <TabsTrigger value="branches" className="text-xs">Branches</TabsTrigger>
              <TabsTrigger value="sub_dsas" className="text-xs">Sub-DSA</TabsTrigger>
              {data.is_admin ? <TabsTrigger value="permissions" className="text-xs">Permissions</TabsTrigger> : null}
            </TabsList>
          </div>

          <TabsContent value="overview"><OverviewTab data={data} onDrilldown={setDrilldown} /></TabsContent>
          <TabsContent value="lead_sources"><LeadSourcesTab data={data} onDrilldown={setDrilldown} /></TabsContent>
          <TabsContent value="products"><ProductsTab data={data} onDrilldown={setDrilldown} /></TabsContent>
          <TabsContent value="banks"><BanksTab data={data} onDrilldown={setDrilldown} /></TabsContent>
          <TabsContent value="employees"><EmployeesTab data={data} onDrilldown={setDrilldown} /></TabsContent>
          <TabsContent value="monthly"><MonthlyTab data={data} onDrilldown={setDrilldown} /></TabsContent>
          <TabsContent value="pending"><PendingTab data={data} onRefresh={load} onDrilldown={setDrilldown} /></TabsContent>
          <TabsContent value="rejections"><RejectionsTab data={data} onRefresh={load} onDrilldown={setDrilldown} /></TabsContent>
          <TabsContent value="commissions" className="space-y-4">
            <Card>
              <CardContent className="flex flex-wrap items-center justify-between gap-2 py-3">
                <div className="text-xs font-medium text-muted-foreground">Commission &amp; Partner Exports:</div>
                <div className="flex flex-wrap gap-1.5">
                  {[
                    ['bank', 'Bank-wise'],
                    ['urban_money', 'Urban Money'],
                    ['employee', 'Employee'],
                    ['sub_dsa', 'Sub-DSA'],
                    ['monthly', 'Monthly'],
                    ['outstanding', 'Outstanding'],
                    ['reconciliation', 'Reconciliation'],
                  ].map(([k, label]) => (
                    <Button key={k} asChild size="sm" variant="outline" className="h-7 text-xs">
                      <a href={`/api/commissions/export?report=${k}&format=csv`}><Download className="mr-1 h-3 w-3" /> {label}</a>
                    </Button>
                  ))}
                </div>
              </CardContent>
            </Card>
            <CommissionsTab data={data} onRefresh={load} onDrilldown={setDrilldown} />
          </TabsContent>
          <TabsContent value="cac"><CacTab data={data} onRefresh={load} onDrilldown={setDrilldown} /></TabsContent>
          <TabsContent value="funnel"><FunnelTab data={data} onDrilldown={setDrilldown} /></TabsContent>
          <TabsContent value="branches"><BranchesTab data={data} onRefresh={load} onDrilldown={setDrilldown} /></TabsContent>
          <TabsContent value="sub_dsas"><SubDsasTab data={data} onRefresh={load} onDrilldown={setDrilldown} /></TabsContent>
          {data.is_admin ? <TabsContent value="permissions"><PermissionsTab /></TabsContent> : null}
        </Tabs>
      ) : null}

      {/* Drill-down Records Dialog (triggered by clicking charts or rows) */}
      <Dialog open={Boolean(drilldown)} onOpenChange={(v) => !v && setDrilldown(null)}>
        <DialogContent className="max-h-[80vh] max-w-4xl overflow-y-auto">
          <DialogHeader>
            <DialogTitle>{drilldown?.title}</DialogTitle>
            <DialogDescription>
              Showing {drilldownRows.length} matching application record{drilldownRows.length === 1 ? '' : 's'} (confidential contact fields excluded).
            </DialogDescription>
          </DialogHeader>
          <Table>
            <TableHeader>
              <TableRow className="bg-muted/40">
                <TableHead>Date</TableHead>
                <TableHead>Customer</TableHead>
                <TableHead>Category</TableHead>
                <TableHead>Bank</TableHead>
                <TableHead>Source</TableHead>
                <TableHead>Employee</TableHead>
                <TableHead>Status</TableHead>
                <TableHead className="text-right">Amount</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {drilldownRows.length === 0 ? (
                <TableRow><TableCell colSpan={8} className="py-6 text-center text-sm text-muted-foreground">No application records match this selection.</TableCell></TableRow>
              ) : drilldownRows.map((r) => (
                <TableRow key={r.id}>
                  <TableCell className="text-xs">{r.date}</TableCell>
                  <TableCell className="text-xs font-medium">{r.customer_name}</TableCell>
                  <TableCell className="text-xs">{r.loan_category}</TableCell>
                  <TableCell className="text-xs">{r.bank_name}</TableCell>
                  <TableCell className="text-xs">{r.lead_source}</TableCell>
                  <TableCell className="text-xs">{r.employee_name}</TableCell>
                  <TableCell><Badge variant="outline" className="text-[11px]">{r.status}</Badge></TableCell>
                  <TableCell className="text-right text-xs font-medium">{inr(r.amount)}</TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </DialogContent>
      </Dialog>
    </div>
  );
}

export default function ReportsPage() {
  return (
    <RequireAuth>
      <ReportsDashboard />
    </RequireAuth>
  );
}
