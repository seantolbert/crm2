-- create_route: new route, replacing unvisited stops, ownership, validation.
begin;
create extension if not exists pgtap with schema extensions;
select plan(9);

insert into auth.users (id, instance_id, aud, role, email) values
  ('11111111-1111-1111-1111-111111111111', '00000000-0000-0000-0000-000000000000', 'authenticated', 'authenticated', 'a@test.local'),
  ('22222222-2222-2222-2222-222222222222', '00000000-0000-0000-0000-000000000000', 'authenticated', 'authenticated', 'b@test.local');
select set_config('request.jwt.claims', '{"sub":"11111111-1111-1111-1111-111111111111","role":"authenticated"}', true);
set local role authenticated;

insert into public.businesses (id, name) values
  ('aaaaaaaa-0000-0000-0000-000000000001', 'One'), ('aaaaaaaa-0000-0000-0000-000000000002', 'Two'),
  ('aaaaaaaa-0000-0000-0000-000000000003', 'Three'), ('aaaaaaaa-0000-0000-0000-000000000004', 'Four');

create temp table r1 as select public.create_route('2026-12-01', array['aaaaaaaa-0000-0000-0000-000000000002', 'aaaaaaaa-0000-0000-0000-000000000001']::uuid[], 'Broad St') as id;
select results_eq(
  $$select b.name from public.route_stops s join public.businesses b on b.id = s.business_id where s.route_id = (select id from r1) order by s.stop_order$$,
  $$values ('Two'::text), ('One')$$, 'stops are created in the given order');
select is((select name from public.routes where id = (select id from r1)), 'Broad St', 'route is named');

-- Visit stop One, then re-plan the same day: One stays first, the rest is replaced.
update public.route_stops set status = 'visited', visited_at = now() where business_id = 'aaaaaaaa-0000-0000-0000-000000000001';
select is(public.create_route('2026-12-01', array['aaaaaaaa-0000-0000-0000-000000000004', 'aaaaaaaa-0000-0000-0000-000000000003']::uuid[]), (select id from r1), 're-planning reuses the open route');
select results_eq(
  $$select b.name, s.stop_order from public.route_stops s join public.businesses b on b.id = s.business_id where s.route_id = (select id from r1) order by s.stop_order$$,
  $$values ('One'::text, 1), ('Four', 2), ('Three', 3)$$, 'visited stops kept first, unvisited replaced');
select is((select name from public.routes where id = (select id from r1)), 'Broad St', 'blank name keeps the existing one');

select throws_ok($$select public.create_route('2026-12-02', array[]::uuid[])$$, '22023', null, 'empty route rejected');
select throws_ok($$select public.create_route('2026-12-02', array['aaaaaaaa-0000-0000-0000-000000000001', 'aaaaaaaa-0000-0000-0000-000000000001']::uuid[])$$, '22023', null, 'duplicate stop rejected');

-- Someone else's businesses can't be routed.
select set_config('request.jwt.claims', '{"sub":"22222222-2222-2222-2222-222222222222","role":"authenticated"}', true);
select throws_ok($$select public.create_route('2026-12-02', array['aaaaaaaa-0000-0000-0000-000000000003']::uuid[])$$, 'P0002', null, 'other users'' businesses are invisible');
select is((select count(*) from public.routes), 0::bigint, 'and no route was left behind');

select * from finish();
rollback;
