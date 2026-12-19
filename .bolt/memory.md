# Project memory

## Product intent & audience

- **Vidhata Finance**: production-grade Indian DSA business management platform (CRM + loan calculators + lender recommendations + sales management).
- Phase 1 done: customer loan profile → financial analysis (FOIR, DTI, EMI, LTV, repayment capacity) → lender eligibility match → scored ranked recommendations. 84 lenders, 211 product policies.
- Strict tier separation: actual lender policy vs estimated suitability vs approval probability. No fabricated approval percentages; missing policy fields → "Manual Verification Required", never auto-reject.
- **CRM**: leads pipeline, customer profiles, call/meeting logs, follow-ups, documents, duplicate detection (mobile/email), 12 loan calculators integrated (prefill, save-to-customer, find-banks, follow-up scheduling).
- **No login system (user's explicit request)**: open access to every screen; Management Dashboard works without role checks. Salesperson personal dashboard, notifications center, and Employees page were removed (they depended on per-person accounts). Database account tables remain but unused. Login can be rebuilt later if the user changes their mind.

## Brand personality & voice

- Professional, trustworthy fintech tone; explainability mandatory (reasons, risks, score breakdowns, data freshness).
- Simple and fast for salespeople during live customer calls; prominent overdue signals.

## Visual design & UX direction

- Premium fintech SaaS: navy + white with green accents, clean typography, modern cards, readable tables, responsive. Extend, never redesign, existing site.
- Top navigation (no sign-in button or user info): Dashboard, Customers, Smart CRM (Leads, Pipeline, Follow-ups, Call History, Meetings), Loan Calculators (12), Bank Database, Loan Applications, Reports & Analytics, Settings.
- Follow-ups: Today/Overdue/Upcoming/Completed; overdue highlighted; mark-completed with outcome recording.
- KPI progress bars (Target/Actual/Remaining/% with Achieved / On Track / Behind / Not Started statuses); leaderboards with daily/weekly/monthly/yearly switches; CSV/Excel export.
- Every screen needs loading, success, empty, and error states.

## Decisions, constraints & rationale

- Stack: Next.js App Router, TypeScript, Tailwind, shadcn/ui, lucide-react; Supabase + PostgreSQL. Server Components default; `"use client"` only where hooks used.
- CRM tables: leads, customer_profiles, lead_assignments, lead_status_history, call_logs, meeting_logs, follow_up_reminders, customer_documents, calculator_history, loan_applications, salesperson_targets/performance, crm_activity_logs, plus legacy auth tables (unused). Reuse, don't duplicate.
- Auth fully removed: sign-in page, password-setup pages, admin setup, account API routes, and route guards deleted; middleware redirects removed. All screens publicly accessible.
- CRM features that had per-user assignment still function; treat user/assignee context as open/no-session.
- Customer documents in private Supabase storage; short-lived secure download links only.
- Suitability score 0–100, deterministic rule-based with configurable weights; LLM/RAG reserved for explanations and Phase 2 policy extraction only.
- Prior fixes: upgraded `@radix-ui/react-progress` for minified-chunk build error; one lookup RPC recreated due to shape conflict. Last state: typecheck + production build passing after auth removal.

## Open questions & assumptions

- Without auth, sensitive data (CRM, documents, commissions) is publicly reachable — confirm the user accepts this or plan lightweight protection later.
- Per-employee KPI targets, lead reassignment UI, automatic notification triggers, and commission rate/payout-rule configuration UI not built; team-based scoping is moot without auth.
- No authenticated admin access for Policy Updates yet; needed before launch.
- Geographic serviceability per lender not implemented; scoring weights are initial suggestions.
- Phase 2 (live lender data, PDF extraction) must respect ToS/rate limits with honest failure states; seeded application links need periodic revalidation.
- Optional: `SUPABASE_SERVICE_ROLE_KEY` as a Bolt secret could unlock notifications, but nothing is blocked on it.