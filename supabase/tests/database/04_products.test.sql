-- Products: isolation, deals priced from the business's product, import tagging.
begin;
create extension if not exists pgtap with schema extensions;
select plan(12);

insert into auth.users (id, instance_id, aud, role, email) values
  ('11111111-1111-1111-1111-111111111111', '00000000-0000-0000-0000-000000000000', 'authenticated', 'authenticated', 'a@test.local'),
  ('22222222-2222-2222-2222-222222222222', '00000000-0000-0000-0000-000000000000', 'authenticated', 'authenticated', 'b@test.local');
update public.user_settings set default_deal_value = 1000, default_monthly_value = 75
where user_id = '11111111-1111-1111-1111-111111111111';

select set_config('request.jwt.claims', '{"sub":"11111111-1111-1111-1111-111111111111","role":"authenticated"}', true);
set local role authenticated;

insert into public.products (id, name, place_types, search_terms, one_time_value, monthly_value) values
  ('bbbbbbbb-0000-0000-0000-000000000001', 'Auto repair website', '{car_repair}', '{auto repair shop,mechanic}', 2400, 99);
insert into public.businesses (id, name, target_product_id) values
  ('aaaaaaaa-0000-0000-0000-000000000001', 'Seven Corners Auto', 'bbbbbbbb-0000-0000-0000-000000000001'),
  ('aaaaaaaa-0000-0000-0000-000000000002', 'Plain Shop', null);

-- Visit logger creates a deal from the product.
select public.log_interaction(p_business_id => 'aaaaaaaa-0000-0000-0000-000000000001', p_interaction_type => 'walk_in', p_stage => 'contacted');
select results_eq(
  $$select title, one_time_value, monthly_recurring_value, product_id, service_type from public.deals where business_id = 'aaaaaaaa-0000-0000-0000-000000000001'$$,
  $$values ('Auto repair website'::text, 2400.00::numeric, 99.00::numeric, 'bbbbbbbb-0000-0000-0000-000000000001'::uuid, 'Auto repair website'::text)$$,
  'log_interaction prices a new deal from the business''s product');

-- Without a product, the old defaults still apply.
select public.set_business_stage('aaaaaaaa-0000-0000-0000-000000000002', 'qualified');
select results_eq(
  $$select title, one_time_value, product_id from public.deals where business_id = 'aaaaaaaa-0000-0000-0000-000000000002'$$,
  $$values ('Website project'::text, 1000.00::numeric, null::uuid)$$,
  'set_business_stage falls back to settings defaults');

-- Stage pill on a product business.
update public.deals set stage = 'lost' where business_id = 'aaaaaaaa-0000-0000-0000-000000000001';
select public.set_business_stage('aaaaaaaa-0000-0000-0000-000000000001', 'qualified');
select is((select count(*) from public.deals where business_id = 'aaaaaaaa-0000-0000-0000-000000000001' and product_id is not null), 2::bigint, 'second deal also takes the product');

-- Directory view exposes the product.
select is((select target_product_id from public.business_list where id = 'aaaaaaaa-0000-0000-0000-000000000001'), 'bbbbbbbb-0000-0000-0000-000000000001'::uuid, 'business_list includes target_product_id');

-- Import tags new rows and fills an empty product on merge, with a custom source.
select public.import_businesses(jsonb_build_object(
  'file_name', 'x.csv', 'source', 'places:auto-repair-website', 'row_count', 2,
  'rows', jsonb_build_array(
    jsonb_build_object('action', 'create', 'business', jsonb_build_object('name', 'New Garage', 'target_product_id', 'bbbbbbbb-0000-0000-0000-000000000001')),
    jsonb_build_object('action', 'update', 'existing_id', 'aaaaaaaa-0000-0000-0000-000000000002', 'business', jsonb_build_object('name', 'Plain Shop', 'target_product_id', 'bbbbbbbb-0000-0000-0000-000000000001'))
  )));
select is((select target_product_id from public.businesses where name = 'New Garage'), 'bbbbbbbb-0000-0000-0000-000000000001'::uuid, 'import sets the product on new rows');
select is((select source from public.businesses where name = 'New Garage'), 'places:auto-repair-website', 'import honours a custom source');
select is((select target_product_id from public.businesses where id = 'aaaaaaaa-0000-0000-0000-000000000002'), 'bbbbbbbb-0000-0000-0000-000000000001'::uuid, 'merge fills an empty product');
select throws_ok(
  $$select public.import_businesses(jsonb_build_object('file_name', 'y.csv', 'rows', jsonb_build_array(
      jsonb_build_object('action', 'create', 'business', jsonb_build_object('name', 'Bad', 'target_product_id', 'bbbbbbbb-0000-0000-0000-00000000dead')))))$$,
  '23503', null, 'import rejects a product that is not yours');

-- Deleting a product clears it from businesses and deals but keeps them.
delete from public.products where id = 'bbbbbbbb-0000-0000-0000-000000000001';
select is((select count(*) from public.businesses where target_product_id is not null), 0::bigint, 'deleting a product clears business tags');
select is((select count(*) from public.deals where product_id is not null), 0::bigint, 'deleting a product clears deal links');
select is((select count(*) from public.deals), 3::bigint, 'deals survive the product delete');

-- Another user can't see or use the product.
insert into public.products (id, name) values ('bbbbbbbb-0000-0000-0000-000000000009', 'Barber website');
select set_config('request.jwt.claims', '{"sub":"22222222-2222-2222-2222-222222222222","role":"authenticated"}', true);
select is((select count(*) from public.products), 0::bigint, 'products are private to their owner');

select * from finish();
rollback;
