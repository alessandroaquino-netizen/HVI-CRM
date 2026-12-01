-- HVI CRM — Migration round 6 (Nov 19 requests from Tony)
--   A3: archive for finished / dropped DTC products (off the board, history kept)
--   A5: Team Meeting agenda: meetings, to-dos and issues
-- Requires migration_user_management.sql (is_hvi_user / is_hvi_admin). Safe to run multiple times.

-- ─── A3. Product archive ────────────────────────────────────────────────────
ALTER TABLE dtc_products ADD COLUMN IF NOT EXISTS archived_at     timestamptz;
ALTER TABLE dtc_products ADD COLUMN IF NOT EXISTS archived_reason text;
CREATE INDEX IF NOT EXISTS dtc_products_archived_idx ON dtc_products (archived_at);

-- ─── A5. Team meeting agenda ────────────────────────────────────────────────
CREATE TABLE IF NOT EXISTS team_meetings (
  id               uuid primary key default gen_random_uuid(),
  meeting_date     date not null default current_date,
  title            text not null default 'Weekly team meeting',
  alignment        text,            -- Operational alignment: headlines, what changed, who needs what
  scorecard_notes  text,            -- Scorecard & Rocks review notes
  conclusion       text,            -- Wrap-up: decisions, messages to send, rating
  created_by       text,
  created_at       timestamptz not null default now(),
  updated_at       timestamptz not null default now()
);
CREATE INDEX IF NOT EXISTS team_meetings_date_idx ON team_meetings (meeting_date desc);

-- To-dos and issues live across meetings: open ones show up in every meeting until they are done / solved.
CREATE TABLE IF NOT EXISTS team_todos (
  id           uuid primary key default gen_random_uuid(),
  meeting_id   uuid references team_meetings(id) on delete set null,   -- meeting it was created in
  text         text not null,
  owner_name   text,
  owner_email  text,
  due_date     date,
  done_at      timestamptz,
  created_by   text,
  created_at   timestamptz not null default now()
);
CREATE INDEX IF NOT EXISTS team_todos_open_idx ON team_todos (done_at, due_date);

CREATE TABLE IF NOT EXISTS team_issues (
  id           uuid primary key default gen_random_uuid(),
  meeting_id   uuid references team_meetings(id) on delete set null,
  title        text not null,
  details      text,
  owner_name   text,
  owner_email  text,
  priority     int not null default 0,
  status       text not null default 'open' check (status in ('open','solved','dropped')),
  resolution   text,
  solved_at    timestamptz,
  created_by   text,
  created_at   timestamptz not null default now()
);
CREATE INDEX IF NOT EXISTS team_issues_status_idx ON team_issues (status, priority desc);

-- Everyone at HVI with access reads and writes (the meeting is run together).
ALTER TABLE team_meetings ENABLE ROW LEVEL SECURITY;
ALTER TABLE team_todos    ENABLE ROW LEVEL SECURITY;
ALTER TABLE team_issues   ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "team_meetings hvi" ON team_meetings;
DROP POLICY IF EXISTS "team_todos hvi"    ON team_todos;
DROP POLICY IF EXISTS "team_issues hvi"   ON team_issues;
CREATE POLICY "team_meetings hvi" ON team_meetings FOR ALL TO authenticated USING (is_hvi_user()) WITH CHECK (is_hvi_user());
CREATE POLICY "team_todos hvi"    ON team_todos    FOR ALL TO authenticated USING (is_hvi_user()) WITH CHECK (is_hvi_user());
CREATE POLICY "team_issues hvi"   ON team_issues   FOR ALL TO authenticated USING (is_hvi_user()) WITH CHECK (is_hvi_user());
