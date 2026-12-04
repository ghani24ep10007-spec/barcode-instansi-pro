-- =============================================================================
-- BARCODE-INSTANSI-PRO: SUPABASE POSTGRESQL SCHEMA, OAUTH & STRICT RLS (3 ROLE)
-- Roles: admin | staf | pemilik_toko
-- =============================================================================

CREATE EXTENSION IF NOT EXISTS "pgcrypto";

-- 1. Profil Pengguna (sinkron otomatis dengan Supabase Auth / OAuth Google & GitHub)
CREATE TABLE IF NOT EXISTS public.profiles (
  id UUID PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
  email TEXT NOT NULL,
  full_name TEXT,
  role TEXT NOT NULL DEFAULT 'staf' CHECK (role IN ('admin', 'staf', 'pemilik_toko')),
  instansi_name TEXT DEFAULT 'Instansi Pusat',
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 2. Master Produk & Barcode Instansi
CREATE TABLE IF NOT EXISTS public.products_barcodes (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  barcode_code TEXT NOT NULL UNIQUE,
  name TEXT NOT NULL,
  category TEXT NOT NULL,
  unit_price NUMERIC(14,2) NOT NULL DEFAULT 0,
  stock_qty INTEGER NOT NULL DEFAULT 0,
  min_stock INTEGER NOT NULL DEFAULT 10,
  printed_count INTEGER NOT NULL DEFAULT 0,
  created_by UUID REFERENCES auth.users(id),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 3. Log Performa Pembuatan & Cetak Barcode (Real-Time Analytics)
CREATE TABLE IF NOT EXISTS public.barcode_print_logs (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  product_id UUID NOT NULL REFERENCES public.products_barcodes(id) ON DELETE CASCADE,
  qty_printed INTEGER NOT NULL CHECK (qty_printed > 0),
  printed_by UUID REFERENCES auth.users(id),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 4. Transaksi Penjualan Harian
CREATE TABLE IF NOT EXISTS public.sales_transactions (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  product_id UUID NOT NULL REFERENCES public.products_barcodes(id) ON DELETE RESTRICT,
  barcode_code TEXT NOT NULL,
  qty_sold INTEGER NOT NULL CHECK (qty_sold > 0),
  unit_price NUMERIC(14,2) NOT NULL,
  total_amount NUMERIC(14,2) GENERATED ALWAYS AS (qty_sold * unit_price) STORED,
  sold_by UUID REFERENCES auth.users(id),
  sold_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 5. Notifikasi Stok Kritis Otomatis
CREATE TABLE IF NOT EXISTS public.stock_alerts (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  product_id UUID NOT NULL REFERENCES public.products_barcodes(id) ON DELETE CASCADE,
  barcode_code TEXT NOT NULL,
  product_name TEXT NOT NULL,
  current_stock INTEGER NOT NULL,
  min_stock INTEGER NOT NULL,
  is_resolved BOOLEAN NOT NULL DEFAULT FALSE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- Helper baca role aman
CREATE OR REPLACE FUNCTION public.my_role()
RETURNS TEXT LANGUAGE SQL STABLE SECURITY DEFINER AS $$
  SELECT COALESCE((SELECT role FROM public.profiles WHERE id = auth.uid()), 'staf');
$$;

-- Trigger otomatis buat profil saat pengguna daftar/login via OAuth
CREATE OR REPLACE FUNCTION public.handle_new_oauth_user()
RETURNS TRIGGER LANGUAGE plpgsql SECURITY DEFINER AS $$
BEGIN
  INSERT INTO public.profiles (id, email, full_name, role)
  VALUES (
    NEW.id,
    COALESCE(NEW.email, ''),
    COALESCE(NEW.raw_user_meta_data ->> 'full_name', NEW.raw_user_meta_data ->> 'name', 'Pengguna Baru'),
    'staf'
  ) ON CONFLICT (id) DO NOTHING;
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS on_auth_user_created ON auth.users;
CREATE TRIGGER on_auth_user_created
  AFTER INSERT ON auth.users
  FOR EACH ROW EXECUTE FUNCTION public.handle_new_oauth_user();

-- Trigger otomatis notifikasi stok rendah saat stok <= min_stock
CREATE OR REPLACE FUNCTION public.check_low_stock_alert()
RETURNS TRIGGER LANGUAGE plpgsql SECURITY DEFINER AS $$
BEGIN
  IF NEW.stock_qty <= NEW.min_stock THEN
    INSERT INTO public.stock_alerts (product_id, barcode_code, product_name, current_stock, min_stock)
    VALUES (NEW.id, NEW.barcode_code, NEW.name, NEW.stock_qty, NEW.min_stock);
  ELSE
    UPDATE public.stock_alerts SET is_resolved = TRUE WHERE product_id = NEW.id AND is_resolved = FALSE;
  END IF;
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_low_stock_alert ON public.products_barcodes;
CREATE TRIGGER trg_low_stock_alert
  AFTER INSERT OR UPDATE OF stock_qty ON public.products_barcodes
  FOR EACH ROW EXECUTE FUNCTION public.check_low_stock_alert();

-- Aktifkan Strict RLS pada seluruh tabel
ALTER TABLE public.profiles ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.products_barcodes ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.barcode_print_logs ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.sales_transactions ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.stock_alerts ENABLE ROW LEVEL SECURITY;

-- Policy RBAC (Admin = Full, Staf = Operasional tanpa delete, Pemilik Toko = Read-Only Analitik)
DROP POLICY IF EXISTS "profiles_read_own_or_admin" ON public.profiles;
CREATE POLICY "profiles_read_own_or_admin" ON public.profiles FOR SELECT TO authenticated
  USING (id = auth.uid() OR public.my_role() IN ('admin', 'pemilik_toko'));

DROP POLICY IF EXISTS "products_select_all_auth" ON public.products_barcodes;
CREATE POLICY "products_select_all_auth" ON public.products_barcodes FOR SELECT TO authenticated USING (true);

DROP POLICY IF EXISTS "products_insert_admin_staf" ON public.products_barcodes;
CREATE POLICY "products_insert_admin_staf" ON public.products_barcodes FOR INSERT TO authenticated
  WITH CHECK (public.my_role() IN ('admin', 'staf'));

DROP POLICY IF EXISTS "products_update_admin_staf" ON public.products_barcodes;
CREATE POLICY "products_update_admin_staf" ON public.products_barcodes FOR UPDATE TO authenticated
  USING (public.my_role() IN ('admin', 'staf')) WITH CHECK (public.my_role() IN ('admin', 'staf'));

DROP POLICY IF EXISTS "products_delete_admin_only" ON public.products_barcodes;
CREATE POLICY "products_delete_admin_only" ON public.products_barcodes FOR DELETE TO authenticated
  USING (public.my_role() = 'admin');

DROP POLICY IF EXISTS "sales_select_all_auth" ON public.sales_transactions;
CREATE POLICY "sales_select_all_auth" ON public.sales_transactions FOR SELECT TO authenticated USING (true);

DROP POLICY IF EXISTS "sales_insert_admin_staf" ON public.sales_transactions;
CREATE POLICY "sales_insert_admin_staf" ON public.sales_transactions FOR INSERT TO authenticated
  WITH CHECK (public.my_role() IN ('admin', 'staf'));

DROP POLICY IF EXISTS "alerts_select_all_auth" ON public.stock_alerts;
CREATE POLICY "alerts_select_all_auth" ON public.stock_alerts FOR SELECT TO authenticated USING (true);