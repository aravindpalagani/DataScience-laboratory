-- =====================================================================
-- 003_platform.sql
--
-- Adds the one relational table the multi-subject platform genuinely needs:
-- hackathon registrations.
--
-- WHY THIS IS THE ONLY NEW TABLE
-- ------------------------------
-- Subjects, hackathons, showcase projects, learning paths and careers are
-- editorial content, not transactional records. They live inside the existing
-- `public.site_content` JSON document, alongside the original experiments and
-- site copy. That document already has a server-side write path, a size budget
-- and an editor. Splitting it into five tables would create five more write
-- paths, five more permission surfaces and a migration of live content for no
-- reader-visible benefit.
--
-- Registrations are different. They contain personal data, are written by the
-- public, and must never appear in a document every visitor can read. They
-- therefore get their own table, written only by the server's service-role key
-- through /api/hackathon-registration.
--
-- WHAT TO DO
-- ----------
-- Run this file once in the Supabase SQL Editor (or `supabase db push`).
-- It is additive: it does not drop, truncate or rewrite site_content, and it
-- does not touch the existing dev_access_* objects from migrations 001/002.
--
-- After running it, set the server environment variables documented in
-- .env.example and README.md. No frontend key can read this table.
-- =====================================================================

create extension if not exists citext;

-- ---------------------------------------------------------------------
-- 1. Registrations
-- ---------------------------------------------------------------------

create table if not exists public.hackathon_registrations (
  id                 uuid primary key default gen_random_uuid(),
  hackathon_id       text        not null,
  hackathon_title    text        not null,
  team_name          text        not null,
  leader_name        text        not null,
  email              citext      not null,
  phone              text        not null default '',
  college            text        not null,
  members            text[]      not null default '{}',
  problem_statement  text        not null default '',
  status             text        not null default 'received'
                     check (status in ('received', 'accepted', 'waitlisted', 'rejected')),
  created_at         timestamptz not null default now()
);

-- One team per email per event. The registration endpoint also reports a
-- duplicate politely, but the constraint is what makes it true under a race.
create unique index if not exists hackathon_registrations_team_once_idx
  on public.hackathon_registrations (hackathon_id, email);

create index if not exists hackathon_registrations_event_idx
  on public.hackathon_registrations (hackathon_id, created_at desc);

create index if not exists hackathon_registrations_created_idx
  on public.hackathon_registrations (created_at desc);

comment on table public.hackathon_registrations is
  'Private hackathon registrations. Written by the server service-role key only.';

comment on column public.hackathon_registrations.email is
  'Team leader email. citext makes the per-event uniqueness check case-insensitive.';

-- ---------------------------------------------------------------------
-- 2. Row Level Security
--
-- Enabled with no policy at all. The browser's publishable key can therefore
-- neither read nor write a registration. The Vercel/Vite server uses the
-- service-role key, which bypasses RLS by design, and is the only writer.
-- ---------------------------------------------------------------------

alter table public.hackathon_registrations enable row level security;

-- Supabase grants table privileges to anon/authenticated by default in some
-- projects. Remove them explicitly so the refusal does not depend on RLS alone.
revoke all on table public.hackathon_registrations from anon, authenticated;

-- No policy is created deliberately. Do not add one to "make the public form
-- work": the form posts to /api/hackathon-registration, never to PostgREST.

-- ---------------------------------------------------------------------
-- 3. Verification
--
-- Expect: rowsecurity = true, and zero policies.
-- ---------------------------------------------------------------------

-- select relrowsecurity
--   from pg_class
--  where oid = 'public.hackathon_registrations'::regclass;
--
-- select policyname from pg_policies
--  where schemaname = 'public'
--    and tablename = 'hackathon_registrations';
--
-- Expect: 0 rows. A policy here would expose personal data.

-- =====================================================================
-- Rollback, if this migration must be undone
--
-- This drops ONLY the registration table created above. It does not touch
-- site_content, experiments, modules, dev_access_* or any original object.
--
--   drop table if exists public.hackathon_registrations;
--
-- Export any registrations you need first: the table is the only copy.
-- =====================================================================
