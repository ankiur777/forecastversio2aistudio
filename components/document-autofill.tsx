'use client';

import { useEffect, useRef, useState } from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  FileText,
  FileUp,
  Info,
  Loader2,
  ShieldCheck,
  Sparkles,
  Trash2,
  Upload,
} from 'lucide-react';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { Checkbox } from '@/components/ui/checkbox';
import { Label } from '@/components/ui/label';
import { Progress } from '@/components/ui/progress';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Alert, AlertDescription, AlertTitle } from '@/components/ui/alert';
import { getSupabase } from '@/lib/supabase';
import { useAuth } from '@/lib/auth-context';
import {
  ALLOWED_UPLOAD_MIME_TYPES,
  CHECKLIST_LOAN_CATEGORIES,
  DEFAULT_DOCUMENT_CHECKLISTS,
  DEFAULT_RETENTION_POLICY,
  MAX_FILE_SIZE_BYTES,
  MAX_UPLOAD_FILES,
  loadDocumentChecklists,
  loadRetentionPolicy,
  safeStorageFilename,
  type DocumentChecklistsConfig,
  type DocumentExtractionResponse,
  type DocumentRetentionPolicy,
  type FieldSourceStatus,
  type UploadedDocumentRecord,
} from '@/lib/document-extraction';

const ACCEPT_ATTR = ALLOWED_UPLOAD_MIME_TYPES.join(',');

export function FieldStatusBadge({ status }: { status?: FieldSourceStatus }) {
  if (!status) return null;
  if (status === 'extracted') {
    return (
      <span className="ml-1.5 inline-flex items-center rounded bg-emerald-50 px-1.5 py-0.5 text-[10px] font-medium text-[#16875D] dark:text-[#2DBF91] ring-1 ring-inset ring-emerald-200">
        Extracted
      </span>
    );
  }
  if (status === 'verified') {
    return (
      <span className="ml-1.5 inline-flex items-center rounded bg-sky-50 px-1.5 py-0.5 text-[10px] font-medium text-sky-700 ring-1 ring-inset ring-sky-200">
        Verified
      </span>
    );
  }
  if (status === 'manual') {
    return (
      <span className="ml-1.5 inline-flex items-center rounded bg-muted px-1.5 py-0.5 text-[10px] font-medium text-slate-600 ring-1 ring-inset ring-slate-200">
        Manual
      </span>
    );
  }
  if (status === 'conflict') {
    return (
      <span className="ml-1.5 inline-flex items-center rounded bg-amber-50 px-1.5 py-0.5 text-[10px] font-medium text-amber-800 ring-1 ring-inset ring-amber-300">
        Conflict — Verify
      </span>
    );
  }
  return (
    <span className="ml-1.5 inline-flex items-center rounded bg-red-50 px-1.5 py-0.5 text-[10px] font-medium text-red-700 ring-1 ring-inset ring-red-200">
      Missing
    </span>
  );
}

type Props = {
  selectedLoanCategory: string;
  onLoanCategoryChange: (category: string) => void;
  leadId?: string | null;
  leadName?: string | null;
  onExtractionComplete: (payload: {
    extraction: DocumentExtractionResponse;
    loanCategory: string;
    uploadedDocs: UploadedDocumentRecord[];
    consentGivenAt: string;
  }) => void;
  onUploadedDocsChange?: (docs: UploadedDocumentRecord[]) => void;
};

type QueuedFile = {
  id: string;
  file: File;
  category: string;
  storagePath?: string;
  dbDocId?: string;
  storedInBucket?: boolean;
};

function formatFileSize(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${Math.round(bytes / 1024)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

export function DocumentAutofill({
  selectedLoanCategory,
  onLoanCategoryChange,
  leadId,
  leadName,
  onExtractionComplete,
  onUploadedDocsChange,
}: Props) {
  const { apiFetch } = useAuth();
  const inputRef = useRef<HTMLInputElement | null>(null);
  const [checklists, setChecklists] = useState<DocumentChecklistsConfig>(DEFAULT_DOCUMENT_CHECKLISTS);
  const [retention, setRetention] = useState<DocumentRetentionPolicy>(DEFAULT_RETENTION_POLICY);
  const [queued, setQueued] = useState<QueuedFile[]>([]);
  const [consent, setConsent] = useState(false);
  const [dragActive, setDragActive] = useState(false);
  const [processing, setProcessing] = useState(false);
  const [progress, setProgress] = useState(0);
  const [error, setError] = useState<string | null>(null);
  const [statusMessage, setStatusMessage] = useState<string | null>(null);
  const [deletingId, setDeletingId] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    (async () => {
      const [loadedChecklists, loadedRetention] = await Promise.all([
        loadDocumentChecklists(),
        loadRetentionPolicy(),
      ]);
      if (!active) return;
      setChecklists(loadedChecklists);
      setRetention(loadedRetention);
    })();
    return () => {
      active = false;
    };
  }, []);

  const currentChecklist =
    checklists[selectedLoanCategory] ||
    DEFAULT_DOCUMENT_CHECKLISTS[selectedLoanCategory] ||
    DEFAULT_DOCUMENT_CHECKLISTS['Personal Loan'];

  function addFiles(incoming: FileList | File[]) {
    setError(null);
    setStatusMessage(null);
    const list = Array.from(incoming);
    if (list.length === 0) return;

    const next: QueuedFile[] = [...queued];
    const rejected: string[] = [];

    for (const file of list) {
      if (next.length >= MAX_UPLOAD_FILES) {
        rejected.push(`Limit reached (max ${MAX_UPLOAD_FILES} files).`);
        break;
      }
      if (!ALLOWED_UPLOAD_MIME_TYPES.includes(file.type.toLowerCase() as (typeof ALLOWED_UPLOAD_MIME_TYPES)[number])) {
        rejected.push(`${file.name}: unsupported format (use PDF, JPG, PNG, or WEBP).`);
        continue;
      }
      if (file.size > MAX_FILE_SIZE_BYTES) {
        rejected.push(`${file.name}: exceeds 10 MB limit.`);
        continue;
      }
      const duplicate = next.some(q => q.file.name === file.name && q.file.size === file.size);
      if (duplicate) continue;
      next.push({
        id: `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
        file,
        category: currentChecklist.mandatory[0] || 'Supporting Document',
      });
    }

    setQueued(next);
    if (rejected.length > 0) setError(rejected.join(' '));
  }

  async function removeQueuedFile(item: QueuedFile) {
    setDeletingId(item.id);
    setError(null);
    try {
      const supabase = getSupabase();
      if (supabase && item.storagePath) {
        await supabase.storage.from('customer-documents').remove([item.storagePath]);
      }
      if (supabase && item.dbDocId) {
        await supabase.from('customer_documents').delete().eq('id', item.dbDocId);
      }
      const updated = queued.filter(q => q.id !== item.id);
      setQueued(updated);
      onUploadedDocsChange?.(
        updated.map(q => ({
          id: q.dbDocId,
          file_name: q.file.name,
          category: q.category,
          storage_path: q.storagePath,
          uploaded_at: new Date().toISOString(),
          size_bytes: q.file.size,
        }))
      );
      setStatusMessage(`Removed "${item.file.name}"${item.storedInBucket ? ' and deleted from private storage.' : '.'}`);
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Could not delete document.');
    } finally {
      setDeletingId(null);
    }
  }

  async function handleDeleteAllStored() {
    setError(null);
    const supabase = getSupabase();
    if (supabase) {
      const paths = queued.map(q => q.storagePath).filter((p): p is string => !!p);
      const ids = queued.map(q => q.dbDocId).filter((id): id is string => !!id);
      if (paths.length > 0) {
        await supabase.storage.from('customer-documents').remove(paths);
      }
      if (ids.length > 0) {
        await supabase.from('customer_documents').delete().in('id', ids);
      }
    }
    setQueued([]);
    onUploadedDocsChange?.([]);
    setStatusMessage('All uploaded documents have been cleared.');
  }

  async function runExtraction() {
    setError(null);
    setStatusMessage(null);

    if (!consent) {
      setError('Please confirm customer consent before extracting information from documents.');
      return;
    }
    if (queued.length === 0) {
      setError('Please upload at least one PDF or image document to continue.');
      return;
    }

    setProcessing(true);
    setProgress(15);

    try {
      const supabase = getSupabase();
      const uploadedMeta: UploadedDocumentRecord[] = [];
      const updatedQueue = [...queued];

      // Store documents privately in Supabase when linked to a CRM lead
      if (supabase && leadId) {
        setStatusMessage('Uploading documents to private customer storage...');
        for (let i = 0; i < updatedQueue.length; i++) {
          const item = updatedQueue[i];
          if (item.storedInBucket && item.storagePath) {
            uploadedMeta.push({
              id: item.dbDocId,
              file_name: item.file.name,
              category: item.category,
              storage_path: item.storagePath,
              uploaded_at: new Date().toISOString(),
              size_bytes: item.file.size,
            });
            continue;
          }
          const storagePath = `customer-docs/${leadId}/${Date.now()}-${safeStorageFilename(item.file.name)}`;
          const { error: upErr } = await supabase.storage
            .from('customer-documents')
            .upload(storagePath, item.file, { upsert: false, contentType: item.file.type });

          if (!upErr) {
            const { data: inserted } = await supabase
              .from('customer_documents')
              .insert({
                lead_id: leadId,
                file_name: item.file.name,
                storage_path: storagePath,
                category: item.category,
                uploaded_by: 'forecast-autofill',
              })
              .select('id')
              .maybeSingle();

            updatedQueue[i] = {
              ...item,
              storagePath,
              dbDocId: inserted?.id,
              storedInBucket: true,
            };
            uploadedMeta.push({
              id: inserted?.id,
              file_name: item.file.name,
              category: item.category,
              storage_path: storagePath,
              uploaded_at: new Date().toISOString(),
              size_bytes: item.file.size,
            });
          }
        }
        setQueued(updatedQueue);
        onUploadedDocsChange?.(uploadedMeta);
      }

      setProgress(40);
      setStatusMessage('Reading documents and extracting loan eligibility details...');

      const fd = new FormData();
      fd.append('consent', 'true');
      fd.append('loan_category', selectedLoanCategory);
      fd.append('mandatory_documents', JSON.stringify(currentChecklist.mandatory));
      for (const item of updatedQueue) {
        fd.append('files', item.file);
      }

      const res = await apiFetch('/api/documents/extract', {
        method: 'POST',
        body: fd,
      });

      setProgress(85);

      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        throw new Error(data?.error || `Document extraction failed (HTTP ${res.status}).`);
      }

      const extraction = data as DocumentExtractionResponse;

      // Record extraction event on linked CRM lead timeline (no raw sensitive IDs)
      if (supabase && leadId) {
        const maskedNote = [
          `AI document extraction completed for ${selectedLoanCategory}.`,
          `Files processed: ${extraction.documents.length}.`,
          extraction.conflicts.length > 0
            ? `Conflicts flagged for review: ${extraction.conflicts.length}.`
            : 'No conflicting values detected.',
        ].join(' ');
        await supabase.from('crm_activity_logs').insert({
          lead_id: leadId,
          activity_type: 'Document Auto-Fill Completed',
          description: maskedNote,
        });
      }

      setProgress(100);
      setStatusMessage('Extraction complete! Review the auto-filled customer form below.');

      onExtractionComplete({
        extraction,
        loanCategory: selectedLoanCategory,
        uploadedDocs:
          uploadedMeta.length > 0
            ? uploadedMeta
            : updatedQueue.map(q => ({
                file_name: q.file.name,
                category: q.category,
                uploaded_at: new Date().toISOString(),
                size_bytes: q.file.size,
              })),
        consentGivenAt: new Date().toISOString(),
      });
    } catch (e) {
      setProgress(0);
      setStatusMessage(null);
      setError(e instanceof Error ? e.message : 'Document extraction failed unexpectedly.');
    } finally {
      setProcessing(false);
    }
  }

  return (
    <div className="space-y-5">
      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2 text-lg">
            <Sparkles className="h-5 w-5 text-[#16875D] dark:text-[#2DBF91]" />
            Upload Documents &amp; Auto-Fill Existing Form
          </CardTitle>
          <CardDescription>
            Select a loan category to see its mandatory and optional document checklist. Uploaded documents are read automatically and populated directly into the existing customer form for your review.
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-5">
          {leadId ? (
            <Alert className="border-emerald-200 bg-emerald-50 text-emerald-900">
              <ShieldCheck className="h-4 w-4 text-[#16875D] dark:text-[#2DBF91]" />
              <AlertTitle className="text-sm font-semibold">Linked to CRM Customer Record</AlertTitle>
              <AlertDescription className="text-xs">
                Documents uploaded here will be stored privately under{' '}
                <span className="font-medium">{leadName || `Lead ${leadId.slice(0, 8)}`}</span> and linked to their CRM profile.
              </AlertDescription>
            </Alert>
          ) : null}

          <div className="grid gap-4 md:grid-cols-3">
            <div className="md:col-span-1">
              <Label htmlFor="doc-loan-category">Loan Category *</Label>
              <Select value={selectedLoanCategory} onValueChange={onLoanCategoryChange}>
                <SelectTrigger id="doc-loan-category" className="mt-1">
                  <SelectValue placeholder="Select loan category" />
                </SelectTrigger>
                <SelectContent>
                  {CHECKLIST_LOAN_CATEGORIES.map(cat => (
                    <SelectItem key={cat} value={cat}>
                      {cat}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
              {selectedLoanCategory === 'Mortgage Loan' ? (
                <p className="mt-1.5 text-xs text-amber-700">
                  For lender matching, Mortgage Loan maps to Loan Against Property (secured) in the existing bank policy database.
                </p>
              ) : null}
            </div>

            <div className="grid gap-3 sm:grid-cols-2 md:col-span-2">
              <div className="rounded-lg border border-border bg-muted/40/70 p-3">
                <div className="mb-2 flex items-center justify-between">
                  <span className="text-xs font-semibold uppercase tracking-wide text-foreground">
                    Mandatory Documents
                  </span>
                  <Badge variant="outline" className="border-emerald-200 bg-emerald-50 text-[10px] text-emerald-800">
                    {currentChecklist.mandatory.length} required
                  </Badge>
                </div>
                <ul className="space-y-1.5 text-xs text-slate-700">
                  {currentChecklist.mandatory.map(doc => (
                    <li key={doc} className="flex items-start gap-2">
                      <CheckCircle2 className="mt-0.5 h-3.5 w-3.5 shrink-0 text-[#16875D] dark:text-[#2DBF91]" />
                      <span>{doc}</span>
                    </li>
                  ))}
                </ul>
              </div>

              <div className="rounded-lg border border-border bg-white p-3">
                <div className="mb-2 flex items-center justify-between">
                  <span className="text-xs font-semibold uppercase tracking-wide text-slate-600">
                    Optional Documents
                  </span>
                  <Badge variant="secondary" className="text-[10px]">
                    {currentChecklist.optional.length} optional
                  </Badge>
                </div>
                <ul className="space-y-1.5 text-xs text-slate-600">
                  {currentChecklist.optional.map(doc => (
                    <li key={doc} className="flex items-start gap-2">
                      <Info className="mt-0.5 h-3.5 w-3.5 shrink-0 text-slate-400" />
                      <span>{doc}</span>
                    </li>
                  ))}
                </ul>
              </div>
            </div>
          </div>

          <p className="text-xs text-muted-foreground">
            Checklists are indicative and can be configured by an Admin in Settings according to lender requirements.
          </p>

          <div
            onDragOver={e => {
              e.preventDefault();
              setDragActive(true);
            }}
            onDragLeave={() => setDragActive(false)}
            onDrop={e => {
              e.preventDefault();
              setDragActive(false);
              if (e.dataTransfer.files) addFiles(e.dataTransfer.files);
            }}
            className={`rounded-xl border-2 border-dashed p-6 text-center transition-colors ${
              dragActive
                ? 'border-emerald-500 bg-emerald-50/70'
                : 'border-input bg-muted/40/50 hover:border-slate-400'
            }`}
          >
            <input
              ref={inputRef}
              type="file"
              multiple
              accept={ACCEPT_ATTR}
              className="hidden"
              onChange={e => {
                if (e.target.files) addFiles(e.target.files);
                e.target.value = '';
              }}
            />
            <FileUp className="mx-auto h-9 w-9 text-slate-400" />
            <p className="mt-2 text-sm font-medium text-foreground">
              Drag &amp; drop PDF or image documents here
            </p>
            <p className="mt-1 text-xs text-muted-foreground">
              Supports PDF, JPG, PNG, WEBP · Up to {MAX_UPLOAD_FILES} files · Max 10 MB per file
            </p>
            <Button
              type="button"
              variant="outline"
              size="sm"
              className="mt-3"
              onClick={() => inputRef.current?.click()}
              disabled={processing}
            >
              <Upload className="mr-2 h-4 w-4" /> Choose Documents
            </Button>
          </div>

          {queued.length > 0 ? (
            <div className="space-y-2">
              <div className="flex items-center justify-between">
                <span className="text-xs font-semibold text-slate-700">
                  Selected Documents ({queued.length}/{MAX_UPLOAD_FILES})
                </span>
                <Button
                  type="button"
                  variant="ghost"
                  size="sm"
                  className="h-7 text-xs text-red-600 hover:bg-red-50 hover:text-red-700"
                  onClick={handleDeleteAllStored}
                  disabled={processing}
                >
                  <Trash2 className="mr-1 h-3.5 w-3.5" /> Remove All
                </Button>
              </div>
              <div className="divide-y rounded-lg border bg-white">
                {queued.map(item => (
                  <div
                    key={item.id}
                    className="flex flex-wrap items-center justify-between gap-2 px-3 py-2 text-sm"
                  >
                    <div className="flex min-w-0 items-center gap-2.5">
                      <FileText className="h-4 w-4 shrink-0 text-[#16875D] dark:text-[#2DBF91]" />
                      <div className="min-w-0">
                        <div className="truncate font-medium text-foreground">{item.file.name}</div>
                        <div className="text-xs text-muted-foreground">
                          {formatFileSize(item.file.size)}
                          {item.storedInBucket ? ' · Stored privately' : ''}
                        </div>
                      </div>
                    </div>
                    <div className="flex items-center gap-2">
                      <Select
                        value={item.category}
                        onValueChange={val =>
                          setQueued(prev =>
                            prev.map(q => (q.id === item.id ? { ...q, category: val } : q))
                          )
                        }
                      >
                        <SelectTrigger className="h-8 w-44 text-xs">
                          <SelectValue />
                        </SelectTrigger>
                        <SelectContent>
                          {[...currentChecklist.mandatory, ...currentChecklist.optional, 'Other Supporting Document'].map(
                            c => (
                              <SelectItem key={c} value={c} className="text-xs">
                                {c}
                              </SelectItem>
                            )
                          )}
                        </SelectContent>
                      </Select>
                      <Button
                        type="button"
                        variant="ghost"
                        size="sm"
                        className="h-8 w-8 p-0 text-slate-500 hover:bg-red-50 hover:text-red-600"
                        onClick={() => removeQueuedFile(item)}
                        disabled={processing || deletingId === item.id}
                        aria-label={`Delete ${item.file.name}`}
                      >
                        {deletingId === item.id ? (
                          <Loader2 className="h-4 w-4 animate-spin" />
                        ) : (
                          <Trash2 className="h-4 w-4" />
                        )}
                      </Button>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          ) : null}

          <div className="rounded-lg border border-border bg-muted/40 p-3.5">
            <div className="flex items-start gap-3">
              <Checkbox
                id="doc-consent"
                checked={consent}
                onCheckedChange={checked => setConsent(checked === true)}
                className="mt-0.5"
              />
              <div className="space-y-1">
                <Label htmlFor="doc-consent" className="cursor-pointer text-xs font-medium leading-snug text-foreground">
                  Customer consent confirmed for document reading and loan eligibility assessment *
                </Label>
                <p className="text-[11px] leading-relaxed text-muted-foreground">
                  Sensitive IDs (PAN, Aadhaar, bank account numbers) are automatically masked in the review screen.{' '}
                  {retention.auto_delete_notice} (Retention window: {retention.retention_days} days; documents can be deleted anytime.)
                </p>
              </div>
            </div>
          </div>

          {error ? (
            <Alert variant="destructive">
              <AlertTriangle className="h-4 w-4" />
              <AlertTitle className="text-sm">Could not process documents</AlertTitle>
              <AlertDescription className="text-xs">{error}</AlertDescription>
            </Alert>
          ) : null}

          {processing ? (
            <div className="space-y-2">
              <Progress value={progress} className="h-2" />
              <p className="text-xs text-muted-foreground">{statusMessage || 'Processing documents...'}</p>
            </div>
          ) : statusMessage ? (
            <p className="text-xs font-medium text-[#16875D] dark:text-[#2DBF91]">{statusMessage}</p>
          ) : null}

          <div className="flex flex-wrap items-center justify-between gap-3 border-t pt-4">
            <p className="text-xs text-muted-foreground">
              Missing values are never guessed — you can review and edit every field before forecasting.
            </p>
            <Button
              type="button"
              onClick={runExtraction}
              disabled={processing || queued.length === 0 || !consent}
              className="bg-[#16875D] text-white hover:bg-[#0B3D2E]"
            >
              {processing ? (
                <>
                  <Loader2 className="mr-2 h-4 w-4 animate-spin" /> Extracting Details...
                </>
              ) : (
                <>
                  <Sparkles className="mr-2 h-4 w-4" /> Extract &amp; Auto-Fill Existing Form
                </>
              )}
            </Button>
          </div>
        </CardContent>
      </Card>
    </div>
  );
}
