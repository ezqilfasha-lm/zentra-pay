# ZentraPay — Deployment Guide

Deploying for a client = **host the static frontend on Vercel** + **provision a
dedicated production Supabase project**. There is no server to run: the frontend
is static files, and Supabase is fully managed.

| Half | What it is | Where it goes |
|------|------------|---------------|
| Frontend | Vite/React SPA, builds to `dist/` | Vercel (static + CDN) |
| Backend | Postgres + RLS + triggers + storage + 5 Edge Functions | Supabase (new prod project) |

---

## Part A — Backend: new production Supabase project

### A1. Create the project
Supabase dashboard → **New project**. Pick a region close to the client
(e.g. Southeast Asia / Singapore for Malaysia). Save the DB password.
From **Project Settings → API**, note:
- Project URL (`https://<ref>.supabase.co`)
- `anon` / publishable key (public — goes in the frontend)
- `service_role` key (secret — **never** in the frontend; functions only)

### A2. Install the Supabase CLI
The CLI is not installed locally. Use one of:
```powershell
scoop install supabase           # Windows (scoop)
# or run ad-hoc without installing:
npx supabase@latest --version
```

### A3. Link the repo to the new project
```powershell
npx supabase login
npx supabase link --project-ref <ref>
```

### A4. Push the schema (provisions everything)
```powershell
npx supabase db push
```
This applies every migration in `supabase/migrations/`, which creates:
- all tables (`companies`, `profiles`, `user_roles`, `employees`, `payroll_runs`,
  `payslips`, `module_permissions`, `custom_roles`, `attendance_logs`,
  `leave_requests`, `announcements`, `backups`)
- the `app_role` enum **including `super_admin`** (added in a later migration)
- Row-Level Security policies (multi-tenant isolation by `company_id`)
- the `on_auth_user_created` trigger → auto-creates a `profiles` row + a
  `user_roles` row on every new auth user. **The first ever user becomes
  `super_admin`; everyone after is `user`.**
- storage buckets: **`payslips` (private, per-company folder `<companyId>/<id>.pdf`)** and
  **`backups` (private, per-company folder `<companyId>/<file>`)**

> Gotcha: the migration that runs `ALTER TYPE app_role ADD VALUE 'super_admin'`
> is in its own file, so it commits before later migrations use the value. If
> `db push` ever errors on the enum, run that one file alone first, then re-run.

### A5. Deploy the Edge Functions
```powershell
npx supabase functions deploy create-user
npx supabase functions deploy send-payslip-email
npx supabase functions deploy payroll-chat
npx supabase functions deploy generate-backup
npx supabase functions deploy restore-backup
```
`supabase/config.toml` already sets `verify_jwt = false` for `payroll-chat`,
`generate-backup`, `restore-backup` (they do their own auth — except
`payroll-chat`, see Part C).

### A6. Set function secrets
`SUPABASE_URL`, `SUPABASE_ANON_KEY`, `SUPABASE_SERVICE_ROLE_KEY` are injected
automatically. You must set the two external ones:
```powershell
npx supabase secrets set RESEND_API_KEY=<resend_key>             # payslip emails
npx supabase secrets set RESEND_FROM_EMAIL=payroll@client.com    # verified sender (see Part C #1)
npx supabase secrets set ANTHROPIC_API_KEY=<anthropic_api_key>   # AI chat (Claude)
npx supabase secrets set ALLOWED_ORIGINS=https://payroll.client.com   # CORS allowlist (comma-separated); unset = "*"
```

### A7. Configure Auth
Dashboard → **Authentication**:
- **Providers → Email**: turn **OFF** "Allow new users to sign up". The app is
  invite-only — users are created by a super_admin via the in-app dialog
  (`create-user` function), not self-signup.
- **URL Configuration**: set **Site URL** and add **Redirect URLs** for your
  Vercel domain (e.g. `https://payroll.client.com`, plus the `*.vercel.app`
  preview URL during testing).
- **SMTP** (optional but recommended): configure custom SMTP so password-reset
  emails come from the client's domain.

### A8. Seed the first company + super-admin (bootstrap)
`Login.tsx` makes you pick a company from a dropdown *before* sign-in, but
companies are normally created in-app — so seed one row first.

1. Dashboard → **SQL Editor**, run (edit the values):
   ```sql
   insert into public.companies (name, registration_number, address)
   values ('Client Sdn Bhd', '202301234567', 'Kuala Lumpur, Malaysia')
   returning id;
   ```
2. Dashboard → **Authentication → Users → Add user**. Enter the admin email +
   password and tick **Auto Confirm**. The signup trigger fires and — because
   this is the first user — assigns it the **`super_admin`** role automatically.
3. (Optional) Link that admin to the company (super_admin sees all companies, so
   this is cosmetic):
   ```sql
   update public.profiles
   set company_id = '<company-id-from-step-1>'
   where email = '<admin-email>';
   ```

### A9. Smoke-test the backend
```powershell
# The login dropdown now reads companies via a SECURITY DEFINER RPC that returns only
# (id, name) — the companies table is no longer anon-readable directly. This should
# return your seeded row:
curl -X POST "https://<ref>.supabase.co/rest/v1/rpc/list_login_companies" `
  -H "apikey: <anon-key>" -H "Content-Type: application/json" -d "{}"
```

---

## Part B — Frontend on Vercel

### B1. Pre-flight (see Part C for the must-fix items first)
- `vercel.json` (already in repo) configures the build and the SPA rewrite so
  deep links like `/employees` don't 404.
- Make sure `.env` is **not** committed (Part C). Production values are set in
  the Vercel dashboard, not in the repo.

### B2. Push to GitHub
Push the `main` branch to your GitHub remote.

### B3. Import into Vercel
- vercel.com → **Add New → Project** → import the repo.
- Framework preset: **Vite** (auto-detected). Build `npm run build`, output `dist`
  (also pinned in `vercel.json`).

### B4. Set environment variables (Project → Settings → Environment Variables)
Use the values from the **new production** Supabase project:
```
VITE_SUPABASE_URL            = https://<ref>.supabase.co
VITE_SUPABASE_PUBLISHABLE_KEY = <anon public key>
```
> Vite inlines these at **build time**. If you change them, redeploy.

### B5. Deploy + custom domain
- Deploy. Verify the login page loads and the company dropdown shows your seeded
  company, then sign in with the super-admin from A8.
- Project → **Domains** → add the client's domain; follow the DNS instructions.
- Go back to **A7** and add the final domain to Supabase Auth Redirect URLs.

---

## Part C — Must-fix before handing to the client

This pays real people and stores salaries + IC numbers (PDPA-relevant). Address
these before go-live:

1. **Payslip email — set the verified sender.** ✅ Code fixed: the `from`
   address is now read from the `RESEND_FROM_EMAIL` secret
   (`supabase/functions/send-payslip-email/index.ts`). You still must create a
   Resend account, **verify the client's domain**, and set `RESEND_FROM_EMAIL`
   to an address on it (A6). If you leave the secret unset it falls back to
   Resend's sandbox `onboarding@resend.dev`, which only delivers to the Resend
   account owner — so real employees won't receive payslips until the secret is set.
   The **Email Payslip** button is hidden until then. To show it, set
   `VITE_PAYSLIP_EMAIL_ENABLED=true` in Vercel and redeploy.

2. **`payroll-chat` auth.** ✅ Code fixed: the function now returns `401` unless
   the caller presents a valid user JWT (a real `sub`), so it's no longer an open
   proxy for AI credits. `verify_jwt` stays `false` on purpose so the browser CORS
   preflight still works; auth is enforced in code (same pattern as backup/restore).
   **Deploy required to take effect** (`supabase functions deploy payroll-chat`).
   ✅ Decoupled from Lovable: the AI chat now calls **Anthropic's Claude API**
   directly (model `claude-haiku-4-5`) via the `ANTHROPIC_API_KEY` secret — no
   dependency on Lovable's gateway. Get a key from console.anthropic.com.

3. **Secrets out of git.** Remove `.env` from the repo, add it to `.gitignore`,
   rotate the keys, and use `.env.example` as the template. (The anon key is
   public-by-design, but it shouldn't live in history.)

4. **Statutory accuracy.** ✅ SOCSO, EIS and Lindung 24 Jam (SKBBK) use the official
   PERKESO wage-band schedules (RM6,000 ceiling; sources cited in
   `src/domain/seedData.ts`), EPF follows the Third Schedule wage bands and leaves out overtime, and PCB
   subtracts standard reliefs. Checkpoints are pinned in
   `src/domain/__tests__/statutory-reference.unit.test.ts`. **Still not modelled:**
   - PCB is a labelled estimate, not the cumulative LHDN MTD (no marital category /
     children / year-to-date).
   - SOCSO second category (employees aged 60 and above).
   - EPF for foreign workers (charged at the standard 11% / 13% / 12%).
   - The higher Lindung 24 Jam schedules due from June 2028 and June 2031.
   See Part D.

5. **Payslip bucket privacy.** ✅ Fixed: the `payslips` bucket is now **private** with
   company-folder-scoped storage policies, and the app shares payslips via **7-day
   signed URLs** (email link + copy link) instead of public URLs. The in-PDF QR now
   encodes a text summary rather than a public link. ⚠️ The bucket migration
   (`20260725100004`) and the frontend build **must deploy together** — see Part D.

6. **Backup/restore.** ✅ Hardened: `restore-backup` now runs the wipe+restore in a
   single transaction via a SECURITY DEFINER function with an explicit column whitelist
   (no partial-loss window, no mass-assignment), and `generate-backup` neutralizes CSV
   formula injection. ✅ Both work on one company at a time (`20261228100001`): a backup
   names its company, and a restore refuses any other company's file. Backups made before
   this change cannot be restored, because they may be incomplete. Backups cover employees,
   payroll runs and payslips only, and nothing creates them automatically.

---

## Part D — Security & statutory hardening release (deploy checklist)

This release adds 7 migrations, rewrites the edge functions, makes the payslips bucket
private, and corrects the statutory math. Deploy it as one unit in this order.

### D1. New migrations (applied by `npx supabase db push` in A4)
`supabase/migrations/2026072510000{1..7}` — additive and idempotent:

| File | Effect |
|------|--------|
| `...100001` | `profiles` self-update `WITH CHECK` + trigger — a user can no longer change their own `company_id` (closes cross-tenant takeover) |
| `...100002` | `user_roles` policy blocks an admin from granting `super_admin` |
| `...100003` | drops the world-readable `companies` policy; adds `list_login_companies()` RPC (returns only `id,name`, granted to `anon`) |
| `...100004` | **`payslips` bucket → private** + company-folder-scoped storage policies |
| `...100005` | role-gates `UPDATE`/`DELETE` on `attendance_logs` / `leave_requests` (stops self-approval) |
| `...100006` | adds `companies.settings` (per-company statutory/overtime config) + admin update policy |
| `...100007` | `restore_user_backup(jsonb)` transactional, column-whitelisted restore function |
| `20261211100001` | adds `employees.deleted` (soft delete, issue #13) and re-creates `restore_user_backup` with `deleted` whitelisted |
| `20261211100002` | adds `employees.is_foreign_worker` and `employees.skbbk_opted_out` (Lindung 24 Jam) and re-creates `restore_user_backup` with both whitelisted |
| `20261228100001` | adds `backups.company_id`, `export_company_backup` and `restore_company_backup`, limits backup records and files to the company's admins, and removes `restore_user_backup` |
| `20261230100001` | adds `payslips.employee_details`, a copy of the employee's printed details saved when the payroll run is finalized; already finalized payslips get the details on record when it is applied |

### D2. Ordering constraint (important)
The bucket migration (`...100004`) changes the storage path to `<companyId>/<id>.pdf` and
makes the bucket private. **Deploy the migration and the frontend together.** If the
migration lands before the new frontend, payslip uploads (still using the old flat path)
will be rejected by the new storage policies.

The employee-column migrations (`20261211100001`, `20261211100002`) must be applied
**before** the frontend and `payroll-chat` that use them: removing an employee sets
`employees.deleted`, saving one writes the Lindung 24 Jam fields, and the AI chat filters on
`deleted`. Without the columns, all three fail.

Apply `20261228100001`, then redeploy `generate-backup` and `restore-backup`, then deploy the
frontend. Until all three are live, restore shows an error and changes nothing, and a backup
made by the old `generate-backup` cannot be restored later. Make a new backup of every company
afterwards.

Apply `20261230100001` before the frontend. It needs no function redeploy, and older backups can
still be restored.

To test the migrations and access rules on a temporary local PostgreSQL, put its `bin` folder
on `PATH` and run `bash supabase/tests/run_local.sh`. GitHub also runs this on every pull request.

### D3. New secret
Set `ALLOWED_ORIGINS` (A6) to your production origin(s), comma-separated. If unset, CORS
falls back to `*` (fine for local dev, not recommended for production).

### D4. Redeploy all edge functions (A5)
All five changed (shared CORS + hardening). Redeploy `create-user`, `send-payslip-email`,
`payroll-chat`, `generate-backup`, `restore-backup`.

### D5. `types.ts`
`src/integrations/supabase/types.ts` was hand-edited to add `companies.settings` and the
`list_login_companies` RPC. Optionally regenerate it from the live schema
(`npx supabase gen types typescript`) after `db push`.

### D6. Post-deploy manual RLS checks
- **Normal user:** cannot change own `company_id` (trigger raises); sees only their own
  company; cannot download another company's payslip PDF (private bucket, folder-scoped).
- **Admin:** can edit own company settings; **cannot** self-grant `super_admin`; cannot
  approve a leave request as a plain member.
- **Super admin:** can switch companies and (re)assign `company_id`.
- **Login:** the company dropdown still populates (via `list_login_companies` RPC).

### D7. Statutory sign-off
Verify these official checkpoints (pinned in the reference test) before real payroll:

| Wage | SOCSO emp/er | EPF emp/er | EIS emp/er | Lindung 24 Jam (emp) |
|------|--------------|------------|------------|----------------------|
| RM3,000 | 14.75 / 51.65 | 330 / 390 | 5.90 / 5.90 | 22.15 |
| RM6,000 | 29.75 / 104.15 | 660 / 720 | 11.90 / 11.90 | 44.65 |
| > RM6,000 | capped 29.75 / 104.15 | 11% / 12% | capped 11.90 | capped 44.65 |

Lindung 24 Jam applies to payroll periods from June 2026. Mark foreign workers and
Malaysian employees who opted out on each employee's record before running payroll.

PCB is a labelled estimate (reliefs applied, but not the cumulative LHDN MTD).

---

## Quick reference — what needs configuring

| Item | Where | Value |
|------|-------|-------|
| `VITE_SUPABASE_URL` | Vercel env | prod project URL |
| `VITE_SUPABASE_PUBLISHABLE_KEY` | Vercel env | prod anon key |
| `RESEND_API_KEY` | Supabase function secret | from Resend (verified domain) |
| `RESEND_FROM_EMAIL` | Supabase function secret | sender on the verified domain |
| `ANTHROPIC_API_KEY` | Supabase function secret | Claude API key (AI chat) |
| `ALLOWED_ORIGINS` | Supabase function secret | prod origin(s), comma-separated (CORS) |
| Auth redirect URLs | Supabase Auth | Vercel domain(s) |
| Public signups | Supabase Auth | **disabled** |
| First company row | Supabase SQL | seeded manually (A8) |
| First super-admin | Supabase Auth → Users | first user (auto super_admin) |
