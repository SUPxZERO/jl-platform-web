# JL Production Platform — Solo-Developer Operations Runbook

> **Audience:** In-house Solo Developer / System Administrator  
> **Scope:** `jl-platform-api` (Hono + Prisma + PostgreSQL RLS) & `jl-platform-web` (Nuxt 3 + Tailwind + OpenAPI)  
> **Primary Tenant:** `សិប្បកម្ម JL` (`SEPAKAM JL FOOD PRODUCT INDUSTRIES CO., LTD.`)

---

## 1. Architecture & $0–$5/Month Hosting Topology

| Layer | Provider | Region / Tier | Purpose |
|---|---|---|---|
| **Frontend (`jl-platform-web`)** | Cloudflare Pages | Global Edge (Free) | Static SPA (`ssr: false`) built via `pnpm build` / `wrangler pages deploy` |
| **Backend (`jl-platform-api`)** | Railway | Singapore (`ap-southeast-1`) | Hono REST + OpenAPI server, cron workers, PDF/Excel generators |
| **Database** | Neon or Supabase Postgres (or Railway Postgres) | Singapore | PostgreSQL 16+ with `pg_trgm` & `FORCE ROW LEVEL SECURITY` |
| **Object & Backup Storage** | Cloudflare R2 | APAC (10 GB Free, $0 egress) | Receipts, HR contracts/IDs, company logos, and nightly AES-256 `pg_dump` |
| **Off-Site Backup Mirror** | Private Telegram Backup Channel / Google Drive | Free | Secondary off-platform redundancy for encrypted nightly archives |

---

## 2. Deployment Workflow

### 2.1 Database Provisioning & Migrations (`jl-platform-api`)
1. Ensure PostgreSQL has the `pg_trgm` extension enabled (`CREATE EXTENSION IF NOT EXISTS pg_trgm;`).
2. Set `DATABASE_URL` (pooled/runtime) and `DIRECT_URL` (direct connection for Prisma migrations if using PgBouncer).
3. Run schema generation and migrations:
   ```bash
   cd jl-platform-api
   pnpm db:generate
   pnpm prisma migrate deploy
   ```
4. For initial clean-slate setup of **សិប្បកម្ម JL** (`USD` base + `KHR` quote):
   ```bash
   pnpm db:seed
   ```
   *(Seeds clean-slate company, active departments, `USD`/`KHR` currencies, and initial Manager/Developer accounts—zero fake sample ledger rows.)*

### 2.2 Backend Deployment (`jl-platform-api` on Railway SEA)
1. Connect `jl-platform-api` Git repository to Railway (Singapore region).
2. Set Build Command: `pnpm install --frozen-lockfile && pnpm db:generate && pnpm build`
3. Set Start Command: `pnpm prisma migrate deploy && node dist/index.js`
4. Verify `/api/v1/health` returns `{ "status": "ok" }`.
5. Register Telegram Webhook (if using webhook mode instead of polling):
   - Point `POST https://<api-domain>/api/v1/telegram/webhook` with `TELEGRAM_WEBHOOK_SECRET`.

### 2.3 Frontend Deployment (`jl-platform-web` on Cloudflare Pages)
1. Regenerate OpenAPI TypeScript types whenever the API changes:
   ```bash
   cd jl-platform-api && pnpm openapi:export
   cd ../jl-platform-web && pnpm api:codegen
   ```
2. Run pre-deploy verification gates:
   ```bash
   pnpm test && pnpm typecheck && pnpm lint && pnpm build
   ```
3. Build settings in Cloudflare Pages (`wrangler.toml`):
   - **Build command:** `pnpm build`
   - **Build output directory:** `dist` (or `.output/public` per Nuxt preset)
   - **Environment variable:** `NUXT_PUBLIC_API_BASE_URL=https://api.yourdomain.com`

---

## 3. Environment Secrets Checklist

### `jl-platform-api` Secrets
- [ ] `DATABASE_URL` — PostgreSQL connection string (non-superuser role in production so RLS cannot be bypassed)
- [ ] `APP_RLS_ROLE` — Dedicated non-`BYPASSRLS` Postgres role used by the Prisma RLS client extension
- [ ] `BETTER_AUTH_SECRET` — 32+ byte random secret for HTTP-only signed session cookies & TOTP encryption
- [ ] `BETTER_AUTH_URL` — Public backend origin (e.g., `https://api.yourdomain.com`)
- [ ] `WEB_ORIGIN` — Allowed CORS origin (`https://app.yourdomain.com`)
- [ ] `R2_ACCOUNT_ID`, `R2_ACCESS_KEY_ID`, `R2_SECRET_ACCESS_KEY`, `R2_BUCKET_NAME` — Cloudflare R2 credentials
- [ ] `BACKUP_ENCRYPTION_KEY` — 64-hex-char (256-bit) AES-256-GCM encryption key for nightly `pg_dump` *(store a printed/password-manager offline copy!)*
- [ ] `TELEGRAM_BOT_TOKEN` & `TELEGRAM_WEBHOOK_SECRET` — Telegram approval & alert bot
- [ ] `TELEGRAM_BACKUP_CHAT_ID` — Private channel/chat ID for encrypted backup mirror notifications
- [ ] `GOOGLE_DRIVE_BACKUP_FOLDER_ID` / service credentials *(optional off-site mirror)*
- [ ] `ICS_SIGNING_SECRET` — HMAC secret for signed `.ics` calendar feed URLs

### `jl-platform-web` Secrets
- [ ] `NUXT_PUBLIC_API_BASE_URL` — Public URL of `jl-platform-api`

> **CRITICAL:** Never store `BACKUP_ENCRYPTION_KEY` solely inside the database or the same R2 bucket as the encrypted backups. Keep an offline copy in a hardware/password vault.

---

## 4. Security Hardening Verification

1. **PostgreSQL Double-Defence RLS:**
   - Every tenant-scoped table has `ENABLE ROW LEVEL SECURITY` and `FORCE ROW LEVEL SECURITY`.
   - The runtime database user MUST NOT have `SUPERUSER` or `BYPASSRLS`.
   - Cross-company isolation tests in `jl-platform-api` run on every release (`pnpm test`).
2. **Immutable Financial Ledger:**
   - PostgreSQL `BEFORE DELETE` trigger blocks hard deletes on `AuditLog`, `PaymentRequest`, `Commitment`, `Payment`, and `PayrollBatch`.
   - All changes record `before_json` and `after_json` inside `AuditLog`, inspectable in `/security-backups`.
3. **2FA & Session Hygiene:**
   - Enforce TOTP 2FA for `DEVELOPER_ADMIN` and `COMPANY_OWNER` accounts.
   - Active sessions can be inspected and revoked from **Security & Backups** (`/security-backups`).

---

## 5. Quarterly AES-256 Backup & Restore Verification Drill

Run this drill **once every quarter** (and before any major database upgrade) to guarantee backups are decryptable and restorable.

### Step 1 — Trigger & Inspect in UI (or CLI)
1. Open **Security & Backups** (`/security-backups`) as `DEVELOPER_ADMIN` or `COMPANY_OWNER`.
2. Review the **Nightly AES-256 Backup Status Panel**:
   - Confirm recent timestamp, `SHA-256` checksum, byte size, and R2 / mirror badges.
3. Click **Run Restore Verification Drill** to verify archive decryption, checksum match, and schema/table integrity via the API.

### Step 2 — Full Cold-Postgres Restore Test (Recommended Quarterly)
1. Download the latest encrypted `.sql.gz.enc` artifact from Cloudflare R2 (or Telegram/Google Drive mirror).
2. Verify the SHA-256 checksum against the recorded `BackupRecord` checksum:
   ```bash
   sha256sum jl-backup-YYYY-MM-DD.sql.gz.enc
   ```
3. Decrypt using `BACKUP_ENCRYPTION_KEY` into a temporary file, decompress, and restore into a **fresh, empty** local or staging PostgreSQL database:
   ```bash
   # Provision fresh scratch DB (Docker example)
   docker run --name jl-restore-drill -e POSTGRES_PASSWORD=drill -p 55432:5432 -d postgres:16
   psql "postgresql://postgres:drill@localhost:55432/postgres" -c "CREATE EXTENSION IF NOT EXISTS pg_trgm;"
   # Decrypt via API CLI / OpenSSL script using BACKUP_ENCRYPTION_KEY, then restore:
   pg_restore --no-owner -d "postgresql://postgres:drill@localhost:55432/postgres" decrypted_backup.dump
   ```
4. Smoke-check row counts (`"Company"`, `"PaymentRequest"`, `"Payment"`, `"AuditLog"`) and verify RLS policies are active:
   ```sql
   SELECT tablename, rowsecurity FROM pg_tables WHERE schemaname = 'public';
   ```
5. Destroy the temporary scratch container (`docker rm -f jl-restore-drill`) and delete any plaintext `.dump` file from disk.

### Step 3 — Full Company Archive Export (Data Portability)
- From `/security-backups`, click **Export Full Company Archive** to download the tenant-scoped `.zip` bundle containing `.xlsx` ledgers, structured `.json` snapshots, and R2 attachment manifests.

---

## 6. Adding a New Isolated Company (No Code Changes)

1. Sign in as `DEVELOPER_ADMIN`.
2. Open **Admin Studio** (`/admin-studio`).
3. Click **Add Company (Tenant)** to launch the Isolated Tenant Provisioning Wizard:
   - **Step 1:** Enter Company Display Name, Legal Entity Name, Accent Color, and Base Currency (e.g., `USD`).
   - **Step 2:** Define initial active departments (e.g., `FIN`, `HR`, `IT`, `OPS`).
   - **Step 3:** Enter the initial `COMPANY_OWNER` name, email, and 8+ character password.
4. Submit to provision the isolated tenant with its own `Company`, `Currency` table, `Department` rows, `NumberingSequence` defaults, and `COMPANY_OWNER` membership—strictly isolated via PostgreSQL RLS.
