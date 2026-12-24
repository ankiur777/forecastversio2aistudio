import { Mail, MapPin, MessageSquare } from 'lucide-react';
import { EnquiryForm } from '@/components/marketing/enquiry-form';

export default function ContactPage() {
  return (
    <div className="bg-background">
      <section className="border-b border-border bg-card">
        <div className="mx-auto max-w-6xl px-4 py-14 sm:px-6 lg:px-8">
          <p className="text-xs font-semibold uppercase tracking-widest text-[#16875D] dark:text-[#2DBF91]">Contact Us</p>
          <h1 className="mt-2.5 text-3xl font-bold tracking-tight text-foreground sm:text-4xl">Talk with our team</h1>
          <p className="mt-3 max-w-2xl text-base text-muted-foreground">Have questions about plans, onboarding your existing team, or migrating leads from spreadsheets? Send us a message and our team will follow up promptly.</p>
        </div>
      </section>
      <section className="mx-auto max-w-6xl px-4 py-14 sm:px-6 lg:px-8">
        <div className="grid gap-10 lg:grid-cols-3">
          <div className="space-y-6">
            <div className="rounded-xl border border-border bg-card p-5"><Mail className="h-5 w-5 text-[#16875D] dark:text-[#2DBF91]" /><h2 className="mt-3 text-sm font-semibold text-foreground">Sales & Partnerships</h2><p className="mt-1 text-xs text-muted-foreground">Use the enquiry form for plan quotations, enterprise deployments, or custom integrations.</p></div>
            <div className="rounded-xl border border-border bg-card p-5"><MessageSquare className="h-5 w-5 text-[#16875D] dark:text-[#2DBF91]" /><h2 className="mt-3 text-sm font-semibold text-foreground">Customer Support</h2><p className="mt-1 text-xs text-muted-foreground">Existing agencies can also browse setup articles and troubleshooting guides inside the Help Centre.</p></div>
            <div className="rounded-xl border border-border bg-card p-5"><MapPin className="h-5 w-5 text-foreground" /><h2 className="mt-3 text-sm font-semibold text-foreground">Coverage</h2><p className="mt-1 text-xs text-muted-foreground">Serving DSA agencies and loan advisory teams across India.</p></div>
          </div>
          <div className="rounded-xl border border-border bg-card p-6 sm:p-8 lg:col-span-2">
            <h2 className="text-lg font-semibold text-foreground">Send an enquiry</h2>
            <p className="mb-6 mt-1 text-xs text-muted-foreground">Submissions are saved directly to our platform enquiry queue for fast follow-up.</p>
            <EnquiryForm enquiryType="contact" submitLabel="Send Message" />
          </div>
        </div>
      </section>
    </div>
  );
}
