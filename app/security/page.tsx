import { KeyRound, Lock, ShieldCheck, UserCheck } from 'lucide-react';

const SAFEGUARDS = [
  { icon: Lock, title: 'Server-Enforced Authentication', description: 'Every private CRM, analytics, employee management, and Super Admin API route validates authenticated session tokens on the server before returning data.' },
  { icon: ShieldCheck, title: 'PostgreSQL Row Level Security', description: 'Workspace tables use Supabase PostgreSQL RLS policies to isolate agency data, staff roles, commission records, and audit logs at the database layer.' },
  { icon: KeyRound, title: 'Protected Credentials & API Keys', description: 'User passwords are stored as bcrypt hashes inside Supabase Auth. Sensitive server keys such as AI extraction credentials remain strictly server-side.' },
  { icon: UserCheck, title: 'Role-Based Access & Password Controls', description: 'Unique employee Login IDs, forced password changes on first sign-in, admin-only configuration consoles, and per-user report export permissions prevent unauthorized access.' },
];

export default function SecurityPage() {
  return (
    <div className="bg-background">
      <section className="border-b border-border bg-card"><div className="mx-auto max-w-5xl px-4 py-16 sm:px-6 lg:px-8"><p className="text-xs font-semibold uppercase tracking-widest text-[#16875D] dark:text-[#2DBF91]">Security Architecture</p><h1 className="mt-2.5 max-w-3xl text-3xl font-bold tracking-tight text-foreground sm:text-4xl">Practical security safeguards built into the application layer</h1><p className="mt-4 max-w-2xl text-base text-muted-foreground">Vidhata Finance is designed around least-privilege access, encrypted password handling, and strict separation between public marketing pages and authenticated agency operations.</p></div></section>
      <section className="mx-auto max-w-5xl px-4 py-14 sm:px-6 lg:px-8">
        <div className="grid gap-6 md:grid-cols-2">{SAFEGUARDS.map((item) => <div key={item.title} className="rounded-xl border border-border bg-card p-6"><item.icon className="h-5 w-5 text-[#16875D] dark:text-[#2DBF91]" /><h2 className="mt-3 text-base font-semibold text-foreground">{item.title}</h2><p className="mt-2 text-sm leading-relaxed text-muted-foreground">{item.description}</p></div>)}</div>
        <div className="mt-12 rounded-xl border border-border bg-card p-6 sm:p-8"><h2 className="text-lg font-semibold text-foreground">Data Handling Practices</h2><ul className="mt-4 space-y-2.5 text-sm text-muted-foreground"><li>• Public pages never query or expose private leads, employee records, financials, or reports.</li><li>• Standard analytics exports exclude sensitive customer phone numbers and PAN identifiers.</li><li>• Administrative actions such as account and configuration updates are recorded in audit logs.</li><li>• External bank product links open safely in a new tab with <code className="font-mono text-xs text-foreground">rel=&quot;noopener noreferrer&quot;</code>.</li></ul><p className="mt-6 border-t border-border pt-4 text-xs text-muted-foreground">Note: This page documents implemented application-level safeguards only and does not claim third-party security certifications unless formally obtained and published.</p></div>
      </section>
    </div>
  );
}
