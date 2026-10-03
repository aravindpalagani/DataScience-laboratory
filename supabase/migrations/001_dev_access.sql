-- =====================================================================
-- Developer Mode access requests
--
-- Replaces "prompt for a PIN" with: prove an email, ask the admin,
-- receive a PIN by email, redeem it.
--
-- Run this once in the Supabase SQL Editor. It adds new objects only and
-- does not touch site_content, admin_pin, verify_dev_pin or is_admin, so the
-- existing content keeps working. admin_pin and verify_dev_pin are left in
-- place, but they are no longer reachable from the interface: the access card
-- has no laboratory-PIN route.
--
-- Design notes:
--   * Codes and PINs are stored only as crypt() hashes, exactly the way
--     admin_pin already is. No function callable by a browser ever returns
--     a secret.
--   * The functions the browser calls are SECURITY DEFINER, which is what
--     lets them read the hash columns that RLS otherwise hides.
--   * The approve/reject entry points deliberately require the service_role
--     role, so only the Edge Function can mint a PIN. That is what keeps
--     the PIN out of every browser.
-- =====================================================================

create extension if not exists pgcrypto;
create extension if not exists citext;

-- ---------------------------------------------------------------------
-- 1. Tables
-- ---------------------------------------------------------------------

-- One-time codes proving control of an address. The code itself is never
-- stored, only its hash.
-- Fixed-window counters. Without these, the guess and redeem limits below
-- would have nothing to count against and would never actually fire.
create table if not exists public.dev_rate_limits (
  key               text primary key,
  window_started_at timestamptz not null default now(),
  hits              integer not null default 0
);

create table if not exists public.dev_otp_codes (
  id          uuid primary key default gen_random_uuid(),
  email       citext not null,
  code_hash   text   not null,
  created_at  timestamptz not null default now(),
  expires_at  timestamptz not null,
  consumed_at timestamptz,
  attempts    integer not null default 0
);

create index if not exists dev_otp_codes_email_idx
  on public.dev_otp_codes (email);

-- The queue the administrator works through.
create table if not exists public.dev_access_requests (
  id         uuid primary key default gen_random_uuid(),
  email      citext not null,
  status     text not null default 'pending'
             check (status in ('pending', 'approved', 'rejected')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  decided_at timestamptz,
  decided_by text
);

-- A second request from the same address supersedes the first rather than
-- creating a duplicate row for the administrator to judge twice.
create unique index if not exists dev_access_requests_open_email_idx
  on public.dev_access_requests (email)
  where status = 'pending';

create index if not exists dev_access_requests_created_idx
  on public.dev_access_requests (created_at desc);

-- Issued PINs. One row per approval; the hash is never readable.
create table if not exists public.dev_access_grants (
  id          uuid primary key default gen_random_uuid(),
  request_id  uuid not null references public.dev_access_requests (id) on delete cascade,
  email       citext not null,
  pin_hash    text not null,
  created_at  timestamptz not null default now(),
  expires_at  timestamptz not null,
  -- A PIN is single use: setting this is what permanently retires it.
  redeemed_at timestamptz
);

create index if not exists dev_access_grants_request_idx
  on public.dev_access_grants (request_id);

-- ---------------------------------------------------------------------
-- 2. Row Level Security
--
-- RLS is enabled on every new table and no anonymous policy is added, so
-- anon can read and write nothing here directly. Everything a visitor needs
-- goes through the SECURITY DEFINER functions below.
-- ---------------------------------------------------------------------

alter table public.dev_rate_limits      enable row level security;
alter table public.dev_otp_codes      enable row level security;
alter table public.dev_access_requests enable row level security;
alter table public.dev_access_grants  enable row level security;

-- The administrator reads the queue here. Everything else is function-only.
create policy "admin reads access requests"
  on public.dev_access_requests
  for select
  to authenticated
  using (public.is_admin());

-- ---------------------------------------------------------------------
-- 3. Helper
-- ---------------------------------------------------------------------

-- Throttles a key to p_limit calls per p_window_seconds. Same idea as the
-- existing verify_dev_pin throttle, kept here so the two gates behave alike.
--
-- A fixed window: on the first call after the window elapses the counter
-- resets to 1, otherwise it increments.
create or replace function public.dev_throttle(
  p_key text,
  p_limit integer,
  p_window_seconds integer default 60
) returns boolean
language plpgsql
security definer
set search_path = public
as $$
declare
  v_hits integer;
begin
  insert into public.dev_rate_limits as r (key, window_started_at, hits)
  values (p_key, now(), 1)
  on conflict (key) do update
     set hits = case
                  when r.window_started_at
                       < now() - make_interval(secs => p_window_seconds)
                  then 1
                  else r.hits + 1
                end,
         window_started_at = case
                  when r.window_started_at
                       < now() - make_interval(secs => p_window_seconds)
                  then now()
                  else r.window_started_at
                end
  returning hits into v_hits;

  /*
   * Returns false instead of raising, and that is the entire point.
   *
   * PL/pgSQL runs in a transaction, so an exception raised anywhere after this
   * call aborts it and discards the row inserted above. Raising here would
   * therefore throw the counter away on exactly the attempts it exists to
   * count, which is why a failed guess must not raise either. Returning lets
   * the transaction commit, so refusals are durably recorded.
   */
  return v_hits <= p_limit;
end;
$$;

-- ---------------------------------------------------------------------
-- 4. Called only by the Edge Function (service_role)
-- ---------------------------------------------------------------------

-- Stores the hash of a freshly generated code. The plaintext is emailed by
-- the function and never reaches the database.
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
  values (v_email, crypt(p_code, gen_salt('bf', 10)), now() + make_interval(mins => p_ttl_minutes))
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

-- Approves a request and mints its PIN. Returns the plaintext PIN to the
-- Edge Function only, which emails it and then drops it. No browser-callable
-- function can reach this, and no secret is persisted in readable form.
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
  select lpad(string_agg(((get_byte(gen_random_bytes(1), 0) % 10)::text), '' order by g), 10, '0')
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
  values (p_request_id, v_request.email, crypt(v_pin, gen_salt('bf', 10)), v_expires);

  return jsonb_build_object(
    'ok', true,
    'email', v_request.email,
    'pin', v_pin,
    'expires_at', v_expires
  );
end;
$$;

-- Rejects a request and burns any PIN that was already issued for it.
create or replace function public.reject_dev_request(
  p_request_id uuid,
  p_decided_by text default null
) returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_by text := nullif(lower(trim(coalesce(p_decided_by, auth.jwt() ->> 'email', ''))), '');
begin
  if auth.role() <> 'service_role' then
    raise exception 'not permitted';
  end if;

  update public.dev_access_requests
     set status     = 'rejected',
         updated_at = now(),
         decided_at = now(),
         decided_by = v_by
   where id = p_request_id;

  if not found then
    raise exception 'no such request';
  end if;

  -- A rejection must not leave a usable PIN behind.
  update public.dev_access_grants
     set redeemed_at = now()
   where request_id = p_request_id
     and redeemed_at is null;

  return jsonb_build_object('ok', true);
end;
$$;

-- ---------------------------------------------------------------------
-- 5. Callable by the browser
-- ---------------------------------------------------------------------

-- Step 2. Checks a one-time code and, only on success, raises the request.
--
-- A request cannot exist before the address is proven, so the
-- administrator's queue cannot be filled with unverified addresses.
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

  if v_row.code_hash <> crypt(p_code, v_row.code_hash) then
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

-- Step 3. Reads the status of one request. The id is an unguessable uuid,
-- and only status is returned - never a PIN, a hash or an email.
create or replace function public.request_status(
  p_request_id uuid
) returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_request public.dev_access_requests;
  v_has_pin boolean;
  v_expires timestamptz;
begin
  select * into v_request
  from public.dev_access_requests
  where id = p_request_id;

  if not found then
    raise exception 'no such request';
  end if;

  select exists (
    select 1 from public.dev_access_grants
    where request_id = p_request_id
      and redeemed_at is null
      and expires_at > now()
  ), max(expires_at)
  into v_has_pin, v_expires
  from public.dev_access_grants
  where request_id = p_request_id;

  return jsonb_build_object(
    'ok', true,
    'status', v_request.status,
    'has_pin', coalesce(v_has_pin, false),
    'pin_expires_at', v_expires
  );
end;
$$;

-- Step 4. Exchanges an approved PIN for access.
--
-- This is the only route to an unlocked editor, and it refuses anything
-- that is wrong, expired, belonging to a rejected request, or already
-- redeemed. The browser has no way to override any of those.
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

  if v_grant.pin_hash <> crypt(p_pin, v_grant.pin_hash) then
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

-- Administrator-only. RLS would refuse the caller anyway; the check here
-- just makes the refusal explicit and immediate.
create or replace function public.list_dev_access_requests()
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
begin
  if auth.role() <> 'authenticated' or not public.is_admin() then
    raise exception 'not permitted';
  end if;

  return jsonb_build_object(
    'ok', true,
    'requests', coalesce((
      select jsonb_agg(
        jsonb_build_object(
          'id', r.id,
          'email', r.email,
          'status', r.status,
          'created_at', r.created_at,
          'decided_at', r.decided_at
        ) order by r.created_at desc
      )
      from public.dev_access_requests r
    ), '[]'::jsonb)
  );
end;
$$;

-- =====================================================================
-- 6. Notes
--
-- There is no owner shortcut in this migration, and there is none in the
-- interface either. The flow below is the only way into Developer Mode:
--
--     email -> one-time code -> administrator approval -> emailed PIN
--
-- admin_pin and verify_dev_pin() are left exactly as they were so nothing
-- existing breaks, but nothing on the site reaches them any more.
--
-- To retire a request without answering it, reject it from the Data tab.
-- Rejection also burns any PIN already issued for that request.
-- =====================================================================
