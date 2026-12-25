'use client';

import { useState } from 'react';
import { BarChart3, CheckCircle2, FileSearch, Landmark, Users, Wallet } from 'lucide-react';

const TABS = [
  {
    id: 'crm',
    label: 'CRM Pipeline',
    icon: Users,
    title: 'Centralized Lead & Application Pipeline',
    description: 'Track every borrower enquiry from initial call through document collection, bank submission, sanction, and disbursement.',
    columns: ['Applicant', 'Category', 'Lender', 'Stage'],
    rows: [
      ['Sample Borrower A', 'Home Loan', 'SBI', 'Sanctioned'],
      ['Sample Borrower B', 'Business Loan', 'HDFC Bank', 'Under Review'],
      ['Sample Borrower C', 'LAP', 'ICICI Bank', 'Login Done'],
    ],
    notes: [
      'Assigned with full call history, follow-up date, and document checklist.',
      'Tracked against live lender query status and turnaround timer.',
      'Ready for sanction comparison and final disbursement confirmation.',
    ],
  },
  {
    id: 'eligibility',
    label: 'AI Eligibility',
    icon: FileSearch,
    title: 'Document Auto-Fill & Lender Matching',
    description: 'Upload KYC and income proofs to populate your loan forecast form and compare policy fit across Indian lenders.',
    columns: ['Document', 'Status', 'Extracted Field', 'Mapped To'],
    rows: [
      ['PAN & Aadhaar', 'Verified', 'Identity & DOB', 'Applicant Profile'],
      ['Salary Slips (3m)', 'Verified', 'Net Monthly Income', 'FOIR Engine'],
      ['Bank Statement', 'Verified', 'Active EMIs', 'Obligations'],
    ],
    notes: [
      'Classified and flagged for human review before updating borrower records.',
      'Feeds directly into the deterministic FOIR and eligibility calculator.',
      'Detects existing obligations so advisors quote realistic loan amounts.',
    ],
  },
  {
    id: 'lenders',
    label: 'Bank Database',
    icon: Landmark,
    title: 'Structured Lender Policies & Official Links',
    description: 'Maintain interest rate slabs, CIBIL conditions, processing fees, and verified official bank product pages in one directory.',
    columns: ['Lender', 'Product', 'Rate Basis', 'Link Status'],
    rows: [
      ['SBI', 'Home Loan', 'Floating', 'Official URL'],
      ['HDFC Bank', 'Personal Loan', 'Fixed', 'Official URL'],
      ['Axis Bank', 'Business Loan', 'Slab-based', 'Official URL'],
    ],
    notes: [
      'Compare floating rate spreads, LTV caps, and prepayment clauses.',
      'Check salaried vs self-employed minimum income thresholds.',
      'Jump directly to verified official lender policy documentation.',
    ],
  },
  {
    id: 'commissions',
    label: 'Commissions',
    icon: Wallet,
    title: 'Expected vs Received Payout Reconciliation',
    description: 'Prevent payout leakage by tracking expected, approved, received, paid, and disputed amounts per bank and Sub-DSA.',
    columns: ['Status Stage', 'Tracked In', 'Action', 'Variance Check'],
    rows: [
      ['Expected', 'Disbursement Log', 'Auto-calculated', 'Baseline'],
      ['Received', 'Bank Credit Note', 'Matched by Ref', 'Live Delta'],
      ['Sub-DSA Payable', 'Connector Ledger', 'Net Profit View', 'Approved'],
    ],
    notes: [
      'Only disbursed files enter the payout ledger — never sanctioned-only cases.',
      'Upload Excel/CSV credit statements to match references and spot shortfalls.',
      'Compute net margin after TDS deductions and employee/connector payouts.',
    ],
  },
  {
    id: 'analytics',
    label: 'Analytics',
    icon: BarChart3,
    title: '13-Tab Live Business Analytics',
    description: 'Filter leads, sources, products, banks, employees, branches, and CAC dynamically with server-side Excel, CSV, and PDF exports.',
    columns: ['Report View', 'Key Metric', 'Export', 'Access'],
    rows: [
      ['Lead Sources', 'Conversion & CAC', 'Excel / PDF', 'Role-gated'],
      ['Bank Performance', 'Approval % & TAT', 'Excel / CSV', 'Role-gated'],
      ['Monthly Trend', 'Volume & Revenue', 'Excel / PDF', 'Role-gated'],
    ],
    notes: [
      'Connect ad spend directly to disbursed loans and net agency revenue.',
      'Spot high-approval lenders and slow processing bottlenecks quickly.',
      'Exports automatically exclude confidential mobile numbers and PANs.',
    ],
  },
  {
    id: 'team',
    label: 'Team & Roles',
    icon: CheckCircle2,
    title: 'Employee Login IDs, Attendance & Targets',
    description: 'Assign individual staff credentials, enforce first-login password changes, and monitor daily and monthly KPIs securely.',
    columns: ['Account Type', 'Login Format', 'Controls', 'Audit'],
    rows: [
      ['Main Admin', 'VF-ADMIN-000', 'Full Console', 'Logged'],
      ['Sales Manager', 'VF-EMP-XXX', 'Team Scoped', 'Logged'],
      ['Loan Officer', 'VF-EMP-XXX', 'Self Scoped', 'Logged'],
    ],
    notes: [
      'Owner-only visibility over settings, commission rules, and integrations.',
      'Oversee assigned team calls, follow-ups, and target completion.',
      'Strict isolation — officers see only their assigned leads and payouts.',
    ],
  },
];

export function ProductShowcase() {
  const [activeId, setActiveId] = useState(TABS[0].id);
  const [selectedRow, setSelectedRow] = useState(0);
  const current = TABS.find((t) => t.id === activeId) || TABS[0];

  function handleTab(id: string) {
    setActiveId(id);
    setSelectedRow(0);
  }

  return (
    <div className="overflow-hidden rounded-2xl border border-border bg-card shadow-[0_2px_12px_rgba(11,61,46,0.05)]">
      <div className="flex overflow-x-auto border-b border-border bg-muted/45 p-1.5">
        {TABS.map((tab) => {
          const Icon = tab.icon;
          const active = tab.id === activeId;
          return (
            <button
              key={tab.id}
              type="button"
              onClick={() => handleTab(tab.id)}
              className={`flex shrink-0 items-center gap-2 whitespace-nowrap rounded-lg px-3.5 py-2 text-xs font-medium transition-colors duration-150 ${
                active
                  ? 'bg-[#0B3D2E] text-white shadow-sm dark:bg-[#2DBF91] dark:text-[#06241B]'
                  : 'text-muted-foreground hover:bg-card/60 hover:text-foreground'
              }`}
            >
              <Icon className="h-3.5 w-3.5 shrink-0" />
              <span>{tab.label}</span>
            </button>
          );
        })}
      </div>

      <div className="grid gap-6 p-4 sm:gap-8 sm:p-8 lg:grid-cols-5 lg:items-center">
        <div className="min-w-0 lg:col-span-2">
          <p className="text-xs font-medium text-[#16875D] dark:text-[#2DBF91]">
            Interactive Preview · Illustrative Structure
          </p>
          <h3 className="mt-2 text-lg font-semibold tracking-tight text-foreground sm:text-xl">{current.title}</h3>
          <p className="mt-2.5 text-sm leading-relaxed text-muted-foreground">{current.description}</p>
          <div className="mt-5 rounded-lg border border-border bg-background p-3.5 text-xs leading-relaxed text-muted-foreground">
            <span className="font-semibold text-foreground">{current.rows[selectedRow]?.[0]}: </span>
            {current.notes[selectedRow]}
          </div>
        </div>

        <div className="min-w-0 overflow-hidden rounded-xl border border-border bg-background lg:col-span-3">
          <div className="flex flex-wrap items-center justify-between gap-x-2 gap-y-0.5 border-b border-border bg-card px-3.5 py-2.5 text-xs font-medium text-muted-foreground sm:px-4">
            <span>VITTVEDA Workspace · {current.label}</span>
            <span className="font-mono text-[11px]">Click row to inspect</span>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="border-b border-border bg-muted/35 text-muted-foreground">
                <tr>
                  {current.columns.map((c) => (
                    <th key={c} className="whitespace-nowrap px-3 py-2.5 font-semibold sm:px-4">{c}</th>
                  ))}
                </tr>
              </thead>
              <tbody className="divide-y divide-border/80">
                {current.rows.map((r, i) => {
                  const isSelected = i === selectedRow;
                  return (
                    <tr
                      key={i}
                      onClick={() => setSelectedRow(i)}
                      className={`cursor-pointer transition-colors duration-100 ${
                        isSelected ? 'bg-[#E5F7F0]/70 dark:bg-[#2DBF91]/15' : 'hover:bg-accent/40'
                      }`}
                    >
                      {r.map((cell, ci) => (
                        <td
                          key={ci}
                          className={`whitespace-nowrap px-3 py-3 tabular-nums sm:px-4 ${
                            ci === 0
                              ? 'font-semibold text-foreground'
                              : ci === r.length - 1 && isSelected
                              ? 'font-medium text-[#0B3D2E] dark:text-[#2DBF91]'
                              : 'text-muted-foreground'
                          }`}
                        >
                          {cell}
                        </td>
                      ))}
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>
      </div>
    </div>
  );
}
