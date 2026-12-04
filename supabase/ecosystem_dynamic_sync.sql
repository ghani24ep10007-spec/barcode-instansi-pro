-- =============================================================================
-- SUPABASE DYNAMIC ECOSYSTEM SYNC & 3-EMAIL ADMIN RBAC (rcabjsojpqgljbefadpt)
-- =============================================================================
CREATE EXTENSION IF NOT EXISTS "pgcrypto";

-- 1. Daftar 3 Email Resmi Admin Ekosistem Rizqi Ghani Adinata
CREATE TABLE IF NOT EXISTS public.authorized_admin_emails (
  email TEXT PRIMARY KEY,
  label TEXT NOT NULL,
  scope TEXT NOT NULL,
  active BOOLEAN NOT NULL DEFAULT TRUE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

INSERT INTO public.authorized_admin_emails (email, label, scope) VALUES
  ('ghani.24ep10007@students.unugha.id', 'Akun Kampus UNUGHA (GitHub Primary)', 'GitHub + Akademik + AI Studio #1'),
  ('maulanasahir895@gmail.com',          'Akun Operasional Utama',              'Domain + Cloudflare + AI Studio #2'),
  ('ghanisyifanur@gmail.com',            'Akun Cloud & Vercel Utama',           'Vercel + Supabase + AI Studio #3')
ON CONFLICT (email) DO NOTHING;

-- 2. Registry Dinamis WebApp & Status Live (Pengganti Data Statis)
CREATE TABLE IF NOT EXISTS public.ecosystem_services (
  kode TEXT PRIMARY KEY,
  nama TEXT NOT NULL,
  platform TEXT NOT NULL,
  url TEXT NOT NULL,
  repo_url TEXT,
  last_http_code INTEGER DEFAULT 200,
  last_latency_ms INTEGER DEFAULT 0,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

INSERT INTO public.ecosystem_services (kode, nama, platform, url, repo_url) VALUES
  ('super-suite', 'Ghani Super-Suite Dynamic Hub', 'Vercel (Node 22 LTS)', 'https://ghani-super-suite.vercel.app/', 'https://github.com/ghani24ep10007-spec/ghani-super-suite'),
  ('barcode-pro', 'BarcodeInstansi Pro (Next.js)', 'Cloudflare Pages',     'https://barcode-instansi-pro.pages.dev/', 'https://github.com/ghani24ep10007-spec/barcode-instansi-pro'),
  ('aset',        'SIM-ASET UNUGHA & WebCraft',    'Vercel + Supabase',    'https://app.syifanur.my.id/', 'https://github.com/ghani24ep10007-spec'),
  ('selamanya',   'Selamanya Syifa Nur Aeni v3.0', 'Cloudflare Pages',     'https://selamanya.syifanur.my.id/', 'https://github.com/ghani24ep10007-spec')
ON CONFLICT (kode) DO UPDATE SET
  url = EXCLUDED.url,
  repo_url = EXCLUDED.repo_url,
  updated_at = NOW();

-- 3. Log Eksekusi Dinamis Google AI Studio & Multi-Email Failover
CREATE TABLE IF NOT EXISTS public.ai_studio_runs (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  email_slot TEXT NOT NULL,
  model_used TEXT NOT NULL,
  prompt_preview TEXT NOT NULL,
  switched_count INTEGER NOT NULL DEFAULT 0,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- Strict RLS
ALTER TABLE public.authorized_admin_emails ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.ecosystem_services ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.ai_studio_runs ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "eco_services_public_read" ON public.ecosystem_services;
CREATE POLICY "eco_services_public_read" ON public.ecosystem_services FOR SELECT USING (true);

DROP POLICY IF EXISTS "eco_services_admin_write" ON public.ecosystem_services;
CREATE POLICY "eco_services_admin_write" ON public.ecosystem_services FOR ALL TO authenticated
  USING (EXISTS (SELECT 1 FROM public.authorized_admin_emails a WHERE a.email = (auth.jwt() ->> 'email') AND a.active = true));

DROP POLICY IF EXISTS "admin_emails_self_read" ON public.authorized_admin_emails;
CREATE POLICY "admin_emails_self_read" ON public.authorized_admin_emails FOR SELECT TO authenticated
  USING (email = (auth.jwt() ->> 'email'));

DROP POLICY IF EXISTS "ai_runs_admin_only" ON public.ai_studio_runs;
CREATE POLICY "ai_runs_admin_only" ON public.ai_studio_runs FOR ALL TO authenticated
  USING (EXISTS (SELECT 1 FROM public.authorized_admin_emails a WHERE a.email = (auth.jwt() ->> 'email') AND a.active = true));