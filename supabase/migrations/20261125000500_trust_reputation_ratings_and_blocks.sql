-- ============================================================================
-- Food Rescue — Public Profiles, Reliability Score, Ratings & User Blocking
-- ============================================================================

-- 1. Profile bio for public community identity
alter table public.profiles
  add column if not exists bio text
    check (bio is null or char_length(btrim(bio)) <= 240);

-- 2. Post-pickup ratings (1..5 stars between donor and claimant)
create table if not exists public.listing_ratings (
  id uuid primary key default gen_random_uuid(),
  listing_id uuid not null references public.listings(id) on delete cascade,
  rater_id uuid not null references auth.users(id) on delete cascade,
  ratee_id uuid not null references auth.users(id) on delete cascade,
  score integer not null check (score between 1 and 5),
  comment text check (comment is null or char_length(btrim(comment)) <= 240),
  created_at timestamptz not null default now(),
  unique (listing_id, rater_id),
  check (rater_id <> ratee_id)
);

create index if not exists listing_ratings_ratee_idx
  on public.listing_ratings (ratee_id);

alter table public.listing_ratings enable row level security;
revoke all on public.listing_ratings from anon, authenticated;
grant select on public.listing_ratings to authenticated;

drop policy if exists "listing_ratings_select_authenticated" on public.listing_ratings;
create policy "listing_ratings_select_authenticated"
on public.listing_ratings
for select
to authenticated
using (true);

create or replace function public.submit_listing_rating(
  p_listing_id uuid,
  p_score integer,
  p_comment text default null
)
returns public.listing_ratings
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_user_id uuid := auth.uid();
  v_listing public.listings;
  v_ratee_id uuid;
  v_rating public.listing_ratings;
begin
  if v_user_id is null then
    raise exception 'Authentication required';
  end if;

  if p_score < 1 or p_score > 5 then
    raise exception 'Rating score must be between 1 and 5';
  end if;

  select * into v_listing
  from public.listings
  where id = p_listing_id
    and status = 'picked_up';

  if not found then
    raise exception 'Only completed rescues can be rated';
  end if;

  if v_listing.posted_by = v_user_id and v_listing.claimed_by is not null then
    v_ratee_id := v_listing.claimed_by;
  elsif v_listing.claimed_by = v_user_id then
    v_ratee_id := v_listing.posted_by;
  else
    raise exception 'Not authorized to rate this rescue';
  end if;

  if v_ratee_id = v_user_id then
    raise exception 'Cannot rate yourself';
  end if;

  insert into public.listing_ratings (listing_id, rater_id, ratee_id, score, comment)
  values (
    p_listing_id,
    v_user_id,
    v_ratee_id,
    p_score,
    nullif(btrim(coalesce(p_comment, '')), '')
  )
  on conflict (listing_id, rater_id) do update
    set score = excluded.score,
        comment = excluded.comment
  returning * into v_rating;

  return v_rating;
end;
$$;

revoke all on function public.submit_listing_rating(uuid, integer, text) from public;
grant execute on function public.submit_listing_rating(uuid, integer, text) to authenticated;

-- 3. User Blocking (mute/hide listings & prevent claiming/messaging)
create table if not exists public.user_blocks (
  blocker_id uuid not null references auth.users(id) on delete cascade,
  blocked_id uuid not null references auth.users(id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (blocker_id, blocked_id),
  check (blocker_id <> blocked_id)
);

alter table public.user_blocks enable row level security;
revoke all on public.user_blocks from anon, authenticated;
grant select on public.user_blocks to authenticated;

drop policy if exists "user_blocks_select_own" on public.user_blocks;
create policy "user_blocks_select_own"
on public.user_blocks
for select
to authenticated
using (blocker_id = (select auth.uid()));

create or replace function public.block_user(p_target_user_id uuid)
returns boolean
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_user_id uuid := auth.uid();
begin
  if v_user_id is null then
    raise exception 'Authentication required';
  end if;

  if p_target_user_id is null or p_target_user_id = v_user_id then
    raise exception 'Invalid target user';
  end if;

  insert into public.user_blocks (blocker_id, blocked_id)
  values (v_user_id, p_target_user_id)
  on conflict (blocker_id, blocked_id) do nothing;

  return true;
end;
$$;

revoke all on function public.block_user(uuid) from public;
grant execute on function public.block_user(uuid) to authenticated;

create or replace function public.unblock_user(p_target_user_id uuid)
returns boolean
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_user_id uuid := auth.uid();
  v_deleted integer;
begin
  if v_user_id is null then
    raise exception 'Authentication required';
  end if;

  delete from public.user_blocks
  where blocker_id = v_user_id
    and blocked_id = p_target_user_id;

  get diagnostics v_deleted = row_count;
  return v_deleted > 0;
end;
$$;

revoke all on function public.unblock_user(uuid) from public;
grant execute on function public.unblock_user(uuid) to authenticated;

-- 4. Enforce blocks in claim_listing & send_listing_message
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

  update public.listings l
  set status = 'claimed',
      claimed_by = v_user_id
  where l.id = p_listing_id
    and l.status = 'available'
    and l.posted_by <> v_user_id
    and l.pickup_window_end > now()
    and not exists (
      select 1
      from public.user_blocks b
      where (b.blocker_id = l.posted_by and b.blocked_id = v_user_id)
         or (b.blocker_id = v_user_id and b.blocked_id = l.posted_by)
    )
  returning * into v_updated;

  if not found then
    return null;
  end if;

  return v_updated;
end;
$$;

revoke all on function public.claim_listing(uuid) from public;
grant execute on function public.claim_listing(uuid) to authenticated;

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
      and not exists (
        select 1
        from public.user_blocks b
        where (b.blocker_id = l.posted_by and b.blocked_id = coalesce(l.claimed_by, v_user_id))
           or (b.blocker_id = coalesce(l.claimed_by, v_user_id) and b.blocked_id = l.posted_by)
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

-- 5. Higher listing cap (25 vs 10) for verified organizations
create or replace function public.enforce_listing_limits()
returns trigger
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_active_posts integer;
  v_active_claims integer;
  v_is_verified boolean := false;
  v_max_posts integer := 10;
begin
  if tg_op = 'INSERT' then
    select coalesce(p.is_verified, false) into v_is_verified
    from public.profiles p
    where p.id = new.posted_by;

    if v_is_verified then
      v_max_posts := 25;
    end if;

    select count(*) into v_active_posts
    from public.listings
    where posted_by = new.posted_by
      and status = 'available'
      and pickup_window_end > now();

    if v_active_posts >= v_max_posts then
      raise exception 'Active listing limit reached (max % active available listings)', v_max_posts;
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

-- 6. Public Profile & Reliability Summary RPC (batchable, privacy-safe)
create or replace function public.get_user_trust_summaries(p_user_ids uuid[])
returns table (
  user_id uuid,
  display_name text,
  organization_name text,
  organization_type text,
  bio text,
  is_verified boolean,
  member_since timestamptz,
  posted_count integer,
  donated_rescues_count integer,
  claimed_count integer,
  picked_up_claims_count integer,
  avg_rating numeric,
  rating_count integer,
  reliability_pct integer
)
language sql
stable
security definer
set search_path = public, pg_temp
as $$
  with requested as (
    select distinct id
    from unnest(coalesce(p_user_ids, '{}')) as id
    where id is not null
    limit 100
  ),
  listing_stats as (
    select
      r.id as user_id,
      count(*) filter (where l.posted_by = r.id)::int as posted_count,
      count(*) filter (where l.posted_by = r.id and l.status = 'picked_up')::int as donated_rescues_count,
      count(*) filter (where l.claimed_by = r.id)::int as claimed_count,
      count(*) filter (where l.claimed_by = r.id and l.status = 'picked_up')::int as picked_up_claims_count,
      count(*) filter (
        where l.claimed_by = r.id
          and l.status = 'claimed'
          and l.pickup_window_end <= now()
      )::int as ghosted_claims_count
    from requested r
    left join public.listings l
      on l.posted_by = r.id or l.claimed_by = r.id
    group by r.id
  ),
  rating_stats as (
    select
      r.id as user_id,
      round(avg(lr.score)::numeric, 1) as avg_rating,
      count(lr.id)::int as rating_count
    from requested r
    left join public.listing_ratings lr
      on lr.ratee_id = r.id
    group by r.id
  )
  select
    r.id as user_id,
    p.display_name,
    p.organization_name,
    p.organization_type,
    p.bio,
    coalesce(p.is_verified, false) as is_verified,
    u.created_at as member_since,
    ls.posted_count,
    ls.donated_rescues_count,
    ls.claimed_count,
    ls.picked_up_claims_count,
    rs.avg_rating,
    rs.rating_count,
    case
      when (ls.donated_rescues_count + ls.picked_up_claims_count + ls.ghosted_claims_count) = 0 then null
      else round(
        ((ls.donated_rescues_count + ls.picked_up_claims_count)::numeric
          / (ls.donated_rescues_count + ls.picked_up_claims_count + ls.ghosted_claims_count)) * 100
      )::int
    end as reliability_pct
  from requested r
  join auth.users u on u.id = r.id
  left join public.profiles p on p.id = r.id
  join listing_stats ls on ls.user_id = r.id
  join rating_stats rs on rs.user_id = r.id;
$$;

revoke all on function public.get_user_trust_summaries(uuid[]) from public;
grant execute on function public.get_user_trust_summaries(uuid[]) to authenticated;
