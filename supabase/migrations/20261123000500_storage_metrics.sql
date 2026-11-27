-- Fieldwork 0005: attachment storage and revenue/analytics metrics.

-- Storage ---------------------------------------------------------------------------
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('attachments', 'attachments', false, 10485760,
        array['image/jpeg', 'image/png', 'image/webp', 'image/heic', 'image/heif', 'application/pdf'])
on conflict (id) do update
  set public = excluded.public,
      file_size_limit = excluded.file_size_limit,
      allowed_mime_types = excluded.allowed_mime_types;

-- Objects are stored at {user_id}/{business_id}/{uuid}-{file}; the first folder must be the caller.
create policy "attachments_select_own" on storage.objects for select to authenticated
  using (bucket_id = 'attachments' and (storage.foldername(name))[1] = (select auth.uid())::text);
create policy "attachments_insert_own" on storage.objects for insert to authenticated
  with check (bucket_id = 'attachments' and (storage.foldername(name))[1] = (select auth.uid())::text);
create policy "attachments_update_own" on storage.objects for update to authenticated
  using (bucket_id = 'attachments' and (storage.foldername(name))[1] = (select auth.uid())::text)
  with check (bucket_id = 'attachments' and (storage.foldername(name))[1] = (select auth.uid())::text);
create policy "attachments_delete_own" on storage.objects for delete to authenticated
  using (bucket_id = 'attachments' and (storage.foldername(name))[1] = (select auth.uid())::text);

-- Revenue definitions -------------------------------------------------------------
--
--   estimated pipeline  Σ one_time_value of open deals (weighted variant × probability)
--   won value           Σ one_time_value of won deals, by closed_at
--   collected (net)     Σ amount of succeeded/refunded payments by paid_at
--                       − Σ refunded_amount by refunded_at. Pending and failed never count.
--   outstanding         per won deal: max(0, one_time_value − net non-subscription payments)
--   MRR at t            Σ monthly_recurring_value of won deals closed ≤ t whose contract
--                       hasn't ended (recurring_ends_at null or > t) and whose client is active.

create or replace function private.mrr_at(p_at timestamptz)
returns numeric
language sql
stable
set search_path = ''
as $$
  select coalesce(sum(d.monthly_recurring_value), 0)
  from public.deals d
  join public.clients c on c.business_id = d.business_id and c.user_id = d.user_id
  where d.stage = 'won'
    and d.closed_at <= p_at
    and (d.recurring_ends_at is null or d.recurring_ends_at > p_at)
    and c.status = 'active';
$$;

create or replace function private.collected_between(p_from timestamptz, p_to timestamptz)
returns numeric
language sql
stable
set search_path = ''
as $$
  select
    coalesce((select sum(p.amount) from public.payments p
              where p.status in ('succeeded', 'refunded') and p.paid_at >= p_from and p.paid_at < p_to), 0)
    - coalesce((select sum(p.refunded_amount) from public.payments p
                where p.refunded_amount > 0 and p.refunded_at >= p_from and p.refunded_at < p_to), 0);
$$;

create or replace function private.outstanding_total()
returns numeric
language sql
stable
set search_path = ''
as $$
  select coalesce(sum(greatest(0, d.one_time_value - coalesce(paid.net, 0))), 0)
  from public.deals d
  left join lateral (
    select sum(p.amount - p.refunded_amount) as net
    from public.payments p
    where p.deal_id = d.id and p.status in ('succeeded', 'refunded') and p.payment_type <> 'subscription'
  ) paid on true
  where d.stage = 'won';
$$;

-- Dashboard (1b) ---------------------------------------------------------------------
create or replace function public.dashboard_metrics()
returns jsonb
language plpgsql
stable
set search_path = ''
as $$
declare
  v_uid uuid := (select auth.uid());
  v_tz text := private.user_tz();
  v_today date := (now() at time zone v_tz)::date;
  v_day_start timestamptz := (v_today::timestamp at time zone v_tz);
  v_day_end timestamptz := ((v_today + 1)::timestamp at time zone v_tz);
  v_month_start timestamptz := (date_trunc('month', v_today)::timestamp at time zone v_tz);
  v_city text;
  v_route record;
  v_result jsonb;
begin
  if v_uid is null then
    raise exception 'Not authenticated' using errcode = '42501';
  end if;
  select s.default_city into v_city from public.user_settings s where s.user_id = v_uid;

  select r.id, r.name, r.status,
         (select count(*) from public.route_stops s where s.route_id = r.id) as total,
         (select count(*) from public.route_stops s where s.route_id = r.id and s.status = 'visited') as visited
  into v_route
  from public.routes r
  where r.route_date = v_today
  order by (r.status = 'completed'), r.created_at desc
  limit 1;

  select jsonb_build_object(
    'today', v_today,
    'timezone', v_tz,
    'total_prospects', (select count(*) from public.businesses b where b.status = 'prospect'),
    'visited_prospects', (select count(*) from public.businesses b where b.status = 'prospect' and b.visited_at is not null),
    'remaining_in_territory', (select count(*) from public.businesses b
                               where b.status = 'prospect' and b.visited_at is null
                                 and (v_city is null or lower(b.city) = lower(v_city))),
    'territory_city', v_city,
    'followups_due', (select count(*) from public.tasks t
                      where t.status in ('pending', 'in_progress') and t.due_at < v_day_end),
    'followups_overdue', (select count(*) from public.tasks t
                          where t.status in ('pending', 'in_progress') and t.due_at < v_day_start),
    'open_pipeline_value', (select coalesce(sum(d.one_time_value), 0) from public.deals d where d.stage not in ('won', 'lost')),
    'open_pipeline_monthly', (select coalesce(sum(d.monthly_recurring_value), 0) from public.deals d where d.stage not in ('won', 'lost')),
    'open_deal_count', (select count(*) from public.deals d where d.stage not in ('won', 'lost')),
    'won_deal_count', (select count(*) from public.deals d where d.stage = 'won'),
    'won_deal_value', (select coalesce(sum(d.one_time_value), 0) from public.deals d where d.stage = 'won'),
    'collected_revenue', private.collected_between('-infinity'::timestamptz, 'infinity'::timestamptz),
    'outstanding', private.outstanding_total(),
    'mrr', private.mrr_at(now()),
    'mrr_month_start', private.mrr_at(v_month_start),
    'route', case when v_route.id is null then null else jsonb_build_object(
      'id', v_route.id, 'name', v_route.name, 'status', v_route.status,
      'total_stops', v_route.total, 'visited_stops', v_route.visited) end
  ) into v_result;

  return v_result;
end;
$$;

-- Analytics -------------------------------------------------------------------------
-- Period summary; p_from/p_to are dates in the user's zone, p_to exclusive.
create or replace function public.analytics_summary(p_from date, p_to date)
returns jsonb
language plpgsql
stable
set search_path = ''
as $$
declare
  v_tz text := private.user_tz();
  v_from timestamptz := (p_from::timestamp at time zone v_tz);
  v_to timestamptz := (p_to::timestamp at time zone v_tz);
  v_result jsonb;
begin
  if (select auth.uid()) is null then
    raise exception 'Not authenticated' using errcode = '42501';
  end if;
  if p_to <= p_from then
    raise exception 'p_to must be after p_from' using errcode = '22023';
  end if;

  with reached as (
    -- Furthest stage each deal reached (lost excluded), across its whole history.
    select h.deal_id, max(public.stage_rank(h.to_stage)) filter (where h.to_stage <> 'lost') as max_rank
    from public.deal_stage_history h
    join public.deals d on d.id = h.deal_id
    where d.created_at < v_to
    group by h.deal_id
  ),
  stages(stage, rank) as (
    values ('prospect', 1), ('contacted', 2), ('qualified', 3), ('demo_scheduled', 4), ('proposal_sent', 5), ('won', 6)
  ),
  funnel as (
    select s.stage, s.rank, (select count(*) from reached r where r.max_rank >= s.rank) as reached
    from stages s
  )
  select jsonb_build_object(
    'pipeline_value', (select coalesce(sum(d.one_time_value), 0) from public.deals d where d.stage not in ('won', 'lost')),
    'weighted_pipeline_value', (select coalesce(sum(d.one_time_value * coalesce(d.probability, 0) / 100.0), 0)
                                from public.deals d where d.stage not in ('won', 'lost')),
    'won_value', (select coalesce(sum(d.one_time_value), 0) from public.deals d
                  where d.stage = 'won' and d.closed_at >= v_from and d.closed_at < v_to),
    'won_count', (select count(*) from public.deals d where d.stage = 'won' and d.closed_at >= v_from and d.closed_at < v_to),
    'lost_count', (select count(*) from public.deals d where d.stage = 'lost' and d.closed_at >= v_from and d.closed_at < v_to),
    'collected', private.collected_between(v_from, v_to),
    'outstanding', private.outstanding_total(),
    'mrr', private.mrr_at(least(now(), v_to)),
    'visits', (select count(*) from public.interactions i
               where i.interaction_type = 'walk_in' and i.occurred_at >= v_from and i.occurred_at < v_to),
    'funnel', (select jsonb_agg(jsonb_build_object('stage', f.stage, 'reached', f.reached) order by f.rank) from funnel f)
  ) into v_result;

  return v_result;
end;
$$;

-- Series for charts. p_kind: visits_by_week | deals_by_industry | revenue_by_service | mrr_by_month
create or replace function public.analytics_series(p_kind text, p_from date, p_to date)
returns table (label text, value numeric, secondary numeric)
language plpgsql
stable
set search_path = ''
as $$
declare
  v_tz text := private.user_tz();
  v_from timestamptz := (p_from::timestamp at time zone v_tz);
  v_to timestamptz := (p_to::timestamp at time zone v_tz);
begin
  if (select auth.uid()) is null then
    raise exception 'Not authenticated' using errcode = '42501';
  end if;

  if p_kind = 'visits_by_week' then
    return query
      select to_char(w.week, 'YYYY-MM-DD'), count(i.id)::numeric, null::numeric
      from generate_series(date_trunc('week', p_from::timestamp), (p_to - 1)::timestamp, interval '1 week') as w(week)
      left join public.interactions i
        on i.interaction_type = 'walk_in'
       and date_trunc('week', i.occurred_at at time zone v_tz) = w.week
       and i.occurred_at >= v_from and i.occurred_at < v_to
      group by w.week
      order by w.week;
  elsif p_kind = 'deals_by_industry' then
    -- value = deal count, secondary = one-time value; deals created in the period.
    return query
      select coalesce(nullif(b.industry, ''), 'Unknown'), count(d.id)::numeric, coalesce(sum(d.one_time_value), 0)
      from public.deals d
      join public.businesses b on b.id = d.business_id
      where d.created_at >= v_from and d.created_at < v_to
      group by 1
      order by 2 desc, 1;
  elsif p_kind = 'revenue_by_service' then
    -- value = net collected in the period, secondary = won one-time value in the period.
    return query
      with svc as (
        select coalesce(nullif(d.service_type, ''), 'Unassigned') as service, d.id as deal_id from public.deals d
      ),
      collected as (
        select coalesce(s.service, 'Unassigned') as service,
               sum(case when p.paid_at >= v_from and p.paid_at < v_to then p.amount else 0 end)
             - sum(case when p.refunded_at >= v_from and p.refunded_at < v_to then p.refunded_amount else 0 end) as net
        from public.payments p
        left join svc s on s.deal_id = p.deal_id
        where p.status in ('succeeded', 'refunded')
        group by 1
      ),
      won as (
        select coalesce(nullif(d.service_type, ''), 'Unassigned') as service, sum(d.one_time_value) as value
        from public.deals d
        where d.stage = 'won' and d.closed_at >= v_from and d.closed_at < v_to
        group by 1
      )
      select coalesce(c.service, w.service), coalesce(c.net, 0), coalesce(w.value, 0)
      from collected c
      full join won w on w.service = c.service
      where coalesce(c.net, 0) <> 0 or coalesce(w.value, 0) <> 0
      order by 2 desc, 1;
  elsif p_kind = 'mrr_by_month' then
    return query
      select to_char(m.month, 'YYYY-MM'),
             private.mrr_at(least(now(), ((m.month + interval '1 month')::timestamp at time zone v_tz))),
             null::numeric
      from generate_series(date_trunc('month', p_from::timestamp), (p_to - 1)::timestamp, interval '1 month') as m(month)
      order by m.month;
  else
    raise exception 'Unknown series: %', p_kind using errcode = '22023';
  end if;
end;
$$;

revoke all on function private.mrr_at(timestamptz) from public, anon;
revoke all on function private.collected_between(timestamptz, timestamptz) from public, anon;
revoke all on function private.outstanding_total() from public, anon;
grant execute on function private.mrr_at(timestamptz) to authenticated;
grant execute on function private.collected_between(timestamptz, timestamptz) to authenticated;
grant execute on function private.outstanding_total() to authenticated;

revoke all on function public.dashboard_metrics() from public, anon;
revoke all on function public.analytics_summary(date, date) from public, anon;
revoke all on function public.analytics_series(text, date, date) from public, anon;
grant execute on function public.dashboard_metrics() to authenticated;
grant execute on function public.analytics_summary(date, date) to authenticated;
grant execute on function public.analytics_series(text, date, date) to authenticated;
revoke all on function public.stage_rank(text) from anon;
