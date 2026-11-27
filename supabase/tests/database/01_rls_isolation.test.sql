-- Cross-user isolation: RLS on every table, composite FKs, anon lockout, storage paths.
begin;
create extension if not exists pgtap with schema extensions;
select plan(32);

-- Two users. A = 1111…, B = 2222…
insert into auth.users (id, instance_id, aud, role, email)
values ('11111111-1111-1111-1111-111111111111', '00000000-0000-0000-0000-000000000000', 'authenticated', 'authenticated', 'a@test.local'),
       ('22222222-2222-2222-2222-222222222222', '00000000-0000-0000-0000-000000000000', 'authenticated', 'authenticated', 'b@test.local');

select ok((select count(*) = 2 from public.user_settings where user_id in
  ('11111111-1111-1111-1111-111111111111', '22222222-2222-2222-2222-222222222222')),
  'a settings row is created for each new user');

-- Act as A and create one row in every table.
select set_config('request.jwt.claims', '{"sub":"11111111-1111-1111-1111-111111111111","role":"authenticated"}', true);
set local role authenticated;

insert into public.businesses (id, name, website) values
  ('aaaaaaaa-0000-0000-0000-000000000001', 'A Biz', 'https://a.example.com'),
  ('aaaaaaaa-0000-0000-0000-000000000002', 'A Biz Two', null);
insert into public.contacts (id, business_id, name, is_primary) values
  ('aaaaaaaa-0000-0000-0000-0000000000c1', 'aaaaaaaa-0000-0000-0000-000000000001', 'Ann', true);
insert into public.deals (id, business_id, title, stage) values
  ('aaaaaaaa-0000-0000-0000-0000000000d1', 'aaaaaaaa-0000-0000-0000-000000000001', 'Site', 'qualified');
insert into public.interactions (business_id, contact_id, deal_id, interaction_type) values
  ('aaaaaaaa-0000-0000-0000-000000000001', 'aaaaaaaa-0000-0000-0000-0000000000c1', 'aaaaaaaa-0000-0000-0000-0000000000d1', 'walk_in');
insert into public.tasks (business_id, deal_id, title) values
  ('aaaaaaaa-0000-0000-0000-000000000001', 'aaaaaaaa-0000-0000-0000-0000000000d1', 'Call back');
insert into public.proposals (business_id, deal_id, title) values
  ('aaaaaaaa-0000-0000-0000-000000000001', 'aaaaaaaa-0000-0000-0000-0000000000d1', 'Draft');
insert into public.payments (business_id, deal_id, amount, status, paid_at) values
  ('aaaaaaaa-0000-0000-0000-000000000001', 'aaaaaaaa-0000-0000-0000-0000000000d1', 100, 'succeeded', now());
insert into public.attachments (business_id, file_name, storage_path) values
  ('aaaaaaaa-0000-0000-0000-000000000001', 'shot.png',
   '11111111-1111-1111-1111-111111111111/aaaaaaaa-0000-0000-0000-000000000001/x-shot.png');
insert into public.routes (id, route_date) values ('aaaaaaaa-0000-0000-0000-0000000000e1', current_date);
insert into public.route_stops (route_id, business_id, stop_order) values
  ('aaaaaaaa-0000-0000-0000-0000000000e1', 'aaaaaaaa-0000-0000-0000-000000000001', 1);
insert into public.clients (business_id) values ('aaaaaaaa-0000-0000-0000-000000000002');
insert into public.imports (file_name) values ('a.csv');

select ok((select count(*) = 2 from public.businesses), 'A sees own businesses');

-- A cannot attach a deal from one of its businesses to an interaction on another.
select throws_ok(
  $$insert into public.interactions (business_id, deal_id, interaction_type)
    values ('aaaaaaaa-0000-0000-0000-000000000002', 'aaaaaaaa-0000-0000-0000-0000000000d1', 'call')$$,
  '23503', null, 'a deal must belong to the same business as the interaction');

-- Switch to B.
reset role;
select set_config('request.jwt.claims', '{"sub":"22222222-2222-2222-2222-222222222222","role":"authenticated"}', true);
set local role authenticated;

select is((select count(*) from public.businesses), 0::bigint, 'B cannot read A businesses');
select is((select count(*) from public.contacts), 0::bigint, 'B cannot read A contacts');
select is((select count(*) from public.deals), 0::bigint, 'B cannot read A deals');
select is((select count(*) from public.deal_stage_history), 0::bigint, 'B cannot read A stage history');
select is((select count(*) from public.interactions), 0::bigint, 'B cannot read A interactions');
select is((select count(*) from public.tasks), 0::bigint, 'B cannot read A tasks');
select is((select count(*) from public.clients), 0::bigint, 'B cannot read A clients');
select is((select count(*) from public.proposals), 0::bigint, 'B cannot read A proposals');
select is((select count(*) from public.payments), 0::bigint, 'B cannot read A payments');
select is((select count(*) from public.attachments), 0::bigint, 'B cannot read A attachments');
select is((select count(*) from public.routes), 0::bigint, 'B cannot read A routes');
select is((select count(*) from public.route_stops), 0::bigint, 'B cannot read A route stops');
select is((select count(*) from public.imports), 0::bigint, 'B cannot read A imports');
select is((select count(*) from public.user_settings), 1::bigint, 'B sees only its own settings');
select is((select count(*) from public.business_list), 0::bigint, 'views respect RLS (security_invoker)');

-- Silently affects nothing under RLS; verified as superuser below.
update public.businesses set name = 'pwned' where id = 'aaaaaaaa-0000-0000-0000-000000000001';
delete from public.deals where id = 'aaaaaaaa-0000-0000-0000-0000000000d1';

select throws_ok(
  $$insert into public.businesses (user_id, name) values ('11111111-1111-1111-1111-111111111111', 'spoof')$$,
  '42501', null, 'B cannot insert rows owned by A');

-- Composite FKs: B owns the row but points at A's records.
insert into public.businesses (id, name) values ('bbbbbbbb-0000-0000-0000-000000000001', 'B Biz');
select throws_ok(
  $$insert into public.interactions (business_id, interaction_type)
    values ('aaaaaaaa-0000-0000-0000-000000000001', 'walk_in')$$,
  '23503', null, 'B cannot log an interaction on A business');
select throws_ok(
  $$insert into public.tasks (business_id, deal_id, title)
    values ('bbbbbbbb-0000-0000-0000-000000000001', 'aaaaaaaa-0000-0000-0000-0000000000d1', 'x')$$,
  '23503', null, 'B cannot link a task to A deal');
select throws_ok(
  $$insert into public.contacts (business_id, name) values ('aaaaaaaa-0000-0000-0000-000000000001', 'x')$$,
  '23503', null, 'B cannot add a contact to A business');
select throws_ok(
  $$insert into public.route_stops (route_id, business_id, stop_order)
    values ('aaaaaaaa-0000-0000-0000-0000000000e1', 'bbbbbbbb-0000-0000-0000-000000000001', 2)$$,
  '23503', null, 'B cannot add stops to A route');
select throws_ok(
  $$select public.log_interaction('aaaaaaaa-0000-0000-0000-000000000001', 'walk_in')$$,
  'P0002', null, 'log_interaction refuses another user business');
select throws_ok(
  $$select public.add_route_stop('aaaaaaaa-0000-0000-0000-000000000001')$$,
  'P0002', null, 'add_route_stop refuses another user business');

-- Storage: B may only write under its own folder.
select throws_ok(
  $$insert into storage.objects (bucket_id, name)
    values ('attachments', '11111111-1111-1111-1111-111111111111/aaaaaaaa-0000-0000-0000-000000000001/evil.png')$$,
  '42501', null, 'B cannot upload into A storage folder');
select lives_ok(
  $$insert into storage.objects (bucket_id, name)
    values ('attachments', '22222222-2222-2222-2222-222222222222/bbbbbbbb-0000-0000-0000-000000000001/ok.png')$$,
  'B can upload into its own folder');
select throws_ok(
  $$insert into public.attachments (business_id, file_name, storage_path)
    values ('bbbbbbbb-0000-0000-0000-000000000001', 'x.png', '11111111-1111-1111-1111-111111111111/bbbbbbbb-0000-0000-0000-000000000001/x.png')$$,
  '23514', null, 'attachment rows must point inside the owner folder');

reset role;
select is((select count(*) from public.businesses where name = 'pwned'), 0::bigint, 'B cannot update A businesses');
select is((select count(*) from public.deals where id = 'aaaaaaaa-0000-0000-0000-0000000000d1'), 1::bigint, 'B cannot delete A deals');

-- anon sees nothing.
select set_config('request.jwt.claims', '', true);
set local role anon;
select throws_ok($$select count(*) from public.businesses$$, '42501', null, 'anon cannot read businesses');
select throws_ok($$select public.dashboard_metrics()$$, '42501', null, 'anon cannot call RPCs');
reset role;

select * from finish();
rollback;
