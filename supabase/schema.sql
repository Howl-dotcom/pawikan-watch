-- Pawikan Watch schema. Run once in Supabase > SQL Editor.
create table if not exists reports (
  id uuid primary key,                          -- generated on the device, so retries never duplicate
  created_at timestamptz not null default now(),
  reported_at timestamptz not null default now(),
  incident_type text not null check (incident_type in ('sighting','live_stranding','dead_stranding','entanglement_injury','poaching')),
  animal_condition text not null check (animal_condition in ('critical','injured','weak','unknown','healthy','dead')),
  urgency text not null check (urgency in ('immediate','hours','routine')),
  threat text not null check (threat in ('ongoing','exposure','none')),
  lat double precision, lng double precision,
  notes text, reporter_name text,
  source text not null default 'app' check (source in ('app','sms')),
  record_label text not null default 'field' check (record_label in ('field','historical','simulated')),
  status text not null default 'new' check (status in ('new','assigned','en_route','resolved','closed','duplicate')),
  assigned_to text, dup_of uuid,
  override_tier int check (override_tier between 1 and 4), override_reason text,
  expert_tier int check (expert_tier between 1 and 4),   -- expert-panel label (evaluation scenarios only)
  wait_hours numeric default 0                            -- waiting time used when evaluating scenarios
);
create table if not exists settings (
  id int primary key check (id = 1),
  weights jsonb not null, alpha numeric not null default 0.5, tmax_h numeric not null default 24,
  cuts jsonb not null default '[75,50,25]', cr numeric, updated_at timestamptz default now()
);
insert into settings (id, weights) values (1, '{"type":0.3,"cond":0.35,"urg":0.2,"thr":0.15}') on conflict do nothing;

alter table reports enable row level security;
alter table settings enable row level security;
-- Anyone (community reporters) may submit a plain field report, but cannot read, edit or triage.
create policy "public can submit field reports" on reports for insert to anon
  with check (record_label = 'field' and status = 'new' and assigned_to is null and override_tier is null and expert_tier is null);
-- Signed-in coordinators have full access.
create policy "coordinators manage reports" on reports for all to authenticated using (true) with check (true);
create policy "coordinators manage settings" on settings for all to authenticated using (true) with check (true);

-- Table privileges (newer Supabase projects do not grant these automatically; without them you get "permission denied for table reports").
grant usage on schema public to anon, authenticated;
grant insert on public.reports to anon;
grant select (id) on public.reports to anon;          -- lets duplicate-safe upsert check ids; RLS still hides every row from the public
grant select, insert, update, delete on public.reports to authenticated;
grant select, insert, update, delete on public.settings to authenticated;

-- Fill in defaults before the security check runs, so submitted reports that omit these fields still pass the "plain field report" policy.
create or replace function public.reports_defaults() returns trigger language plpgsql as $$
begin
  new.created_at := coalesce(new.created_at, now());
  new.reported_at := coalesce(new.reported_at, now());
  new.status := coalesce(new.status, 'new');
  new.source := coalesce(new.source, 'app');
  new.record_label := coalesce(new.record_label, 'field');
  new.wait_hours := coalesce(new.wait_hours, 0);
  return new;
end $$;
drop trigger if exists reports_defaults on public.reports;
create trigger reports_defaults before insert on public.reports for each row execute function public.reports_defaults();
