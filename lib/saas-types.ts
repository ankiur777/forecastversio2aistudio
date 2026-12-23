export type SubscriptionPlan = {
  id: string;
  slug: string;
  name: string;
  target_audience: string;
  description: string | null;
  monthly_price: number | null;
  annual_price: number | null;
  currency: string;
  gst_pct: number;
  trial_days: number;
  max_users: number | null;
  max_branches: number | null;
  max_leads_monthly: number | null;
  is_recommended: boolean;
  is_active: boolean;
  sort_order: number;
  features: string[];
};

export const DEFAULT_PLAN_DEFINITIONS: SubscriptionPlan[] = [
  { id: 'starter', slug: 'starter', name: 'Starter', target_audience: 'For individual DSAs & small agencies', description: 'Essential lead tracking, loan applications, documents, and core reporting.', monthly_price: null, annual_price: null, currency: 'INR', gst_pct: 18, trial_days: 14, max_users: 3, max_branches: 1, max_leads_monthly: 500, is_recommended: false, is_active: true, sort_order: 10, features: ['Lead management', 'Customer management', 'Loan application tracking', 'Basic document management', 'Basic reports', 'Up to 3 employee accounts'] },
  { id: 'professional', slug: 'professional', name: 'Professional', target_audience: 'For growing DSA agencies', description: 'Full lender database, commissions, team tracking, connectors, and analytics.', monthly_price: null, annual_price: null, currency: 'INR', gst_pct: 18, trial_days: 14, max_users: 15, max_branches: 2, max_leads_monthly: 3000, is_recommended: true, is_active: true, sort_order: 20, features: ['Everything in Starter', 'Advanced lead management', 'Bank & NBFC management', 'Commission management', 'Employee & team management', 'WhatsApp integration (setup required)', 'Advanced reports', 'Sub-DSA management', 'Workflow automation'] },
  { id: 'business', slug: 'business', name: 'Business', target_audience: 'For established multi-branch agencies', description: 'Multi-branch control, reconciliation, AI eligibility tools, and role permissions.', monthly_price: null, annual_price: null, currency: 'INR', gst_pct: 18, trial_days: 14, max_users: 50, max_branches: 10, max_leads_monthly: 15000, is_recommended: false, is_active: true, sort_order: 30, features: ['Everything in Professional', 'Multi-branch management', 'Advanced analytics & CAC', 'AI business assistant', 'Commission reconciliation', 'Advanced role permissions', 'Custom workflows', 'Priority support'] },
  { id: 'enterprise', slug: 'enterprise', name: 'Enterprise', target_audience: 'For large DSA networks & master DSAs', description: 'Custom capacity, multi-tenant partner networks, API access, and dedicated onboarding.', monthly_price: null, annual_price: null, currency: 'INR', gst_pct: 18, trial_days: 14, max_users: null, max_branches: null, max_leads_monthly: null, is_recommended: false, is_active: true, sort_order: 40, features: ['Everything in Business', 'Custom user limits', 'Multi-tenant partner networks', 'Advanced API access', 'Custom integrations', 'Dedicated onboarding', 'White-label options where supported', 'Custom pricing'] },
];

export const PUBLIC_ROUTES = new Set(['/', '/features', '/solutions', '/pricing', '/about', '/contact', '/book-demo', '/help', '/blog', '/privacy', '/terms', '/refund-policy', '/security', '/login', '/admin-login', '/register', '/accept-invite', '/pay', '/payments/status', '/payments/success', '/payments/failure', '/payments/pending']);

export function isPublicRoute(pathname: string): boolean {
  if (PUBLIC_ROUTES.has(pathname)) return true;
  if (pathname.startsWith('/blog/')) return true;
  return false;
}

export const PLATFORM_FEATURES = [
  { num: '01', title: 'Smart Lead Management', summary: 'Capture, assign, deduplicate, and follow up on every borrower enquiry with full status history.', outcome: 'Eliminates lost leads across spreadsheets and personal phones.', category: 'Acquisition' },
  { num: '02', title: 'Loan Application Tracking', summary: 'Track each file from login and bank query raised through sanction, rejection, and final disbursement.', outcome: 'Shows aging files and next actions for every lender.', category: 'Operations' },
  { num: '03', title: 'AI-Powered Loan Eligibility', summary: 'Auto-extract salary slips, bank statements, and KYC documents into your existing eligibility forecaster.', outcome: 'Cuts manual data entry and speeds up lender matching.', category: 'Intelligence' },
  { num: '04', title: 'Bank & NBFC Management', summary: 'Maintain structured policy rules, interest slabs, fees, and verified official links across Indian lenders.', outcome: 'Keeps advisors quoting accurate lender terms.', category: 'Lenders' },
  { num: '05', title: 'Commission Reconciliation', summary: 'Compare expected bank payouts against approved, received, paid, and disputed commission amounts.', outcome: 'Surfaces payout variances before revenue leaks.', category: 'Finance' },
  { num: '06', title: 'Employee Management', summary: 'Create staff Login IDs, manage attendance, assign teams, enforce forced password changes, and track targets.', outcome: 'Gives owners clean visibility without sharing credentials.', category: 'Teams' },
  { num: '07', title: 'Sub-DSA & Connector Management', summary: 'Register partner connectors, log business volume, and calculate net profit after payable payouts.', outcome: 'Measures true profitability per connector.', category: 'Network' },
  { num: '08', title: 'WhatsApp Automation', summary: 'Structured follow-up templates and communication logging — connects when your WhatsApp API is configured.', outcome: 'Standardizes borrower updates across your team.', category: 'Communication' },
  { num: '09', title: 'Business Analytics', summary: '13 live reports covering sources, products, banks, employees, CAC, conversion funnels, and branches.', outcome: 'Replaces end-of-month manual Excel reporting.', category: 'Analytics' },
  { num: '10', title: 'AI Business Assistant', summary: 'Policy-aware eligibility analysis and automated document extraction powered by your server-side API key.', outcome: 'Assists loan officers without inventing lender rules.', category: 'Intelligence' },
  { num: '11', title: 'Financial Management', summary: 'Track marketing spend, customer acquisition cost, bank receivables, and employee payout ledgers.', outcome: 'Links marketing investment directly to disbursed loans.', category: 'Finance' },
  { num: '12', title: 'Customer Management', summary: 'Centralized borrower profile with call logs, meeting notes, documents, reminders, and calculator history.', outcome: 'Preserves institutional memory even when staff change.', category: 'CRM' },
];

export const SOLUTIONS_LIST = [
  { title: 'Individual DSAs', subtitle: 'Replace notebooks and WhatsApp chats with one organized desk.', points: ['Track borrower follow-ups', 'Check multi-lender eligibility quickly', 'Verify payouts against every disbursement'] },
  { title: 'DSA Agencies', subtitle: 'Manage a growing sales team with clear targets and accountability.', points: ['Role-based employee Login IDs', 'Daily call & application KPI tracking', 'Automated commission calculations'] },
  { title: 'Master DSAs', subtitle: 'Oversee high-volume bank submissions across multiple lenders.', points: ['Bank-wise approval & rejection analysis', 'Average processing duration reports', 'Centralized document checklist control'] },
  { title: 'Sub-DSA Networks', subtitle: 'Track connector sourcing, payouts, and true net profit margins.', points: ['Partner-wise application volume', 'Payable vs bank commission received', 'Manager assignment and payout status'] },
  { title: 'Loan Consultants', subtitle: 'Deliver transparent lender comparisons backed by policy rules.', points: ['EMI, FOIR & balance transfer calculators', 'AI document auto-fill into forecast forms', 'Verified official bank product links'] },
  { title: 'Multi-Branch Agencies', subtitle: 'Compare city-wise and branch-wise conversions from one console.', points: ['Assign employees and leads to branches', 'Branch-level disbursement & revenue rollups', 'Per-user report & export permissions'] },
];

export const FAQ_ITEMS = [
  { q: 'What is a DSA CRM?', a: 'A DSA CRM is a dedicated platform for Direct Selling Agents and loan agencies to manage borrower leads, verify loan eligibility across banks and NBFCs, track applications to disbursement, manage teams, and reconcile bank commissions.' },
  { q: 'Who can use the platform?', a: 'Individual loan agents, growing DSA agencies, master DSAs, Sub-DSA networks, loan consultants, and multi-branch lending brokerages across India.' },
  { q: 'Can I manage multiple employees?', a: 'Yes. Agency owners can create unique Employee Login IDs (for example VF-EMP-001), assign teams and reporting managers, track attendance and targets, and enforce password changes on first login.' },
  { q: 'Can I manage multiple branches?', a: 'Yes. Create branch locations, assign employees and leads to branches, and analyze disbursement, revenue, and conversion rates branch-by-branch.' },
  { q: 'Can I track bank commissions?', a: 'Yes. Track expected, submitted-to-bank, approved, received, paid, and disputed commissions, along with variance reporting between expected amounts and actual bank payouts.' },
  { q: 'Can I manage sub-DSAs?', a: 'Yes. Register Sub-DSA connectors, assign internal managers, record loan volume, and calculate net profit after deducting Sub-DSA payouts and direct expenses.' },
  { q: 'Is my customer data secure?', a: 'Access is enforced on the server and inside PostgreSQL using authenticated role-based permissions. Passwords are stored as bcrypt hashes inside Supabase Auth, and analytics exports exclude confidential contact numbers and PAN details.' },
  { q: 'Can I import existing Excel data?', a: 'Yes. You can bring existing borrower leads into the CRM during agency onboarding or directly from the CRM workspace, and export all reports as Excel, CSV, or PDF.' },
  { q: 'Can I upgrade my subscription?', a: 'Yes. Plans, user limits, and billing terms are managed transparently and configurable by the platform owner in the Super Admin console.' },
  { q: 'Is there a free trial?', a: 'Yes. New agency registrations start on a configurable trial period (default 14 days) so you can evaluate the CRM, forecasting engine, and analytics before committing.' },
];
