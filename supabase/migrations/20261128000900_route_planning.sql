-- Fieldwork 0009: evening route planning.
--
-- Where the day starts (home, office, first parking spot) and how many hours you have in
-- the field, used to pick and order tomorrow's stops; and create_route() to set a day's
-- stops in one transaction.

alter table public.user_settings
  add column start_address text check (start_address is null or length(start_address) <= 300),
  add column start_latitude double precision check (start_latitude between -90 and 90),
  add column start_longitude double precision check (start_longitude between -180 and 180),
  add column field_hours numeric(3, 1) not null default 4 check (field_hours between 0.5 and 12),
  add constraint user_settings_start_point check ((start_latitude is null) = (start_longitude is null));

-- Set the stops for a day, in order. Uses that day's open route when there is one: stops
-- already visited stay first, everything not yet visited is replaced by p_business_ids.
-- Otherwise a new route is created. Returns the route id.
create or replace function public.create_route(p_route_date date, p_business_ids uuid[], p_name text default null)
returns uuid
language plpgsql
set search_path = ''
as $$
declare
  v_uid uuid := (select auth.uid());
  v_route_id uuid;
  v_kept integer;
begin
  if v_uid is null then
    raise exception 'Not authenticated' using errcode = '42501';
  end if;
  if p_route_date is null then
    raise exception 'A route needs a date' using errcode = '22023';
  end if;
  if coalesce(cardinality(p_business_ids), 0) = 0 or cardinality(p_business_ids) > 60 then
    raise exception 'A route needs 1 to 60 stops' using errcode = '22023';
  end if;
  if cardinality(p_business_ids) <> (select count(distinct x) from unnest(p_business_ids) x) then
    raise exception 'A business can only be on a route once' using errcode = '22023';
  end if;

  select r.id into v_route_id from public.routes r
  where r.route_date = p_route_date and r.status <> 'completed'
  order by r.created_at desc
  limit 1;

  if v_route_id is null then
    insert into public.routes (user_id, route_date, name)
    values (v_uid, p_route_date, nullif(btrim(p_name), ''))
    returning id into v_route_id;
  else
    update public.routes r set name = coalesce(nullif(btrim(p_name), ''), r.name) where r.id = v_route_id;
    delete from public.route_stops s where s.route_id = v_route_id and s.status <> 'visited';
  end if;

  -- Visited stops keep their relative order at the top.
  with kept as (
    select s.id, row_number() over (order by s.stop_order) as n
    from public.route_stops s where s.route_id = v_route_id
  )
  update public.route_stops s set stop_order = kept.n from kept where s.id = kept.id;
  select count(*) into v_kept from public.route_stops s where s.route_id = v_route_id;

  insert into public.route_stops (user_id, route_id, business_id, stop_order)
  select v_uid, v_route_id, b.id, v_kept + o.ord
  from unnest(p_business_ids) with ordinality as o(business_id, ord)
  join public.businesses b on b.id = o.business_id
  where not exists (select 1 from public.route_stops s where s.route_id = v_route_id and s.business_id = b.id);

  if (select count(*) from public.route_stops s where s.route_id = v_route_id) = v_kept then
    raise exception 'None of those businesses were found' using errcode = 'P0002';
  end if;
  return v_route_id;
end;
$$;
revoke all on function public.create_route(date, uuid[], text) from public, anon;
grant execute on function public.create_route(date, uuid[], text) to authenticated;
