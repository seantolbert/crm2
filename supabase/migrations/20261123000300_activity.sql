-- Fieldwork 0003: interactions, tasks, clients, proposals, payments, attachments,
-- routes and route stops.

create table public.interactions (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  business_id uuid not null,
  contact_id uuid,
  deal_id uuid,
  interaction_type text not null
    check (interaction_type in ('walk_in', 'call', 'email', 'text', 'meeting', 'other')),
  outcome text
    check (outcome in ('interested', 'not_interested', 'owner_unavailable', 'come_back_later', 'qualified', 'other')),
  notes text check (notes is null or length(notes) <= 10000),
  occurred_at timestamptz not null default now(),
  created_at timestamptz not null default now(),
  -- Client-generated per save attempt; a retried request returns the first result.
  client_request_id uuid,
  unique (user_id, client_request_id),
  foreign key (business_id, user_id) references public.businesses (id, user_id) on delete cascade,
  -- The contact and deal must belong to the same business and user.
  foreign key (contact_id, business_id, user_id)
    references public.contacts (id, business_id, user_id) on delete set null (contact_id),
  foreign key (deal_id, business_id, user_id)
    references public.deals (id, business_id, user_id) on delete set null (deal_id)
);
create index interactions_business_occurred on public.interactions (business_id, occurred_at desc);
create index interactions_user_occurred on public.interactions (user_id, occurred_at desc);
create index interactions_contact on public.interactions (contact_id) where contact_id is not null;
create index interactions_deal on public.interactions (deal_id) where deal_id is not null;
select private.enable_owner_rls('interactions');

create table public.tasks (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  business_id uuid,
  deal_id uuid,
  title text not null check (length(btrim(title)) between 1 and 200),
  description text check (description is null or length(description) <= 5000),
  task_type text not null default 'follow_up'
    check (task_type in ('follow_up', 'visit', 'call', 'email', 'proposal', 'onboarding', 'other')),
  priority text check (priority in ('low', 'medium', 'high')),
  status text not null default 'pending' check (status in ('pending', 'in_progress', 'completed', 'cancelled')),
  due_at timestamptz,
  completed_at timestamptz,
  -- Unique per user; automations insert with ON CONFLICT DO NOTHING so they never duplicate.
  automation_key text check (automation_key is null or length(automation_key) <= 200),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  check ((status = 'completed') = (completed_at is not null)),
  check (deal_id is null or business_id is not null),
  unique (user_id, automation_key),
  foreign key (business_id, user_id) references public.businesses (id, user_id) on delete cascade,
  foreign key (deal_id, business_id, user_id)
    references public.deals (id, business_id, user_id) on delete set null (deal_id)
);
create index tasks_user_status_due on public.tasks (user_id, status, due_at);
create index tasks_business on public.tasks (business_id) where business_id is not null;
create index tasks_deal on public.tasks (deal_id) where deal_id is not null;

-- Keep completed_at consistent with status for direct updates too.
create or replace function private.tasks_completion()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if new.status = 'completed' then
    new.completed_at := coalesce(new.completed_at, now());
  else
    new.completed_at := null;
  end if;
  return new;
end;
$$;
create trigger tasks_completion before insert or update of status, completed_at on public.tasks
  for each row execute function private.tasks_completion();
create trigger tasks_updated_at before update on public.tasks
  for each row execute function private.set_updated_at();
select private.enable_owner_rls('tasks');

create table public.clients (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  business_id uuid not null,
  status text not null default 'active' check (status in ('active', 'paused', 'churned')),
  onboarding_status text not null default 'not_started'
    check (onboarding_status in ('not_started', 'in_progress', 'complete')),
  became_client_at timestamptz not null default now(),
  notes text check (notes is null or length(notes) <= 10000),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (id, user_id),
  unique (user_id, business_id),
  foreign key (business_id, user_id) references public.businesses (id, user_id) on delete cascade
);
create index clients_business on public.clients (business_id);
create trigger clients_updated_at before update on public.clients
  for each row execute function private.set_updated_at();
select private.enable_owner_rls('clients');

create table public.proposals (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  business_id uuid not null,
  deal_id uuid not null,
  title text check (title is null or length(title) <= 200),
  amount numeric(12, 2) check (amount >= 0),
  recurring_amount numeric(12, 2) check (recurring_amount >= 0),
  status text not null default 'draft' check (status in ('draft', 'sent', 'accepted', 'rejected', 'expired')),
  sent_at timestamptz,
  accepted_at timestamptz,
  expires_at timestamptz,
  notes text check (notes is null or length(notes) <= 10000),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  check (status = 'draft' or sent_at is not null),
  check (status <> 'accepted' or accepted_at is not null),
  foreign key (deal_id, business_id, user_id) references public.deals (id, business_id, user_id) on delete cascade
);
create index proposals_deal on public.proposals (deal_id);
create index proposals_business on public.proposals (business_id);
create index proposals_user on public.proposals (user_id);
create trigger proposals_updated_at before update on public.proposals
  for each row execute function private.set_updated_at();
select private.enable_owner_rls('proposals');

create table public.payments (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  business_id uuid not null,
  deal_id uuid,
  amount numeric(12, 2) not null check (amount > 0),
  payment_type text not null default 'other' check (payment_type in ('deposit', 'final', 'subscription', 'other')),
  status text not null default 'pending' check (status in ('pending', 'succeeded', 'failed', 'refunded')),
  payment_method text check (payment_method is null or length(payment_method) <= 50),
  external_payment_id text check (external_payment_id is null or length(external_payment_id) <= 255),
  paid_at timestamptz,
  -- Partial refund: status stays 'succeeded' and refunded_amount > 0.
  -- Full refund: status 'refunded' and refunded_amount = amount.
  refunded_amount numeric(12, 2) not null default 0,
  refunded_at timestamptz,
  created_at timestamptz not null default now(),
  check (refunded_amount >= 0 and refunded_amount <= amount),
  check (status <> 'refunded' or refunded_amount = amount),
  check (refunded_amount = 0 or status in ('succeeded', 'refunded')),
  check ((refunded_amount = 0) = (refunded_at is null)),
  check (status not in ('succeeded', 'refunded') or paid_at is not null),
  -- The same external event can be recorded once per user.
  unique (user_id, external_payment_id),
  foreign key (business_id, user_id) references public.businesses (id, user_id) on delete cascade,
  foreign key (deal_id, business_id, user_id)
    references public.deals (id, business_id, user_id) on delete set null (deal_id)
);
create index payments_business on public.payments (business_id);
create index payments_deal on public.payments (deal_id) where deal_id is not null;
create index payments_user_paid on public.payments (user_id, paid_at);
select private.enable_owner_rls('payments');

create table public.attachments (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  business_id uuid not null,
  file_name text not null check (length(file_name) between 1 and 255),
  storage_path text not null unique,
  mime_type text check (mime_type is null or mime_type in (
    'image/jpeg', 'image/png', 'image/webp', 'image/heic', 'image/heif', 'application/pdf')),
  file_size bigint check (file_size > 0 and file_size <= 10485760),
  attachment_type text not null default 'other'
    check (attachment_type in ('website_screenshot', 'proposal', 'contract', 'photo', 'other')),
  created_at timestamptz not null default now(),
  -- Objects live under {user_id}/{business_id}/ in the attachments bucket.
  check (storage_path like user_id::text || '/' || business_id::text || '/%'),
  foreign key (business_id, user_id) references public.businesses (id, user_id) on delete cascade
);
create index attachments_business on public.attachments (business_id, created_at desc);
create index attachments_user on public.attachments (user_id);
select private.enable_owner_rls('attachments');

create table public.routes (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  name text check (name is null or length(name) <= 120),
  route_date date not null,
  status text not null default 'planned' check (status in ('planned', 'active', 'completed')),
  notes text check (notes is null or length(notes) <= 5000),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (id, user_id)
);
create index routes_user_date on public.routes (user_id, route_date desc);
create trigger routes_updated_at before update on public.routes
  for each row execute function private.set_updated_at();
select private.enable_owner_rls('routes');

create table public.route_stops (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  route_id uuid not null,
  business_id uuid not null,
  stop_order integer not null check (stop_order > 0),
  status text not null default 'pending' check (status in ('pending', 'visited', 'skipped')),
  visited_at timestamptz,
  notes text check (notes is null or length(notes) <= 2000),
  created_at timestamptz not null default now(),
  check ((status = 'visited') = (visited_at is not null)),
  constraint route_stops_unique_business unique (route_id, business_id),
  -- Deferred so a whole route can be reordered in one statement.
  constraint route_stops_unique_order unique (route_id, stop_order) deferrable initially deferred,
  foreign key (route_id, user_id) references public.routes (id, user_id) on delete cascade,
  foreign key (business_id, user_id) references public.businesses (id, user_id) on delete cascade
);
create index route_stops_business on public.route_stops (business_id);
create index route_stops_user on public.route_stops (user_id);
select private.enable_owner_rls('route_stops');
