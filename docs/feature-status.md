# Feature status

**Last updated:** 7 December 2026  
**Scope:** the multi-subject university platform built on top of the original MBU
Data Science Laboratory.

Legend: **Done** = implemented and exercised locally; **Pending** = implemented
but needs live infrastructure, or deliberately left for an editor to populate.

---

## Delivered and verified

### Platform shell

| Item | Status | Notes |
| --- | --- | --- |
| Five-item navigation | Done | `Subjects · Hackathon · Projects · Skill Learn · Careers` |
| Desktop dropdowns | Done | Subjects menu opens by click and keyboard, closes on Escape/outside click |
| Mobile drawer | Done | Focus-trapped, body-scroll-locked, closes on navigation |
| Active states | Done | Ancestor-aware for subject and detail routes |
| Institutional footer | Done | Subject, portal and university groups |
| Legacy URL preservation | Done | `/experiments`, `/modules`, `/tools`, `/projects`, `/resources`, `/lab` still work |

### Subjects

| Item | Status | Notes |
| --- | --- | --- |
| `/subjects` portal | Done | Two real subjects: Data Science and Cloud Computing |
| Subject dashboards | Done | `/subjects/:subjectId` |
| Six sections per subject | Done | Experiments, Modules, Tools, Projects, Resources, Lab |
| Section routes | Done | `/subjects/:subjectId/:section` |
| Data Science integration | Done | Existing experiments, modules, tools, resources and lab reused, not copied |
| Cloud Computing independence | Done | Own content block and professional empty states |
| Published/draft visibility | Done | Drafts visible only in Developer Mode and hidden from public portals |

### Hackathon

| Item | Status | Notes |
| --- | --- | --- |
| Portal | Done | `/hackathon` with upcoming, ongoing and completed grouping |
| Search and filters | Done | Query, phase and mode |
| Detail page | Done | Theme, rules, dates, problem statements, teams, winners, submission link |
| Registration form | Done | Validates fields and consent, reports the server's real result |
| Private registration store | Done | `hackathon_registrations`, service-role writes only |
| Duplicate handling | Done | `409 already_registered`, unique `(hackathon_id, email)` |
| Admin CRUD and publish | Done | Developer Mode → Hackathons |
| Seeded events | None, intentionally | Empty state until a real event is published |

### Projects

| Item | Status | Notes |
| --- | --- | --- |
| Unified gallery | Done | `/projects`, categories, search, technology filters |
| Detail page | Done | `/projects/:id`, links, image, team, status |
| Existing project preserved | Done | SkyCast seeded from the existing Data Science work |
| Admin CRUD and publish | Done | Developer Mode → Projects |
| Legacy `/projects` | Done | Now renders the unified gallery |

### Skill Learn

| Item | Status | Notes |
| --- | --- | --- |
| Learning-path portal | Done | `/skill-learn`, level and subject filters |
| Three seeded paths | Done | Python and pandas, Statistics, Machine Learning |
| Path detail | Done | Ordered steps, practice tasks, resource links |
| Progress | Not stored | The page states plainly that progress needs a learner sign-in; no fake percentage is shown |
| Admin CRUD and publish | Done | Developer Mode → Skill Learn |

### Careers

| Item | Status | Notes |
| --- | --- | --- |
| Portal | Done | `/careers`, search, type, work mode and expired filter |
| Detail page | Done | Eligibility, skills, company information and official apply link |
| Expired roles | Done | Kept visible, clearly badged, apply action removed |
| Admin CRUD and publish | Done | Developer Mode → Careers |
| Seeded roles | None, intentionally | No invented internships or jobs |

### Developer Mode

| Item | Status | Notes |
| --- | --- | --- |
| Unified administration | Done | `/developer`, same content store and commit path as the original editors |
| Tabs | Done | Overview, Subjects, Hackathons, Projects, Skill Learn, Careers, Registrations |
| Subject section manager | Done | Cloud Computing entries editable; Data Science remains on the original editors |
| CRUD | Done | Create, edit, delete, publish/draft |
| Search and filtering | Done | Per-tab |
| Validation | Done | Required fields and URL checks before save |
| Destructive confirmation | Done | Every delete is confirmed and names the record |
| Preview | Done | Live preview beside the form |
| Image upload | Done | `project` and `hackathon` folders added to the allowlists |
| Notifications | Done | Success and failure are both reported truthfully |
| Registrations table | Done | Private listing on the local server; CSV export via `npm run export:registrations` |
| Open access | Done by design | `/developer` opens directly; no PIN, password, passcode or token gate |
| Registration privacy | Done | Deployed GET returns `403 registrations_private` before any Supabase call |
| No secrets in bundle | Done | Service-role key and retired PIN markers absent from `dist` |

### Homepage

| Item | Status | Notes |
| --- | --- | --- |
| Hero | Done | Platform introduction and live counts |
| University introduction | Done | Restored university header card with official logo and laboratory identity |
| Subject cards | Done | Built from published subjects |
| Featured projects | Done | Only rendered when published projects exist |
| Upcoming hackathons | Done | Only rendered when upcoming/ongoing events exist |
| Skill highlights | Done | Only rendered when published paths exist |
| Careers | Done | Only rendered when non-expired published roles exist |
| Data Science catalogue | Done | Original experiment search and carousel retained |
| Quick navigation | Done | Modules, Tools, Resources, Lab |
| Institutional footer | Done | Present on every page |

### Data and database

| Item | Status | Notes |
| --- | --- | --- |
| Content model | Done | One JSON document in `public.site_content` (`id = 'main'`) |
| Platform collections | Done | `subjects`, `hackathons`, `showcaseProjects`, `learningPaths`, `careers` |
| Existing records | Preserved | Experiments, modules, site copy and students untouched |
| Migration files | Done | `003_platform.sql` and non-destructive `004_retire_dev_pin.sql` |
| Migration applied live | **Pending** | No credentials in this environment |
| RLS on registrations | Done in SQL | RLS enabled with no policies; anonymous grants revoked |
| Retired PIN functions | Done in SQL | Browser EXECUTE revoked; old rows kept for audit |
| Storage prefixes | **Pending live policy check** | Add `projects/` and `hackathons/` if policies are folder-scoped |

### Quality

| Item | Status | Notes |
| --- | --- | --- |
| Production build | Done | 218 modules, no errors |
| Platform smoke suite | Done | 41/41, 0 console errors, 0 page errors |
| Responsive layout | Done | 1440 / 1024 / 768 / 390 px, 36/36 route-width checks clean |
| Registration privacy | Done | 9/9 handler checks |
| Migration/RLS schema | Done locally | 11/11 checks in in-memory PGlite; not live Supabase |
| Upload handler | Done locally | 226/226 checks; no live Storage write |
| Content-write handler | Done locally | 55/55 checks; no live Supabase write |
| Theme toggle | Done | Persists across reloads |
| Keyboard navigation | Done | Subjects dropdown and drawer |
| Reduced motion | Done | New platform styles respect `prefers-reduced-motion` |
| Lazy pages | Done | Every portal page is a separate route chunk |

---

## Pending actions

These are the remaining steps, in the order they should be done. None of them can
be completed from this checkout because it has no live Supabase credentials.

1. **Apply the platform migrations.**
   Run `supabase/migrations/003_platform.sql` and then
   `supabase/migrations/004_retire_dev_pin.sql` in the Supabase SQL Editor (or
   with `supabase db push`). Confirm RLS is enabled and there are zero policies on
   `public.hackathon_registrations`, and confirm `anon`/`authenticated` cannot
   execute the retired PIN functions. Migration 004 is non-destructive: it keeps
   the old tables and records for audit and export.

2. **Set the server environment variables.**
   `SUPABASE_URL`, `SUPABASE_SERVICE_ROLE_KEY`, and `ALLOWED_ORIGIN` set to the
   exact production origin. `CONTENT_WRITE_TOKEN` is optional hardening for a
   proxy or firewall. Only `VITE_SUPABASE_URL` and `VITE_SUPABASE_ANON_KEY` belong
   in the browser. `DEV_PIN` and `DEV_ACCESS_SECRET` no longer exist.

3. **Place an edge gate in front of the open administration surfaces.**
   Because `/developer` has no PIN by design, enable Vercel Deployment Protection,
   Vercel Firewall, university SSO or an equivalent in front of `/developer` and
   `/api/*` before a public production launch. Do not reintroduce a PIN in the
   application code.

4. **Check the Storage policy for the new folders.**
   If the `lab-assets` bucket uses folder-scoped policies, add `projects/` and
   `hackathons/` alongside the existing `experiments/` and `site/` prefixes.

5. **Publish real Cloud Computing content.**
   The subject is independent and intentionally empty. Add its experiments,
   modules, tools, resources and lab entries through Developer Mode; do not copy
   Data Science material.

6. **Publish real hackathons and careers.**
   Both portals show a professional empty state until an editor publishes a
   record. No placeholder events or roles were seeded.

7. **Exercise live registration.**
   Publish a test event, submit the form, confirm the row in
   `hackathon_registrations`, and confirm a duplicate email returns the friendly
   “already registered” message. Confirm the deployed GET returns
   `403 registrations_private`, then export through
   `npm run export:registrations`.

8. **Exercise live content writes and uploads.**
   Save a record, reload a second browser, and confirm the shared document
   changed. Upload one project image and one hackathon banner.

9. **Deploy and re-run the suites.**
   Set the production environment variables, deploy, and run
   `SMOKE_URL=https://your-site node scripts/smoke.mjs` plus
   `SMOKE_URL=https://your-site node scripts/verify-responsive.mjs`.

---

## Deliberately not included

- **No student accounts or sign-in.** The platform is publicly readable and
  Developer Mode is open by design. Access control for editors belongs at the
  deployment edge; progress tracking and per-student data would need a real
  learner identity system.
- **No replacement PIN.** Removing the gate was intentional. A shared secret in
  front of a public university site adds operational burden without real identity,
  and the previous PIN surface is retired rather than renamed.
- **No relational split of editorial content.** Subjects, events, projects,
  paths and careers live in the existing JSON document. Only registrations get a
  table because they contain personal data and are written by the public.
- **No fake progress or fake published content.** Skill Learn explains that
  progress is not recorded; empty portals stay empty until real content is
  published.
- **No email notifications for registrations.** Registrations are stored and
  exportable; sending mail would require an additional provider and is outside
  this scope.
