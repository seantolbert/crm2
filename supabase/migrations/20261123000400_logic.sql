-- Fieldwork 0004: views, deal-stage automations and transactional RPCs.
--
-- Every function is SECURITY INVOKER (RLS applies to everything it touches) with an
-- empty search_path. Automations live in triggers so every path that changes a
-- deal's stage — the visit logger, the stage pill, the kanban board — gets the same
-- side effects in the same transaction.

-- Views ---------------------------------------------------------------------------

-- Derived pipeline stage per business: the most advanced open deal, else won if
-- any deal was won, else lost if every deal was lost, else prospect.
create view public.business_pipeline with (security_invoker = true) as
select
  b.id as business_id,
  b.user_id,
  coalesce(
    open_deal.stage,
    case when agg.has_won then 'won' when agg.has_lost then 'lost' else 'prospect' end
  ) as stage,
  coalesce(open_deal.id, last_deal.id) as primary_deal_id,
  coalesce(agg.open_count, 0)::integer as open_deal_count
from public.businesses b
left join lateral (
  select d.id, d.stage
  from public.deals d
  where d.business_id = b.id and d.stage not in ('won', 'lost')
  order by public.stage_rank(d.stage) desc, d.created_at
  limit 1
) open_deal on true
left join lateral (
  select d.id
  from public.deals d
  where d.business_id = b.id
  order by d.closed_at desc nulls last, d.created_at desc
  limit 1
) last_deal on true
left join lateral (
  select
    bool_or(d.stage = 'won') as has_won,
    bool_or(d.stage = 'lost') as has_lost,
    count(*) filter (where d.stage not in ('won', 'lost')) as open_count
  from public.deals d
  where d.business_id = b.id
) agg on true;

-- Directory / map rows.
create view public.business_list with (security_invoker = true) as
select
  b.id, b.user_id, b.name, b.industry, b.phone, b.website, b.address, b.city, b.state, b.postal_code,
  b.latitude, b.longitude, b.google_place_id, b.source, b.import_id,
  b.website_score, b.website_assessment_status, b.priority, b.status,
  b.visited_at, b.last_contacted_at, b.created_at, b.updated_at,
  bp.stage, bp.primary_deal_id,
  last_i.interaction_type as last_interaction_type,
  last_i.occurred_at as last_interaction_at,
  next_t.id as next_task_id,
  next_t.title as next_task_title,
  next_t.due_at as next_task_due_at
from public.businesses b
join public.business_pipeline bp on bp.business_id = b.id
left join lateral (
  select i.interaction_type, i.occurred_at
  from public.interactions i
  where i.business_id = b.id
  order by i.occurred_at desc
  limit 1
) last_i on true
left join lateral (
  select t.id, t.title, t.due_at
  from public.tasks t
  where t.business_id = b.id and t.status in ('pending', 'in_progress')
  order by t.due_at nulls last, t.created_at
  limit 1
) next_t on true;

-- Activity timeline for a business (or the dashboard's recent activity).
create view public.business_activity with (security_invoker = true) as
select i.id, i.user_id, i.business_id, 'interaction'::text as kind,
       i.interaction_type, i.outcome, null::text as from_stage, null::text as to_stage,
       i.notes as body, null::numeric as amount, null::text as title, i.occurred_at
from public.interactions i
union all
select h.id, h.user_id, h.business_id, 'stage_change', null, null, h.from_stage, h.to_stage,
       null, null, null, h.changed_at
from public.deal_stage_history h
where h.from_stage is not null or h.to_stage <> 'prospect'
union all
select p.id, p.user_id, p.business_id, 'proposal_sent', null, null, null, null,
       p.notes, p.amount, p.title, p.sent_at
from public.proposals p
where p.sent_at is not null
union all
select pm.id, pm.user_id, pm.business_id, 'payment', null, null, null, null,
       pm.payment_type, pm.amount - pm.refunded_amount, null, pm.paid_at
from public.payments pm
where pm.status in ('succeeded', 'refunded')
union all
select t.id, t.user_id, t.business_id, 'task_completed', null, null, null, null,
       t.description, null, t.title, t.completed_at
from public.tasks t
where t.status = 'completed' and t.business_id is not null;

-- Automation helpers ---------------------------------------------------------------

-- Follow-up task three days after a proposal is sent. Idempotent per proposal.
create or replace function private.ensure_proposal_followup(
  p_user_id uuid, p_business_id uuid, p_deal_id uuid, p_proposal_id uuid, p_sent_at timestamptz
)
returns void
language plpgsql
set search_path = ''
as $$
begin
  insert into public.tasks (user_id, business_id, deal_id, title, task_type, priority, due_at, automation_key)
  values (p_user_id, p_business_id, p_deal_id, 'Follow up on proposal', 'follow_up', 'high',
          p_sent_at + interval '3 days', 'proposal_followup:' || p_proposal_id::text)
  on conflict (user_id, automation_key) do nothing;
end;
$$;

-- Won deal → client record, business status and an onboarding task, all idempotent.
create or replace function private.convert_deal_to_client(p_deal public.deals)
returns uuid
language plpgsql
set search_path = ''
as $$
declare
  v_client_id uuid;
begin
  insert into public.clients (user_id, business_id, status, became_client_at)
  values (p_deal.user_id, p_deal.business_id, 'active', coalesce(p_deal.closed_at, now()))
  on conflict (user_id, business_id) do update set status = 'active'
  returning id into v_client_id;

  update public.businesses
  set status = 'active_client'
  where id = p_deal.business_id and status <> 'active_client';

  insert into public.tasks (user_id, business_id, deal_id, title, task_type, priority, due_at, automation_key)
  values (p_deal.user_id, p_deal.business_id, p_deal.id, 'Start client onboarding', 'onboarding', 'high',
          now() + interval '1 day', 'onboarding:' || v_client_id::text)
  on conflict (user_id, automation_key) do nothing;

  return v_client_id;
end;
$$;

-- Deal triggers ------------------------------------------------------------------------

create or replace function private.deals_before_write()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if new.stage in ('won', 'lost') then
    if tg_op = 'INSERT' or old.stage is distinct from new.stage then
      new.closed_at := coalesce(new.closed_at, now());
      -- Moving between won and lost starts a new close date.
      if tg_op = 'UPDATE' and old.stage in ('won', 'lost') and new.closed_at = old.closed_at then
        new.closed_at := now();
      end if;
    end if;
  else
    new.closed_at := null;
  end if;
  return new;
end;
$$;

create or replace function private.deals_after_write()
returns trigger
language plpgsql
set search_path = ''
as $$
declare
  v_interaction_id uuid := nullif(current_setting('fieldwork.interaction_id', true), '')::uuid;
  v_proposal_id uuid := nullif(current_setting('fieldwork.proposal_id', true), '')::uuid;
  v_sent_at timestamptz;
begin
  -- undo_interaction reverts stages without recording history or re-running automations.
  if coalesce(current_setting('fieldwork.skip_automation', true), '') = 'on' then
    return null;
  end if;
  if tg_op = 'UPDATE' and old.stage is not distinct from new.stage then
    return null;
  end if;

  insert into public.deal_stage_history (user_id, deal_id, business_id, from_stage, to_stage, interaction_id)
  values (new.user_id, new.id, new.business_id,
          case when tg_op = 'UPDATE' then old.stage end, new.stage, v_interaction_id);

  if new.stage = 'proposal_sent' then
    if v_proposal_id is not null then
      select p.sent_at into v_sent_at from public.proposals p where p.id = v_proposal_id and p.deal_id = new.id;
    end if;
    if v_sent_at is null then
      -- Mark the latest draft as sent, or record a sent proposal from the deal values.
      update public.proposals p
      set status = 'sent', sent_at = now()
      where p.id = (
        select d.id from public.proposals d
        where d.deal_id = new.id and d.status = 'draft'
        order by d.created_at desc
        limit 1
      )
      returning p.id, p.sent_at into v_proposal_id, v_sent_at;

      if v_proposal_id is null then
        insert into public.proposals (user_id, business_id, deal_id, title, amount, recurring_amount, status, sent_at)
        values (new.user_id, new.business_id, new.id, new.title, new.one_time_value,
                new.monthly_recurring_value, 'sent', now())
        returning id, sent_at into v_proposal_id, v_sent_at;
      end if;
    end if;
    perform private.ensure_proposal_followup(new.user_id, new.business_id, new.id, v_proposal_id, v_sent_at);
  elsif new.stage = 'won' then
    perform private.convert_deal_to_client(new);
  end if;

  return null;
end;
$$;

create trigger deals_before_write before insert or update of stage, closed_at on public.deals
  for each row execute function private.deals_before_write();
create trigger deals_after_write after insert or update of stage on public.deals
  for each row execute function private.deals_after_write();

-- RPCs ----------------------------------------------------------------------------

-- Log a visit/call/email/text/meeting in one transaction: interaction, business
-- timestamps, today's route stop, optional stage change, optional follow-up task.
create or replace function public.log_interaction(
  p_business_id uuid,
  p_interaction_type text,
  p_outcome text default null,
  p_notes text default null,
  p_contact_id uuid default null,
  p_deal_id uuid default null,
  p_occurred_at timestamptz default null,
  p_stage text default null,
  p_follow_up_at timestamptz default null,
  p_follow_up_title text default null,
  p_client_request_id uuid default null
)
returns jsonb
language plpgsql
set search_path = ''
as $$
declare
  v_uid uuid := (select auth.uid());
  v_occurred timestamptz := coalesce(p_occurred_at, now());
  v_interaction_id uuid;
  v_deal_id uuid := p_deal_id;
  v_task_id uuid;
  v_settings public.user_settings;
  v_stage_changed boolean := false;
  v_automated boolean := false;
begin
  if v_uid is null then
    raise exception 'Not authenticated' using errcode = '42501';
  end if;

  if p_client_request_id is not null then
    select i.id, i.deal_id into v_interaction_id, v_deal_id
    from public.interactions i
    where i.user_id = v_uid and i.client_request_id = p_client_request_id;
    if found then
      select t.id into v_task_id from public.tasks t
      where t.user_id = v_uid and t.automation_key = 'interaction_followup:' || v_interaction_id::text;
      return jsonb_build_object('interaction_id', v_interaction_id, 'deal_id', v_deal_id,
                                'task_id', v_task_id, 'replayed', true,
                                'undoable', not exists (
                                  select 1 from public.deal_stage_history h
                                  where h.interaction_id = v_interaction_id
                                    and h.to_stage in ('proposal_sent', 'won')));
    end if;
  end if;

  if not exists (select 1 from public.businesses b where b.id = p_business_id) then
    raise exception 'Business not found' using errcode = 'P0002';
  end if;
  if p_stage is not null and public.stage_rank(p_stage) is null then
    raise exception 'Unknown stage: %', p_stage using errcode = '22023';
  end if;

  insert into public.interactions (user_id, business_id, contact_id, deal_id, interaction_type, outcome,
                                   notes, occurred_at, client_request_id)
  values (v_uid, p_business_id, p_contact_id, p_deal_id, p_interaction_type, p_outcome,
          nullif(btrim(p_notes), ''), v_occurred, p_client_request_id)
  returning id into v_interaction_id;

  update public.businesses b
  set last_contacted_at = greatest(coalesce(b.last_contacted_at, v_occurred), v_occurred),
      visited_at = case when p_interaction_type = 'walk_in'
                        then greatest(coalesce(b.visited_at, v_occurred), v_occurred)
                        else b.visited_at end
  where b.id = p_business_id;

  if p_interaction_type = 'walk_in' then
    update public.route_stops rs
    set status = 'visited', visited_at = v_occurred
    from public.routes r
    where rs.route_id = r.id
      and rs.business_id = p_business_id
      and rs.status <> 'visited'
      and r.route_date = (v_occurred at time zone private.user_tz())::date;
  end if;

  if p_stage is not null then
    if v_deal_id is null then
      select bp.primary_deal_id into v_deal_id
      from public.business_pipeline bp
      join public.deals d on d.id = bp.primary_deal_id and d.stage not in ('won', 'lost')
      where bp.business_id = p_business_id;
    end if;

    perform set_config('fieldwork.interaction_id', v_interaction_id::text, true);
    if v_deal_id is null then
      if p_stage <> 'prospect' then
        select * into v_settings from public.user_settings s where s.user_id = v_uid;
        insert into public.deals (user_id, business_id, title, stage, one_time_value, monthly_recurring_value,
                                  created_by_interaction_id)
        values (v_uid, p_business_id, 'Website project', p_stage,
                coalesce(v_settings.default_deal_value, 1000), coalesce(v_settings.default_monthly_value, 75),
                v_interaction_id)
        returning id into v_deal_id;
        v_stage_changed := true;
      end if;
    else
      update public.deals d set stage = p_stage
      where d.id = v_deal_id and d.stage is distinct from p_stage;
      v_stage_changed := found;
    end if;
    perform set_config('fieldwork.interaction_id', '', true);

    if v_deal_id is not null then
      update public.interactions i set deal_id = v_deal_id
      where i.id = v_interaction_id and i.deal_id is null;
    end if;
    v_automated := v_stage_changed and p_stage in ('proposal_sent', 'won');
  end if;

  if p_follow_up_at is not null then
    insert into public.tasks (user_id, business_id, deal_id, title, task_type, due_at, automation_key)
    values (v_uid, p_business_id, v_deal_id, coalesce(nullif(btrim(p_follow_up_title), ''), 'Follow up'),
            'follow_up', p_follow_up_at, 'interaction_followup:' || v_interaction_id::text)
    on conflict (user_id, automation_key) do nothing
    returning id into v_task_id;
  end if;

  return jsonb_build_object('interaction_id', v_interaction_id, 'deal_id', v_deal_id, 'task_id', v_task_id,
                            'stage_changed', v_stage_changed, 'replayed', false, 'undoable', not v_automated);
end;
$$;

-- Reverse a just-logged interaction (the toast's Undo). Refuses after 10 minutes
-- and when the interaction triggered proposal or client automations.
create or replace function public.undo_interaction(p_interaction_id uuid)
returns void
language plpgsql
set search_path = ''
as $$
declare
  v_i public.interactions;
  v_h record;
begin
  select * into v_i from public.interactions i where i.id = p_interaction_id;
  if not found then
    raise exception 'Interaction not found' using errcode = 'P0002';
  end if;
  if v_i.created_at < now() - interval '10 minutes' then
    raise exception 'Undo window has passed' using errcode = '22023';
  end if;
  if exists (select 1 from public.deal_stage_history h
             where h.interaction_id = p_interaction_id and h.to_stage in ('proposal_sent', 'won')) then
    raise exception 'This visit started automations and cannot be undone' using errcode = '22023';
  end if;

  delete from public.tasks t
  where t.user_id = v_i.user_id and t.automation_key = 'interaction_followup:' || p_interaction_id::text;

  perform set_config('fieldwork.skip_automation', 'on', true);
  for v_h in
    select h.deal_id, h.from_stage from public.deal_stage_history h
    where h.interaction_id = p_interaction_id
    order by h.changed_at desc
  loop
    if v_h.from_stage is null then
      delete from public.deals d where d.id = v_h.deal_id and d.created_by_interaction_id = p_interaction_id;
    else
      update public.deals d set stage = v_h.from_stage where d.id = v_h.deal_id;
    end if;
  end loop;
  perform set_config('fieldwork.skip_automation', '', true);

  delete from public.deal_stage_history h where h.interaction_id = p_interaction_id;
  delete from public.interactions i where i.id = p_interaction_id;

  update public.businesses b
  set visited_at = (select max(i.occurred_at) from public.interactions i
                    where i.business_id = b.id and i.interaction_type = 'walk_in'),
      last_contacted_at = (select max(i.occurred_at) from public.interactions i where i.business_id = b.id)
  where b.id = v_i.business_id;

  if v_i.interaction_type = 'walk_in' then
    update public.route_stops rs
    set status = 'pending', visited_at = null
    where rs.business_id = v_i.business_id and rs.status = 'visited' and rs.visited_at = v_i.occurred_at;
  end if;
end;
$$;

-- Move a deal to a stage (stage pill, kanban). Automations run in the trigger.
create or replace function public.set_deal_stage(p_deal_id uuid, p_stage text, p_lost_reason text default null)
returns public.deals
language plpgsql
set search_path = ''
as $$
declare
  v_deal public.deals;
begin
  if public.stage_rank(p_stage) is null then
    raise exception 'Unknown stage: %', p_stage using errcode = '22023';
  end if;
  update public.deals d
  set stage = p_stage,
      lost_reason = case when p_stage = 'lost' then coalesce(nullif(btrim(p_lost_reason), ''), d.lost_reason)
                         else d.lost_reason end
  where d.id = p_deal_id
  returning * into v_deal;
  if not found then
    raise exception 'Deal not found' using errcode = 'P0002';
  end if;
  return v_deal;
end;
$$;

-- Change a business's derived stage: moves its primary open deal, or creates one
-- from the user's defaults when it has none.
create or replace function public.set_business_stage(p_business_id uuid, p_stage text, p_lost_reason text default null)
returns uuid
language plpgsql
set search_path = ''
as $$
declare
  v_uid uuid := (select auth.uid());
  v_deal_id uuid;
  v_settings public.user_settings;
begin
  if public.stage_rank(p_stage) is null then
    raise exception 'Unknown stage: %', p_stage using errcode = '22023';
  end if;
  if not exists (select 1 from public.businesses b where b.id = p_business_id) then
    raise exception 'Business not found' using errcode = 'P0002';
  end if;

  select bp.primary_deal_id into v_deal_id
  from public.business_pipeline bp
  join public.deals d on d.id = bp.primary_deal_id and d.stage not in ('won', 'lost')
  where bp.business_id = p_business_id;

  if v_deal_id is null then
    if p_stage = 'prospect' then
      return null;
    end if;
    select * into v_settings from public.user_settings s where s.user_id = v_uid;
    insert into public.deals (user_id, business_id, title, stage, one_time_value, monthly_recurring_value, lost_reason)
    values (v_uid, p_business_id, 'Website project', p_stage,
            coalesce(v_settings.default_deal_value, 1000), coalesce(v_settings.default_monthly_value, 75),
            case when p_stage = 'lost' then nullif(btrim(p_lost_reason), '') end)
    returning id into v_deal_id;
  else
    perform public.set_deal_stage(v_deal_id, p_stage, p_lost_reason);
  end if;
  return v_deal_id;
end;
$$;

-- Mark a proposal sent and move its deal to proposal_sent; one follow-up either way.
create or replace function public.send_proposal(p_proposal_id uuid)
returns public.proposals
language plpgsql
set search_path = ''
as $$
declare
  v_p public.proposals;
begin
  update public.proposals p
  set status = 'sent', sent_at = coalesce(p.sent_at, now())
  where p.id = p_proposal_id and p.status in ('draft', 'sent')
  returning * into v_p;
  if not found then
    raise exception 'Proposal not found or already closed' using errcode = 'P0002';
  end if;

  perform set_config('fieldwork.proposal_id', v_p.id::text, true);
  update public.deals d set stage = 'proposal_sent'
  where d.id = v_p.deal_id and d.stage not in ('proposal_sent', 'won', 'lost');
  perform set_config('fieldwork.proposal_id', '', true);

  -- Deal was already in proposal_sent (no trigger fired): still schedule the follow-up.
  perform private.ensure_proposal_followup(v_p.user_id, v_p.business_id, v_p.deal_id, v_p.id, v_p.sent_at);
  return v_p;
end;
$$;

create or replace function public.complete_task(p_task_id uuid)
returns public.tasks
language plpgsql
set search_path = ''
as $$
declare
  v_t public.tasks;
begin
  update public.tasks t set status = 'completed', completed_at = coalesce(t.completed_at, now())
  where t.id = p_task_id
  returning * into v_t;
  if not found then
    raise exception 'Task not found' using errcode = 'P0002';
  end if;
  return v_t;
end;
$$;

create or replace function public.reopen_task(p_task_id uuid)
returns public.tasks
language plpgsql
set search_path = ''
as $$
declare
  v_t public.tasks;
begin
  update public.tasks t set status = 'pending', completed_at = null
  where t.id = p_task_id
  returning * into v_t;
  if not found then
    raise exception 'Task not found' using errcode = 'P0002';
  end if;
  return v_t;
end;
$$;

-- Routes ----------------------------------------------------------------------------

-- Append a business to the route for a date (today in the user's zone by default),
-- creating the route if there is none. Returns the stop and whether it existed.
create or replace function public.add_route_stop(p_business_id uuid, p_route_date date default null)
returns jsonb
language plpgsql
set search_path = ''
as $$
declare
  v_uid uuid := (select auth.uid());
  v_date date := coalesce(p_route_date, (now() at time zone private.user_tz())::date);
  v_route_id uuid;
  v_stop public.route_stops;
  v_existing boolean := false;
begin
  if not exists (select 1 from public.businesses b where b.id = p_business_id) then
    raise exception 'Business not found' using errcode = 'P0002';
  end if;

  select r.id into v_route_id from public.routes r
  where r.route_date = v_date and r.status <> 'completed'
  order by r.created_at desc
  limit 1;

  if v_route_id is null then
    insert into public.routes (user_id, route_date) values (v_uid, v_date) returning id into v_route_id;
  end if;

  select * into v_stop from public.route_stops s where s.route_id = v_route_id and s.business_id = p_business_id;
  if found then
    v_existing := true;
  else
    insert into public.route_stops (user_id, route_id, business_id, stop_order)
    values (v_uid, v_route_id, p_business_id,
            coalesce((select max(s.stop_order) from public.route_stops s where s.route_id = v_route_id), 0) + 1)
    returning * into v_stop;
  end if;

  return jsonb_build_object('route_id', v_route_id, 'stop_id', v_stop.id, 'stop_order', v_stop.stop_order,
                            'already_on_route', v_existing);
end;
$$;

-- Reorder a route: p_stop_ids must be exactly the route's stops, in the new order.
create or replace function public.reorder_route_stops(p_route_id uuid, p_stop_ids uuid[])
returns void
language plpgsql
set search_path = ''
as $$
begin
  if not exists (select 1 from public.routes r where r.id = p_route_id) then
    raise exception 'Route not found' using errcode = 'P0002';
  end if;
  if cardinality(p_stop_ids) <> (select count(*) from public.route_stops s where s.route_id = p_route_id)
     or cardinality(p_stop_ids) <> (select count(distinct x) from unnest(p_stop_ids) x)
     or exists (select 1 from unnest(p_stop_ids) x
                where not exists (select 1 from public.route_stops s where s.id = x and s.route_id = p_route_id)) then
    raise exception 'Stop list does not match the route' using errcode = '22023';
  end if;

  update public.route_stops s
  set stop_order = o.ord
  from unnest(p_stop_ids) with ordinality as o(stop_id, ord)
  where s.id = o.stop_id and s.route_id = p_route_id;
end;
$$;

-- Remove a stop and close the gap in the order.
create or replace function public.remove_route_stop(p_stop_id uuid)
returns void
language plpgsql
set search_path = ''
as $$
declare
  v_stop public.route_stops;
begin
  delete from public.route_stops s where s.id = p_stop_id returning * into v_stop;
  if not found then
    raise exception 'Stop not found' using errcode = 'P0002';
  end if;
  update public.route_stops s set stop_order = s.stop_order - 1
  where s.route_id = v_stop.route_id and s.stop_order > v_stop.stop_order;
end;
$$;

-- CSV import ------------------------------------------------------------------------
--
-- p_import = {
--   file_name, row_count, errors: [...], ungeocoded_count,
--   rows: [{ action: 'create' | 'update', existing_id?, business: {...}, contact?: {...} }]
-- }
-- Rows are validated and normalized by the server action before this is called;
-- table constraints re-check them. 'update' fills only empty fields.
create or replace function public.import_businesses(p_import jsonb)
returns jsonb
language plpgsql
set search_path = ''
as $$
declare
  v_uid uuid := (select auth.uid());
  v_import_id uuid;
  v_row jsonb;
  v_b jsonb;
  v_c jsonb;
  v_business_id uuid;
  v_created integer := 0;
  v_merged integer := 0;
  v_source text := 'csv:' || coalesce(p_import->>'file_name', 'import.csv');
begin
  if v_uid is null then
    raise exception 'Not authenticated' using errcode = '42501';
  end if;
  if jsonb_typeof(p_import->'rows') <> 'array' then
    raise exception 'rows must be an array' using errcode = '22023';
  end if;
  if jsonb_array_length(p_import->'rows') > 2000 then
    raise exception 'Too many rows (max 2000)' using errcode = '22023';
  end if;

  insert into public.imports (user_id, file_name, row_count, skipped_count, ungeocoded_count, errors)
  values (v_uid, coalesce(p_import->>'file_name', 'import.csv'),
          coalesce((p_import->>'row_count')::integer, 0),
          coalesce((p_import->>'skipped_count')::integer, 0),
          coalesce((p_import->>'ungeocoded_count')::integer, 0),
          coalesce(p_import->'errors', '[]'::jsonb))
  returning id into v_import_id;

  for v_row in select * from jsonb_array_elements(p_import->'rows')
  loop
    v_b := v_row->'business';
    v_c := v_row->'contact';

    if v_row->>'action' = 'create' then
      insert into public.businesses (
        user_id, name, industry, phone, website, address, city, state, postal_code,
        latitude, longitude, google_place_id, geocoded_at, source, import_id, website_assessment_status)
      values (
        v_uid, v_b->>'name', nullif(v_b->>'industry', ''), nullif(v_b->>'phone', ''), nullif(v_b->>'website', ''),
        nullif(v_b->>'address', ''), nullif(v_b->>'city', ''), nullif(v_b->>'state', ''),
        nullif(v_b->>'postal_code', ''), (v_b->>'latitude')::double precision,
        (v_b->>'longitude')::double precision, nullif(v_b->>'google_place_id', ''),
        case when v_b->>'latitude' is not null then now() end, v_source, v_import_id,
        -- A missing URL is unverified, never "no website".
        case when nullif(v_b->>'website', '') is null then 'unverified' else 'not_audited' end)
      returning id into v_business_id;
      v_created := v_created + 1;
    elsif v_row->>'action' = 'update' then
      v_business_id := (v_row->>'existing_id')::uuid;
      update public.businesses b set
        industry = coalesce(b.industry, nullif(v_b->>'industry', '')),
        phone = coalesce(b.phone, nullif(v_b->>'phone', '')),
        website = case when b.website is null and b.website_assessment_status <> 'no_website'
                       then nullif(v_b->>'website', '') else b.website end,
        website_assessment_status = case
          when b.website is null and b.website_assessment_status = 'unverified' and nullif(v_b->>'website', '') is not null
          then 'not_audited' else b.website_assessment_status end,
        address = coalesce(b.address, nullif(v_b->>'address', '')),
        city = coalesce(b.city, nullif(v_b->>'city', '')),
        state = coalesce(b.state, nullif(v_b->>'state', '')),
        postal_code = coalesce(b.postal_code, nullif(v_b->>'postal_code', '')),
        google_place_id = coalesce(b.google_place_id, nullif(v_b->>'google_place_id', '')),
        latitude = coalesce(b.latitude, (v_b->>'latitude')::double precision),
        longitude = case when b.latitude is null then (v_b->>'longitude')::double precision else b.longitude end,
        geocoded_at = case when b.latitude is null and v_b->>'latitude' is not null then now() else b.geocoded_at end
      where b.id = v_business_id;
      if not found then
        raise exception 'Existing business % not found', v_business_id using errcode = 'P0002';
      end if;
      v_merged := v_merged + 1;
    else
      raise exception 'Unknown row action: %', v_row->>'action' using errcode = '22023';
    end if;

    if v_c is not null and jsonb_typeof(v_c) = 'object' and nullif(btrim(v_c->>'name'), '') is not null then
      if not exists (
        select 1 from public.contacts c
        where c.business_id = v_business_id
          and (lower(c.name) = lower(btrim(v_c->>'name'))
               or (c.email is not null and lower(c.email) = lower(nullif(v_c->>'email', ''))))
      ) then
        insert into public.contacts (user_id, business_id, name, role, email, is_primary)
        values (v_uid, v_business_id, btrim(v_c->>'name'), nullif(v_c->>'role', ''), nullif(lower(v_c->>'email'), ''),
                not exists (select 1 from public.contacts c where c.business_id = v_business_id and c.is_primary));
      end if;
    end if;
  end loop;

  update public.imports i set created_count = v_created, merged_count = v_merged where i.id = v_import_id;

  return jsonb_build_object('import_id', v_import_id, 'created', v_created, 'merged', v_merged,
                            'skipped', coalesce((p_import->>'skipped_count')::integer, 0));
end;
$$;

-- Grants: only signed-in users can call RPCs; helpers are internal.
revoke all on function public.log_interaction(uuid, text, text, text, uuid, uuid, timestamptz, text, timestamptz, text, uuid) from public, anon;
revoke all on function public.undo_interaction(uuid) from public, anon;
revoke all on function public.set_deal_stage(uuid, text, text) from public, anon;
revoke all on function public.set_business_stage(uuid, text, text) from public, anon;
revoke all on function public.send_proposal(uuid) from public, anon;
revoke all on function public.complete_task(uuid) from public, anon;
revoke all on function public.reopen_task(uuid) from public, anon;
revoke all on function public.add_route_stop(uuid, date) from public, anon;
revoke all on function public.reorder_route_stops(uuid, uuid[]) from public, anon;
revoke all on function public.remove_route_stop(uuid) from public, anon;
revoke all on function public.import_businesses(jsonb) from public, anon;
grant execute on function public.log_interaction(uuid, text, text, text, uuid, uuid, timestamptz, text, timestamptz, text, uuid) to authenticated;
grant execute on function public.undo_interaction(uuid) to authenticated;
grant execute on function public.set_deal_stage(uuid, text, text) to authenticated;
grant execute on function public.set_business_stage(uuid, text, text) to authenticated;
grant execute on function public.send_proposal(uuid) to authenticated;
grant execute on function public.complete_task(uuid) to authenticated;
grant execute on function public.reopen_task(uuid) to authenticated;
grant execute on function public.add_route_stop(uuid, date) to authenticated;
grant execute on function public.reorder_route_stops(uuid, uuid[]) to authenticated;
grant execute on function public.remove_route_stop(uuid) to authenticated;
grant execute on function public.import_businesses(jsonb) to authenticated;

revoke all on function private.ensure_proposal_followup(uuid, uuid, uuid, uuid, timestamptz) from public, anon;
revoke all on function private.convert_deal_to_client(public.deals) from public, anon;
revoke all on function private.user_tz() from public, anon;
grant execute on function private.ensure_proposal_followup(uuid, uuid, uuid, uuid, timestamptz) to authenticated;
grant execute on function private.convert_deal_to_client(public.deals) to authenticated;
grant execute on function private.user_tz() to authenticated;

revoke all on public.business_pipeline, public.business_list, public.business_activity from anon;
-- History is written by triggers; users may read it but not rewrite it.
revoke update on public.deal_stage_history from authenticated;
