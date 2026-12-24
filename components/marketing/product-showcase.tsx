'use client';

import { useState } from 'react';
import { BarChart3, CheckCircle2, FileSearch, Landmark, Users, Wallet } from 'lucide-react';

const TABS = [
  { id: 'crm', label: 'CRM Pipeline', icon: Users, title: 'Centralized Lead & Application Pipeline', description: 'Track every borrower enquiry from initial call through document collection, bank submission, sanction, and disbursement.', columns: ['Applicant', 'Category', 'Lender', 'Stage'], rows: [['Sample Borrower A', 'Home Loan', 'SBI', 'Sanctioned'], ['Sample Borrower B', 'Business Loan', 'HDFC Bank', 'Under Review'], ['Sample Borrower C', 'LAP', 'ICICI Bank', 'Login Done']] },
  { id: 'eligibility', label: 'AI Eligibility', icon: FileSearch, title: 'Document Auto-Fill & Lender Matching', description: 'Upload KYC and income proofs to populate your existing loan forecast form and compare policy fit across Indian lenders.', columns: ['Document', 'Status', 'Extracted Field', 'Mapped To'], rows: [['PAN & Aadhaar', 'Verified', 'Identity & DOB', 'Applicant Profile'], ['Salary Slips (3m)', 'Verified', 'Net Monthly Income', 'FOIR Engine'], ['Bank Statement', 'Verified', 'Active EMIs', 'Obligations']] },
  { id: 'lenders', label: 'Bank Database', icon: Landmark, title: 'Structured Lender Policies & Official Links', description: 'Maintain interest rate slabs, CIBIL conditions, processing fees, and verified official bank product pages in one directory.', columns: ['Lender', 'Product', 'Rate Basis', 'Link Status'], rows: [['SBI', 'Home Loan', 'Floating', 'Official URL'], ['HDFC Bank', 'Personal Loan', 'Fixed', 'Official URL'], ['Axis Bank', 'Business Loan', 'Slab-based', 'Official URL']] },
  { id: 'commissions', label: 'Commissions', icon: Wallet, title: 'Expected vs Received Payout Reconciliation', description: 'Prevent payout leakage by tracking expected, approved, received, paid, and disputed amounts per bank and Sub-DSA.', columns: ['Status Stage', 'Tracked In', 'Action', 'Variance Check'], rows: [['Expected', 'Disbursement Log', 'Auto-calculated', 'Baseline'], ['Received', 'Bank Credit Note', 'Matched by Ref', 'Live Delta'], ['Sub-DSA Payable', 'Connector Ledger', 'Net Profit View', 'Approved']] },
  { id: 'analytics', label: 'Analytics', icon: BarChart3, title: '13-Tab Live Business Analytics', description: 'Filter leads, sources, products, banks, employees, branches, and CAC dynamically with server-side Excel, CSV, and PDF exports.', columns: ['Report View', 'Key Metric', 'Export', 'Access'], rows: [['Lead Sources', 'Conversion & CAC', 'Excel / PDF', 'Role-gated'], ['Bank Performance', 'Approval % & TAT', 'Excel / CSV', 'Role-gated'], ['Monthly Trend', 'Volume & Revenue', 'Excel / PDF', 'Role-gated']] },
  { id: 'team', label: 'Team & Roles', icon: CheckCircle2, title: 'Employee Login IDs, Attendance & Targets', description: 'Assign individual staff credentials, enforce first-login password changes, and monitor daily and monthly KPIs securely.', columns: ['Account Type', 'Login Format', 'Controls', 'Audit'], rows: [['Main Admin', 'VF-ADMIN-000', 'Full Console', 'Logged'], ['Sales Manager', 'VF-EMP-XXX', 'Team Scoped', 'Logged'], ['Loan Officer', 'VF-EMP-XXX', 'Self Scoped', 'Logged']] },
];

export function ProductShowcase() {
  const [activeId, setActiveId] = useState(TABS[0].id);
  const current = TABS.find((t) => t.id === activeId) || TABS[0];
  return (
    <div className="overflow-hidden rounded-2xl border border-border bg-card shadow-sm">
      <div className="flex overflow-x-auto border-b border-border bg-muted/40 p-1.5">
        {TABS.map((tab) => {
          const Icon = tab.icon;
          const active = tab.id === activeId;
          return <button key={tab.id} type="button" onClick={() => setActiveId(tab.id)} className={`flex shrink-0 items-center gap-2 rounded-lg px-3.5 py-2 text-xs font-semibold transition-colors ${active ? 'bg-card text-[#16875D] dark:text-[#2DBF91] shadow-sm' : 'text-muted-foreground hover:text-foreground'}`}><Icon className="h-3.5 w-3.5" /><span>{tab.label}</span></button>;
        })}
      </div>
      <div className="grid gap-8 p-6 sm:p-8 lg:grid-cols-5 lg:items-center">
        <div className="lg:col-span-2">
          <p className="text-[11px] font-semibold uppercase tracking-widest text-[#16875D] dark:text-[#2DBF91]">Interactive Preview · Illustrative Structure</p>
          <h3 className="mt-2 text-xl font-bold text-foreground">{current.title}</h3>
          <p className="mt-2.5 text-sm leading-relaxed text-muted-foreground">{current.description}</p>
        </div>
        <div className="overflow-hidden rounded-xl border border-border bg-background lg:col-span-3">
          <div className="flex items-center justify-between border-b border-border bg-card px-4 py-2.5 text-xs font-medium text-muted-foreground"><span>Vidhata Workspace · {current.label}</span><span className="font-mono text-[11px]">Demo layout</span></div>
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="border-b border-border bg-muted/30 text-muted-foreground"><tr>{current.columns.map((c) => <th key={c} className="px-4 py-2.5 font-semibold">{c}</th>)}</tr></thead>
              <tbody className="divide-y divide-border">{current.rows.map((r, i) => <tr key={i}>{r.map((cell, ci) => <td key={ci} className={`px-4 py-3 ${ci === 0 ? 'font-medium text-foreground' : 'text-muted-foreground'}`}>{cell}</td>)}</tr>)}</tbody>
            </table>
          </div>
        </div>
      </div>
    </div>
  );
}
