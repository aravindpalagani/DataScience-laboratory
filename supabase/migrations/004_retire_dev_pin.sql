-- =====================================================================
-- 004_retire_dev_pin.sql
--
-- Retires the old PIN / one-time-code access functions from migrations
-- 001 and 002. Developer Mode now opens directly and no application code calls
-- these functions, but they were created with PostgreSQL's default EXECUTE
-- grant to PUBLIC. Leaving that grant in place would keep a dormant PIN entry
-- point reachable through PostgREST.
--
-- THIS MIGRATION IS NON-DESTRUCTIVE
-- ---------------------------------
-- It does NOT drop tables, rows, hashes or requests. It revokes EXECUTE on the
-- old functions and removes table privileges from the browser roles. Records
-- that already exist remain available to the project owner in the Supabase
-- dashboard, in case they still need to be reviewed or exported.
--
-- It does not touch site_content, experiments, modules, hackathon_registrations
-- or any platform content.
--
-- Run once in the Supabase SQL Editor after 001, 002 and 003. It is safe to
-- run again.
-- =====================================================================

-- The old browser-callable PIN / OTP surface. Revoking by every overload avoids
-- guessing argument lists and cannot affect a function outside this explicit
-- list.
do $$
declare
  fn record;
  names text[] := array[
    'dev_throttle',
    'store_dev_otp',
    'approve_dev_request',
    'reject_dev_request',
    'verify_dev_otp',
    'request_status',
    'redeem_dev_pin',
    'list_dev_access_requests',
    'verify_dev_pin'
  ];
begin
  for fn in
    select p.oid::regprocedure as signature
      from pg_proc p
      join pg_namespace n on n.oid = p.pronamespace
     where n.nspname = 'public'
       and p.proname = any (names)
  loop
    begin
      execute format(
        'revoke execute on function %s from public, anon, authenticated',
        fn.signature
      );
    exception
      when insufficient_privilege then
        raise notice 'Could not revoke EXECUTE on % - run as the project owner.', fn.signature;
    end;
  end loop;
end;
$$;

-- The old tables are private already (RLS, no anonymous policy), but remove the
-- default PostgREST table privileges as well. No rows are deleted.
do $$
declare
  tbl text;
  tables text[] := array[
    'dev_rate_limits',
    'dev_otp_codes',
    'dev_access_requests',
    'dev_access_grants',
    'admin_pin'
  ];
begin
  foreach tbl in array tables loop
    if to_regclass(format('public.%I', tbl)) is not null then
      execute format(
        'revoke all on table public.%I from anon, authenticated',
        tbl
      );
    end if;
  end loop;
end;
$$;

-- Verification. Expect no rows returned by the first query if every function
-- is fully revoked, and the second query should not include anon/authenticated.
--
-- select p.oid::regprocedure as signature,
--        has_function_privilege('anon', p.oid, 'EXECUTE') as anon_can_execute,
--        has_function_privilege('authenticated', p.oid, 'EXECUTE') as authenticated_can_execute
--   from pg_proc p
--   join pg_namespace n on n.oid = p.pronamespace
--  where n.nspname = 'public'
--    and p.proname in (
--      'dev_throttle', 'store_dev_otp', 'approve_dev_request',
--      'reject_dev_request', 'verify_dev_otp', 'request_status',
--      'redeem_dev_pin', 'list_dev_access_requests', 'verify_dev_pin'
--    );
--
-- Both boolean columns must be false.
