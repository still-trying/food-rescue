-- ============================================================================
-- Food Rescue — Harden Handoff PINs, Claim Limits & Rate Limiting
-- ============================================================================
-- Fixes:
--   1. Moves handoff PIN out of `listing_pickup_details` (which claimants could
--      SELECT directly) into private `listing_handoff_pins` with zero client
--      table privileges.
--   2. Enforces donor-only `generate_pickup_pin`, claimant-only
--      `verify_and_mark_picked_up` (requiring a generated PIN, CSPRNG generation,
--      and 5-attempt / 15-min brute-force lockout), and revokes PIN-less
--      `mark_listing_picked_up` bypass.
--   3. Fixes expired-claim slot deadlock in `enforce_listing_limits`.
--   4. Enforces 10 messages/min rate limit in `send_listing_message`.
--   5. Adds `edge_rate_limits` + `check_edge_rate_limit` for Edge Functions.
-- ============================================================================

-- 1. Private Handoff PIN Storage (never directly readable by clients)
create table if not exists public.listing_handoff_pins (
  listing_id uuid primary key references public.listings(id) on delete cascade,
  pickup_pin text not null check (pickup_pin ~ '^[0-9]{4}$'),
  failed_attempts integer not null default 0 check (failed_attempts >= 0),
  locked_until timestamptz,
  updated_at timestamptz not null default now()
);

alter table public.listing_handoff_pins enable row level security;
revoke all on public.listing_handoff_pins from anon, authenticated;

-- Migrate any legacy PINs from listing_pickup_details and drop exposed column.
do $$
begin
  if exists (
    select 1
    from information_schema.columns
    where table_schema = 'public'
      and table_name = 'listing_pickup_details'
      and column_name = 'pickup_pin'
  ) then
    insert into public.listing_handoff_pins (listing_id, pickup_pin)
    select d.listing_id, d.pickup_pin
    from public.listing_pickup_details d
    where d.pickup_pin is not null
    on conflict (listing_id) do nothing;

    alter table public.listing_pickup_details drop column pickup_pin;
  end if;
end;
$$;

create or replace function public.new_csprng_handoff_pin()
returns text
language sql
volatile
set search_path = public, pg_temp
as $$
  -- Derive 32 bits from gen_random_uuid() (CSPRNG) into 0000..9999.
  select lpad(
    ((('x' || substr(replace(gen_random_uuid()::text, '-', ''), 1, 8))::bit(32)::bigint) % 10000)::text,
    4,
    '0'
  );
$$;

create or replace function public.sync_handoff_pin_on_status_change()
returns trigger
language plpgsql
security definer
set search_path = public, pg_temp
as $$
begin
  if old.status = 'available' and new.status = 'claimed' then
    insert into public.listing_handoff_pins (listing_id, pickup_pin, failed_attempts, locked_until, updated_at)
    values (new.id, public.new_csprng_handoff_pin(), 0, null, now())
    on conflict (listing_id) do update
      set pickup_pin = excluded.pickup_pin,
          failed_attempts = 0,
          locked_until = null,
          updated_at = now();
  elsif old.status = 'claimed' and new.status = 'available' then
    delete from public.listing_handoff_pins
    where listing_id = new.id;
  end if;

  return new;
end;
$$;

drop trigger if exists trg_sync_handoff_pin on public.listings;
create trigger trg_sync_handoff_pin
after update of status on public.listings
for each row
execute function public.sync_handoff_pin_on_status_change();

-- Donor-only: retrieve or lazily generate the 4-digit PIN for a claimed listing.
create or replace function public.generate_pickup_pin(p_listing_id uuid)
returns text
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_user_id uuid := auth.uid();
  v_pin text;
begin
  if v_user_id is null then
    raise exception 'Authentication required';
  end if;

  if not exists (
    select 1
    from public.listings
    where id = p_listing_id
      and posted_by = v_user_id
      and status = 'claimed'
  ) then
    raise exception 'Only the donor of a claimed listing can view the pickup PIN';
  end if;

  select pickup_pin into v_pin
  from public.listing_handoff_pins
  where listing_id = p_listing_id;

  if v_pin is null then
    v_pin := public.new_csprng_handoff_pin();
    insert into public.listing_handoff_pins (listing_id, pickup_pin, failed_attempts, locked_until, updated_at)
    values (p_listing_id, v_pin, 0, null, now())
    on conflict (listing_id) do update
      set pickup_pin = coalesce(public.listing_handoff_pins.pickup_pin, excluded.pickup_pin),
          updated_at = now()
    returning pickup_pin into v_pin;
  end if;

  return v_pin;
end;
$$;

revoke all on function public.generate_pickup_pin(uuid) from public;
grant execute on function public.generate_pickup_pin(uuid) to authenticated;

-- Claimant-only: verify donor's 4-digit PIN and mark picked_up.
-- Returns NULL on incorrect PIN so failed_attempts updates are committed (not rolled back).
create or replace function public.verify_and_mark_picked_up(
  p_listing_id uuid,
  p_pin text
)
returns public.listings
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_user_id uuid := auth.uid();
  v_pin_row public.listing_handoff_pins;
  v_updated public.listings;
  v_next_attempts integer;
begin
  if v_user_id is null then
    raise exception 'Authentication required';
  end if;

  if not exists (
    select 1
    from public.listings
    where id = p_listing_id
      and claimed_by = v_user_id
      and status = 'claimed'
  ) then
    raise exception 'Only the claimant of this listing can confirm pickup';
  end if;

  select * into v_pin_row
  from public.listing_handoff_pins
  where listing_id = p_listing_id
  for update;

  if not found then
    raise exception 'Pickup PIN has not been generated yet';
  end if;

  if v_pin_row.locked_until is not null and v_pin_row.locked_until > now() then
    raise exception 'Too many incorrect PIN attempts. Please wait 15 minutes.';
  end if;

  if v_pin_row.pickup_pin <> coalesce(btrim(p_pin), '') then
    v_next_attempts := case
      when v_pin_row.locked_until is not null and v_pin_row.locked_until <= now() then 1
      else v_pin_row.failed_attempts + 1
    end;

    update public.listing_handoff_pins
    set failed_attempts = v_next_attempts,
        locked_until = case
          when v_next_attempts >= 5 then now() + interval '15 minutes'
          else null
        end,
        updated_at = now()
    where listing_id = p_listing_id;

    return null;
  end if;

  update public.listings
  set status = 'picked_up'
  where id = p_listing_id
    and status = 'claimed'
    and claimed_by = v_user_id
  returning * into v_updated;

  if found then
    delete from public.listing_handoff_pins
    where listing_id = p_listing_id;
  end if;

  return v_updated;
end;
$$;

revoke all on function public.verify_and_mark_picked_up(uuid, text) from public;
grant execute on function public.verify_and_mark_picked_up(uuid, text) to authenticated;

-- Prevent bypassing PIN handoff via legacy 1-step RPC.
revoke all on function public.mark_listing_picked_up(uuid) from public, anon, authenticated;

-- 2. Fix claim-limit deadlock on expired claims
create or replace function public.enforce_listing_limits()
returns trigger
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_active_posts integer;
  v_active_claims integer;
begin
  if tg_op = 'INSERT' then
    select count(*) into v_active_posts
    from public.listings
    where posted_by = new.posted_by
      and status = 'available'
      and pickup_window_end > now();

    if v_active_posts >= 10 then
      raise exception 'Active listing limit reached (max 10 active available listings)';
    end if;
  end if;

  if tg_op = 'UPDATE'
     and old.status = 'available'
     and new.status = 'claimed'
     and new.claimed_by is not null then
    select count(*) into v_active_claims
    from public.listings
    where claimed_by = new.claimed_by
      and status = 'claimed'
      and pickup_window_end > now();

    if v_active_claims >= 3 then
      raise exception 'Active claim limit reached (max 3 simultaneous claims)';
    end if;
  end if;

  return new;
end;
$$;

-- 3. Enforce 10 messages / minute rate limit in send_listing_message
create or replace function public.send_listing_message(
  p_listing_id uuid,
  p_body text
)
returns public.listing_messages
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_user_id uuid := auth.uid();
  v_trimmed text := btrim(coalesce(p_body, ''));
  v_recent_count integer;
  v_msg public.listing_messages;
begin
  if v_user_id is null then
    raise exception 'Authentication required';
  end if;

  if char_length(v_trimmed) < 1 or char_length(v_trimmed) > 500 then
    raise exception 'Message must be between 1 and 500 characters';
  end if;

  if not exists (
    select 1
    from public.listings l
    where l.id = p_listing_id
      and (
        l.posted_by = v_user_id
        or (
          l.claimed_by = v_user_id
          and l.status in ('claimed', 'picked_up')
        )
      )
  ) then
    raise exception 'Not authorized to message on this listing';
  end if;

  select count(*) into v_recent_count
  from public.listing_messages
  where sender_id = v_user_id
    and created_at > now() - interval '1 minute';

  if v_recent_count >= 10 then
    raise exception 'Message rate limit exceeded (max 10 per minute)';
  end if;

  insert into public.listing_messages (listing_id, sender_id, body)
  values (p_listing_id, v_user_id, v_trimmed)
  returning * into v_msg;

  return v_msg;
end;
$$;

revoke all on function public.send_listing_message(uuid, text) from public;
grant execute on function public.send_listing_message(uuid, text) to authenticated;

-- 4. Per-user Edge Function Rate Limiting
create table if not exists public.edge_rate_limits (
  user_id uuid not null references auth.users(id) on delete cascade,
  action text not null,
  window_start timestamptz not null default now(),
  request_count integer not null default 1,
  primary key (user_id, action)
);

alter table public.edge_rate_limits enable row level security;
revoke all on public.edge_rate_limits from anon, authenticated;

create or replace function public.check_edge_rate_limit(
  p_action text,
  p_limit integer,
  p_window_seconds integer
)
returns boolean
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_user_id uuid := auth.uid();
  v_now timestamptz := now();
  v_count integer;
begin
  if v_user_id is null then
    raise exception 'Authentication required';
  end if;

  if p_limit < 1 or p_limit > 1000 or p_window_seconds < 1 or p_window_seconds > 86400 then
    raise exception 'Invalid rate-limit configuration';
  end if;

  insert into public.edge_rate_limits (user_id, action, window_start, request_count)
  values (v_user_id, p_action, v_now, 1)
  on conflict (user_id, action) do update
    set window_start = case
          when public.edge_rate_limits.window_start + make_interval(secs => p_window_seconds) <= v_now
            then v_now
          else public.edge_rate_limits.window_start
        end,
        request_count = case
          when public.edge_rate_limits.window_start + make_interval(secs => p_window_seconds) <= v_now
            then 1
          else public.edge_rate_limits.request_count + 1
        end
  returning request_count into v_count;

  return v_count <= p_limit;
end;
$$;

revoke all on function public.check_edge_rate_limit(text, integer, integer) from public;
grant execute on function public.check_edge_rate_limit(text, integer, integer) to authenticated;
