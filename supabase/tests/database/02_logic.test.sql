-- Visit logging, undo, automations, conversion, tasks, routes and import.
begin;
create extension if not exists pgtap with schema extensions;
select plan(37);

insert into auth.users (id, instance_id, aud, role, email)
values ('11111111-1111-1111-1111-111111111111', '00000000-0000-0000-0000-000000000000', 'authenticated', 'authenticated', 'a@test.local');
update public.user_settings set default_deal_value = 4800, default_monthly_value = 150
where user_id = '11111111-1111-1111-1111-111111111111';

select set_config('request.jwt.claims', '{"sub":"11111111-1111-1111-1111-111111111111","role":"authenticated"}', true);
set local role authenticated;

insert into public.businesses (id, name) values
  ('aaaaaaaa-0000-0000-0000-000000000001', 'Tinted Edge'),
  ('aaaaaaaa-0000-0000-0000-000000000002', 'Broad St Auto Spa'),
  ('aaaaaaaa-0000-0000-0000-000000000003', 'Lee Hwy Barber');

-- log_interaction: walk-in, stage change with no deal, follow-up ---------------------
create temp table r as
select public.log_interaction(
  p_business_id => 'aaaaaaaa-0000-0000-0000-000000000001', p_interaction_type => 'walk_in',
  p_outcome => 'interested', p_notes => 'Met Dana', p_stage => 'qualified',
  p_follow_up_at => now() + interval '2 days', p_client_request_id => 'cccccccc-0000-0000-0000-000000000001') as res;

select is((select count(*) from public.interactions), 1::bigint, 'interaction recorded');
select isnt((select visited_at from public.businesses where id = 'aaaaaaaa-0000-0000-0000-000000000001'), null, 'walk-in sets visited_at');
select is((select stage from public.deals where business_id = 'aaaaaaaa-0000-0000-0000-000000000001'), 'qualified', 'deal created at the chosen stage');
select is((select one_time_value from public.deals where business_id = 'aaaaaaaa-0000-0000-0000-000000000001'), 4800.00::numeric, 'new deal uses settings defaults');
select is((select count(*) from public.tasks where automation_key like 'interaction_followup:%'), 1::bigint, 'follow-up task created');
select is((select deal_id from public.interactions), (select (res->>'deal_id')::uuid from r), 'interaction linked to the deal');
select is((select stage from public.business_pipeline where business_id = 'aaaaaaaa-0000-0000-0000-000000000001'), 'qualified', 'derived business stage');
select ok((select (res->>'undoable')::boolean from r), 'plain visit is undoable');

-- Replay with the same client_request_id is a no-op.
select is(
  (public.log_interaction(p_business_id => 'aaaaaaaa-0000-0000-0000-000000000001', p_interaction_type => 'walk_in',
     p_stage => 'qualified', p_follow_up_at => now() + interval '2 days',
     p_client_request_id => 'cccccccc-0000-0000-0000-000000000001')->>'replayed')::boolean,
  true, 'retry returns the first result');
select is((select count(*) from public.interactions), 1::bigint, 'retry does not duplicate the interaction');
select is((select count(*) from public.tasks), 1::bigint, 'retry does not duplicate the task');

-- Atomicity: a bad outcome fails the whole call.
select throws_ok(
  $$select public.log_interaction(p_business_id => 'aaaaaaaa-0000-0000-0000-000000000002',
      p_interaction_type => 'walk_in', p_outcome => 'bogus', p_follow_up_at => now())$$,
  '23514', null, 'invalid outcome is rejected');
select is((select visited_at from public.businesses where id = 'aaaaaaaa-0000-0000-0000-000000000002'), null, 'failed log leaves no partial update');

-- Undo reverses everything the visit did.
select lives_ok($$select public.undo_interaction((select (res->>'interaction_id')::uuid from r))$$, 'undo succeeds');
select is((select count(*) from public.interactions), 0::bigint, 'undo removes the interaction');
select is((select count(*) from public.deals), 0::bigint, 'undo removes the deal it created');
select is((select count(*) from public.tasks), 0::bigint, 'undo removes the follow-up');
select is((select visited_at from public.businesses where id = 'aaaaaaaa-0000-0000-0000-000000000001'), null, 'undo restores visited_at');

-- Proposal automation ----------------------------------------------------------------
insert into public.deals (id, business_id, title, stage, one_time_value)
values ('aaaaaaaa-0000-0000-0000-0000000000d1', 'aaaaaaaa-0000-0000-0000-000000000001', 'Rebuild', 'qualified', 4800);
select public.set_deal_stage('aaaaaaaa-0000-0000-0000-0000000000d1', 'proposal_sent');
select public.set_deal_stage('aaaaaaaa-0000-0000-0000-0000000000d1', 'proposal_sent');
select is((select count(*) from public.proposals where deal_id = 'aaaaaaaa-0000-0000-0000-0000000000d1' and status = 'sent'),
  1::bigint, 'entering proposal_sent records one sent proposal');
select is((select count(*) from public.tasks where automation_key like 'proposal_followup:%'), 1::bigint,
  'one proposal follow-up, even when the move repeats');
select ok((select abs(extract(epoch from (t.due_at - (p.sent_at + interval '3 days')))) < 1
           from public.tasks t join public.proposals p on t.automation_key = 'proposal_followup:' || p.id),
  'follow-up is due three days after sending');
select lives_ok($$select public.send_proposal((select id from public.proposals where deal_id = 'aaaaaaaa-0000-0000-0000-0000000000d1'))$$,
  'send_proposal on an already-sent proposal is safe');
select is((select count(*) from public.tasks where automation_key like 'proposal_followup:%'), 1::bigint,
  'send_proposal does not duplicate the follow-up');

-- Won → client ---------------------------------------------------------------------------
select public.set_deal_stage('aaaaaaaa-0000-0000-0000-0000000000d1', 'won');
select is((select count(*) from public.clients), 1::bigint, 'won deal creates a client');
select is((select status from public.businesses where id = 'aaaaaaaa-0000-0000-0000-000000000001'), 'active_client', 'business becomes an active client');
select isnt((select closed_at from public.deals where id = 'aaaaaaaa-0000-0000-0000-0000000000d1'), null, 'won deal gets closed_at');
select public.set_deal_stage('aaaaaaaa-0000-0000-0000-0000000000d1', 'lost', 'went quiet');
select public.set_deal_stage('aaaaaaaa-0000-0000-0000-0000000000d1', 'won');
select is((select count(*) from public.clients), 1::bigint, 'winning again keeps one client record');
select is((select count(*) from public.tasks where automation_key like 'onboarding:%'), 1::bigint, 'one onboarding task');

-- Tasks -------------------------------------------------------------------------------
select isnt((public.complete_task((select id from public.tasks where automation_key like 'onboarding:%'))).completed_at, null,
  'completing a task records completed_at');
update public.tasks set status = 'pending' where automation_key like 'onboarding:%';
select is((select completed_at from public.tasks where automation_key like 'onboarding:%'), null, 'reopening clears completed_at');

-- Routes --------------------------------------------------------------------------------
select public.add_route_stop('aaaaaaaa-0000-0000-0000-000000000001');
select public.add_route_stop('aaaaaaaa-0000-0000-0000-000000000002');
select is((public.add_route_stop('aaaaaaaa-0000-0000-0000-000000000002')->>'already_on_route')::boolean, true,
  'adding a business twice keeps one stop');
select public.add_route_stop('aaaaaaaa-0000-0000-0000-000000000003');
select lives_ok($$select public.reorder_route_stops(
    (select id from public.routes limit 1),
    array(select id from public.route_stops order by stop_order desc))$$, 'route can be reordered in one call');
select is((select array_agg(b.name order by s.stop_order) from public.route_stops s join public.businesses b on b.id = s.business_id),
  array['Lee Hwy Barber', 'Broad St Auto Spa', 'Tinted Edge'], 'stops follow the new order');
select throws_ok($$select public.reorder_route_stops((select id from public.routes limit 1),
    array(select id from public.route_stops limit 2))$$, '22023', null, 'partial reorder is rejected');
select public.log_interaction(p_business_id => 'aaaaaaaa-0000-0000-0000-000000000002', p_interaction_type => 'walk_in');
select is((select status from public.route_stops where business_id = 'aaaaaaaa-0000-0000-0000-000000000002'), 'visited',
  'logging a walk-in marks today''s stop visited');

-- Import --------------------------------------------------------------------------------
select public.import_businesses(jsonb_build_object(
  'file_name', 'leads.csv', 'row_count', 2, 'skipped_count', 0,
  'rows', jsonb_build_array(
    jsonb_build_object('action', 'create', 'business', jsonb_build_object('name', 'Maple & Vine Salon', 'phone', '(703) 555-0101'),
                       'contact', jsonb_build_object('name', 'Rosa', 'email', 'ROSA@example.com')),
    jsonb_build_object('action', 'update', 'existing_id', 'aaaaaaaa-0000-0000-0000-000000000003',
                       'business', jsonb_build_object('name', 'ignored', 'website', 'https://leehwybarber.example.com')))));
select is((select website_assessment_status from public.businesses where name = 'Maple & Vine Salon'), 'unverified',
  'imported row without a website is unverified, not "no website"');
select is((select website from public.businesses where id = 'aaaaaaaa-0000-0000-0000-000000000003'),
  'https://leehwybarber.example.com', 'merge fills empty fields');

select * from finish();
rollback;
