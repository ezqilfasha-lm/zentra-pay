
ALTER TABLE public.profiles ADD COLUMN IF NOT EXISTS custom_statutory_rates jsonb DEFAULT NULL;
