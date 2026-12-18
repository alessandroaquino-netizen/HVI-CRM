-- HVI CRM — PRODUCTION, phase D: rounds 7 and 8. Paste into the PRODUCTION Supabase SQL Editor and run once,
-- right before merging the pull request. It is one transaction: if anything fails, nothing is changed. Safe to run again.
-- Run 00_precheck_READ_ONLY.sql first.
BEGIN;

-- ════ PART 1: migration_round7.sql ════
-- HVI CRM — Migration round 7 (Dec 15 meeting): supplier names are restricted.
-- Everyone else sees a code name ("Supplier A"); the real names, the invoices and the stored invoice files are readable
-- only by people with app_users.can_see_suppliers. Enforced here, in the database, not only on screen.
-- Requires the DTC invoice migrations and migration_user_management.sql. Safe to run multiple times.

-- ─── 1. Who may see suppliers ──────────────────────────────────────────────
ALTER TABLE app_users ADD COLUMN IF NOT EXISTS can_see_suppliers boolean NOT NULL DEFAULT false;
-- Starting list: Adriana (info@), Tony (support@) and the system owner. Only applied while nobody has the permission yet.
UPDATE app_users SET can_see_suppliers = true
 WHERE email IN ('info@highvoltageindustries.com','support@highvoltageindustries.com','alessandro.aquino@highvoltageindustries.com')
   AND NOT EXISTS (SELECT 1 FROM app_users WHERE can_see_suppliers);

CREATE OR REPLACE FUNCTION can_see_suppliers() RETURNS boolean
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT EXISTS (SELECT 1 FROM app_users
                  WHERE email = lower(coalesce(auth.jwt() ->> 'email', '')) AND status = 'active' AND can_see_suppliers);
$$;
GRANT EXECUTE ON FUNCTION can_see_suppliers() TO authenticated;

-- Being an administrator is not enough to hand out this permission, or to take over an account that has it.
CREATE OR REPLACE FUNCTION app_users_guard_supplier_access() RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
BEGIN
  IF auth.jwt() IS NULL OR can_see_suppliers() THEN RETURN NEW; END IF;           -- SQL editor, or an authorised person
  IF TG_OP = 'INSERT' THEN
    IF NEW.can_see_suppliers THEN RAISE EXCEPTION 'Only someone who can see suppliers can give that access.'; END IF;
  ELSIF NEW.can_see_suppliers IS DISTINCT FROM OLD.can_see_suppliers
     OR (OLD.can_see_suppliers AND NEW.email IS DISTINCT FROM OLD.email) THEN
    RAISE EXCEPTION 'Only someone who can see suppliers can change that access.';
  END IF;
  RETURN NEW;
END $$;
DROP TRIGGER IF EXISTS app_users_supplier_guard ON app_users;
CREATE TRIGGER app_users_supplier_guard BEFORE INSERT OR UPDATE ON app_users
  FOR EACH ROW EXECUTE FUNCTION app_users_guard_supplier_access();

-- ─── 2. Code names (everyone) and real names (restricted) ──────────────────
CREATE TABLE IF NOT EXISTS suppliers (
  code        text primary key,
  alias       text not null,
  sort_order  int  not null default 0
);
CREATE TABLE IF NOT EXISTS supplier_private (
  code          text primary key references suppliers(code) on delete cascade,
  real_name     text not null,
  match_pattern text            -- recognises the supplier on an uploaded invoice (regular expression)
);
INSERT INTO suppliers (code, alias, sort_order) VALUES
  ('sup-01','Supplier A',1), ('sup-02','Supplier B',2), ('sup-03','Supplier C',3),
  ('sup-04','Supplier D',4), ('sup-05','Supplier E',5), ('sup-06','Supplier F',6), ('other','Other',99)
ON CONFLICT (code) DO NOTHING;
INSERT INTO supplier_private (code, real_name, match_pattern) VALUES
  ('sup-01','Bing Bing (China)',            'bing\s*bing|thor'),
  ('sup-02','US Screen Printer',            NULL),
  ('sup-03','Print Theory / Avi (Hats)',    'print\s*theory'),
  ('sup-04','Alibaba',                      NULL),
  ('sup-05','All About Challenge Coins',    NULL),
  ('sup-06','Sticker Mule',                 'sticker\s*mule'),
  ('other','Other',                         NULL)
ON CONFLICT (code) DO NOTHING;

ALTER TABLE suppliers        ENABLE ROW LEVEL SECURITY;
ALTER TABLE supplier_private ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "suppliers read"         ON suppliers;
DROP POLICY IF EXISTS "suppliers write"        ON suppliers;
DROP POLICY IF EXISTS "supplier_private all"   ON supplier_private;
CREATE POLICY "suppliers read"       ON suppliers        FOR SELECT TO authenticated USING (is_hvi_user());
CREATE POLICY "suppliers write"      ON suppliers        FOR ALL    TO authenticated USING (can_see_suppliers()) WITH CHECK (can_see_suppliers());
CREATE POLICY "supplier_private all" ON supplier_private FOR ALL    TO authenticated USING (can_see_suppliers()) WITH CHECK (can_see_suppliers());

-- ─── 3. Replace the names stored on records with codes ─────────────────────
DO $$
DECLARE t text;
BEGIN
  FOREACH t IN ARRAY ARRAY['dtc_products','dtc_financials','dtc_invoices'] LOOP
    EXECUTE format($q$UPDATE %I SET manufacturer = CASE manufacturer
        WHEN 'bing-bing' THEN 'sup-01' WHEN 'screen-printer' THEN 'sup-02' WHEN 'print-theory' THEN 'sup-03'
        WHEN 'alibaba' THEN 'sup-04' WHEN 'all-about-cc' THEN 'sup-05' WHEN 'sticker-mule' THEN 'sup-06' END
      WHERE manufacturer IN ('bing-bing','screen-printer','print-theory','alibaba','all-about-cc','sticker-mule')$q$, t);
  END LOOP;
END $$;

-- ─── 4. Invoices carry supplier names everywhere: restrict them entirely ───
DO $$
DECLARE t text; p record;
BEGIN
  FOREACH t IN ARRAY ARRAY['dtc_invoices','dtc_invoice_lines','dtc_product_aliases'] LOOP
    FOR p IN SELECT policyname FROM pg_policies WHERE schemaname = 'public' AND tablename = t LOOP
      EXECUTE format('DROP POLICY %I ON %I', p.policyname, t);
    END LOOP;
    EXECUTE format('ALTER TABLE %I ENABLE ROW LEVEL SECURITY', t);
    EXECUTE format('CREATE POLICY "%1$s suppliers only" ON %1$I FOR ALL TO authenticated USING (can_see_suppliers()) WITH CHECK (can_see_suppliers())', t);
  END LOOP;
END $$;

DROP POLICY IF EXISTS "dtc-invoices read"   ON storage.objects;
DROP POLICY IF EXISTS "dtc-invoices insert" ON storage.objects;
DROP POLICY IF EXISTS "dtc-invoices update" ON storage.objects;
DROP POLICY IF EXISTS "dtc-invoices delete" ON storage.objects;
CREATE POLICY "dtc-invoices read"   ON storage.objects FOR SELECT TO authenticated USING (bucket_id = 'dtc-invoices' AND can_see_suppliers());
CREATE POLICY "dtc-invoices insert" ON storage.objects FOR INSERT TO authenticated WITH CHECK (bucket_id = 'dtc-invoices' AND can_see_suppliers());
CREATE POLICY "dtc-invoices update" ON storage.objects FOR UPDATE TO authenticated USING (bucket_id = 'dtc-invoices' AND can_see_suppliers());
CREATE POLICY "dtc-invoices delete" ON storage.objects FOR DELETE TO authenticated USING (bucket_id = 'dtc-invoices' AND can_see_suppliers());

NOTIFY pgrst, 'reload schema';

-- ════ PART 2: migration_round8.sql ════
-- HVI CRM — Migration round 8 (Dec 15 meeting): CEO screen limited to named people, CEO rocks, supplier payment terms,
-- and the team meeting agenda in Adriana's structure. Run AFTER migration_round7.sql. Safe to run multiple times.
-- Note: running migration_kpi.sql again would restore its wider policies; run this file again afterwards.

-- ─── 1. Who may see the CEO screen (being an administrator is no longer enough) ──
ALTER TABLE app_users ADD COLUMN IF NOT EXISTS can_see_ceo boolean NOT NULL DEFAULT false;
UPDATE app_users SET can_see_ceo = true
 WHERE email IN ('info@highvoltageindustries.com','support@highvoltageindustries.com') AND NOT EXISTS (SELECT 1 FROM app_users WHERE can_see_ceo);

CREATE OR REPLACE FUNCTION can_see_ceo() RETURNS boolean
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT EXISTS (SELECT 1 FROM app_users
                  WHERE email = lower(coalesce(auth.jwt() ->> 'email', '')) AND status = 'active' AND can_see_ceo);
$$;
GRANT EXECUTE ON FUNCTION can_see_ceo() TO authenticated;

-- Only a holder of a permission can give it, remove it, or change the email of an account that holds it.
CREATE OR REPLACE FUNCTION app_users_guard_supplier_access() RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
BEGIN
  IF auth.jwt() IS NULL THEN RETURN NEW; END IF;                                   -- SQL editor
  IF NOT can_see_suppliers() THEN
    IF (TG_OP = 'INSERT' AND NEW.can_see_suppliers) OR (TG_OP = 'UPDATE' AND (NEW.can_see_suppliers IS DISTINCT FROM OLD.can_see_suppliers
        OR (OLD.can_see_suppliers AND NEW.email IS DISTINCT FROM OLD.email))) THEN
      RAISE EXCEPTION 'Only someone who can see suppliers can change that access.';
    END IF;
  END IF;
  IF NOT can_see_ceo() THEN
    IF (TG_OP = 'INSERT' AND NEW.can_see_ceo) OR (TG_OP = 'UPDATE' AND (NEW.can_see_ceo IS DISTINCT FROM OLD.can_see_ceo
        OR (OLD.can_see_ceo AND NEW.email IS DISTINCT FROM OLD.email))) THEN
      RAISE EXCEPTION 'Only someone who can see the CEO screen can change that access.';
    END IF;
  END IF;
  RETURN NEW;
END $$;

-- ─── 2. CEO KPIs and CEO rocks: readable and writable only with that permission ──
ALTER TABLE rocks ADD COLUMN IF NOT EXISTS visibility text NOT NULL DEFAULT 'team' CHECK (visibility IN ('team','founders'));

DROP POLICY IF EXISTS "kpis read"  ON kpis;
DROP POLICY IF EXISTS "kpis write" ON kpis;
CREATE POLICY "kpis read"  ON kpis FOR SELECT TO authenticated USING (is_hvi_user() AND (visibility = 'team' OR can_see_ceo()));
CREATE POLICY "kpis write" ON kpis FOR ALL TO authenticated
  USING (is_hvi_admin() AND (visibility = 'team' OR can_see_ceo())) WITH CHECK (is_hvi_admin() AND (visibility = 'team' OR can_see_ceo()));

DROP POLICY IF EXISTS "kpi_values read"  ON kpi_values;
DROP POLICY IF EXISTS "kpi_values write" ON kpi_values;
CREATE POLICY "kpi_values read" ON kpi_values FOR SELECT TO authenticated
  USING (is_hvi_user() AND (can_see_ceo() OR EXISTS (SELECT 1 FROM kpis k WHERE k.id = kpi_values.kpi_id AND k.visibility = 'team')));
CREATE POLICY "kpi_values write" ON kpi_values FOR ALL TO authenticated
  USING (is_hvi_admin() AND (can_see_ceo() OR EXISTS (SELECT 1 FROM kpis k WHERE k.id = kpi_values.kpi_id AND k.visibility = 'team')))
  WITH CHECK (is_hvi_admin() AND (can_see_ceo() OR EXISTS (SELECT 1 FROM kpis k WHERE k.id = kpi_values.kpi_id AND k.visibility = 'team')));

DROP POLICY IF EXISTS "rocks read"  ON rocks;
DROP POLICY IF EXISTS "rocks write" ON rocks;
CREATE POLICY "rocks read"  ON rocks FOR SELECT TO authenticated USING (is_hvi_user() AND (visibility = 'team' OR can_see_ceo()));
CREATE POLICY "rocks write" ON rocks FOR ALL TO authenticated
  USING (is_hvi_admin() AND (visibility = 'team' OR can_see_ceo())) WITH CHECK (is_hvi_admin() AND (visibility = 'team' OR can_see_ceo()));

-- ─── 3. Payment terms per supplier: deposit % (100 = paid in full up front, empty = no fixed terms) ──
DO $$ BEGIN
  IF NOT EXISTS (SELECT 1 FROM information_schema.columns WHERE table_schema = 'public' AND table_name = 'suppliers' AND column_name = 'deposit_pct') THEN
    ALTER TABLE suppliers ADD COLUMN deposit_pct numeric CHECK (deposit_pct >= 0 AND deposit_pct <= 100);
    UPDATE suppliers SET deposit_pct = 50 WHERE code IN ('sup-02','sup-03','sup-04');
    UPDATE suppliers SET deposit_pct = 40 WHERE code = 'sup-01';      -- agreed 40/60 (Dec 15). Amounts already recorded are not changed.
  END IF;
END $$;

-- ─── 4. Meeting agenda: wins, alignment tables, headlines and takeaways ────
ALTER TABLE team_meetings ADD COLUMN IF NOT EXISTS sections jsonb NOT NULL DEFAULT '{}'::jsonb;

NOTIFY pgrst, 'reload schema';

-- ════ PART 3: the owners — Adriana (info@) and Tony (support@): administrator, suppliers and CEO screen ════
UPDATE app_users SET role = 'admin', can_see_suppliers = true, can_see_ceo = true
 WHERE email IN ('info@highvoltageindustries.com','support@highvoltageindustries.com');

COMMIT;

-- Check: info@ and support@ must both show admin / true / true.
SELECT email, role, status, can_see_suppliers, can_see_ceo FROM app_users ORDER BY email;
