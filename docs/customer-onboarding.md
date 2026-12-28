# Customer onboarding runbook — Model 1 (shared multi-tenant)

One deployment (Vercel frontend + one Supabase project) serves every customer. Each
customer is a **company** (tenant), isolated by row-level security on `company_id`.
Onboarding a customer means creating their company and their admin user, then handing
over access — there is nothing to install.

For infrastructure provisioning (first deploy, secrets, SMTP) see [DEPLOYMENT.md](../DEPLOYMENT.md).

## One-time vendor setup (done once)

- Instance deployed: Vercel frontend + one Supabase project, with secrets set
  (`ANTHROPIC_API_KEY`, `RESEND_*`, `ALLOWED_ORIGINS`).
- **Supabase Auth → SMTP** is optional for now. The app sends no password-reset or invite
  emails; see [Known gaps](#known-gaps-when-selling-at-scale).
- The **first-ever user is auto-assigned `super_admin`** by the `handle_new_user` trigger.
  That is the *vendor* admin account — it can see all companies and use the Companies and
  User Management screens. It is kept in-house, never given to a customer.

Roles (`app_role` enum): `super_admin`, `admin`, `moderator`, `user`.

| Role | Scope |
|---|---|
| `super_admin` | Cross-tenant. Vendor only. Sees every company. |
| `admin` | Full payroll access **within one company**. The customer's own administrator. Cannot create logins. |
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
   verification step) and sets their `company_id` and role. Check both in the user list
   afterwards: the function does not report an error if either one fails to save.
3. **(Optional) Pre-set statutory config.** If the customer wants custom EPF/EIS overrides
   or attendance-based overtime from day one, set it in Settings while scoped to their
   company. Otherwise their admin configures it later.
   Settings → Payslip Design holds their payslip template, colour and logo. Get their
   permission before using their logo.
4. **Hand over access:**
   - the app URL
   - the admin's email and temporary password (share over a secure channel, not plain email)
   - instruction: at login, **pick the company**, sign in, then use **Change Password**
     (account menu, top right) straight away, so the vendor no longer knows it
5. **Customer runs payroll.** Their admin adds employees and runs payroll, all scoped to
   their company.
6. **Create any further logins for them.** Only the vendor super-admin can create users, so
   the customer sends requests to you. For a staff login, use **role = `user`** and the same
   email as on their employee record; otherwise they will not see their payslips. Staff see
   only their own finalized payslips.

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

- **No forgotten-password flow.** Users can change a password they know, but cannot reset one
  they have forgotten. The vendor has to set a new one in Supabase.
- **Customers cannot create their own logins.** Every new user goes through the vendor.
- **No billing or entitlement gating.** There is no subscription, payment, or seat limit in
  the app, so a non-paying tenant is not auto-locked. Handle billing out-of-band or add an
  entitlement layer.
- **Shared database.** All tenants share one Postgres, isolated by RLS. A customer or
  regulator needing a dedicated database is Model 2 (one Supabase project per customer),
  not covered here.
