# Customer onboarding runbook — Model 1 (shared multi-tenant)

One deployment (Vercel frontend + one Supabase project) serves every customer. Each
customer is a **company** (tenant), isolated by row-level security on `company_id`.
Onboarding a customer means creating their company and their admin user, then handing
over access — there is nothing to install.

For infrastructure provisioning (first deploy, secrets, SMTP) see [DEPLOYMENT.md](../DEPLOYMENT.md).

## One-time vendor setup (done once)

- Instance deployed: Vercel frontend + one Supabase project, with secrets set
  (`ANTHROPIC_API_KEY`, `RESEND_*`, `ALLOWED_ORIGINS`).
- **Supabase Auth → SMTP configured**, so password-reset and invite emails send. This is
  needed for every customer.
- The **first-ever user is auto-assigned `super_admin`** by the `handle_new_user` trigger.
  That is the *vendor* admin account — it can see all companies and use the Companies and
  User Management screens. It is kept in-house, never given to a customer.

Roles (`app_role` enum): `super_admin`, `admin`, `moderator`, `user`.

| Role | Scope |
|---|---|
| `super_admin` | Cross-tenant. Vendor only. Sees every company. |
| `admin` | Full access **within one company**. The customer's own administrator. |
| `moderator` / `user` | Reduced access within one company (module permissions apply). |

## Per-customer onboarding (repeat for each business)

Do it all **in-app, signed in as the vendor super-admin** — no SQL required.

1. **Create the company.** Companies page → Add company → name, registration number,
   address. This row is the tenant; its `id` scopes all their data via RLS.
2. **Create their admin user.** User Management → Create User:
   - email, a generated temporary password, name
   - **role = `admin`** — never `super_admin` (that is cross-tenant, vendor-only)
   - assign to the company from step 1

   This runs the `create-user` edge function (super-admin-gated), which creates the auth
   user with `email_confirm: true` (the temporary password works immediately, no email
   verification step) and sets their `company_id` and role.
3. **(Optional) Pre-set statutory config.** If the customer wants custom EPF/EIS overrides
   or attendance-based overtime from day one, set it in Settings while scoped to their
   company. Otherwise their admin configures it later.
4. **Hand over access:**
   - the app URL
   - the admin's email and temporary password (share over a secure channel, not plain email)
   - instruction: at login, **pick the company**, sign in, then change the password
5. **Customer self-serves the rest.** Their admin adds employees, runs payroll, and creates
   any additional users (HR, viewer) from the app — all auto-scoped to their company.

## Verify isolation (once per new customer)

- Sign in as the new customer admin and confirm they see **only their own** company,
  employees, payroll, and payslips.
- Confirm they **cannot** reach another tenant's data. The RLS `company_id` policies enforce
  this. The login company picker listing all company names is expected and harmless — it
  only exposes id and name through the `list_login_companies` RPC.

## SQL fallback (only if the in-app path is unavailable)

Creating a user needs a Supabase Auth user — you cannot SQL-insert `profiles` directly
because it references `auth.users`.

Create the company:

```sql
insert into public.companies (name, registration_number, address)
values ('Acme Sdn Bhd', '202301234567', 'Kuala Lumpur')
returning id;
```

Then **Supabase dashboard → Authentication → Add user** (the `handle_new_user` trigger
creates their profile and a default `user` role), then attach them to the company and
promote to admin:

```sql
update public.profiles
set company_id = '<company-id>'
where email = '<their-email>';

update public.user_roles
set role = 'admin'
where user_id = (select id from auth.users where email = '<their-email>');
```

## Offboarding

- Suspend or delete the customer's users in Supabase Auth; optionally delete the company row.
- Decide a data-retention stance first — this is payroll PII (salaries, IC numbers).

## Known gaps when selling at scale

- **No billing or entitlement gating.** There is no subscription, payment, or seat limit in
  the app, so a non-paying tenant is not auto-locked. Handle billing out-of-band or add an
  entitlement layer.
- **Shared database.** All tenants share one Postgres, isolated by RLS. A customer or
  regulator needing a dedicated database is Model 2 (one Supabase project per customer),
  not covered here.
