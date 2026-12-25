'use client';

import { useState } from 'react';
import { AlertTriangle, CheckCircle2, FileScan, Loader2, ShieldAlert, Upload } from 'lucide-react';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { Checkbox } from '@/components/ui/checkbox';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import {
  CHECKLIST_LOAN_CATEGORIES,
  DEFAULT_DOCUMENT_CHECKLISTS,
  type DocumentExtractionResponse,
} from '@/lib/document-extraction';
import { useAuth } from '@/lib/auth-context';

const FIELD_LABELS: Record<string, string> = {
  customer_name: 'Customer Name',
  date_of_birth: 'Date of Birth',
  state: 'State',
  city: 'City',
  pincode: 'Pincode',
  pan_masked: 'PAN (Masked)',
  aadhaar_masked: 'Aadhaar (Masked)',
  employment_type: 'Employment Type',
  company_name: 'Employer / Company',
  business_name: 'Business Name',
  business_type: 'Business Type',
  monthly_net_salary: 'Monthly Net Salary (INR)',
  monthly_gross_salary: 'Monthly Gross Salary (INR)',
  annual_income: 'Annual Income (INR)',
  business_turnover: 'Business Turnover (INR)',
  net_profit: 'Net Profit (INR)',
  monthly_banking_turnover: 'Monthly Banking Turnover (INR)',
  salary_account_bank: 'Salary / Primary Bank',
  bank_account_masked: 'Bank Account (Masked)',
  existing_emi: 'Existing Monthly EMI (INR)',
  total_outstanding_loans: 'Total Outstanding Loans (INR)',
  itr_filed: 'ITR Filed',
  gst_registered: 'GST Registered',
  cibil_score: 'CIBIL Score',
  property_location: 'Property Location',
  property_type: 'Property Type',
  property_market_value: 'Property Market Value (INR)',
  property_ownership_status: 'Property Ownership',
};

export function AiDocumentClassifier({ defaultLoanCategory = 'Personal Loan' }: { defaultLoanCategory?: string }) {
  const { apiFetch } = useAuth();
  const initialCat = CHECKLIST_LOAN_CATEGORIES.includes(
    defaultLoanCategory as (typeof CHECKLIST_LOAN_CATEGORIES)[number]
  )
    ? defaultLoanCategory
    : 'Personal Loan';

  const [loanCategory, setLoanCategory] = useState(initialCat);
  const [files, setFiles] = useState<File[]>([]);
  const [consent, setConsent] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [result, setResult] = useState<DocumentExtractionResponse | null>(null);
  const [verifiedKeys, setVerifiedKeys] = useState<Record<string, boolean>>({});

  async function runClassification() {
    if (files.length === 0) {
      setError('Select at least one PDF, JPG, PNG, or WEBP file.');
      return;
    }
    if (!consent) {
      setError('Confirm customer consent before running OCR classification.');
      return;
    }
    setLoading(true);
    setError(null);
    setVerifiedKeys({});
    try {
      const formData = new FormData();
      formData.append('consent', 'true');
      formData.append('loan_category', loanCategory);
      const mandatory = DEFAULT_DOCUMENT_CHECKLISTS[loanCategory]?.mandatory || [];
      formData.append('mandatory_documents', JSON.stringify(mandatory));
      files.forEach((f) => formData.append('files', f));

      // Reuses existing server-side OCR, magic-byte validation, and PII masking endpoint
      const res = await apiFetch('/api/documents/extract', {
        method: 'POST',
        body: formData,
      });
      const json = await res.json().catch(() => ({}));
      if (!res.ok) {
        setError(json?.error || 'Could not classify uploaded documents.');
        return;
      }
      setResult(json as DocumentExtractionResponse);
    } catch {
      setError('Network error while classifying documents.');
    } finally {
      setLoading(false);
    }
  }

  const nonEmptyFields = result
    ? Object.entries(result.extracted_fields).filter(([, v]) => v !== null && v !== undefined && v !== '')
    : [];

  return (
    <Card className="border-border">
      <CardHeader>
        <CardTitle className="flex items-center gap-2 text-base">
          <FileScan className="h-4 w-4 text-[#16875D] dark:text-[#2DBF91]" />
          AI Document Classification &amp; OCR Review
        </CardTitle>
        <CardDescription className="text-xs">
          Automatically identifies PAN, Aadhaar, Bank Statements, Salary Slips, ITR, Business Proof, Property &amp; Financial documents. Sensitive IDs are masked and nothing overwrites verified customer data without human review.
        </CardDescription>
      </CardHeader>
      <CardContent className="space-y-4">
        <div className="grid gap-3 sm:grid-cols-3">
          <div>
            <Label className="text-xs">Loan Category Checklist</Label>
            <Select value={loanCategory} onValueChange={setLoanCategory}>
              <SelectTrigger className="mt-1 h-9 text-xs"><SelectValue /></SelectTrigger>
              <SelectContent>
                {CHECKLIST_LOAN_CATEGORIES.map((c) => (
                  <SelectItem key={c} value={c}>{c}</SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
          <div className="sm:col-span-2">
            <Label className="text-xs">Upload Documents (PDF / JPG / PNG / WEBP · up to 10 files)</Label>
            <Input
              type="file"
              multiple
              accept=".pdf,.jpg,.jpeg,.png,.webp"
              className="mt-1 h-9 text-xs"
              onChange={(e) => setFiles(Array.from(e.target.files || []).slice(0, 10))}
            />
          </div>
        </div>

        <label className="flex cursor-pointer items-start gap-2 rounded-md border border-border bg-muted/30 p-2.5 text-xs">
          <Checkbox checked={consent} onCheckedChange={(v) => setConsent(v === true)} className="mt-0.5" />
          <span className="text-muted-foreground">
            I confirm customer consent to run temporary server-side OCR classification. Full PAN, Aadhaar, and bank account numbers are masked automatically and never saved over verified records.
          </span>
        </label>

        <Button
          onClick={runClassification}
          disabled={loading || files.length === 0 || !consent}
          className="bg-[#0B3D2E] text-white hover:bg-[#073629] dark:bg-[#2DBF91] dark:text-[#06241B] dark:hover:bg-[#25AD82]"
        >
          {loading ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : <Upload className="mr-2 h-4 w-4" />}
          Classify &amp; Extract ({files.length} file{files.length === 1 ? '' : 's'})
        </Button>

        {error ? (
          <div className="rounded-md border border-destructive/30 bg-destructive/10 px-3 py-2 text-xs text-destructive">
            {error}
          </div>
        ) : null}

        {result ? (
          <div className="space-y-4 rounded-lg border border-border bg-background p-4">
            <div>
              <div className="mb-2 text-xs font-semibold text-foreground">Detected Document Types</div>
              <div className="space-y-2">
                {result.documents.map((doc, idx) => (
                  <div key={`${doc.file_name}-${idx}`} className="flex flex-wrap items-start justify-between gap-2 rounded-md border border-border p-2.5 text-xs">
                    <div>
                      <div className="font-medium text-foreground">{doc.file_name}</div>
                      {doc.summary ? <div className="mt-0.5 text-muted-foreground">{doc.summary}</div> : null}
                    </div>
                    <div className="flex items-center gap-1.5">
                      <Badge variant="secondary" className="text-[10px]">{doc.detected_type}</Badge>
                      <Badge variant="outline" className="text-[10px] capitalize">{doc.confidence}</Badge>
                    </div>
                  </div>
                ))}
              </div>
            </div>

            {nonEmptyFields.length > 0 ? (
              <div>
                <div className="mb-1 flex items-center justify-between gap-2">
                  <span className="text-xs font-semibold text-foreground">Extracted Fields (Human Verification Required)</span>
                  <span className="text-[11px] text-muted-foreground">
                    {Object.values(verifiedKeys).filter(Boolean).length} / {nonEmptyFields.length} checked
                  </span>
                </div>
                <div className="grid gap-2 sm:grid-cols-2">
                  {nonEmptyFields.map(([key, val]) => (
                    <label
                      key={key}
                      className={`flex cursor-pointer items-center justify-between gap-2 rounded-md border px-3 py-2 text-xs transition-colors ${
                        verifiedKeys[key] ? 'border-[#2DBF91]/50 bg-[#2DBF91]/5' : 'border-border'
                      }`}
                    >
                      <div className="min-w-0">
                        <div className="text-[10px] text-muted-foreground">{FIELD_LABELS[key] || key}</div>
                        <div className="truncate font-mono font-medium text-foreground">
                          {typeof val === 'boolean' ? (val ? 'Yes' : 'No') : String(val)}
                        </div>
                      </div>
                      <Checkbox
                        checked={Boolean(verifiedKeys[key])}
                        onCheckedChange={(v) => setVerifiedKeys((prev) => ({ ...prev, [key]: v === true }))}
                      />
                    </label>
                  ))}
                </div>
              </div>
            ) : null}

            {result.conflicts.length > 0 ? (
              <div className="rounded-md border border-amber-300 bg-amber-50 p-3 text-xs text-amber-900 dark:border-amber-700/40 dark:bg-amber-950/30 dark:text-amber-200">
                <div className="flex items-center gap-1.5 font-semibold">
                  <AlertTriangle className="h-3.5 w-3.5" /> Conflicts Detected Across Documents
                </div>
                <ul className="mt-1 space-y-1 text-[11px]">
                  {result.conflicts.map((c, idx) => (
                    <li key={`${c.field}-${idx}`}>
                      <strong>{c.label}:</strong> {c.values.map((v) => `${v.value} (${v.source_document})`).join(' vs ')}
                    </li>
                  ))}
                </ul>
              </div>
            ) : null}

            {result.missing_mandatory_documents.length > 0 ? (
              <div className="rounded-md border border-border bg-muted/30 p-3 text-xs">
                <div className="flex items-center gap-1.5 font-semibold text-foreground">
                  <ShieldAlert className="h-3.5 w-3.5 text-amber-600" /> Missing Mandatory Documents ({loanCategory})
                </div>
                <ul className="mt-1 list-disc space-y-0.5 pl-4 text-[11px] text-muted-foreground">
                  {result.missing_mandatory_documents.map((m) => (
                    <li key={m}>{m}</li>
                  ))}
                </ul>
              </div>
            ) : (
              <div className="flex items-center gap-1.5 text-xs font-medium text-[#16875D] dark:text-[#2DBF91]">
                <CheckCircle2 className="h-4 w-4" /> Mandatory checklist documents appear covered for {loanCategory}.
              </div>
            )}

            <p className="text-[11px] text-muted-foreground">
              Review each value carefully against original documents. Nothing is automatically saved to or overwritten in the customer profile.
            </p>
          </div>
        ) : null}
      </CardContent>
    </Card>
  );
}
