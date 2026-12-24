'use client';

import { useState, type FormEvent } from 'react';
import { CheckCircle2, Loader2 } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Textarea } from '@/components/ui/textarea';

interface EnquiryFormProps {
  enquiryType: 'contact' | 'demo' | 'support';
  submitLabel: string;
  showPreferredDate?: boolean;
  showTeamSize?: boolean;
  showCompany?: boolean;
  subjectPlaceholder?: string;
  messageLabel?: string;
  messagePlaceholder?: string;
}

export function EnquiryForm({
  enquiryType, submitLabel, showPreferredDate = false, showTeamSize = false, showCompany = true,
  subjectPlaceholder = 'How can we help?', messageLabel = 'Message',
  messagePlaceholder = 'Tell us about your agency workflow and what you want to streamline.',
}: EnquiryFormProps) {
  const [fullName, setFullName] = useState('');
  const [email, setEmail] = useState('');
  const [phone, setPhone] = useState('');
  const [companyName, setCompanyName] = useState('');
  const [teamSize, setTeamSize] = useState('');
  const [preferredDate, setPreferredDate] = useState('');
  const [subject, setSubject] = useState('');
  const [message, setMessage] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [submittedRef, setSubmittedRef] = useState<string | null>(null);

  async function handleSubmit(e: FormEvent) {
    e.preventDefault(); setError(null); setSubmitting(true);
    try {
      const res = await fetch('/api/public/enquiry', {
        method: 'POST', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ enquiry_type: enquiryType, full_name: fullName.trim(), email: email.trim(), phone: phone.trim() || undefined, company_name: companyName.trim() || undefined, team_size: teamSize.trim() || undefined, preferred_date: preferredDate || undefined, subject: subject.trim() || undefined, message: message.trim() || undefined }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) { setError(data?.error || 'Could not submit your request.'); return; }
      setSubmittedRef(data?.reference_id || 'Submitted');
      setFullName(''); setEmail(''); setPhone(''); setCompanyName(''); setTeamSize(''); setPreferredDate(''); setSubject(''); setMessage('');
    } catch { setError('Network error. Please try again in a moment.'); }
    finally { setSubmitting(false); }
  }

  if (submittedRef) {
    return (
      <div className="rounded-lg border border-[#16A36A]/30 bg-[#16875D]/5 p-6 text-center">
        <CheckCircle2 className="mx-auto h-9 w-9 text-[#16875D] dark:text-[#2DBF91]" />
        <h3 className="mt-3 text-lg font-semibold text-foreground">Request received</h3>
        <p className="mt-1.5 text-sm text-muted-foreground">Thank you for reaching out. Our team will review your request and respond shortly.</p>
        <p className="mt-2 font-mono text-xs text-muted-foreground">Reference: {submittedRef}</p>
        <Button type="button" variant="outline" size="sm" className="mt-5" onClick={() => setSubmittedRef(null)}>Submit another request</Button>
      </div>
    );
  }

  return (
    <form onSubmit={handleSubmit} className="space-y-4">
      <div className="grid gap-4 sm:grid-cols-2">
        <div className="space-y-1.5"><Label htmlFor={`${enquiryType}-name`}>Full Name *</Label><Input id={`${enquiryType}-name`} required value={fullName} onChange={(e) => setFullName(e.target.value)} placeholder="e.g. Rajesh Kulkarni" /></div>
        <div className="space-y-1.5"><Label htmlFor={`${enquiryType}-email`}>Work Email *</Label><Input id={`${enquiryType}-email`} type="email" required value={email} onChange={(e) => setEmail(e.target.value)} placeholder="you@agency.in" /></div>
      </div>
      <div className="grid gap-4 sm:grid-cols-2">
        <div className="space-y-1.5"><Label htmlFor={`${enquiryType}-phone`}>Mobile Number</Label><Input id={`${enquiryType}-phone`} type="tel" value={phone} onChange={(e) => setPhone(e.target.value.replace(/[^\d+\s-]/g, '').slice(0, 15))} placeholder="+91 98XXXXXXXX" /></div>
        {showCompany ? <div className="space-y-1.5"><Label htmlFor={`${enquiryType}-company`}>Agency / Company Name</Label><Input id={`${enquiryType}-company`} value={companyName} onChange={(e) => setCompanyName(e.target.value)} placeholder="e.g. Apex Finserve" /></div> : null}
      </div>
      {showTeamSize || showPreferredDate ? (
        <div className="grid gap-4 sm:grid-cols-2">
          {showTeamSize ? <div className="space-y-1.5"><Label htmlFor={`${enquiryType}-team`}>Team Size</Label><Input id={`${enquiryType}-team`} value={teamSize} onChange={(e) => setTeamSize(e.target.value)} placeholder="e.g. 10–25 advisors" /></div> : null}
          {showPreferredDate ? <div className="space-y-1.5"><Label htmlFor={`${enquiryType}-date`}>Preferred Demo Date</Label><Input id={`${enquiryType}-date`} type="date" value={preferredDate} onChange={(e) => setPreferredDate(e.target.value)} /></div> : null}
        </div>
      ) : null}
      <div className="space-y-1.5"><Label htmlFor={`${enquiryType}-subject`}>Subject</Label><Input id={`${enquiryType}-subject`} value={subject} onChange={(e) => setSubject(e.target.value)} placeholder={subjectPlaceholder} /></div>
      <div className="space-y-1.5"><Label htmlFor={`${enquiryType}-message`}>{messageLabel}</Label><Textarea id={`${enquiryType}-message`} rows={4} value={message} onChange={(e) => setMessage(e.target.value)} placeholder={messagePlaceholder} /></div>
      {error ? <p className="rounded-md border border-destructive/30 bg-destructive/10 px-3 py-2 text-xs text-destructive">{error}</p> : null}
      <Button type="submit" disabled={submitting} className="w-full bg-[#0B3D2E] text-white hover:bg-[#073629] dark:bg-[#2DBF91] dark:text-[#06241B] dark:hover:bg-[#25AD82] sm:w-auto sm:px-7">{submitting ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : null}{submitLabel}</Button>
    </form>
  );
}
