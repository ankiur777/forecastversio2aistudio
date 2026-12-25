# VITTVEDA Security & Disaster Recovery Runbook

This runbook documents operational security, backups, recovery, and external dashboard steps for VITTVEDA / Vidhata Finance (Next.js on Vercel + Supabase + Cashfree + Meta/WhatsApp + Gemini AI).

## 1. Automated Backups & Retention
- **Supabase Database**:
  - Enable **Daily Backups** (minimum 7–30 days retention) in **Supabase Dashboard → Database → Backups**.
  - For production customer financial records, enable **Point-in-Time Recovery (PITR)** on a Pro plan or higher so accidental changes or corruption can be restored to the exact second.
- **Customer Documents (`customer-documents` Storage Bucket)**:
  - Keep `public = false`.
  - Schedule periodic encrypted archival exports (e.g., weekly S3/GCS mirror using a short-lived server credential) for KYC retention and regulatory compliance.
- **Application Source & Migrations**:
  - Maintain all schema migrations in `supabase/migrations/` under version control. Never delete or edit applied migrations; always add new idempotent forward migrations.

## 2. Recovery Procedure (Step-by-Step)
1. **Application Rollback (Vercel)**:
   - Open **Vercel Dashboard → Deployments** and click **Promote to Production** on the last known-good build (zero rebuild required).
2. **Database Recovery (Supabase)**:
   - For accidental row/table modifications: restore via **Database → Backups / PITR** to a temporary branch/project first, verify row counts and integrity, then export/restore affected tables.
   - Never run destructive `DROP`/`TRUNCATE` SQL directly on production without a verified snapshot first.
3. **Secret Compromise / Incident Response**:
   - Rotate compromised secrets immediately in **Supabase**, **Cashfree**, **Meta Business**, **Google Cloud**, and **Vercel Environment Variables**.
   - Rotating `SESSION_SECRET` immediately invalidates all active browser session cookies.
   - For a compromised user account, **Suspend/Deactivate** the employee in **Employee Management** and revoke their sessions in **Supabase Auth → Users**.
   - Review **Admin → Security Activity** (`/security-activity`) and `payment_webhook_events` / `audit_logs` to identify scope and affected records.

## 3. Manual Dashboard Hardening Checklist
- **Supabase**:
  - Run `supabase/migrations/20261224020000_security_hardening_rls_audit.sql` in the SQL Editor.
  - Enable **Multi-Factor Authentication (TOTP MFA)** for the Main Admin account (**Supabase Auth → Multi-Factor**).
  - Restrict **Auth → URL Configuration** (`Site URL` and `Redirect URLs`) to exact production domains (`https://www.vittveda.com`, Vercel domain).
  - Set minimum password length to **10+** in **Auth → Providers → Email**.
  - Enable **Database Network Restrictions** or IP allow-listing where feasible.
- **Vercel**:
  - Ensure `SESSION_SECRET` is a strong random value (≥32 bytes) set only in server Environment Variables (never `NEXT_PUBLIC_`).
  - Verify `SUPABASE_SERVICE_ROLE_KEY`, `CASHFREE_SECRET_KEY`, `CASHFREE_WEBHOOK_SECRET`, `GEMINI_API_KEY`, `WHATSAPP_ACCESS_TOKEN`, `WHATSAPP_APP_SECRET`, and `META_LEAD_APP_SECRET` are marked **Encrypted / Sensitive** and scoped to Production/Preview server runtimes only.
  - Enable **Vercel WAF / Attack Challenge Mode** and **Bot Protection** for edge-level DDoS and brute-force rate limiting across serverless instances.
- **Cashfree**:
  - Whitelist production domains (`https://www.vittveda.com`, Vercel URL) in **Merchant Dashboard → Developers → Whitelisting**.
  - Set a dedicated `CASHFREE_WEBHOOK_SECRET` and point webhook URL to `https://www.vittveda.com/api/payments/webhook`.
  - Keep **Sandbox** and **Production** credentials strictly separated.
- **Meta / WhatsApp / Google Ads**:
  - Configure `WHATSAPP_APP_SECRET` and `META_LEAD_APP_SECRET` so webhook signatures fail closed.
  - Use a dedicated Meta System User token with minimum required scopes (`whatsapp_business_messaging`, `leads_retrieval`).
  - Rotate Partner Lead API keys periodically via **Lead Integrations**.

## 4. Data Privacy & Retention Guidelines
- Do **not** store full raw Aadhaar or PAN numbers in logs, URL query strings, or AI prompts.
- Always collect explicit customer consent before running AI document extraction or automated WhatsApp messaging.
- Honour `STOP` / `UNSUBSCRIBE` / `OPT OUT` WhatsApp opt-outs immediately (handled automatically in `/api/whatsapp/webhook`).
- Keep `security_audit_logs` append-only; archive entries older than 12 months to cold encrypted storage per applicable regulatory retention requirements.
