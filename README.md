# `jl-platform-web`

**SEPAKAM JL Multi-Company Internal Operations Platform Web** (`សិប្បកម្ម JL` / `SEPAKAM JL FOOD PRODUCT INDUSTRIES CO., LTD.`).

A bilingual (**English / Khmer**) Nuxt 3 web application built with **Vue 3**, **Pinia**, **TanStack Vue Table & Vue Query**, **Tailwind CSS v4**, and **Reka UI**, backed by a typed OpenAPI client generated from [`jl-platform-api`](https://github.com/SUPxZERO/jl-platform-api).

---

## Core Modules

- **Dashboard & Finance:** Executive KPIs, charts, payment requests, expense claims, department/project budgets, bank statement reconciliation, and cash-flow forecasting.
- **HR & Payroll:** Employee directory, payroll batch builder (linked to finance), claims, leave tracking, and interactive schedule calendar (`@schedule-x/vue`) with holiday manager & `.ics` feed export.
- **IT & Projects:** IT asset & license renewal tracker, WBS project management with Gantt & Kanban views.
- **Admin Studio & Security:** Company provisioning, approval rules studio, custom fields studio, numbering & roles, session/2FA management, JSON audit diff viewer, and encrypted backup/archive center.
- **Productivity:** `Cmd+K` / `Ctrl+K` command palette, server-driven paginated/filtered data tables, slide-over drawers, toast notifications, and full EN/KM i18n support.

---

## Tech Stack

- **Framework:** [Nuxt 3](https://nuxt.com/) (SPA mode) + Vue 3 + TypeScript
- **State & Data:** Pinia, `@tanstack/vue-query`, `@tanstack/vue-table`, `openapi-fetch` + `openapi-typescript`
- **UI & Styling:** Tailwind CSS v4, Reka UI, Lucide icons, `@fontsource/inter`, `@fontsource/noto-sans-khmer`
- **Calendar & i18n:** `@schedule-x/calendar`, `@nuxtjs/i18n` (`en`, `km`)
- **Testing:** Vitest + `@vue/test-utils` + `happy-dom`

---

## Getting Started

### 1. Prerequisites

- Node.js `>=20.0.0`
- `pnpm`
- Running instance of [`jl-platform-api`](https://github.com/SUPxZERO/jl-platform-api) (default `http://localhost:3001`)

### 2. Environment Setup

```bash
cp .env.example .env
pnpm install
```

Environment variables in `.env`:

| Variable | Description | Default |
|---|---|---|
| `NUXT_PUBLIC_API_BASE_URL` | Backend API base URL (used in production; dev mode uses Nitro `/api` proxy) | `http://localhost:3001` |

### 3. Run Development Server

```bash
pnpm dev
```

In development mode, Nitro proxies `/api/**` to `http://localhost:3001/api/**` so HTTP-only session cookies (`jl_session`) work seamlessly across `localhost`, `127.0.0.1`, and LAN IPs. On the `/login` page in dev mode, quick-login role presets (`DEVELOPER_ADMIN`, `COMPANY_OWNER`, `DEPARTMENT_LEAD`, `FINANCE_OFFICER`, `MEMBER`) are available via `POST /api/v1/auth/dev-login`.

---

## Available Scripts

| Script | Description |
|---|---|
| `pnpm dev` | Start Nuxt dev server (`http://localhost:3000`) |
| `pnpm build` | Build production bundle (`nuxt build`) |
| `pnpm generate` | Generate static bundle (`nuxt generate`) |
| `pnpm preview` | Preview production build |
| `pnpm typecheck` | Run `nuxt typecheck` |
| `pnpm lint` | Run `vue-tsc --noEmit` and static table/type safety checks |
| `pnpm test` | Run Vitest unit tests |
| `pnpm api:codegen` | Regenerate `app/api/schema.d.ts` from `../jl-platform-api/openapi.json` |

---

## Project Structure

```text
jl-platform-web/
├── app/
│   ├── api/             # Generated OpenAPI TypeScript schema (schema.d.ts)
│   ├── assets/css/      # Tailwind CSS v4 entry & theme styles
│   ├── components/
│   │   ├── admin/       # Admin Studio drawers & configuration panels
│   │   ├── finance/     # Charts, forecasts, receipt upload, request drawer
│   │   ├── hr/          # Employee, operations, and payroll drawers
│   │   ├── schedule/    # Holiday manager & .ics feed modals
│   │   ├── security/    # Audit diff viewer, backups, sessions & 2FA
│   │   └── ui/          # Reusable UI primitives (Button, Card, Modal, Table, Toast, etc.)
│   ├── composables/     # API client (useApiClient) & toast system (useToast)
│   ├── layouts/         # Default application shell & navigation
│   ├── pages/           # App routes (dashboard, payments, expenses, HR, IT, projects, etc.)
│   └── stores/          # Pinia store (app.ts)
├── docs/                # Solo-dev runbook & EN/KM user guides
├── i18n/                # English (en.json) & Khmer (km.json) translations
├── tests/               # Vitest unit tests (i18n parity, audit diff, metrics, etc.)
├── nuxt.config.ts       # Nuxt & Nitro devProxy configuration
└── wrangler.toml        # Cloudflare Pages deployment configuration
```

---

## Related Repository

- Backend API: [`jl-platform-api`](https://github.com/SUPxZERO/jl-platform-api)
