-- Fieldwork 0001: foundation — helpers, user_settings, imports, businesses.
--
-- Conventions (apply to every user-owned table in later migrations too):
--   * user_id uuid not null default auth.uid() references auth.users on delete cascade
--   * RLS enabled in the same migration that creates the table, four owner-only
--     policies for `authenticated`, nothing for `anon`.
--   * Parents expose unique (id, user_id); children reference them with composite
--     foreign keys that include user_id, so a row can never point at another
--     user's record even when it knows a valid uuid.

create extension if not exists pg_trgm with schema extensions;

create schema if not exists private;
revoke all on schema private from public, anon;
-- Triggers and RPCs call helpers here; the schema is not exposed through the Data API.
grant usage on schema private to authenticated;

-- updated_at maintenance -------------------------------------------------------
create or replace function private.set_updated_at()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  new.updated_at := now();
  return new;
end;
$$;

-- Owner-only RLS for a table with a user_id column. Called by every migration
-- right after it creates a table.
create or replace function private.enable_owner_rls(p_table text)
returns void
language plpgsql
set search_path = ''
as $$
begin
  execute format('alter table public.%I enable row level security', p_table);
  execute format('revoke all on table public.%I from anon', p_table);
  execute format(
    'create policy %I on public.%I for select to authenticated using ((select auth.uid()) = user_id)',
    p_table || '_select_own', p_table);
  execute format(
    'create policy %I on public.%I for insert to authenticated with check ((select auth.uid()) = user_id)',
    p_table || '_insert_own', p_table);
  execute format(
    'create policy %I on public.%I for update to authenticated using ((select auth.uid()) = user_id) with check ((select auth.uid()) = user_id)',
    p_table || '_update_own', p_table);
  execute format(
    'create policy %I on public.%I for delete to authenticated using ((select auth.uid()) = user_id)',
    p_table || '_delete_own', p_table);
end;
$$;
revoke all on function private.enable_owner_rls(text) from public, anon, authenticated;

-- Pipeline stage order, shared by views, metrics and the app.
create or replace function public.stage_rank(p_stage text)
returns integer
language sql
immutable
parallel safe
set search_path = ''
as $$
  select case p_stage
    when 'prospect' then 1
    when 'contacted' then 2
    when 'qualified' then 3
    when 'demo_scheduled' then 4
    when 'proposal_sent' then 5
    when 'won' then 6
    when 'lost' then 0
  end;
$$;

-- user_settings -----------------------------------------------------------------
create table public.user_settings (
  user_id uuid primary key default auth.uid() references auth.users (id) on delete cascade,
  display_name text,
  default_city text,
  default_state text,
  default_deal_value numeric(12, 2) not null default 1000 check (default_deal_value >= 0),
  default_monthly_value numeric(12, 2) not null default 75 check (default_monthly_value >= 0),
  timezone text not null default 'America/New_York',
  travel_mode text not null default 'walking' check (travel_mode in ('walking', 'driving')),
  visit_minutes integer not null default 20 check (visit_minutes between 0 and 240),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
select private.enable_owner_rls('user_settings');

create or replace function private.validate_timezone()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if not exists (select 1 from pg_catalog.pg_timezone_names where name = new.timezone) then
    raise exception 'Unknown time zone: %', new.timezone using errcode = '22023';
  end if;
  return new;
end;
$$;

create trigger user_settings_timezone before insert or update of timezone on public.user_settings
  for each row execute function private.validate_timezone();
create trigger user_settings_updated_at before update on public.user_settings
  for each row execute function private.set_updated_at();

-- Every new auth user gets a settings row.
create or replace function private.handle_new_user()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  insert into public.user_settings (user_id) values (new.id) on conflict (user_id) do nothing;
  return new;
end;
$$;
revoke all on function private.handle_new_user() from public, anon, authenticated;

create trigger on_auth_user_created after insert on auth.users
  for each row execute function private.handle_new_user();

-- The user's "today" and time zone, used by RPCs and metrics.
create or replace function private.user_tz()
returns text
language sql
stable
set search_path = ''
as $$
  select coalesce(
    (select s.timezone from public.user_settings s where s.user_id = (select auth.uid())),
    'America/New_York');
$$;

-- imports -------------------------------------------------------------------------
create table public.imports (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  file_name text not null check (length(file_name) between 1 and 255),
  row_count integer not null default 0 check (row_count >= 0),
  created_count integer not null default 0 check (created_count >= 0),
  merged_count integer not null default 0 check (merged_count >= 0),
  skipped_count integer not null default 0 check (skipped_count >= 0),
  ungeocoded_count integer not null default 0 check (ungeocoded_count >= 0),
  errors jsonb not null default '[]'::jsonb check (jsonb_typeof(errors) = 'array'),
  created_at timestamptz not null default now(),
  unique (id, user_id)
);
create index imports_user_created on public.imports (user_id, created_at desc);
select private.enable_owner_rls('imports');

-- businesses -----------------------------------------------------------------------
create table public.businesses (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  name text not null check (length(btrim(name)) between 1 and 200),
  industry text check (industry is null or length(industry) <= 100),
  description text check (description is null or length(description) <= 5000),
  phone text check (phone is null or length(phone) <= 40),
  website text check (website is null or website ~* '^https?://[^\s]+$'),
  address text check (address is null or length(address) <= 300),
  city text,
  state text,
  postal_code text,
  latitude double precision check (latitude between -90 and 90),
  longitude double precision check (longitude between -180 and 180),
  google_place_id text,
  source text,
  import_id uuid,
  geocoded_at timestamptz,
  phone_digits text generated always as (
    nullif(right(regexp_replace(coalesce(phone, ''), '\D', '', 'g'), 10), '')
  ) stored,
  website_domain text generated always as (
    substring(lower(website) from '^\s*(?:[a-z]+://)?(?:www\.)?([^/:?#\s]+)')
  ) stored,
  website_score integer check (website_score between 0 and 100),
  website_assessment_status text not null default 'not_audited'
    check (website_assessment_status in ('not_audited', 'unverified', 'no_website', 'draft', 'completed')),
  website_summary text check (website_summary is null or length(website_summary) <= 200),
  website_assessed_at timestamptz,
  website_issues jsonb not null default '[]'::jsonb check (jsonb_typeof(website_issues) = 'array'),
  improvement_opportunities jsonb not null default '[]'::jsonb
    check (jsonb_typeof(improvement_opportunities) = 'array'),
  priority text check (priority in ('low', 'medium', 'high')),
  status text not null default 'prospect' check (status in ('prospect', 'active_client', 'inactive')),
  notes text check (notes is null or length(notes) <= 10000),
  visited_at timestamptz,
  last_contacted_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  check ((latitude is null) = (longitude is null)),
  -- A confirmed "no website" can't carry a URL.
  check (website_assessment_status <> 'no_website' or website is null),
  unique (id, user_id),
  unique (user_id, google_place_id),
  foreign key (import_id, user_id) references public.imports (id, user_id) on delete set null (import_id)
);
create index businesses_user_status on public.businesses (user_id, status);
create index businesses_user_industry on public.businesses (user_id, industry);
create index businesses_user_visited on public.businesses (user_id, visited_at);
create index businesses_user_phone on public.businesses (user_id, phone_digits) where phone_digits is not null;
create index businesses_user_domain on public.businesses (user_id, website_domain) where website_domain is not null;
create index businesses_import on public.businesses (import_id) where import_id is not null;
create index businesses_name_trgm on public.businesses using gin (name extensions.gin_trgm_ops);
create trigger businesses_updated_at before update on public.businesses
  for each row execute function private.set_updated_at();
select private.enable_owner_rls('businesses');
