# ZentraPay

Multi-tenant Malaysian payroll & HR platform: employee management, monthly payroll with
statutory contributions (EPF / SOCSO / EIS / PCB), payslip generation (PDF + email),
attendance, leave, announcements, and role-based access.

## Tech stack

- **Frontend:** Vite + React 18 + TypeScript, Tailwind CSS, shadcn/ui
- **State:** Zustand (payroll domain), TanStack Query provider
- **Backend:** Supabase (Postgres + Auth + Storage + Edge Functions)
- **Hosting:** Vercel (SPA)

## Prerequisites

- Node.js 18+ (or [Bun](https://bun.sh) — a `bun.lock` is checked in)
- A Supabase project (see `supabase/` for schema migrations and edge functions)

## Local development

```sh
npm install            # or: bun install
cp .env.example .env    # then fill in your Supabase values
npm run dev             # starts Vite on http://localhost:8080
```

### Environment variables

Set these in `.env` for local dev and in the Vercel dashboard for production (see
`.env.example`):

- `VITE_SUPABASE_URL`
- `VITE_SUPABASE_PUBLISHABLE_KEY` (anon/public key — never the service_role key)

The `service_role` key belongs only in Supabase Edge Function secrets, never the frontend.

## Scripts

| Command | Description |
|---|---|
| `npm run dev` | Start the dev server |
| `npm run build` | Production build to `dist/` |
| `npm run test` | Run the Vitest suite |
| `npm run test:coverage` | Run tests with coverage |
| `npm run lint` | Lint |
| `npm run typecheck` | `tsc --noEmit` |

## Backend (Supabase)

- **Migrations:** `supabase/migrations/` — apply with `supabase db push`.
- **Edge functions:** `supabase/functions/` — deploy with `supabase functions deploy <name>`.
  Required secrets include `ANTHROPIC_API_KEY` (payroll-chat AI, Claude),
  `RESEND_API_KEY` / `RESEND_FROM_EMAIL` (send-payslip-email), and
  `ALLOWED_ORIGINS` (CORS allowlist).

## Deployment

See [DEPLOYMENT.md](DEPLOYMENT.md) for the full deploy checklist.

## Statutory calculations

Payroll statutory figures (EPF / SOCSO / EIS / Lindung 24 Jam / PCB) are implemented in
`src/domain/payrollEngine.ts` and `src/domain/seedData.ts` with reference-value tests in
`src/domain/__tests__/`. **Verify these against the official PERKESO / KWSP / LHDN
schedules before relying on them for statutory filing** — PCB in particular is a labelled
estimate, not the official cumulative MTD.
