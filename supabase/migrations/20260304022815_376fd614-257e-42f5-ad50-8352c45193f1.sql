ALTER TABLE public.profiles
  ADD COLUMN IF NOT EXISTS company_name text NOT NULL DEFAULT '',
  ADD COLUMN IF NOT EXISTS company_registration text NOT NULL DEFAULT '',
  ADD COLUMN IF NOT EXISTS company_address text NOT NULL DEFAULT '';