-- =====================================================================
-- pgcrypto schema qualification
--
-- The four Developer Mode functions that hash a one-time code or an access
-- PIN could not find gen_salt()/crypt() in production:
--
--   Could not store OTP: function gen_salt(unknown, integer) does not exist
--
-- Cause: every function here runs with `set search_path = public`, and on
-- Supabase pgcrypto is installed in the `extensions` schema rather than in
-- public. Every pgcrypto function is therefore off the search path.
--
-- Three pgcrypto entry points are affected:
--
--   crypt()          -> extensions.crypt()
--   gen_salt()       -> extensions.gen_salt()      (the observed failure)
--   gen_random_bytes() -> extensions.gen_random_bytes()
--
-- gen_random_bytes() was NOT previously reported as failing only because the
-- flow died earlier at store_dev_otp and approve_dev_request had therefore
-- never executed in production. It is a pgcrypto function, not a PostgreSQL
-- 13+ core one, so it suffers the identical resolution failure and is fixed
-- here too -- otherwise admin approval would break on the very next click.
--
-- gen_random_uuid() is deliberately left alone: it is core pg_catalog from
-- PostgreSQL 13 onward, and it is only ever used as a column DEFAULT, which
-- resolves under the session search_path that already includes extensions.
--
-- This migration only schema-qualifies those calls. It re-creates the four
-- affected functions with otherwise byte-identical bodies, so signatures,
-- SECURITY DEFINER, search_path, the service_role guards, every rate limit,
-- every validation, the hashing, the expiry and the single-use behaviour are
-- all preserved exactly.
--
-- No table, policy, role or grant is touched, and no dev_* table is recreated.
--
-- Safe to run once. Like 001, the statements are all CREATE OR REPLACE.
-- =====================================================================

-- Fail loudly and usefully if pgcrypto is not where we expect it, rather than
-- letting the same runtime error appear again on the first request.
do $$
declare
  missing text;
begin
  select string_agg(f.name, ', ')
    into missing
    from unnest(array['crypt', 'gen_salt', 'gen_random_bytes']) as f(name)
   where not exists (
     select 1
     from pg_proc p
     join pg_namespace n on n.oid = p.pronamespace
     where n.nspname = 'extensions'
       and p.proname = f.name
   );

  if missing is not null then
    raise exception
      'pgcrypto function(s) not found in the extensions schema: %. Actually found at: %',
      missing,
      coalesce((
        select string_agg(distinct n.nspname || '.' || p.proname, ', ')
          from pg_proc p
          join pg_namespace n on n.oid = p.pronamespace
         where p.proname in ('crypt', 'gen_salt', 'gen_random_bytes')
      ), 'nowhere');
  end if;
end;
$$;

create or replace function public.store_dev_otp(
  p_email text,
  p_code text,
  p_ttl_minutes integer default 10
) returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_email citext := lower(trim(p_email));
  v_id   uuid;
begin
  -- Only the Edge Function holds the service role, so this is the boundary
  -- that stops a browser from planting a code it already knows.
  if auth.role() <> 'service_role' then
    raise exception 'not permitted';
  end if;

  /*
   * Three codes per address per hour, so the endpoint cannot be used to flood
   * an inbox. Returned rather than raised so the counter survives a refusal.
   */
  if not public.dev_throttle('otp:' || v_email::text, 3, 3600) then
    return jsonb_build_object('ok', false, 'message', 'Too many attempts');
  end if;

  insert into public.dev_otp_codes (email, code_hash, expires_at)
  values (v_email, extensions.crypt(p_code, extensions.gen_salt('bf', 10)), now() + make_interval(mins => p_ttl_minutes))
  returning id into v_id;

  -- Older outstanding codes for this address are retired so only the
  -- newest one can ever be redeemed.
  update public.dev_otp_codes
     set consumed_at = now()
   where email = v_email
     and consumed_at is null
     and id <> v_id;

  return jsonb_build_object('ok', true, 'otp_id', v_id);
end;
$$;

create or replace function public.approve_dev_request(
  p_request_id uuid,
  p_decided_by text default null
) returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_request public.dev_access_requests;
  v_pin     text;
  v_expires timestamptz;
  v_by      text := nullif(lower(trim(coalesce(p_decided_by, auth.jwt() ->> 'email', ''))), '');
begin
  if auth.role() <> 'service_role' then
    raise exception 'not permitted';
  end if;

  select * into v_request
  from public.dev_access_requests
  where id = p_request_id;

  if not found then
    raise exception 'no such request';
  end if;

  if v_request.status <> 'pending' then
    raise exception 'already %', v_request.status;
  end if;

  /*
   * Ten digits drawn from gen_random_bytes(), which is a CSPRNG.
   *
   * random() was deliberately not used here. It is a plain PRNG, so its output
   * is predictable from a handful of observed values, and this is the single
   * credential the whole access flow depends on.
   *
   * Each digit is independent, so the PIN carries 10 x log2(10) = 33.2 bits.
   * One byte per digit leaves a few percent of modulo bias on the least likely
   * digit; that does not move the entropy figure and is irrelevant beside the
   * 7-day expiry, the single-use redemption and the redeem limit below.
   *
   * Digits are kept deliberately, because the access card's PIN field asks for
   * a numeric keypad so the value can be typed straight out of an email on a
   * phone. A hex or base64 PIN would mean changing that field too.
   */
  select lpad(string_agg(((get_byte(extensions.gen_random_bytes(1), 0) % 10)::text), '' order by g), 10, '0')
    into v_pin
    from generate_series(1, 10) as s(g);

  v_expires := now() + interval '7 days';

  update public.dev_access_requests
     set status     = 'approved',
         updated_at = now(),
         decided_at = now(),
         decided_by = v_by
   where id = p_request_id;

  insert into public.dev_access_grants (request_id, email, pin_hash, expires_at)
  values (p_request_id, v_request.email, extensions.crypt(v_pin, extensions.gen_salt('bf', 10)), v_expires);

  return jsonb_build_object(
    'ok', true,
    'email', v_request.email,
    'pin', v_pin,
    'expires_at', v_expires
  );
end;
$$;

create or replace function public.verify_dev_otp(
  p_otp_id uuid,
  p_code text,
  p_email text
) returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_row     public.dev_otp_codes;
  v_email   citext := lower(trim(p_email));
  v_request public.dev_access_requests;
begin
  select * into v_row
  from public.dev_otp_codes
  where id = p_otp_id and email = v_email;

  if not found then
    return jsonb_build_object('ok', false, 'message', 'That code is not correct.');
  end if;

  /*
   * Five guesses per code, then the code is spent.
   *
   * Placed after the lookup so a caller guessing random ids never creates a
   * throttle row, which would otherwise let dev_rate_limits be grown without
   * bound. Scoped to this code id, so one person's attempts cannot exhaust
   * anyone else's budget.
   *
   * Returned rather than raised, and so is every refusal below: the counter
   * written here and the attempts counter written below would both be
   * discarded by the rollback of a raised exception.
   */
  if not public.dev_throttle('otp-guess:' || p_otp_id::text, 5, 600) then
    update public.dev_otp_codes set consumed_at = now() where id = p_otp_id;
    return jsonb_build_object('ok', false, 'message', 'Too many attempts');
  end if;

  if v_row.consumed_at is not null then
    return jsonb_build_object('ok', false, 'message', 'That code is not correct.');
  end if;

  if v_row.expires_at < now() then
    update public.dev_otp_codes set consumed_at = now() where id = p_otp_id;
    return jsonb_build_object('ok', false, 'message', 'That code has expired. Request a new one.');
  end if;

  if v_row.attempts >= 5 then
    update public.dev_otp_codes set consumed_at = now() where id = p_otp_id;
    return jsonb_build_object('ok', false, 'message', 'Too many attempts');
  end if;

  if v_row.code_hash <> extensions.crypt(p_code, v_row.code_hash) then
    update public.dev_otp_codes set attempts = attempts + 1 where id = p_otp_id;
    return jsonb_build_object('ok', false, 'message', 'That code is not correct.');
  end if;

  update public.dev_otp_codes set consumed_at = now() where id = p_otp_id;

  /*
   * Every address follows the same email -> one-time code -> administrator
   * approval path, with no owner exception and no bypass of any kind.
   *
   * Nothing here special-cases an owner: approving a request always means a
   * person decided to, and an automatic route would mint a PIN on the
   * strength of an email check alone.
   *
   * Re-requesting from the same address refreshes the existing pending row
   * instead of adding a second one for the administrator to judge twice.
   */
  insert into public.dev_access_requests (email, status)
  values (v_email, 'pending')
  on conflict (email) where status = 'pending'
    do update set updated_at = now()
  returning * into v_request;

  return jsonb_build_object(
    'ok', true,
    'request_id', v_request.id,
    'email', v_request.email,
    'status', v_request.status
  );
end;
$$;

create or replace function public.redeem_dev_pin(
  p_request_id uuid,
  p_pin text
) returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_request public.dev_access_requests;
  v_grant   public.dev_access_grants;
begin
  select * into v_request
  from public.dev_access_requests
  where id = p_request_id;

  if not found then
    return jsonb_build_object('ok', false, 'message', 'That PIN is not correct.');
  end if;

  /*
   * Ten guesses a minute for this request, mirroring verify_dev_pin.
   *
   * Keyed on the request id, deliberately. Keying on auth.jwt() looked right
   * but is not: a PIN is redeemed before anyone has signed in, so every
   * anonymous caller collapsed onto the same 'anon' bucket and one person
   * could spend the whole budget and lock everyone else out for the minute.
   *
   * The request id is an unguessable uuid, so a caller can only ever exhaust
   * the limit on the request they are already trying to break. It is also
   * placed after the lookup above on purpose: a caller guessing random ids
   * now gets 'invalid pin' without ever creating a throttle row, so this
   * table cannot be grown without bound by junk traffic.
   *
   * Returned rather than raised, and so is every refusal below. A raised
   * exception would roll this counter back, which is precisely how the limit
   * came to do nothing before.
   */
  if not public.dev_throttle('pin:' || p_request_id::text, 10, 60) then
    return jsonb_build_object('ok', false, 'message', 'Too many attempts');
  end if;

  if v_request.status = 'rejected' then
    return jsonb_build_object('ok', false, 'message', 'That request was not approved.');
  end if;

  if v_request.status <> 'approved' then
    return jsonb_build_object(
      'ok', false,
      'message', 'Waiting for the administrator to approve this request.');
  end if;

  select * into v_grant
  from public.dev_access_grants
  where request_id = p_request_id
    and redeemed_at is null
  order by created_at desc
  limit 1;

  if not found then
    -- Nothing outstanding means either never approved, or already used.
    return jsonb_build_object(
      'ok', false, 'message', 'That PIN has already been used. Request access again.');
  end if;

  if v_grant.expires_at < now() then
    return jsonb_build_object(
      'ok', false, 'message', 'That PIN has expired. Request access again.');
  end if;

  if v_grant.pin_hash <> extensions.crypt(p_pin, v_grant.pin_hash) then
    return jsonb_build_object('ok', false, 'message', 'That PIN is not correct.');
  end if;

  /*
   * Consuming the grant is what makes a PIN single use. After this the row
   * is retired, so replaying the same PIN can never unlock anything.
   */
  update public.dev_access_grants
     set redeemed_at = now()
   where id = v_grant.id;

  return jsonb_build_object('ok', true, 'email', v_request.email);
end;
$$;
