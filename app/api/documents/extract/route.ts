import { NextResponse } from 'next/server';
import { GoogleGenAI } from '@google/genai';
import {
  ALLOWED_UPLOAD_MIME_TYPES,
  MAX_FILE_SIZE_BYTES,
  MAX_UPLOAD_FILES,
  maskAadhaar,
  maskAccountNumber,
  maskPan,
  redactSensitiveInline,
  type DocumentExtractionResponse,
} from '@/lib/document-extraction';

import {
  checkRateLimit,
  getClientIp,
  getUserAgent,
  logSecurityEvent,
  rateLimitResponse,
  sanitizeFilename,
} from '@/lib/security';
import { createUserSupabase, requireAuth } from '@/lib/server-auth';

export const runtime = 'nodejs';
export const maxDuration = 60;

const MAX_TOTAL_BYTES = 25 * 1024 * 1024; // 25 MB combined limit per request

const ALLOWED_SET = new Set<string>(ALLOWED_UPLOAD_MIME_TYPES);

const EXTRACTION_SCHEMA = {
  type: 'object',
  properties: {
    documents: {
      type: 'array',
      items: {
        type: 'object',
        properties: {
          file_name: { type: 'string' },
          detected_type: { type: 'string' },
          summary: { type: 'string' },
          confidence: { type: 'string', enum: ['high', 'medium', 'low'] },
        },
        required: ['file_name', 'detected_type', 'summary', 'confidence'],
      },
    },
    extracted_fields: {
      type: 'object',
      properties: {
        customer_name: { type: ['string', 'null'] },
        date_of_birth: { type: ['string', 'null'] },
        mobile: { type: ['string', 'null'] },
        state: { type: ['string', 'null'] },
        city: { type: ['string', 'null'] },
        pincode: { type: ['string', 'null'] },
        pan_number: { type: ['string', 'null'] },
        aadhaar_number: { type: ['string', 'null'] },
        employment_type: { type: ['string', 'null'] },
        company_name: { type: ['string', 'null'] },
        business_name: { type: ['string', 'null'] },
        business_type: { type: ['string', 'null'] },
        monthly_net_salary: { type: ['number', 'null'] },
        monthly_gross_salary: { type: ['number', 'null'] },
        annual_income: { type: ['number', 'null'] },
        business_turnover: { type: ['number', 'null'] },
        net_profit: { type: ['number', 'null'] },
        monthly_banking_turnover: { type: ['number', 'null'] },
        salary_account_bank: { type: ['string', 'null'] },
        bank_account_number: { type: ['string', 'null'] },
        bank_transaction_summary: { type: ['string', 'null'] },
        existing_emi: { type: ['number', 'null'] },
        total_outstanding_loans: { type: ['number', 'null'] },
        itr_filed: { type: ['boolean', 'null'] },
        gst_registered: { type: ['boolean', 'null'] },
        total_experience_months: { type: ['number', 'null'] },
        business_vintage_months: { type: ['number', 'null'] },
        cibil_score: { type: ['number', 'null'] },
        property_location: { type: ['string', 'null'] },
        property_type: { type: ['string', 'null'] },
        property_market_value: { type: ['number', 'null'] },
        property_ownership_status: { type: ['string', 'null'] },
        existing_loan_on_property: { type: ['number', 'null'] },
        property_documentation_status: { type: ['string', 'null'] },
      },
    },
    conflicts: {
      type: 'array',
      items: {
        type: 'object',
        properties: {
          field: { type: 'string' },
          label: { type: 'string' },
          values: {
            type: 'array',
            items: {
              type: 'object',
              properties: {
                value: { type: 'string' },
                source_document: { type: 'string' },
              },
              required: ['value', 'source_document'],
            },
          },
          note: { type: ['string', 'null'] },
        },
        required: ['field', 'label', 'values'],
      },
    },
    missing_mandatory_documents: {
      type: 'array',
      items: { type: 'string' },
    },
    verification_notes: {
      type: 'array',
      items: { type: 'string' },
    },
  },
  required: [
    'documents',
    'extracted_fields',
    'conflicts',
    'missing_mandatory_documents',
    'verification_notes',
  ],
};

function matchesMagicBytes(buffer: Buffer, mimeType: string): boolean {
  if (buffer.length < 4) return false;
  if (mimeType === 'application/pdf') {
    return buffer[0] === 0x25 && buffer[1] === 0x50 && buffer[2] === 0x44 && buffer[3] === 0x46; // %PDF
  }
  if (mimeType === 'image/png') {
    return buffer[0] === 0x89 && buffer[1] === 0x50 && buffer[2] === 0x4e && buffer[3] === 0x47;
  }
  if (mimeType === 'image/jpeg') {
    return buffer[0] === 0xff && buffer[1] === 0xd8 && buffer[2] === 0xff;
  }
  if (mimeType === 'image/webp') {
    return (
      buffer.length >= 12 &&
      buffer.subarray(0, 4).toString('ascii') === 'RIFF' &&
      buffer.subarray(8, 12).toString('ascii') === 'WEBP'
    );
  }
  return false;
}

function getUpstreamErrorStatus(err: unknown): number {
  if (err && typeof err === 'object') {
    const anyErr = err as { status?: number; statusCode?: number; message?: string };
    if (typeof anyErr.status === 'number' && anyErr.status >= 400 && anyErr.status < 600) {
      return anyErr.status;
    }
    if (typeof anyErr.statusCode === 'number' && anyErr.statusCode >= 400 && anyErr.statusCode < 600) {
      return anyErr.statusCode;
    }
    const msg = anyErr.message || '';
    if (/429|quota|rate limit/i.test(msg)) return 429;
    if (/401|403|api key|permission/i.test(msg)) return 403;
    if (/404|not found/i.test(msg)) return 404;
    if (/400|invalid/i.test(msg)) return 400;
  }
  return 500;
}

type RawModelOutput = {
  documents?: {
    file_name?: string;
    detected_type?: string;
    summary?: string;
    confidence?: 'high' | 'medium' | 'low';
  }[];
  extracted_fields?: Record<string, unknown>;
  conflicts?: {
    field?: string;
    label?: string;
    values?: { value?: string; source_document?: string }[];
    note?: string | null;
  }[];
  missing_mandatory_documents?: string[];
  verification_notes?: string[];
};

function sanitizeString(v: unknown): string | null {
  if (typeof v !== 'string') return null;
  const trimmed = v.trim();
  return trimmed.length > 0 ? redactSensitiveInline(trimmed) : null;
}

function sanitizeNumber(v: unknown): number | null {
  if (typeof v === 'number' && Number.isFinite(v)) return v;
  if (typeof v === 'string') {
    const cleaned = v.replace(/[₹,\s]/g, '');
    if (!cleaned) return null;
    const n = Number(cleaned);
    return Number.isFinite(n) ? n : null;
  }
  return null;
}

function sanitizeBool(v: unknown): boolean | null {
  return typeof v === 'boolean' ? v : null;
}

export async function POST(req: Request) {
  const auth = requireAuth(req);
  if ('response' in auth) return auth.response;

  const limit = checkRateLimit('documents:extract', auth.session.uid, 12, 10 * 60 * 1000);
  if (!limit.allowed) return rateLimitResponse(limit, 'Document extraction rate limit reached. Please wait a few minutes.');

  try {
    const formData = await req.formData();

    const consent = formData.get('consent');
    if (consent !== 'true') {
      return NextResponse.json(
        { error: 'Explicit customer consent is required before running document extraction.' },
        { status: 400 }
      );
    }

    const loanCategoryRaw = formData.get('loan_category');
    const loanCategory = typeof loanCategoryRaw === 'string' && loanCategoryRaw.trim()
      ? loanCategoryRaw.trim().slice(0, 80)
      : 'Personal Loan';

    const mandatoryDocsRaw = formData.get('mandatory_documents');
    let mandatoryDocuments: string[] = [];
    if (typeof mandatoryDocsRaw === 'string' && mandatoryDocsRaw.trim()) {
      try {
        const parsed = JSON.parse(mandatoryDocsRaw);
        if (Array.isArray(parsed)) {
          mandatoryDocuments = parsed
            .filter((x): x is string => typeof x === 'string' && x.trim().length > 0)
            .slice(0, 30);
        }
      } catch {
        // Ignore malformed optional checklist hint
      }
    }

    const uploadedEntries = formData.getAll('files');
    const files = uploadedEntries.filter((e): e is File => e instanceof File && e.size > 0);

    if (files.length === 0) {
      return NextResponse.json(
        { error: 'Please upload at least one PDF or image document.' },
        { status: 400 }
      );
    }
    if (files.length > MAX_UPLOAD_FILES) {
      return NextResponse.json(
        { error: `You can upload at most ${MAX_UPLOAD_FILES} documents per extraction.` },
        { status: 400 }
      );
    }

    let totalBytes = 0;
    const preparedFiles: { name: string; mimeType: string; base64: string }[] = [];

    for (const file of files) {
      const safeName = sanitizeFilename(file.name, 120);
      const mimeType = file.type.toLowerCase();
      if (!ALLOWED_SET.has(mimeType)) {
        return NextResponse.json(
          { error: `Unsupported file type for "${safeName}". Upload PDF, JPG, PNG, or WEBP files only.` },
          { status: 400 }
        );
      }
      if (file.size > MAX_FILE_SIZE_BYTES) {
        return NextResponse.json(
          { error: `File "${safeName}" exceeds the 10 MB size limit.` },
          { status: 400 }
        );
      }
      totalBytes += file.size;
      if (totalBytes > MAX_TOTAL_BYTES) {
        return NextResponse.json(
          { error: 'Total upload size exceeds 25 MB. Please upload fewer or smaller files.' },
          { status: 400 }
        );
      }

      const buffer = Buffer.from(await file.arrayBuffer());
      if (!matchesMagicBytes(buffer, mimeType)) {
        return NextResponse.json(
          { error: `File "${safeName}" content does not match its declared type.` },
          { status: 400 }
        );
      }

      preparedFiles.push({
        name: safeName,
        mimeType,
        base64: buffer.toString('base64'),
      });
    }

    await logSecurityEvent({
      db: createUserSupabase(auth.session.sb_at),
      actorUserId: auth.session.uid,
      actorEmail: auth.session.email,
      actorRole: auth.session.role,
      action: 'document.extract',
      resourceType: 'customer_document',
      result: 'success',
      ipAddress: getClientIp(req),
      userAgent: getUserAgent(req),
      metadata: { file_count: preparedFiles.length, total_bytes: totalBytes, loan_category: loanCategory },
    });

    const apiKey = process.env.GEMINI_API_KEY;
    if (!apiKey || !apiKey.trim()) {
      return NextResponse.json(
        {
          error:
            'AI extraction is not configured on the server.',
        },
        { status: 503 }
      );
    }

    const ai = new GoogleGenAI({
      apiKey,
      httpOptions: { headers: { 'User-Agent': 'aistudio-build' } },
    });

    const systemInstruction = [
      'You are a careful financial document OCR and data extraction assistant for Vidhata Finance (an Indian DSA loan forecasting platform).',
      'Rules:',
      '1. Extract ONLY facts explicitly visible in the uploaded documents. NEVER invent, estimate, or guess missing values. Use null for any field not clearly present.',
      `2. Target loan category: "${loanCategory}". Focus on fields relevant to this loan category. For unsecured loans like Personal Loan, leave property fields null unless clearly applicable.`,
      '3. Detect conflicts: if two or more documents report DIFFERENT values for the same field (for example customer_name, date_of_birth, monthly_net_salary, monthly_gross_salary, annual_income, business_turnover, net_profit, existing_emi, company_name, business_name, property_market_value), record an entry in "conflicts" listing each value and its exact source file_name. NEVER include raw full PAN, Aadhaar, or bank account numbers in conflict values or notes — mask them.',
      '4. For currency values return plain numeric INR amounts (e.g. 85000 for ₹85,000). For dates of birth return YYYY-MM-DD when readable.',
      '5. Map missing_mandatory_documents by comparing the uploaded documents against the required checklist provided by the user.',
      '6. In summaries and verification_notes, never repeat unmasked PAN, Aadhaar, or bank account numbers.',
      '7. Return valid JSON matching the requested schema strictly.',
    ].join('\n');

    const checklistText = mandatoryDocuments.length
      ? `Mandatory document checklist for ${loanCategory}:\n${mandatoryDocuments.map(d => `- ${d}`).join('\n')}`
      : `Evaluate completeness for a standard ${loanCategory} checklist.`;

    const inputParts: Array<
      | { type: 'text'; text: string }
      | { type: 'document'; mime_type: string; data: string }
      | { type: 'image'; mime_type: string; data: string }
    > = [
      {
        type: 'text',
        text: `Loan Category: ${loanCategory}\n${checklistText}\n\nAnalyze the following ${preparedFiles.length} uploaded document(s). Each file is labeled before its content.`,
      },
    ];

    for (let i = 0; i < preparedFiles.length; i++) {
      const f = preparedFiles[i];
      inputParts.push({
        type: 'text',
        text: `Document ${i + 1} file_name: "${f.name}"`,
      });
      if (f.mimeType === 'application/pdf') {
        inputParts.push({
          type: 'document',
          mime_type: f.mimeType,
          data: f.base64,
        });
      } else {
        inputParts.push({
          type: 'image',
          mime_type: f.mimeType,
          data: f.base64,
        });
      }
    }

    const interaction = await ai.interactions.create({
      model: 'gemini-helium',
      store: false,
      system_instruction: systemInstruction,
      input: inputParts,
      response_format: {
        type: 'text',
        mime_type: 'application/json',
        schema: EXTRACTION_SCHEMA,
      },
    });

    const rawText = interaction.output_text;
    if (!rawText) {
      return NextResponse.json(
        { error: 'AI extraction returned an empty response. Please try clearer documents.' },
        { status: 502 }
      );
    }

    let parsed: RawModelOutput;
    try {
      parsed = JSON.parse(rawText) as RawModelOutput;
    } catch {
      return NextResponse.json(
        { error: 'Could not parse structured data from the extraction output.' },
        { status: 502 }
      );
    }

    const rf = parsed.extracted_fields || {};

    // Mask sensitive government IDs & bank account numbers server-side before returning
    const responsePayload: DocumentExtractionResponse = {
      loan_category: loanCategory,
      documents: Array.isArray(parsed.documents)
        ? parsed.documents.map((d, i) => ({
            file_name: sanitizeString(d.file_name) || preparedFiles[i]?.name || `Document ${i + 1}`,
            detected_type: sanitizeString(d.detected_type) || 'Unclassified Document',
            summary: sanitizeString(d.summary) || '',
            confidence: d.confidence === 'high' || d.confidence === 'low' ? d.confidence : 'medium',
          }))
        : [],
      extracted_fields: {
        customer_name: sanitizeString(rf.customer_name),
        date_of_birth: sanitizeString(rf.date_of_birth),
        mobile: sanitizeString(rf.mobile),
        state: sanitizeString(rf.state),
        city: sanitizeString(rf.city),
        pincode: sanitizeString(rf.pincode),
        pan_masked: maskPan(typeof rf.pan_number === 'string' ? rf.pan_number : null),
        aadhaar_masked: maskAadhaar(typeof rf.aadhaar_number === 'string' ? rf.aadhaar_number : null),
        employment_type: sanitizeString(rf.employment_type),
        company_name: sanitizeString(rf.company_name),
        business_name: sanitizeString(rf.business_name),
        business_type: sanitizeString(rf.business_type),
        monthly_net_salary: sanitizeNumber(rf.monthly_net_salary),
        monthly_gross_salary: sanitizeNumber(rf.monthly_gross_salary),
        annual_income: sanitizeNumber(rf.annual_income),
        business_turnover: sanitizeNumber(rf.business_turnover),
        net_profit: sanitizeNumber(rf.net_profit),
        monthly_banking_turnover: sanitizeNumber(rf.monthly_banking_turnover),
        salary_account_bank: sanitizeString(rf.salary_account_bank),
        bank_account_masked: maskAccountNumber(
          typeof rf.bank_account_number === 'string' ? rf.bank_account_number : null
        ),
        bank_transaction_summary: sanitizeString(rf.bank_transaction_summary),
        existing_emi: sanitizeNumber(rf.existing_emi),
        total_outstanding_loans: sanitizeNumber(rf.total_outstanding_loans),
        itr_filed: sanitizeBool(rf.itr_filed),
        gst_registered: sanitizeBool(rf.gst_registered),
        total_experience_months: sanitizeNumber(rf.total_experience_months),
        business_vintage_months: sanitizeNumber(rf.business_vintage_months),
        cibil_score: sanitizeNumber(rf.cibil_score),
        property_location: sanitizeString(rf.property_location),
        property_type: sanitizeString(rf.property_type),
        property_market_value: sanitizeNumber(rf.property_market_value),
        property_ownership_status: sanitizeString(rf.property_ownership_status),
        existing_loan_on_property: sanitizeNumber(rf.existing_loan_on_property),
        property_documentation_status: sanitizeString(rf.property_documentation_status),
      },
      conflicts: Array.isArray(parsed.conflicts)
        ? parsed.conflicts
            .filter(c => c && typeof c.field === 'string' && Array.isArray(c.values) && c.values.length > 1)
            .map(c => ({
              field: String(c.field),
              label: sanitizeString(c.label) || String(c.field),
              values: (c.values || []).map(v => ({
                value: sanitizeString(v.value) || '',
                source_document: sanitizeString(v.source_document) || 'Uploaded document',
              })),
              note: sanitizeString(c.note),
            }))
        : [],
      missing_mandatory_documents: Array.isArray(parsed.missing_mandatory_documents)
        ? parsed.missing_mandatory_documents
            .filter((x): x is string => typeof x === 'string' && x.trim().length > 0)
            .map(redactSensitiveInline)
        : [],
      verification_notes: Array.isArray(parsed.verification_notes)
        ? parsed.verification_notes
            .filter((x): x is string => typeof x === 'string' && x.trim().length > 0)
            .map(redactSensitiveInline)
        : [],
    };

    return NextResponse.json(responsePayload);
  } catch (err) {
    const status = getUpstreamErrorStatus(err);
    let rawMsg = err instanceof Error ? err.message : 'Document extraction failed unexpectedly.';
    if (err && typeof err === 'object' && 'body' in err && typeof (err as { body?: unknown }).body === 'string') {
      try {
        const parsedBody = JSON.parse((err as { body: string }).body);
        const nestedMsg =
          Array.isArray(parsedBody) ? parsedBody[0]?.error?.message : parsedBody?.error?.message;
        if (typeof nestedMsg === 'string' && nestedMsg.trim()) rawMsg = nestedMsg;
      } catch {
        // Keep fallback rawMsg
      }
    }
    const isInvalidKey = status === 403 || /api key not valid/i.test(rawMsg);
    const safeMsg = isInvalidKey
      ? 'Document extraction service is temporarily unavailable.'
      : status === 429
      ? 'AI extraction rate limit or quota reached. Please wait a moment and try again.'
      : 'Document extraction could not complete. Please verify the file clarity and try again.';

    return NextResponse.json({ error: safeMsg }, { status: isInvalidKey ? 503 : status });
  }
}
