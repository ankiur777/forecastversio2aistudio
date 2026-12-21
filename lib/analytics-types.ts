export type DatePreset =
  | 'today'
  | 'week'
  | 'month'
  | 'last_month'
  | 'quarter'
  | 'year'
  | 'custom'
  | 'all';

export type AnalyticsFilters = {
  preset: DatePreset;
  from: string; // YYYY-MM-DD
  to: string; // YYYY-MM-DD
  bank: string;
  employee: string;
  category: string;
  source: string;
  branch: string;
  status: string;
};

export type ReportPermissions = {
  can_view_overview: boolean;
  can_view_lead_sources: boolean;
  can_view_products: boolean;
  can_view_banks: boolean;
  can_view_employees: boolean;
  can_view_monthly: boolean;
  can_view_pending: boolean;
  can_view_rejections: boolean;
  can_view_commissions: boolean;
  can_view_cac: boolean;
  can_view_funnel: boolean;
  can_view_branches: boolean;
  can_view_sub_dsas: boolean;
  can_export: boolean;
};

export type BranchRow = {
  id: string;
  name: string;
  code: string | null;
  city: string;
  state: string | null;
  address: string | null;
  manager_id: string | null;
  is_active: boolean;
};

export type RejectionReasonRow = {
  id: string;
  label: string;
  category: string;
  description: string | null;
  is_active: boolean;
  sort_order: number;
};

export type MarketingExpenseRow = {
  id: string;
  expense_month: string;
  lead_source: string;
  expense_type: 'Advertising' | 'Marketing' | 'Telecalling' | 'Referral' | 'Other';
  amount: number;
  notes: string | null;
};

export type SubDsaRow = {
  id: string;
  name: string;
  code: string | null;
  contact_person: string | null;
  mobile: string | null;
  email: string | null;
  city: string | null;
  assigned_manager_id: string | null;
  lead_source: string | null;
  default_payout_pct: number;
  is_active: boolean;
  notes: string | null;
};

export type SubDsaTransactionRow = {
  id: string;
  sub_dsa_id: string;
  loan_application_id: string | null;
  transaction_date: string;
  applications_count: number;
  sanctions_count: number;
  disbursements_count: number;
  disbursement_amount: number;
  bank_commission_received: number;
  sub_dsa_commission_payable: number;
  other_expenses: number;
  payout_status: 'Pending' | 'Approved' | 'Paid';
  notes: string | null;
};

export type CommissionReconStatus =
  | 'Expected'
  | 'Submitted to Bank'
  | 'Approved'
  | 'Received'
  | 'Paid'
  | 'Disputed'
  | 'Cancelled';

export type OverviewKPIs = {
  total_leads: number;
  total_qualified_leads: number;
  total_applications: number;
  total_sanctions: number;
  total_disbursements: number;
  total_disbursement_amount: number;
  total_commission: number;
  total_business_revenue: number;
  pending_applications: number;
  rejected_applications: number;
};

export type LeadSourceMetric = {
  source: string;
  leads: number;
  qualified: number;
  applications: number;
  sanctions: number;
  disbursements: number;
  disbursement_amount: number;
  conversion_rate: number;
  expense: number;
  acquired_customers: number;
  cac: number | null;
};

export type ProductMetric = {
  category: string;
  leads: number;
  applications: number;
  sanctions: number;
  disbursements: number;
  disbursement_amount: number;
  revenue: number;
  avg_loan_amount: number;
  conversion_rate: number;
};

export type BankMetric = {
  bank_name: string;
  applications: number;
  under_process: number;
  sanctions: number;
  rejections: number;
  disbursements: number;
  sanction_amount: number;
  disbursement_amount: number;
  approval_rate: number;
  rejection_rate: number;
  avg_processing_days: number | null;
};

export type EmployeeMetric = {
  id: string;
  name: string;
  employee_id: string | null;
  role: string;
  branch_name: string | null;
  leads_assigned: number;
  calls_made: number;
  qualified_leads: number;
  applications: number;
  sanctions: number;
  disbursements: number;
  disbursement_amount: number;
  commission_generated: number;
  revenue_generated: number;
  conversion_rate: number;
  monthly_target: number;
  target_achievement_pct: number;
};

export type MonthlyMetric = {
  month: string; // YYYY-MM
  label: string; // e.g. Dec 2026
  year: number;
  disbursement_count: number;
  disbursement_amount: number;
  avg_loan_amount: number;
  revenue: number;
  commission: number;
  by_category: Record<string, number>;
  by_bank: Record<string, number>;
  by_employee: Record<string, number>;
};

export type PendingApplicationRow = {
  id: string;
  lead_id: string;
  customer_name: string;
  loan_category: string;
  bank_name: string;
  application_amount: number;
  application_date: string;
  assigned_salesperson: string;
  assigned_to_id: string | null;
  current_status: string;
  pending_days: number;
  last_updated_date: string;
  next_action: string;
  severity: 'normal' | 'warning' | 'critical';
};

export type RejectionAnalysis = {
  total_rejections: number;
  by_reason: { reason: string; count: number; pct: number }[];
  by_bank: { bank_name: string; count: number; pct: number }[];
  by_category: { category: string; count: number; pct: number }[];
  by_employee: { employee_name: string; count: number; pct: number }[];
  records: {
    id: string;
    lead_id: string;
    customer_name: string;
    bank_name: string;
    loan_category: string;
    employee_name: string;
    reason: string;
    rejected_date: string;
  }[];
};

export type CommissionReconRow = {
  id: string;
  loan_application_id: string;
  employee_name: string;
  customer_name: string;
  bank_name: string;
  loan_category: string;
  disbursed_amount: number;
  commission_pct: number;
  expected_commission: number;
  approved_commission: number;
  received_commission: number;
  bank_payout_amount: number | null;
  paid_commission: number;
  pending_commission: number;
  disputed_amount: number;
  variance: number;
  status: CommissionReconStatus;
  payment_date: string | null;
  bank_received_date: string | null;
  bank_reference: string | null;
  reconciliation_notes: string | null;
};

export type CommissionReconSummary = {
  expected_total: number;
  approved_total: number;
  received_total: number;
  paid_total: number;
  pending_total: number;
  disputed_total: number;
  variance_total: number;
  records: CommissionReconRow[];
};

export type CacSummary = {
  total_expenses: number;
  total_leads: number;
  total_qualified_leads: number;
  total_disbursements: number;
  new_customers_acquired: number;
  cost_per_lead: number | null;
  cost_per_qualified_lead: number | null;
  cac: number | null;
  cost_per_disbursement: number | null;
  by_type: { expense_type: string; amount: number }[];
  by_source: {
    lead_source: string;
    expense: number;
    leads: number;
    qualified: number;
    acquired_customers: number;
    cpl: number | null;
    cac: number | null;
  }[];
  expenses: MarketingExpenseRow[];
};

export type FunnelStage = {
  stage: string;
  count: number;
  stage_conversion_pct: number;
  overall_pct: number;
  drop_off_count: number;
  drop_off_pct: number;
};

export type BranchMetric = {
  id: string;
  name: string;
  code: string | null;
  city: string;
  state: string | null;
  employee_count: number;
  total_leads: number;
  applications: number;
  sanctions: number;
  disbursements: number;
  disbursement_amount: number;
  revenue: number;
  commission: number;
  conversion_rate: number;
};

export type SubDsaSummary = {
  total_business_generated: number;
  total_commission_received: number;
  total_commission_payable: number;
  total_expenses: number;
  net_profit: number;
  profit_margin_pct: number;
  by_dsa: {
    id: string;
    name: string;
    code: string | null;
    city: string | null;
    manager_name: string;
    lead_source: string | null;
    applications: number;
    sanctions: number;
    disbursements: number;
    disbursement_amount: number;
    bank_commission_received: number;
    sub_dsa_commission_payable: number;
    other_expenses: number;
    net_profit: number;
    profit_margin_pct: number;
  }[];
  sub_dsas: SubDsaRow[];
  transactions: SubDsaTransactionRow[];
};

export type DrilldownRecord = {
  id: string;
  lead_id: string;
  customer_name: string;
  loan_category: string;
  bank_name: string;
  lead_source: string;
  employee_name: string;
  branch_name: string;
  status: string;
  amount: number;
  date: string;
};

export type AnalyticsResponse = {
  role: string;
  is_admin: boolean;
  permissions: ReportPermissions;
  analytics_migration_required: boolean;
  range: { from: string; to: string; preset: DatePreset };
  filter_options: {
    banks: string[];
    categories: string[];
    sources: string[];
    statuses: string[];
    employees: { id: string; name: string }[];
    branches: BranchRow[];
    rejection_reasons: RejectionReasonRow[];
  };
  overview: OverviewKPIs | null;
  lead_sources: LeadSourceMetric[] | null;
  products: ProductMetric[] | null;
  banks: BankMetric[] | null;
  employees: EmployeeMetric[] | null;
  monthly: MonthlyMetric[] | null;
  pending: PendingApplicationRow[] | null;
  rejections: RejectionAnalysis | null;
  commissions: CommissionReconSummary | null;
  cac: CacSummary | null;
  funnel: {
    stages: FunnelStage[];
    overall_conversion_pct: number;
    biggest_drop_stage: string | null;
    biggest_drop_count: number;
  } | null;
  branches: BranchMetric[] | null;
  sub_dsas: SubDsaSummary | null;
  drilldown_records: DrilldownRecord[];
};
