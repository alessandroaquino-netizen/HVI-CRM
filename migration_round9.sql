-- HVI CRM — Migration round 9 (Dec 21 meeting): DTC Dashboard without its financial part, Team Meeting as its own permission,
-- separate B2B and DTC meetings, and upcoming conferences on Potential Leads.
-- Run AFTER migration_round8.sql and BEFORE deploying the app version that uses it. Safe to run multiple times.
-- Note: running migration_dtc.sql again would restore the wider dtc_financials policy; run this file again afterwards.

-- ─── 1. Does the signed-in person have this page? (administrators have every page) ──
CREATE OR REPLACE FUNCTION has_page(p_page text) RETURNS boolean
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT EXISTS (SELECT 1 FROM app_users
                  WHERE email = lower(coalesce(auth.jwt() ->> 'email', '')) AND status = 'active'
                    AND (role = 'admin' OR p_page = ANY (pages)));
$$;
GRANT EXECUTE ON FUNCTION has_page(text) TO authenticated;

-- ─── 2. Payments: readable only with DTC Financials, or with the financial part of the DTC Dashboard ──
-- Insert stays open to the team on purpose: creating a product also creates its (empty) payment row.
DROP POLICY IF EXISTS "dtc_financials read"   ON dtc_financials;
CREATE POLICY "dtc_financials read" ON dtc_financials FOR SELECT TO authenticated
  USING (is_hvi_user() AND (can_see_suppliers() OR has_page('dtcFinancials')
         OR (has_page('dtcDashboard') AND has_page('dtcDashboardFinancials'))));

-- ─── 3. Separate meetings: every meeting, to-do and issue belongs to the DTC or the B2B meeting ──
-- Everything recorded so far came from the single weekly meeting and stays under DTC. Also done only once: people who had
-- the Scorecard page could open the Team Meeting; it is now a separate permission, so they keep it.
DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM information_schema.columns
                  WHERE table_schema = 'public' AND table_name = 'team_meetings' AND column_name = 'meeting_type') THEN
    UPDATE app_users SET pages = array_append(pages, 'teamAgenda')
     WHERE 'teamScorecard' = ANY (pages) AND NOT 'teamAgenda' = ANY (pages);
  END IF;
END $$;
ALTER TABLE team_meetings ADD COLUMN IF NOT EXISTS meeting_type text NOT NULL DEFAULT 'dtc' CHECK (meeting_type IN ('dtc','b2b'));
ALTER TABLE team_todos    ADD COLUMN IF NOT EXISTS meeting_type text NOT NULL DEFAULT 'dtc' CHECK (meeting_type IN ('dtc','b2b'));
ALTER TABLE team_issues   ADD COLUMN IF NOT EXISTS meeting_type text NOT NULL DEFAULT 'dtc' CHECK (meeting_type IN ('dtc','b2b'));

-- ─── 4. Potential Leads: upcoming conferences with their evidence ──
ALTER TABLE neca_leads ADD COLUMN IF NOT EXISTS events jsonb NOT NULL DEFAULT '[]'::jsonb;

NOTIFY pgrst, 'reload schema';
