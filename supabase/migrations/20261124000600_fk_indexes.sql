-- Fieldwork 0006: cover every composite foreign key with a matching index
-- (Supabase performance advisor 0001). Replaces single-column indexes that the
-- composite versions make redundant.

drop index if exists public.businesses_import;
create index businesses_import on public.businesses (import_id, user_id) where import_id is not null;

drop index if exists public.contacts_business;
create index contacts_business on public.contacts (business_id, user_id);

drop index if exists public.deals_business;
create index deals_business on public.deals (business_id, user_id);

drop index if exists public.deal_stage_history_deal;
create index deal_stage_history_deal on public.deal_stage_history (deal_id, business_id, user_id, changed_at);

drop index if exists public.interactions_business_occurred;
create index interactions_business_occurred on public.interactions (business_id, user_id, occurred_at desc);
drop index if exists public.interactions_contact;
create index interactions_contact on public.interactions (contact_id, business_id, user_id) where contact_id is not null;
drop index if exists public.interactions_deal;
create index interactions_deal on public.interactions (deal_id, business_id, user_id) where deal_id is not null;

drop index if exists public.tasks_business;
create index tasks_business on public.tasks (business_id, user_id) where business_id is not null;
drop index if exists public.tasks_deal;
create index tasks_deal on public.tasks (deal_id, business_id, user_id) where deal_id is not null;

drop index if exists public.clients_business;
create index clients_business on public.clients (business_id, user_id);

drop index if exists public.proposals_deal;
create index proposals_deal on public.proposals (deal_id, business_id, user_id);

drop index if exists public.payments_business;
create index payments_business on public.payments (business_id, user_id);
drop index if exists public.payments_deal;
create index payments_deal on public.payments (deal_id, business_id, user_id) where deal_id is not null;

drop index if exists public.attachments_business;
create index attachments_business on public.attachments (business_id, user_id, created_at desc);

drop index if exists public.route_stops_business;
create index route_stops_business on public.route_stops (business_id, user_id);
create index route_stops_route on public.route_stops (route_id, user_id);
