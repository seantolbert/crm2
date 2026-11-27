-- Fieldwork 0002: contacts, deals, deal stage history.

create table public.contacts (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  business_id uuid not null,
  name text not null check (length(btrim(name)) between 1 and 200),
  role text check (role is null or length(role) <= 100),
  email text check (email is null or email ~* '^[^@\s]+@[^@\s]+\.[^@\s]+$'),
  phone text check (phone is null or length(phone) <= 40),
  preferred_contact_method text check (preferred_contact_method in ('phone', 'email', 'text', 'in_person')),
  is_primary boolean not null default false,
  notes text check (notes is null or length(notes) <= 5000),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (id, user_id),
  unique (id, business_id, user_id),
  foreign key (business_id, user_id) references public.businesses (id, user_id) on delete cascade
);
create index contacts_business on public.contacts (business_id);
create index contacts_user on public.contacts (user_id);
create unique index contacts_one_primary on public.contacts (business_id) where is_primary;
create trigger contacts_updated_at before update on public.contacts
  for each row execute function private.set_updated_at();
select private.enable_owner_rls('contacts');

create table public.deals (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  business_id uuid not null,
  title text not null check (length(btrim(title)) between 1 and 200),
  service_type text check (service_type is null or length(service_type) <= 100),
  stage text not null default 'prospect'
    check (stage in ('prospect', 'contacted', 'qualified', 'demo_scheduled', 'proposal_sent', 'won', 'lost')),
  one_time_value numeric(12, 2) not null default 0 check (one_time_value >= 0),
  monthly_recurring_value numeric(12, 2) not null default 0 check (monthly_recurring_value >= 0),
  probability integer check (probability between 0 and 100),
  expected_close_date date,
  closed_at timestamptz,
  lost_reason text check (lost_reason is null or length(lost_reason) <= 1000),
  notes text check (notes is null or length(notes) <= 10000),
  -- When the recurring contract ended (null = still running). Drives MRR.
  recurring_ends_at timestamptz,
  -- Set when log_interaction created this deal, so undo can remove it.
  created_by_interaction_id uuid,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  check ((stage in ('won', 'lost')) = (closed_at is not null)),
  unique (id, user_id),
  unique (id, business_id, user_id),
  foreign key (business_id, user_id) references public.businesses (id, user_id) on delete cascade
);
create index deals_business on public.deals (business_id);
create index deals_user_stage on public.deals (user_id, stage);
create index deals_user_closed on public.deals (user_id, closed_at) where closed_at is not null;
create trigger deals_updated_at before update on public.deals
  for each row execute function private.set_updated_at();
select private.enable_owner_rls('deals');

-- One row per stage transition (including creation, from_stage null). Written by
-- trigger only; powers the activity timeline, conversion rates and undo.
create table public.deal_stage_history (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  deal_id uuid not null,
  business_id uuid not null,
  from_stage text,
  to_stage text not null,
  interaction_id uuid,
  changed_at timestamptz not null default now(),
  foreign key (deal_id, business_id, user_id) references public.deals (id, business_id, user_id) on delete cascade
);
create index deal_stage_history_deal on public.deal_stage_history (deal_id, changed_at);
create index deal_stage_history_business on public.deal_stage_history (business_id, changed_at desc);
create index deal_stage_history_interaction on public.deal_stage_history (interaction_id) where interaction_id is not null;
create index deal_stage_history_user on public.deal_stage_history (user_id, changed_at);
select private.enable_owner_rls('deal_stage_history');
