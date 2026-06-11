-- ============================================================
-- SHARP Production Tracker — Supabase Schema
-- PT Sharp Electronics Indonesia, WM Division
-- ============================================================
-- Run this in your Supabase SQL Editor (Dashboard → SQL Editor → New query)

-- 1. REPORTS TABLE
create table if not exists reports (
  id          text primary key,                     -- "<date>_<group>_S<shift>_L<line>"
  date        text not null,                        -- "YYYY-MM-DD"
  group_name  text not null,                        -- "A"–"F"
  shift       int  not null,                        -- 1, 2, 3
  line        text not null,                        -- "A", "B"
  day_type    text not null,                        -- "Senin"|"Selasa-Kamis"|"Jumat"|"OT/RD"
  leader_name text,
  slots       jsonb default '[]'::jsonb,            -- time slot configs
  models      jsonb default '[]'::jsonb,            -- rows: [{model, code, slot_data:[{awal,akhir,jumlah},...]}]
  absences    jsonb default '[]'::jsonb,            -- [{name, reason}]
  downtimes   jsonb default '[]'::jsonb,            -- [{desc, duration_min}]
  total_output int  default 0,
  meta        jsonb default '{}'::jsonb,
  created_at  timestamptz default now(),
  updated_at  timestamptz default now()
);

-- 2. SCHEDULES TABLE
create table if not exists schedules (
  id      text primary key,                         -- "<year>-<month>" e.g. "2026-06"
  year    int  not null,
  month   int  not null,
  models  jsonb default '[]'::jsonb                 -- [{model, code, target_qty}]
);

-- 3. APP SETTINGS TABLE
create table if not exists app_settings (
  id    text primary key default 'global',
  data  jsonb default '{}'::jsonb,
  updated_at timestamptz default now()
);

-- Insert default settings row
insert into app_settings (id, data) values (
  'global',
  '{
    "leaders": [
      "AFIAT","BAGAS","EKA","EKO","HENDRA","JESIKA",
      "KOMARUDIN","LUKY","MARHALI","RIVAL",
      "SULISTIYONO","TRI UTOMO","VERRY","MIX LEADER"
    ],
    "groups": {
      "A": "#F59E0B",
      "B": "#38BDF8",
      "C": "#34D399",
      "D": "#A78BFA",
      "E": "#FB7185",
      "F": "#FB923C"
    },
    "theme": "dark"
  }'
) on conflict (id) do nothing;

-- 4. ENABLE REALTIME
-- In Supabase Dashboard → Database → Replication:
--   Add reports and app_settings to the publication
-- OR run:
alter publication supabase_realtime add table reports;
alter publication supabase_realtime add table app_settings;

-- Set REPLICA IDENTITY FULL so realtime sends old+new rows
alter table reports       replica identity full;
alter table app_settings  replica identity full;

-- 5. ROW LEVEL SECURITY (open — no auth)
alter table reports       enable row level security;
alter table schedules     enable row level security;
alter table app_settings  enable row level security;

-- Allow all operations for anonymous/public
create policy "Public read/write reports"
  on reports for all using (true) with check (true);

create policy "Public read/write schedules"
  on schedules for all using (true) with check (true);

create policy "Public read/write app_settings"
  on app_settings for all using (true) with check (true);

-- 6. AUTO-UPDATE updated_at
create or replace function update_updated_at()
returns trigger language plpgsql as $$
begin
  new.updated_at = now();
  return new;
end;
$$;

create trigger reports_updated_at
  before update on reports
  for each row execute function update_updated_at();

create trigger app_settings_updated_at
  before update on app_settings
  for each row execute function update_updated_at();

-- Done! ✓
-- After running this, copy your Supabase URL and anon key into .env.local
