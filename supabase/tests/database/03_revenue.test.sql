-- Revenue rules: pending/failed never collected, refunds net out, duplicates rejected, MRR and outstanding.
begin;
create extension if not exists pgtap with schema extensions;
select plan(12);

insert into auth.users (id, instance_id, aud, role, email)
values ('11111111-1111-1111-1111-111111111111', '00000000-0000-0000-0000-000000000000', 'authenticated', 'authenticated', 'a@test.local');
select set_config('request.jwt.claims', '{"sub":"11111111-1111-1111-1111-111111111111","role":"authenticated"}', true);
set local role authenticated;

insert into public.businesses (id, name) values
  ('aaaaaaaa-0000-0000-0000-000000000001', 'Tinted Edge'),
  ('aaaaaaaa-0000-0000-0000-000000000002', 'Maple & Vine');
insert into public.deals (id, business_id, title, stage, one_time_value, monthly_recurring_value, service_type) values
  ('aaaaaaaa-0000-0000-0000-0000000000d1', 'aaaaaaaa-0000-0000-0000-000000000001', 'Rebuild', 'qualified', 4800, 150, 'Website'),
  ('aaaaaaaa-0000-0000-0000-0000000000d2', 'aaaaaaaa-0000-0000-0000-000000000002', 'Care plan', 'qualified', 1000, 75, 'Hosting'),
  ('aaaaaaaa-0000-0000-0000-0000000000d3', 'aaaaaaaa-0000-0000-0000-000000000002', 'SEO', 'contacted', 2000, 0, 'SEO');

select is((public.dashboard_metrics()->>'open_pipeline_value')::numeric, 7800::numeric, 'open pipeline sums open one-time values');

select public.set_deal_stage('aaaaaaaa-0000-0000-0000-0000000000d1', 'won');
select public.set_deal_stage('aaaaaaaa-0000-0000-0000-0000000000d2', 'won');
-- Second contract ended yesterday.
update public.deals set recurring_ends_at = now() - interval '1 day' where id = 'aaaaaaaa-0000-0000-0000-0000000000d2';

insert into public.payments (business_id, deal_id, amount, payment_type, status, paid_at, external_payment_id) values
  ('aaaaaaaa-0000-0000-0000-000000000001', 'aaaaaaaa-0000-0000-0000-0000000000d1', 2400, 'deposit', 'succeeded', now(), 'ext_1'),
  ('aaaaaaaa-0000-0000-0000-000000000001', 'aaaaaaaa-0000-0000-0000-0000000000d1', 500, 'final', 'pending', null, 'ext_2'),
  ('aaaaaaaa-0000-0000-0000-000000000001', 'aaaaaaaa-0000-0000-0000-0000000000d1', 300, 'final', 'failed', null, 'ext_3'),
  ('aaaaaaaa-0000-0000-0000-000000000002', 'aaaaaaaa-0000-0000-0000-0000000000d2', 400, 'final', 'succeeded', now(), 'ext_4'),
  ('aaaaaaaa-0000-0000-0000-000000000002', 'aaaaaaaa-0000-0000-0000-0000000000d2', 200, 'deposit', 'succeeded', now(), 'ext_5');
-- Partial refund of 100 on ext_4, full refund of ext_5.
update public.payments set refunded_amount = 100, refunded_at = now() where external_payment_id = 'ext_4';
update public.payments set status = 'refunded', refunded_amount = 200, refunded_at = now() where external_payment_id = 'ext_5';

select is((public.dashboard_metrics()->>'collected_revenue')::numeric, 2700::numeric,
  'collected = 2400 + (400 − 100) + (200 − 200); pending and failed excluded');
select is((public.analytics_summary(current_date - 1, current_date + 1)->>'collected')::numeric, 2700::numeric,
  'period collected matches');
select is((public.dashboard_metrics()->>'outstanding')::numeric, 3100::numeric,
  'outstanding = (4800 − 2400) + (1000 − 300)');
select is((public.dashboard_metrics()->>'mrr')::numeric, 150::numeric, 'MRR excludes ended contracts');
select is((public.dashboard_metrics()->>'won_deal_value')::numeric, 5800::numeric, 'won value is estimated, not collected');
select is((public.dashboard_metrics()->>'open_pipeline_value')::numeric, 2000::numeric, 'won deals leave the pipeline');

update public.clients set status = 'churned' where business_id = 'aaaaaaaa-0000-0000-0000-000000000001';
select is((public.dashboard_metrics()->>'mrr')::numeric, 0::numeric, 'MRR excludes churned clients');

select throws_ok(
  $$insert into public.payments (business_id, amount, status, paid_at, external_payment_id)
    values ('aaaaaaaa-0000-0000-0000-000000000001', 10, 'succeeded', now(), 'ext_1')$$,
  '23505', null, 'duplicate external payment event is rejected');
select throws_ok(
  $$update public.payments set refunded_amount = 5000, refunded_at = now() where external_payment_id = 'ext_1'$$,
  '23514', null, 'refund cannot exceed the payment');
select throws_ok(
  $$update public.payments set refunded_amount = 10, refunded_at = now() where external_payment_id = 'ext_2'$$,
  '23514', null, 'pending payments cannot be refunded');
select is(
  (select value from public.analytics_series('revenue_by_service', current_date - 1, current_date + 1) where label = 'Website'),
  2400::numeric, 'revenue by service uses collected payments');

select * from finish();
rollback;
