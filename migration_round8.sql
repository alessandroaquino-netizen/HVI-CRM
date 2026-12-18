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
