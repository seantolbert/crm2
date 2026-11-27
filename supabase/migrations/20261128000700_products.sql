-- Fieldwork 0007: products (what you sell, and to whom).
--
-- A product is something you pitch: "Auto repair website", "Barber website", an HVAC
-- ordering app. Each carries the Google Places types and search words that find its
-- buyers, and its default prices. A business can be tagged with the product to pitch it;
-- deals created for that business (visit logger, stage pill) take the product's name and
-- prices instead of the generic "Website project" defaults.

create table public.products (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  name text not null check (length(btrim(name)) between 1 and 120),
  short_name text check (short_name is null or length(short_name) <= 40),
  kind text not null default 'website' check (kind in ('website', 'app', 'service')),
  place_types text[] not null default '{}' check (cardinality(place_types) <= 10),
  search_terms text[] not null default '{}' check (cardinality(search_terms) <= 20),
  one_time_value numeric(12, 2) not null default 0 check (one_time_value >= 0),
  monthly_value numeric(12, 2) not null default 0 check (monthly_value >= 0),
  pitch text check (pitch is null or length(pitch) <= 5000),
  color text check (color is null or color ~ '^#[0-9a-fA-F]{6}$'),
  active boolean not null default true,
  sort_order integer not null default 0,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (id, user_id),
  unique (user_id, name)
);
create index products_user on public.products (user_id, sort_order);
create trigger products_updated_at before update on public.products
  for each row execute function private.set_updated_at();
select private.enable_owner_rls('products');

alter table public.businesses add column target_product_id uuid,
  add constraint businesses_target_product_fk foreign key (target_product_id, user_id)
    references public.products (id, user_id) on delete set null (target_product_id);
create index businesses_target_product on public.businesses (target_product_id, user_id) where target_product_id is not null;

alter table public.deals add column product_id uuid,
  add constraint deals_product_fk foreign key (product_id, user_id)
    references public.products (id, user_id) on delete set null (product_id);
create index deals_product on public.deals (product_id, user_id) where product_id is not null;

-- Title, prices and product for a deal created automatically for a business: its target
-- product when it has one, else the user's defaults (the previous behaviour).
create or replace function private.new_deal_values(p_uid uuid, p_business_id uuid)
returns table (title text, one_time_value numeric, monthly_value numeric, product_id uuid, service_type text)
language sql
stable
set search_path = ''
as $$
  select coalesce(p.name, 'Website project'),
         coalesce(p.one_time_value, s.default_deal_value, 1000),
         coalesce(p.monthly_value, s.default_monthly_value, 75),
         p.id,
         left(p.name, 100)
  from (select 1) as one
  left join public.businesses b on b.id = p_business_id
  left join public.products p on p.id = b.target_product_id
  left join public.user_settings s on s.user_id = p_uid;
$$;
revoke all on function private.new_deal_values(uuid, uuid) from public, anon;
grant execute on function private.new_deal_values(uuid, uuid) to authenticated;

-- Directory / map rows gain the product to pitch (appended, so existing columns keep their order).
create or replace view public.business_list with (security_invoker = true) as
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
  next_t.due_at as next_task_due_at,
  b.target_product_id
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

-- Unchanged from 0004 except where noted: deals take the business's product.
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
  v_new record;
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
        select * into v_new from private.new_deal_values(v_uid, p_business_id);
        insert into public.deals (user_id, business_id, title, stage, one_time_value, monthly_recurring_value,
                                  product_id, service_type, created_by_interaction_id)
        values (v_uid, p_business_id, v_new.title, p_stage, v_new.one_time_value, v_new.monthly_value,
                v_new.product_id, v_new.service_type, v_interaction_id)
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

create or replace function public.set_business_stage(p_business_id uuid, p_stage text, p_lost_reason text default null)
returns uuid
language plpgsql
set search_path = ''
as $$
declare
  v_uid uuid := (select auth.uid());
  v_deal_id uuid;
  v_new record;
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
    select * into v_new from private.new_deal_values(v_uid, p_business_id);
    insert into public.deals (user_id, business_id, title, stage, one_time_value, monthly_recurring_value,
                              product_id, service_type, lost_reason)
    values (v_uid, p_business_id, v_new.title, p_stage, v_new.one_time_value, v_new.monthly_value,
            v_new.product_id, v_new.service_type,
            case when p_stage = 'lost' then nullif(btrim(p_lost_reason), '') end)
    returning id into v_deal_id;
  else
    perform public.set_deal_stage(v_deal_id, p_stage, p_lost_reason);
  end if;
  return v_deal_id;
end;
$$;

-- Unchanged from 0004 except: rows may carry business.target_product_id, and
-- p_import.source overrides the default "csv:<file>" source (e.g. "places:<product>").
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
  v_source text := coalesce(nullif(p_import->>'source', ''), 'csv:' || coalesce(p_import->>'file_name', 'import.csv'));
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
        latitude, longitude, google_place_id, geocoded_at, source, import_id, website_assessment_status,
        target_product_id)
      values (
        v_uid, v_b->>'name', nullif(v_b->>'industry', ''), nullif(v_b->>'phone', ''), nullif(v_b->>'website', ''),
        nullif(v_b->>'address', ''), nullif(v_b->>'city', ''), nullif(v_b->>'state', ''),
        nullif(v_b->>'postal_code', ''), (v_b->>'latitude')::double precision,
        (v_b->>'longitude')::double precision, nullif(v_b->>'google_place_id', ''),
        case when v_b->>'latitude' is not null then now() end, v_source, v_import_id,
        -- A missing URL is unverified, never "no website".
        case when nullif(v_b->>'website', '') is null then 'unverified' else 'not_audited' end,
        nullif(v_b->>'target_product_id', '')::uuid)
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
        geocoded_at = case when b.latitude is null and v_b->>'latitude' is not null then now() else b.geocoded_at end,
        target_product_id = coalesce(b.target_product_id, nullif(v_b->>'target_product_id', '')::uuid)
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
