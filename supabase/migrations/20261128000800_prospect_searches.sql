-- Fieldwork 0008: search history for Find, so you can see which towns you've covered for
-- each product. Stores only counts and the town you typed; no Places content.

create table public.prospect_searches (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  town text not null check (length(btrim(town)) between 1 and 200),
  product_id uuid,
  found integer not null default 0 check (found >= 0),
  added integer not null default 0 check (added >= 0),
  requests integer not null default 0 check (requests >= 0),
  searched_at timestamptz not null default now(),
  foreign key (product_id, user_id) references public.products (id, user_id) on delete set null (product_id)
);
create index prospect_searches_user on public.prospect_searches (user_id, searched_at desc);
create index prospect_searches_product on public.prospect_searches (product_id, user_id) where product_id is not null;
select private.enable_owner_rls('prospect_searches');
