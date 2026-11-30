-- ============================================================================
-- Food Rescue — Baseline Schema, RLS & Core Atomic RPCs (Idempotent)
-- ============================================================================
-- Establishes the core `listings` and `listing_pickup_details` tables, RLS
-- policies, and initial SECURITY DEFINER RPCs so a fresh Supabase project can
-- apply all migrations in order cleanly.
-- ============================================================================

create table if not exists public.listings (
  id uuid primary key default gen_random_uuid(),
  title text not null check (char_length(btrim(title)) between 2 and 100),
  description text check (description is null or char_length(description) <= 1000),
  quantity text check (quantity is null or char_length(quantity) <= 100),
  category text not null check (
    category in (
      'cooked_meals',
      'bakery',
      'groceries',
      'fruits_vegetables',
      'beverages',
      'other'
    )
  ),
  photo_url text,
  location_text text not null check (char_length(btrim(location_text)) between 2 and 200),
  approx_latitude double precision check (
    approx_latitude is null or approx_latitude between -90 and 90
  ),
  approx_longitude double precision check (
    approx_longitude is null or approx_longitude between -180 and 180
  ),
  pickup_window_start timestamptz not null,
  pickup_window_end timestamptz not null,
  status text not null default 'available' check (
    status in ('available', 'claimed', 'picked_up')
  ),
  posted_by uuid not null references auth.users(id) on delete cascade,
  claimed_by uuid references auth.users(id) on delete set null,
  created_at timestamptz not null default now(),
  constraint listings_pickup_window_valid check (
    pickup_window_end > pickup_window_start
  )
);

create index if not exists listings_created_at_idx
  on public.listings (created_at desc);

create index if not exists listings_status_window_idx
  on public.listings (status, pickup_window_end);

create index if not exists listings_posted_by_idx
  on public.listings (posted_by);

create index if not exists listings_claimed_by_idx
  on public.listings (claimed_by);

alter table public.listings enable row level security;
revoke all on public.listings from anon, authenticated;
grant select on public.listings to authenticated;

drop policy if exists "listings_select_authenticated" on public.listings;
create policy "listings_select_authenticated"
on public.listings
for select
to authenticated
using (true);

create table if not exists public.listing_pickup_details (
  listing_id uuid primary key references public.listings(id) on delete cascade,
  pickup_address text not null check (char_length(btrim(pickup_address)) between 5 and 300),
  pickup_instructions text check (
    pickup_instructions is null or char_length(pickup_instructions) <= 500
  ),
  contact_phone text check (
    contact_phone is null or contact_phone ~ '^\+[1-9][0-9]{7,14}$'
  ),
  pickup_latitude double precision,
  pickup_longitude double precision
);

alter table public.listing_pickup_details enable row level security;
revoke all on public.listing_pickup_details from anon, authenticated;
grant select on public.listing_pickup_details to authenticated;

drop policy if exists "pickup_details_select_authorized" on public.listing_pickup_details;
create policy "pickup_details_select_authorized"
on public.listing_pickup_details
for select
to authenticated
using (
  exists (
    select 1
    from public.listings l
    where l.id = listing_pickup_details.listing_id
      and (
        l.posted_by = (select auth.uid())
        or (
          l.claimed_by = (select auth.uid())
          and l.status in ('claimed', 'picked_up')
        )
      )
  )
);

create or replace function public.create_listing_with_pickup_details(
  p_title text,
  p_description text,
  p_category text,
  p_quantity text,
  p_photo_url text,
  p_location_text text,
  p_approx_latitude double precision,
  p_approx_longitude double precision,
  p_pickup_window_start timestamptz,
  p_pickup_window_end timestamptz,
  p_pickup_address text,
  p_pickup_latitude double precision,
  p_pickup_longitude double precision,
  p_contact_phone text,
  p_pickup_instructions text
)
returns public.listings
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_user_id uuid := auth.uid();
  v_created public.listings;
begin
  if v_user_id is null then
    raise exception 'Authentication required';
  end if;

  if p_pickup_window_end <= p_pickup_window_start or p_pickup_window_end <= now() then
    raise exception 'Invalid pickup window';
  end if;

  insert into public.listings (
    title,
    description,
    category,
    quantity,
    photo_url,
    location_text,
    approx_latitude,
    approx_longitude,
    pickup_window_start,
    pickup_window_end,
    status,
    posted_by
  )
  values (
    btrim(p_title),
    nullif(btrim(coalesce(p_description, '')), ''),
    p_category,
    nullif(btrim(coalesce(p_quantity, '')), ''),
    nullif(btrim(coalesce(p_photo_url, '')), ''),
    btrim(p_location_text),
    p_approx_latitude,
    p_approx_longitude,
    p_pickup_window_start,
    p_pickup_window_end,
    'available',
    v_user_id
  )
  returning * into v_created;

  insert into public.listing_pickup_details (
    listing_id,
    pickup_address,
    pickup_latitude,
    pickup_longitude,
    contact_phone,
    pickup_instructions
  )
  values (
    v_created.id,
    btrim(p_pickup_address),
    p_pickup_latitude,
    p_pickup_longitude,
    nullif(btrim(coalesce(p_contact_phone, '')), ''),
    nullif(btrim(coalesce(p_pickup_instructions, '')), '')
  );

  return v_created;
end;
$$;

revoke all on function public.create_listing_with_pickup_details(
  text,
  text,
  text,
  text,
  text,
  text,
  double precision,
  double precision,
  timestamptz,
  timestamptz,
  text,
  double precision,
  double precision,
  text,
  text
) from public;
grant execute on function public.create_listing_with_pickup_details(
  text,
  text,
  text,
  text,
  text,
  text,
  double precision,
  double precision,
  timestamptz,
  timestamptz,
  text,
  double precision,
  double precision,
  text,
  text
) to authenticated;

create or replace function public.claim_listing(p_listing_id uuid)
returns public.listings
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_user_id uuid := auth.uid();
  v_updated public.listings;
begin
  if v_user_id is null then
    raise exception 'Authentication required';
  end if;

  update public.listings
  set status = 'claimed',
      claimed_by = v_user_id
  where id = p_listing_id
    and status = 'available'
    and posted_by <> v_user_id
    and pickup_window_end > now()
  returning * into v_updated;

  if not found then
    return null;
  end if;

  return v_updated;
end;
$$;

revoke all on function public.claim_listing(uuid) from public;
grant execute on function public.claim_listing(uuid) to authenticated;

create or replace function public.mark_listing_picked_up(p_listing_id uuid)
returns public.listings
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_user_id uuid := auth.uid();
  v_updated public.listings;
begin
  if v_user_id is null then
    raise exception 'Authentication required';
  end if;

  update public.listings
  set status = 'picked_up'
  where id = p_listing_id
    and status = 'claimed'
    and claimed_by = v_user_id
  returning * into v_updated;

  if not found then
    return null;
  end if;

  return v_updated;
end;
$$;

revoke all on function public.mark_listing_picked_up(uuid) from public;
grant execute on function public.mark_listing_picked_up(uuid) to authenticated;
