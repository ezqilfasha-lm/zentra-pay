# Firebase Integration

This folder contains centralized Firebase utilities used across the app. The Supabase implementation remains in `src/integrations/supabase` and is commented out in feature code for reference.

## Structure

- **config.ts** – Firebase app initialization (Auth, Firestore, Storage, Functions). Uses `VITE_FIREBASE_*` env vars.
- **auth.ts** – Sign in, sign out, session, auth state listener. Exposes `FirebaseUser` and helpers compatible with the app’s `User`/`Session` usage.
- **firestore.ts** – Firestore helpers: `getOne`, `getMany`, `getWhere`, `getWhereSingle`, `insertOne`, `updateOne`, `deleteOne`, `deleteWhere`. Collection names match the previous Supabase tables: `companies`, `profiles`, `user_roles`, `module_permissions`, `employees`, `payroll_runs`, `payslips`, `backups`.
- **storage.ts** – Upload, download, delete for buckets `payslips` and `backups`. `getDownloadUrlForPath` for public/share URLs.
- **functions.ts** – Callable functions (`callFunction`) and `getAuthToken()` for HTTP endpoints (e.g. payroll chat). Callable names use camelCase: `createUser`, `sendPayslipEmail`, `generateBackup`, `restoreBackup`, `payrollChat` (HTTP).

## Environment Variables

In `.env`:

- `VITE_FIREBASE_API_KEY`
- `VITE_FIREBASE_AUTH_DOMAIN`
- `VITE_FIREBASE_PROJECT_ID`
- `VITE_FIREBASE_STORAGE_BUCKET`
- `VITE_FIREBASE_MESSAGING_SENDER_ID`
- `VITE_FIREBASE_APP_ID`
- `VITE_FIREBASE_MEASUREMENT_ID` (optional)

Optional: `VITE_FIREBASE_USE_EMULATORS=true` to point to local Auth, Firestore, Storage, and Functions emulators.

## Backend

Deploy Firebase Cloud Functions (callable and/or HTTP) with the same behavior as the previous Supabase Edge Functions: `create-user` → `createUser`, `send-payslip-email` → `sendPayslipEmail`, `generate-backup` → `generateBackup`, `restore-backup` → `restoreBackup`, and an HTTP function for payroll chat (e.g. `payrollChat`) that accepts an `Authorization: Bearer <idToken>` header.
