# Testing report

**Date:** 7 December 2026  
**Project:** MBU Data Science Laboratory — multi-subject university platform  
**Environment:** Windows, Node 24.12.0, Vite 5.4.21, Playwright Chromium  
**Supabase:** no live credentials in this environment  
**Developer access:** open by design — no PIN, password, passcode or token gate

This report records what was actually executed. It distinguishes checks that
passed locally from work that can only be completed against a live Supabase
project. No claim below is based on a mocked success message.

---

## 1. Production build

```bash
npm run build
```

Result: **passed**.

| Item | Result |
| --- | --- |
| Modules transformed | 218 |
| Build time | 3.23 s |
| CSS bundle | 145.70 kB |
| Main application bundle | 380.73 kB |
| Largest lazy page | `SectionDetailPage` 70.69 kB |
| Developer Mode page | `DeveloperModePage` 46.24 kB, lazy-loaded |

No import errors, route errors or syntax errors. Every portal page is emitted as
its own lazy chunk.

---

## 2. Platform smoke suite

```bash
npm run dev -- --port 5199
node scripts/smoke.mjs
```

Result: **41/41 checks passed, 0 console errors, 0 page errors.**

The suite checks:

- 28 route checks render a heading and meaningful content, including `/`,
  `/subjects`, both subject dashboards, all Data Science and Cloud Computing
  sections, `/hackathon`, `/projects`, `/projects/skycast`, `/skill-learn`,
  `/skill-learn/python-pandas-foundations`, `/careers` and `/developer`;
- the preserved legacy aliases `/modules`, `/tools`, `/resources`, `/lab`,
  `/experiments` and `/experiments/exp-01`;
- navigation contains exactly
  `Subjects · Hackathon · Projects · Skill Learn · Careers`;
- no horizontal overflow at 1440 px and 390 px;
- the mobile drawer opens and navigates;
- a **fresh browser context** opens `/developer` directly — dashboard rendered,
  no password field, no one-time-code field and no `dev-token` / `devaccess` /
  `devmode` / `pin` key in `sessionStorage` or `localStorage`;
- the Developer Mode project list and record editor open without an unlock step;
- a **career draft → publish → delete** lifecycle: the draft is absent from
  `/careers`, the published record is visible, and the confirmed delete removes it;
- a **subject create → edit → delete** lifecycle, including the destructive
  confirmation.

---

## 3. Responsive layout

```bash
node scripts/verify-responsive.mjs
```

Result: **36/36 checks passed, 0 console errors, 0 page errors.**

Nine routes — `/`, `/subjects`, both subject dashboards, `/hackathon`,
`/projects`, `/skill-learn`, `/careers` and `/developer` — were loaded at
**1440, 1024, 768 and 390 px**. Each check requires a rendered `main h1`, a header
inside the viewport and `documentElement.scrollWidth` no wider than the viewport.

---

## 4. Developer Mode CRUD and publish state

Exercised through the real `ContentContext` commit path in Chromium, against the
browser-local store because this checkout has no Supabase credentials:

| Flow | Result |
| --- | --- |
| Open `/developer` in a fresh session | Dashboard renders immediately; no gate |
| Create a career as a draft | Saved; confirmation shown; row appears in Developer Mode |
| Visit `/careers` while draft | Record absent from the public list |
| Publish the same career | `Save and publish`; row shows **Published** |
| Visit `/careers` after publish | Record visible |
| Delete with confirmation | Alert dialog names the action; row removed |
| Visit `/careers` after delete | Record absent |
| Create, edit and delete a subject | All three succeed; delete is confirmed |
| Open New hackathon / project / learning path | Dialogs open |
| Add a Cloud Computing tools entry | Saved, visible on the section route, link correct |
| Delete a subject entry | Confirmation required; deletion succeeds |

Draft records are hidden on public portals because those pages read the
`published*` selectors. Developer Mode still lists drafts so they can be edited
and published.

---

## 5. Hackathon registration privacy

```bash
node scripts/verify-registration-privacy.mjs
```

Result: **9/9 checks passed.**

| Check | Result |
| --- | --- |
| Deployed (`NODE_ENV=production`) GET | `403` |
| Deployed GET reaches Supabase | No — refused before any network call |
| Error code | `registrations_private` |
| Local GET without Supabase | `503 not_configured`, not fake rows |
| Local GET with a configured server | `200` and rows |
| Request authentication | `Bearer <service-role key>` on the server only |
| Public response contains the service key | No |
| Runtime files still reference the retired PIN gate | None |

This is a handler-level check with an injected `fetch`; it does not read or write
a live registration record.

Earlier targeted runs also exercised the public form: with no Supabase
credentials it refused honestly with `503` and the message that registration is
not connected yet. With a fake backend it returned `201`, duplicate
`(hackathon_id, email)` returned `409 already_registered`, and missing consent
returned `400 consent_required`.

---

## 6. Migration and privilege checks

```bash
node scripts/verify-schema.mjs
```

Result: **11/11 checks passed.**

Every file in `supabase/migrations/` — `001_dev_access.sql`,
`002_pgcrypto_schema.sql`, `003_platform.sql` and `004_retire_dev_pin.sql` — was
applied to a throwaway **in-memory PGlite** PostgreSQL database. This proves the
SQL parses and executes and leaves the expected privilege state. It does **not**
prove the live Supabase project has been migrated.

| Check | Result |
| --- | --- |
| Four migration files apply cleanly | Pass |
| `hackathon_registrations` exists | Pass |
| RLS enabled on registrations | Pass |
| `anon` cannot select registrations | Pass |
| `authenticated` cannot select registrations | Pass |
| No policy on registrations | Pass |
| Duplicate `(event, email)` constrained | Pass |
| Retired PIN functions remain present for audit | Pass |
| `anon` cannot execute retired PIN functions | Pass |
| `authenticated` cannot execute retired PIN functions | Pass |
| `003` and `004` are safe to re-run | Pass |

`004_retire_dev_pin.sql` is non-destructive: it revokes browser EXECUTE and table
privileges but drops no table, row or hash.

---

## 7. Upload and content-write handlers

Both shipped handlers were exercised as code with an injected `fetch`, so no live
Supabase or Storage project was touched:

```bash
node work/verify-asset-upload.mjs
node work/verify-write-endpoint.mjs
```

| Suite | Result |
| --- | --- |
| `server/assetUpload.js` | **226/226 passed** |
| `server/contentWrite.js` | **55/55 passed** |

The upload suite covers the ten-folder allowlist (including `project` and
`hackathon`), the proxy and signed routes, path-traversal refusal, type and size
ceilings, deletion scope, origin/token/rate limits and the guarantee that the
service-role key appears in no response. The write suite covers document
validation, the fixed `main` row, upsert semantics, origin/token/rate limits and
key redaction.

These are handler-level checks. They do not prove that the live Storage bucket
accepts `projects/` or `hackathons/` objects, because no live credentials exist
here.

---

## 8. Security and bundle scan

The built `dist/assets/*.js`, `dist/assets/*.css` and `dist/index.html` were
scanned for `SERVICE_ROLE`, `service_role`, `DEV_PIN`, `DEV_ACCESS_SECRET`,
`x-dev-token`, `dev-access` and `Unlock Developer`:

> **No matches.**

The service-role key is read from `process.env` only in server code. The browser
has no write credential, no access token and no PIN state. RLS still refuses an
anonymous write with the publishable key; `work/verify-write-protection.mjs`
continues to assert that behaviour.

Because Developer Mode is open, the write surface itself must be protected at the
edge for a public deployment. `ALLOWED_ORIGIN`, the optional
`CONTENT_WRITE_TOKEN` proxy header, rate limiting and document validation remain
in place, but none of them is a replacement for Vercel Deployment Protection or a
university SSO in front of `/developer` and `/api/*`.

---

## 9. Earlier targeted browser checks

These were run against the same local server before the final PIN removal and
remain applicable to unchanged surfaces:

| Check | Viewports / result |
| --- | --- |
| Theme toggle | Light → dark, persisted after reload |
| Subjects dropdown by keyboard | Enter opens, Escape closes |
| Mobile drawer | Opens, traps focus, navigates to `/hackathon` |
| Legacy Data Science entry points | Five routes render |

The smoke and responsive suites above re-ran after the PIN removal and are the
current gate.

---

## 10. Not verified here

These require infrastructure that is not present in this checkout:

- applying `003_platform.sql` and `004_retire_dev_pin.sql` to the live Supabase
  project, and reading back its grants;
- a live content save through `/api/content` with service-role credentials;
- a live image upload into `projects/` or `hackathons/`;
- a live hackathon registration insert and duplicate rejection against Postgres;
- the Storage folder policy for the new upload prefixes;
- a real production deployment's `403 registrations_private` response and its
  environment variables, origin allowlist or firewall.

They are listed as pending actions in [`feature-status.md`](./feature-status.md).
