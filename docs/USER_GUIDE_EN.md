# JL Platform — Staff & Manager Quick-Start Guide (English)

> **Organization:** `សិប្បកម្ម JL` (`SEPAKAM JL FOOD PRODUCT INDUSTRIES CO., LTD.`)  
> **Languages:** Press **`Alt+L`** at any time to switch between **Khmer (`ខ្មែរ`)** and **English**.  
> **Quick Search:** Press **`Ctrl+K`** (or **`Cmd+K`** on Mac) to search requests, payees, staff, assets, or jump to any workspace.

---

## 1. Signing In & Two-Factor Authentication (2FA)
1. Open the web app and sign in with your work email and password.
2. If 2FA is enabled on your account, enter the **6-digit TOTP code** from your authenticator app.
3. To manage active login sessions or 2FA status, open **Security & Backups** (for Managers/Admins) or link your Telegram account for instant notifications.

---

## 2. Submitting an Expense / Payment Request (Staff & Department Leads)
1. Go to **Expenses** (`/expenses`) or press **`N`** from anywhere to start a new request.
2. Fill in the required fields:
   - **Department** & **Budget Line** (optional or required by policy)
   - **Payee / Supplier** & **Request Type**
   - **Currency (`USD` or `KHR`)**, **Subtotal**, and **Manual Tax** (enter the exact VAT/Withholding tax amount shown on the supplier invoice—the platform never guesses tax rates)
   - **Tax Invoice #** and **Needed By Date**
3. **Upload Receipts:** Drag & drop PDF or image receipts into the **Receipts (R2)** dropzone.
4. **Watch the Budget Guardrail Banner:**
   - **Healthy:** Within available budget (`Approved − Committed − Approved Requests`).
   - **Soft Warning (Amber):** Exceeds remaining line budget—you must fill in **Over-Budget Justification** before submitting.
   - **Hard Block (Red):** Cannot proceed until the **Company Manager** grants an **Emergency Override** or executes a **Budget Transfer** in **Budget** (`/budget`).
5. Click **Save Draft** or **Create & Submit** to send the request into the approval queue.

---

## 3. Manager 1-Tap Approvals (Desktop & Mobile Telegram)

### On Desktop (`/expenses` or Overview Action Queue)
- Open **All Departments Overview** (`/`) to see **Requires Your Action** (Pending Approvals & Overdue Installments).
- Click any row in **Expenses** to open the **Slide-Over Inspection Drawer** showing the locked historical FX snapshot, receipts side-by-side, and approval timeline.
- Use keyboard shortcuts **`A`** (Approve) or **`R`** (Reject) when inspecting a pending request.

### On Mobile & Telegram (1-Tap Approvals)
1. Link your Telegram account under **Security & Backups -> Telegram Account Linking**:
   - Click **Generate Link Token** and send the `/start <token>` command to the JL Telegram Bot.
2. Whenever a request needs your approval, the bot sends an alert with **1-tap Approve / Reject buttons** and a deep-link to the mobile approval card.
3. Approvals via Telegram strictly verify your linked user role and configured `approval_limit_base`.

---

## 4. Commitments, Installments & Payments (Finance)
1. Once a request is **Approved**, convert it into a **Commitment (PO / Contract)** in **Payments** (`/payments`) to track multi-installment schedules and **Retention** holdbacks.
2. When disbursing money, click **Record Payment** to generate an official **Khmer Payment Voucher PDF** (with QR code & signature blocks) and lock the historical FX rate.
3. At month-end, open **Reconciliation** (`/reconciliation`) to upload bank statements (`.csv`/`.xlsx`) and match bank lines to posted payments.
4. Check **Cash-Flow Forecast** (`/forecast`) for 3- to 6-month projected outflows across installments, payroll, SaaS renewals, and open commitments.

---

## 5. HR Payroll Batches, Staff Claims & Leave
1. Open **HR & Payroll** (`/hr`):
   - **Employees:** Maintain staff records, base salary (restricted to HR/Manager), and upload **Employment Contracts / National IDs** to the R2 vault.
   - **Payroll Batches:** Click **New Payroll Batch** and auto-populate active employees and approved **Cash Advance** deductions.
   - Click **Submit -> Finance Payment Request** to automatically route the consolidated net payroll total to Finance & Company Manager for approval.
   - **Leave Requests:** Approved leave automatically appears on the **Schedule** calendar (`/schedule`), alongside synced Cambodia public holidays.

---

## 6. IT Renewals, Hardware & Schedule Alerts
1. Open **IT & Assets** (`/it`) to track:
   - **SaaS Subscriptions** and **Domains & SSL** with automated **30 / 14 / 7 / 1-day** expiry severity badges and Telegram alerts.
   - **Hardware Inventory** linked to HR employees and Purchase Commitments.
   - **IT Requests** that can be routed directly into the Finance Payment Request queue.
2. Open **Schedule** (`/schedule`) to subscribe to the **`.ics` Calendar Feed** in Google Calendar, Apple Calendar, or Outlook.

---

## 7. Security, Backups & Audit Trail (Managers & Admins)
Open **Security & Backups** (`/security-backups`) to:
- **Export Full Company Archive (`.zip`):** Download your company's `.xlsx` ledgers, `.json` snapshot, and R2 attachments in 1 click.
- **Inspect Nightly AES-256 Backups:** Check Cloudflare R2 + off-site mirror status, SHA-256 checksums, or run a **Restore Verification Drill**.
- **Review Active Sessions & 2FA:** Revoke stale sessions and verify TOTP protection.
- **Inspect Immutable Audit Logs:** Filter by actor, entity, action, or date range, and open any row to view the **Before / After JSON Diff Viewer**.
