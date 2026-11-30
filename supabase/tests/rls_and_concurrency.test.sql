-- ============================================================================
-- Food Rescue — pgTAP Security, RLS & Concurrency Test Suite
-- Run locally with: `supabase test db`
-- ============================================================================

begin;

select plan(19);

-- 1. Verify RLS is enabled on sensitive tables
select ok(
  (select relrowsecurity from pg_class where oid = 'public.listings'::regclass),
  'RLS must be enabled on public.listings'
);

select ok(
  (select relrowsecurity from pg_class where oid = 'public.listing_pickup_details'::regclass),
  'RLS must be enabled on public.listing_pickup_details'
);

select ok(
  (select relrowsecurity from pg_class where oid = 'public.listing_messages'::regclass),
  'RLS must be enabled on public.listing_messages'
);

select ok(
  (select relrowsecurity from pg_class where oid = 'public.listing_handoff_pins'::regclass),
  'RLS must be enabled on public.listing_handoff_pins'
);

select ok(
  (select relrowsecurity from pg_class where oid = 'public.edge_rate_limits'::regclass),
  'RLS must be enabled on public.edge_rate_limits'
);

-- 2. Verify private tables revoke direct client reads/writes
select ok(
  not has_table_privilege('authenticated', 'public.listing_pickup_details', 'INSERT'),
  'authenticated role cannot INSERT directly into listing_pickup_details'
);

select ok(
  not has_table_privilege('authenticated', 'public.listing_reports', 'INSERT'),
  'authenticated role cannot INSERT directly into listing_reports'
);

select ok(
  not has_table_privilege('authenticated', 'public.listing_handoff_pins', 'SELECT'),
  'authenticated role cannot SELECT directly from listing_handoff_pins'
);

select ok(
  not has_function_privilege('authenticated', 'public.mark_listing_picked_up(uuid)', 'EXECUTE'),
  'authenticated role cannot bypass PIN handoff via mark_listing_picked_up'
);

-- 3. Verify SECURITY DEFINER functions pin search_path
select ok(
  exists (
    select 1
    from pg_proc p
    join pg_namespace n on n.oid = p.pronamespace
    where n.nspname = 'public'
      and p.proname = 'cancel_listing'
      and p.prosecdef = true
      and array_to_string(p.proconfig, ',') like '%search_path=public%'
  ),
  'cancel_listing must be SECURITY DEFINER with fixed search_path'
);

select ok(
  exists (
    select 1
    from pg_proc p
    join pg_namespace n on n.oid = p.pronamespace
    where n.nspname = 'public'
      and p.proname = 'send_listing_message'
      and p.prosecdef = true
      and array_to_string(p.proconfig, ',') like '%search_path=public%'
  ),
  'send_listing_message must be SECURITY DEFINER with fixed search_path'
);

select ok(
  exists (
    select 1
    from pg_proc p
    join pg_namespace n on n.oid = p.pronamespace
    where n.nspname = 'public'
      and p.proname = 'verify_and_mark_picked_up'
      and p.prosecdef = true
      and array_to_string(p.proconfig, ',') like '%search_path=public%'
  ),
  'verify_and_mark_picked_up must be SECURITY DEFINER with fixed search_path'
);

select ok(
  exists (
    select 1
    from pg_proc p
    join pg_namespace n on n.oid = p.pronamespace
    where n.nspname = 'public'
      and p.proname = 'check_edge_rate_limit'
      and p.prosecdef = true
      and array_to_string(p.proconfig, ',') like '%search_path=public%'
  ),
  'check_edge_rate_limit must be SECURITY DEFINER with fixed search_path'
);

select ok(
  (select relrowsecurity from pg_class where oid = 'public.listing_ratings'::regclass),
  'RLS must be enabled on public.listing_ratings'
);

select ok(
  (select relrowsecurity from pg_class where oid = 'public.user_blocks'::regclass),
  'RLS must be enabled on public.user_blocks'
);

select ok(
  not has_table_privilege('authenticated', 'public.listing_ratings', 'INSERT'),
  'authenticated role cannot INSERT directly into listing_ratings'
);

select ok(
  not has_table_privilege('authenticated', 'public.user_blocks', 'INSERT'),
  'authenticated role cannot INSERT directly into user_blocks'
);

select ok(
  exists (
    select 1
    from pg_proc p
    join pg_namespace n on n.oid = p.pronamespace
    where n.nspname = 'public'
      and p.proname = 'submit_listing_rating'
      and p.prosecdef = true
      and array_to_string(p.proconfig, ',') like '%search_path=public%'
  ),
  'submit_listing_rating must be SECURITY DEFINER with fixed search_path'
);

select ok(
  exists (
    select 1
    from pg_proc p
    join pg_namespace n on n.oid = p.pronamespace
    where n.nspname = 'public'
      and p.proname = 'get_user_trust_summaries'
      and p.prosecdef = true
      and array_to_string(p.proconfig, ',') like '%search_path=public%'
  ),
  'get_user_trust_summaries must be SECURITY DEFINER with fixed search_path'
);

select * from finish();

rollback;
