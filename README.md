# MBU Data Science Laboratory

The official **Data Science Laboratory** portal for **Mohan Babu University**, now
the Data Science subject inside a wider university platform: Subjects, Hackathon,
Projects, Skill Learn and Careers. The original laboratory — previews, overviews,
experiments, modules, tools, resources, playground and its full editing flow — is
preserved underneath.

---

## Quick start

```bash
npm install
npm run dev        # development server  -> http://localhost:5173
npm run build      # production bundle   -> dist/
npm run preview    # serve the build     -> http://localhost:4173
node scripts/smoke.mjs   # 38 route/navigation checks against a running dev server
```

Requires Node 18+ (developed and verified on Node 24).

---

## The university platform

The original laboratory is now one subject inside a wider university platform. The
five top-level destinations are exactly:

**Subjects · Hackathon · Projects · Skill Learn · Careers**

The Data Science laboratory keeps every original route, experiment, module, tool,
resource and playground. It is reached directly or through
`/subjects/data-science`; nothing was rebuilt or replaced.

### Routes

| Destination | Route | Purpose |
| --- | --- | --- |
| Subjects | `/subjects` | Every subject portal |
| Subject dashboard | `/subjects/:subjectId` | One subject's six sections |
| Subject section | `/subjects/:subjectId/:section` | `experiments`, `modules`, `tools`, `projects`, `resources`, `lab` |
| Hackathon | `/hackathon`, `/hackathon/:id` | Upcoming, ongoing and completed events; details and registration |
| Projects | `/projects`, `/projects/:id` | Unified student project gallery |
| Skill Learn | `/skill-learn`, `/skill-learn/:id` | Learning paths, lessons and practice tasks |
| Careers | `/careers`, `/careers/:id` | Internships and jobs with official application links |
| Developer Mode | `/developer` | Content administration |

Old URLs keep working: `/experiments/:id/preview`, `/experiments/:id/overview`,
`/experiments/:id/sections/:sectionId`, `/modules`, `/modules/:id`,
`/modules/:id/files/:path`, `/tools`, `/projects`, `/resources` and `/lab`. Bare
`/experiments` redirects to the Data Science experiments section; an experiment
URL without a view redirects to its overview. `/hackathons`, `/skills` and
`/career` redirect to their canonical singular/plural route.

### Content model

There is still **one editorial document**: the row `id = 'main'` in
`public.site_content`. The platform extends that document with five normalised
top-level collections:

```json
{
  "subjects": [],
  "hackathons": [],
  "showcaseProjects": [],
  "learningPaths": [],
  "careers": []
}
```

Each subject owns a `content` object keyed by its six sections. Experiments,
modules and projects are shared top-level collections; every record carries a
`subjectId`, so one subject's records never appear in another. Tools, resources
and lab are entries inside the subject's own content block. Data Science's
original tools, resources and lab copy is seeded as editable entries, so every
subject - including Data Science - is managed through the same six-section
workflow. Creating a subject in Developer Mode gives it all six sections
immediately; Cloud Computing starts with professional empty states and no Data
Science material is copied into it.

Only real records are seeded: the existing **SkyCast** project and three learning
paths derived from the Data Science curriculum. There are deliberately no seeded
hackathons, careers or cloud experiments — those portals show an empty state until
a developer publishes a real record.

Hackathon **registrations** are the exception. They contain personal data, are
written by the public and are never placed in the public content document. They
live in `public.hackathon_registrations`, written only by the server's service-role
key through `/api/hackathon-registration`.

### Developer Mode

`/developer` is the single administration surface. It writes through the same
`ContentContext` commit path and the same `/api/content` endpoint as the original
editors, so there is one content store rather than a disconnected admin.

It manages subjects and their sections, hackathons and problem statements, projects,
learning paths and careers, with:

- create, edit and delete;
- published/draft state;
- search and filtering;
- validation before save;
- a live preview beside the form;
- an explicit confirmation before every destructive action;
- image uploads into the `project` and `hackathon` storage folders;
- a registration list and CSV export on the local development server.

#### Developer Mode has no PIN

**`/developer` opens directly.** There is no PIN, password, passcode, one-time
code or signed-token gate. The PIN screen, `/api/dev-access`, the PIN modules and
the `DEV_PIN` / `DEV_ACCESS_SECRET` variables have been removed; so has the
`sessionStorage` access token. `DEV_PIN` and `DEV_ACCESS_SECRET` are not read by
any runtime file.

Opening the page grants no credential. Every save still goes through the server,
which owns the service-role key, validates the document and applies the optional
origin and rate guards. The trade-off is explicit: anyone who can reach the
deployment can use Developer Mode to write published content. Treat the write
endpoint as public and, for a production university site, put access control in
front of `/developer` and `/api/*` (for example Vercel Deployment Protection or
Firewall). No secret is shipped in the browser.

Drafts remain visible only inside Developer Mode. Public portals read the
`published*` selectors, so a draft record is not listed or directly viewable at
its public URL.

### Database setup

There is no live database connection in this repository, and no credentials were
available while this work was completed. Apply the SQL in `supabase/migrations/`
in the Supabase SQL Editor (or with `supabase db push`):

| Migration | What it does |
| --- | --- |
| `001_dev_access.sql` | The original Developer Access Requests flow (one-time codes, approvals). It is no longer used by the app. |
| `002_pgcrypto_schema.sql` | Qualifies `pgcrypto` functions in the `extensions` schema. Required by migration 001 on Supabase. |
| `003_platform.sql` | **Required by this platform.** Creates `hackathon_registrations`, enables RLS, revokes anonymous access, and adds the unique/index constraints. |
| `004_retire_dev_pin.sql` | **Required to finish PIN removal.** Revokes browser EXECUTE on the old PIN/OTP functions and table privileges, without dropping tables or records. |

`003_platform.sql` is additive and does not touch `site_content` or any original
record. It is safe to re-run (`if not exists`), and its rollback block drops only
the registration table. `004_retire_dev_pin.sql` is non-destructive and safe to
re-run; it preserves the old records for audit and export.

After applying them, verify:

```sql
select relrowsecurity
  from pg_class
 where oid = 'public.hackathon_registrations'::regclass;
-- expect: true

select policyname
  from pg_policies
 where schemaname = 'public'
   and tablename = 'hackathon_registrations';
-- expect: zero rows. A policy would expose personal data.

select p.oid::regprocedure,
       has_function_privilege('anon', p.oid, 'EXECUTE') as anon_can_execute
  from pg_proc p
  join pg_namespace n on n.oid = p.pronamespace
 where n.nspname = 'public'
   and p.proname in (
     'dev_throttle', 'store_dev_otp', 'approve_dev_request',
     'reject_dev_request', 'verify_dev_otp', 'request_status',
     'redeem_dev_pin', 'list_dev_access_requests', 'verify_dev_pin'
   );
-- expect: anon_can_execute = false on every row.
```

The `lab-assets` Storage bucket must allow the server-side upload path. The
server's folder allowlist already includes `projects` and `hackathons`; if your
Storage policies are folder-scoped, add those two prefixes alongside the existing
`experiments` and `site` folders.

Registration records are personal data. The deployed site never lists them: the
GET route returns `403 registrations_private` unless it is running on the local
development server. Export them with:

```bash
npm run export:registrations
# or: node scripts/export-registrations.mjs path/to/export.csv
```

The script reads `SUPABASE_URL` and `SUPABASE_SERVICE_ROLE_KEY` on the trusted
machine, writes a CSV, and never sends the key to a browser.

### Environment variables

The full annotated list is in `.env.example` and `.env.local.example`.

| Variable | Required | Where | Purpose |
| --- | --- | --- | --- |
| `VITE_SUPABASE_URL` | for live content | browser | Supabase project URL |
| `VITE_SUPABASE_ANON_KEY` | for live content | browser | Publishable/anon key; read-only under RLS |
| `SUPABASE_URL` | for writes | server | Supabase project URL |
| `SUPABASE_SERVICE_ROLE_KEY` | for writes | server | Service-role key; never expose to the browser |
| `ALLOWED_ORIGIN` | recommended | server | Exact origin allowed to POST content/uploads |
| `CONTENT_WRITE_TOKEN` | optional | server | Extra shared secret for a proxy/firewall |
| `MODULE_FILE_MAX_MB` | optional | server | Per-file ceiling for module learning materials, in MB (default 100) |

`DEV_PIN` and `DEV_ACCESS_SECRET` have been removed. Only `VITE_*` values reach
the browser. The service-role key is read by the serverless handlers at request
time and never returned in a response.

### Verification

```bash
npm run build                 # production bundle
npm run dev -- --port 5199
node scripts/smoke.mjs        # 42 route, navigation, access and CRUD checks
node scripts/verify-responsive.mjs  # 36 checks: 9 routes x 4 widths
node scripts/verify-registration-privacy.mjs  # 9 server/privacy checks
node scripts/verify-schema.mjs # 11 migration/RLS checks in in-memory PGlite
node work/verify-asset-upload.mjs   # 246 upload-handler checks
node work/verify-write-endpoint.mjs # 55 content-write handler checks
node work/verify-module-materials.mjs # 50 module upload/edit/download checks
node work/verify-subject-platform.mjs # 35 subject creation, isolation and CRUD checks
```

The suites record console errors and uncaught exceptions. At the time of writing
they pass **42/42**, **36/36**, **9/9**, **11/11**, **246/246**, **55/55**,
**50/50** and **35/35** with **0 console errors and 0 page errors** against a local
checkout with no Supabase credentials. The handler suites run the real upload and
content-write code with an injected `fetch`, and the module-materials suite
intercepts the network; none of them touch live Storage or a live database. The
subject-platform suite creates a temporary third subject in its own browser
profile, verifies every section, then deletes it.

The detailed results and the honest list of what still depends on live
infrastructure are in [`docs/testing-report.md`](docs/testing-report.md) and
[`docs/feature-status.md`](docs/feature-status.md).

---

## The flow

| # | View | Route |
|---|------|-------|
| 1 | Dashboard — university header, search, catalogue, student ID card | `/` |
| 2 | Experiment preview — 10 s hover-to-play clip, name, **Overview** call to action | `/experiments/:id/preview` |
| 3 | Experiment overview — clip, section list, resources, summary | `/experiments/:id/overview` |
| 4 | Section detail — video, explanation, code, result | `/experiments/:id/sections/:sectionId` |
| 5 | Not found | any unknown path |

Back button, Home button and a breadcrumb trail sit in a sticky context bar on
every view, and every transition is client-side — the document is never
reloaded.

---

## Editing the content

Two files hold everything a maintainer is likely to change.

### `src/config/site.js`

Institutional copy and the student identity card:

```js
subjectCode: '[ SUBJECT CODE ]',   // used by the Lab page and mobile drawer

export const STUDENT = {
  photo: null,          // null -> built-in photo placeholder
  name: 'Your Name',
  idNumber: 'Your ID',
  section: 'Your Section',
  faculty: 'Data Science',
  profession: 'Student',
}
```

The five fields render in the order defined by `STUDENT_FIELDS`.

### `src/data/experiments.js`

One object per experiment drives every view. Adding a lab experiment is a
data-only change — append a record to `RAW_EXPERIMENTS`.

```js
{
  id: 'exp-01',
  experimentNumber: 1,
  experimentName: 'Exploratory Data Analysis on a Retail Sales Dataset',
  shortName: 'Exploratory Data Analysis',
  tagline: '…',
  previewVideo: '/media/preview-exp-01.mp4',   // .mp4; .webm is derived
  previewPoster: '/media/preview-exp-01.jpg',
  overview: { lead, dataset: { name, description, fields[] }, highlights[], outcomes[], tools[] },
  sections: [
    {
      id: 'implementation',
      sectionTitle: 'Implementation',        // letter is derived: A, B, C…
      video: '/media/lesson-detail.mp4',      // omit to inherit previewVideo
      description: '…',
      blocks: [ /* p | list | steps | note | table */ ],
      code: '…', codeLanguage: 'python', codeFileName: '01_eda.py',
      output: '…', outputLabel: 'Console output',
    },
  ],
  youtubeVideoId: null,                       // set to embed; null shows a notice
  youtubeLink: 'https://www.youtube.com/watch?v=…',
  githubLink: 'https://github.com/…',
  summary: ['…'], takeaways: ['…'],
  tags: ['eda', 'pandas'],
}
```

Section letters are **dynamic**: they are generated from array position, so
inserting a section renumbers every letter after it automatically. Nothing in
the components hardcodes a letter, a section count or a page path.

---

## Media

Recordings are supplied as two renditions of the same clip; the `<video>`
element plays the first it can decode.

| Format | Codec | Why |
|--------|-------|-----|
| `.mp4` | H.264 High, yuv420p, 1280×720 | Hardware-decoded everywhere; the only option Safari understands |
| `.webm` | VP9 | Open-codec fallback for builds without H.264 |

Placeholders ship in `public/media/`. Swap in real recordings by replacing the
files, or point `previewVideo` / `sections[].video` at new paths. Video sources
are **never requested until the card approaches the viewport**, and previews use
`preload="metadata"`, so a full catalogue does not pull every clip at once.

To regenerate the placeholders:

```bash
pip install imageio-ffmpeg          # bundles an ffmpeg binary
python work/extract_logo.py         # rebuild public/assets/mbu-logo.png
python work/make_videos.py          # rebuild public/media/*
```

The logo in `public/assets/mbu-logo.png` is the supplied MBU artwork
(278 × 143), extracted from the source screenshot with every logo pixel kept
byte-for-byte and only the flat page background repainted to white — no
re-drawing, re-lettering or colour-shifting.

---

## Editing

There is no mode to switch on. Editing is reached by asking for one specific thing,
and there are three ways to ask:

| Where | What it opens |
|-------|---------------|
| **+ ADD** above the catalogue | The experiment management panel: every existing experiment with **Edit** and **Delete**, plus **+ Add new experiment** |
| **⋮** on the student ID card | The student editor |
| **Site settings** in `/developer` | The site content editor, with the site-wide tools below it |

Experiment cards and part rows carry no menu. They are the most-clicked things on
the page, and a control on them would be paid for by every reader in the tab order
and in the accessibility report; the catalogue is managed in one place instead.

**+ ADD creates nothing.** One click opens the list. Creating a new experiment is a
separate, explicit step from inside it, and that editor is a blank form until it is
saved: no record, no card, no count, no insert. Closing it — with **Cancel**, or with
Escape — leaves the catalogue exactly as it was. Only **Save** creates one, and it
is appended, so it takes the next experiment number.

### What can be managed

| Editor | Capabilities |
|--------|--------------|
| **Experiments** | Add, edit, delete, reorder. Edit name, short name, tagline, tags, overview, objectives, outcomes, tools, summary, takeaways, dataset, preview video/poster, YouTube URL, GitHub URL. Add, edit and delete **parts**, each with title, summary, description, its own **video**, its own **dataset files**, **code**, language, file name and result. Add, edit and delete **videos** with a title and description. |
| **Students** | Add, edit, delete. Edit the five existing fields, plus LinkedIn and GitHub URLs, and upload, replace or remove the photo. Choose which student is displayed on the card. |
| **Site** | Edit the institutional copy that already exists: university name, displayed university name, laboratory name, displayed laboratory name, subject code label, subject code, location and the portal label. Replace or remove the logo. Plus the site-wide tools: where the content is stored, JSON export, and restore the original content. |

### Editing existing page text

The text already on the page is editable. **Developer Mode → Site settings**
opens the site editor:

```
Sankararamam, Nellore, Andhra Pradesh, India   ->   Tirupati, Andhra Pradesh, India
```

The components that render these values were not restructured — they read the
same keys, now sourced from the content store instead of the frozen constant.

### Validation and save feedback

- Student name, ID number, section, faculty, profession and experiment title
  cannot be empty; Save stays disabled until the form is valid.
- YouTube and GitHub fields are checked for URL format.
- Part titles must be unique within an experiment.
- Uploads accept images only.
- Summary, description, code and result fields are multi-line with no length cap.

Every save reports its outcome — **✓ Changes saved successfully** or
**✕ Failed to save changes** — and a failed write is never presented as a
success. A browser warning also appears if you reload the page with unsaved
edits in progress.

### How a save and an upload reach Supabase

```
content    browser ──POST /api/content──▶ function ──service_role──▶ site_content
uploads    browser ──POST /api/upload────▶ function ──service_role──▶ lab-assets
                   ──PUT  /api/upload/blob─▶        (bytes forwarded)
           browser ──PUT  signed grant ───────────▶ lab-assets   (only > 4 MB)
```

`POST /api/upload` grants permission to write **one** file and returns the path the
**server** chose — the browser names a folder, never a path. The bytes then follow by
whichever route the server picked:

| | Route | Browser touches `lab-assets`? |
|---|---|---|
| Up to ~4 MB | **proxy** — bytes go to the function, which forwards them | **No** |
| Above ~4 MB | **signed** — the server mints a 2-minute, single-path Storage grant | Yes, but only with that grant |

The split exists because a Vercel Function rejects a request body over about 4.5 MB
while this app's own part-video field accepts 50 MB. A pure proxy could not upload a
part video at all. The signed grant is a bearer token for **one object path, for two
minutes**, issued by the server and unusable for anything else — which is what makes a
50 MB clip possible without putting a service-role key in a browser.

Everything else — every image, every CSV, every PDF, and every removal — is proxied, so
in practice the browser does not contact Storage at all.

### How a save reaches Supabase

**The browser never writes to the database.** A save posts the document to
`/api/content`, a serverless function that holds the service-role key and performs
the upsert:

```
browser  ──POST /api/content──▶  serverless function  ──service_role──▶  Supabase
        (publishable key)         (service-role key)                     site_content
```

The publishable key that ships in the bundle can read. It cannot write, and it never
had the credential to. The service-role key **bypasses** Row Level Security, which is
precisely why it lives in the function's environment and appears nowhere else — it is
read from `process.env` at request time, is never logged, and is never returned in a
response.

A save needs no user account: the server holds the credential. **Developer Mode has
no PIN or token gate**, so a save is available to anyone who can reach the endpoint.
That is deliberate, and it makes the endpoint the trust boundary.

| | Reads | Writes |
| --- | --- | --- |
| Path | PostgREST, publishable key | `POST /api/content`, then the server |
| Who may do it | Everyone, by design | The server, on behalf of anyone who can reach the endpoint |
| Holds the credential | No | Yes — server-side only |

### Security

**Developer Mode is open by design.** `src/pages/DeveloperModePage.jsx` renders
directly; there is no unlock screen, no PIN state, no signed token and nothing in
`sessionStorage` or `localStorage` that represents access. The old PIN modules,
`/api/dev-access` and the `DEV_PIN` / `DEV_ACCESS_SECRET` variables have been
removed. Drafts stay visible only in Developer Mode because public pages read the
`published*` selectors, not because the page is locked.

The open page is layered on top of the original protections rather than replacing
them:

**The database is closed.** Row Level Security is unchanged. An anonymous write with
the publishable key is refused, exactly as before — `verify-write-protection.mjs`
performs that write and requires the `401`. The browser makes no direct write at all,
which the same suite requires by recording every attempt.

**The endpoint is the trust boundary.** Anything that can reach `/api/content` can
store a document. Opening Developer Mode does not grant a credential, but it does
mean the write surface must be protected at the edge if the deployment is public. It
is hardened accordingly —

| Control | What it does |
| --- | --- |
| `ALLOWED_ORIGIN` | A browser cannot forge `Origin`, so this stops another site driving the endpoint through a visitor. Off by default; a wrong guess would break the site rather than protect it. |
| `CONTENT_WRITE_TOKEN` | Optional extra shared secret in `x-content-write-token`, for a deployment behind Vercel Firewall or a proxy that injects a header the public cannot set. It is not a Developer Mode gate and the browser never needs to hold it. |
| Rate limiting | 30 writes a minute per address, per instance. Bounds a runaway loop. |
| Validation | Method, size (2 MB), JSON, and document shape are all checked before anything reaches Supabase. |
| Failure honesty | A misconfigured deployment answers `503` and names the missing variable. A refused write is reported as a refusal, never as a save. |

The private hackathon registrations list does not rely on the open page: the GET
route returns `403 registrations_private` whenever `NODE_ENV=production`, and the
records are read only through the service-role key on the server. On the local
development server the list is available so an editor can work without a deployment.

If you need stronger than that, put something in front of `/developer` and `/api/*` —
Vercel Deployment Protection, Firewall, or university SSO — rather than reintroducing
a PIN in this code.

`grep` the built `dist/assets/*.js` for a service-role key, a secret, or an
administrator address and you find none of them. The suite asserts it on every run.

The SQL that records who last saved is shown in
**Developer Mode → Site settings → Editing security**, so nobody has to guess it.

### Numbering and letters are automatic

Experiment numbers come from list position, so deleting `EXPERIMENT 02` leaves
`01` and `02` — never a gap. Section letters (A, B, C …) are generated the same
way. Reordering changes which experiment each number belongs to.

### How edits persist

**Supabase is the source of truth.** Content is one JSON document in a single
row of `public.site_content` (`id = 'main'`), so an edit made on one device
appears for every visitor. The document shape is unchanged — this is still the
same data the site already used, just moved out of the browser.

`localStorage` is demoted to a **read cache**, which buys two things:

1. **Instant first paint.** The page renders from cache immediately and swaps in
   the shared copy when it arrives — no spinner, no layout shift.
2. **Resilience.** Supabase's Free plan pauses a project after a week of
   inactivity, so the site still renders while paused. You are told the save did
   not reach the database rather than being left to believe it did.

The original experiments and student remain the seed data, so a first-time
visitor sees the full original site until the first save is published.

### Configuration

A save needs the server configured. These are **Vercel environment variables**
(Project → Settings → Environment Variables), and they are **not** `VITE_` prefixed —
that prefix is what would put them in the browser bundle:

| Variable | Required | What it is |
| --- | --- | --- |
| `SUPABASE_URL` | **yes** | Project URL. |
| `SUPABASE_SERVICE_ROLE_KEY` | **yes** | The service-role key. Bypasses RLS; server-side only. |
| `ALLOWED_ORIGIN` | recommended | Exact origin allowed to POST, e.g. `https://yoursite.vercel.app`. |
| `CONTENT_WRITE_TOKEN` | optional | Extra shared secret in `x-content-write-token`. |

A missing required variable makes the endpoint answer **503** and the site say so
plainly — it never pretends to have saved. Nothing else is needed: no `vercel.json`,
no framework change, no build setting. Vercel serves `api/*.js` as serverless
functions automatically, and the project builds with `npm run build` as before.

For local development, put the same values in `.env` (git-ignored). Vite reads
un-prefixed variables on the server only.

The frontend needs two `VITE_` variables, unchanged:

`.env` (git-ignored; copy `.env.example`):

```
VITE_SUPABASE_URL=https://<project-ref>.supabase.co
VITE_SUPABASE_ANON_KEY=<publishable / anon key>
```

Only the **publishable** key. The `service_role` key bypasses RLS and must never
reach a `VITE_*` variable or the bundle. Missing values degrade to cache-only
mode with a visible warning rather than crashing the site.

Vite reads `.env` at startup, so **restart the dev server** after editing it.

### One-time migration

Existing per-browser content is **not** deleted and **not** pushed
automatically — overwriting a newer shared document would destroy changes made
from another device. **Data → Migrate to Supabase** publishes the local copy once,
and is only offered when local content has never been confirmed against
Supabase.

### Photos and files

Images go to the `lab-assets` Storage bucket and only the **URL** is stored in
the content document — never base64. Each upload gets a unique filename so a
replacement cannot overwrite an existing photo. Photos are resized in the
browser to 480×640 JPEG first, which takes a 4 MB phone photo down to 40–90 KB.

Anonymous uploads to that bucket are refused (verified: `403`, storage RLS).
Videos are **not** uploaded — the Free plan caps a single file at 50 MB. Use
YouTube links instead.

### One schema check worth running once

Run this in the Supabase SQL Editor — it is also shown in
**Developer Mode → Site settings → Editing security**:

```sql
-- Optional, but recommended: records who last saved.
-- The server fills this in, so the column is all that is needed.
-- If it is absent the save still works - the server retries without it.
alter table public.site_content add column if not exists updated_by text;
```

Nothing else needs running. There is no admin account to register and no
`is_admin()` to satisfy, because the browser does not authenticate: the serverless
function performs the write with the service-role key, which RLS does not apply to.

The anonymous **read** policy on `site_content` should stay as it is — it is what
lets every visitor see the catalogue without credentials.

### Where the code lives

```
src/store/
  contentStore.js      seed data, persistence, mutations, derived views
  ContentContext.jsx   provider + useExperiments / useExperiment / useActiveStudent
src/components/ContextMenu.jsx   the reusable three-dot menu (student card)
src/styles/context-menu.css      its placement, panel and touch target sizes
src/components/dev/    the panel, the three editors, confirm dialog, form fields
src/lib/youtube.js     URL parsing and placeholder-URL detection
src/lib/imageResize.js browser-side downscaling before storage
src/styles/dev.css     built entirely from the existing design tokens

server/contentWrite.js THE content-write rules, and the Supabase call.
server/assetUpload.js  THE upload rules: the folder allowlist, the size ceilings,
                        the content types, and the proxy-versus-signed decision.
                        The allowlist lives here because a folder a browser may
                        write is a permission, and permissions belong server-side.
api/content.js         Vercel function for the content endpoint
api/upload.js          Vercel function for the upload endpoint
vite.config.js         mounts both handlers in development
```

The handlers are written once. The `api/*.js` files adapt them for Vercel and the
Vite plugin adapts them for `npm run dev`, so what the suites exercise locally is the
code that runs in production rather than a lookalike of it.

The seven existing consumers of experiment data now read from the store instead
of the frozen constant. Their rendering logic is unchanged — the store returns
the same derived shapes, so pages, cards, the code block and the ID card all work
exactly as before.

### Links with no value are hidden

The seed data ships template URLs such as `.../watch?v=REPLACE_WITH_VIDEO_ID`.
These are recognised as placeholders: the YouTube block and the GitHub link do
not render at all until a real URL is entered, so students never see a broken
player or a dead link.

---

## Verification

These suites ship with the original laboratory. They run against the dev server,
answer every request from a local fixture, and capture every write rather than
sending it, so none of them can read or damage the live row.

```bash
npm run dev                        # in one terminal, port 5173
$env:BASE_URL = "http://localhost:5173"

node work/verify.mjs                        # 159 - the original site, end to end
node work/verify-features.mjs               #  62 - editor features, Done gate
node work/verify-features2.mjs              #  82 - save, uploads, regression checks
node work/verify-contextual-editing.mjs     # 140 - the menus, and what is not there
node work/verify-editing.mjs                #  80 - student, site, no-auth, restore
node work/verify-site-editing.mjs           #  44 - site content end to end
node work/verify-experiment-management.mjs  #  59 - the + ADD flow, item by item
node work/verify-write-protection.mjs       #  48 - no auth at all; the write is server-side
node work/verify-write-endpoint.mjs         #  23 - the real content-write handler
node work/verify-asset-upload.mjs           #  62 - the real upload handler
node work/verify-datasets-add-code.mjs      # 135 - datasets, playground, upload path
node work/verify-part-videos.mjs            #  63 - per-part video, end to end
node work/verify-storage-rls.mjs            #  40 - what the app requests of Storage
node work/verify-dev-responsive.mjs         # 216 - every surface at 4 widths
node work/verify-manual.mjs                 #  15 - the manual checklist, executable
node work/a11y.mjs                          # axe-core, WCAG 2.1 A + AA
node work/verify-migration-behaviour.mjs    #  37 - the one-time migration
```

The counts below are the original green baseline — **1,258 checks, no WCAG 2.1 A/AA
violations** — from before the platform shell was added. They are not the gate for
the new home page and navigation: parts of those surfaces changed by design, and two
`verify.mjs` expectations are data-dependent. The platform gate is
`scripts/smoke.mjs`; see [`docs/testing-report.md`](docs/testing-report.md). Every
original suite still prints the escape guard — `ESCAPES: []` — which is the harness
refusing anything that tried to reach the real project.

`work/verify-experiment-management.mjs` is the one that pins the `+ ADD` contract.
It asserts against the document the database is being asked to hold rather than
against the screen, because the failure it guards against is a record appearing
before Save and the screen is only a symptom of that.

Two suites cover the write path, at different levels on purpose.

`work/verify-write-endpoint.mjs` runs `server/contentWrite.js` — the real handler,
the one that ships — with an injected `fetch` instead of a network. It proves the
decision-making: a valid document is stored with the service key, a foreign origin
is refused, a missing deployment answers 503 rather than pretending, an oversized or
malformed body is refused, a burst is rate limited, a table without `updated_by` still
saves, and **the service key never appears in a response**.

`work/verify-asset-upload.mjs` does the same for uploads, covering the parts that
matter most for safety: the browser cannot choose a path, a traversal or a
foreign-folder path is refused, the signed grant is a grant and never the service key,
removal only reaches an allowed folder, and the service key appears in no response.

`work/verify-write-protection.mjs` proves the browser side, in a real browser. That a
save reaches the server and is reported as saved only after the server confirms it;
that a refused write is never dressed up as a success; that the browser makes **no
direct write to the database and no direct write to Storage**; that a dataset and a
video both upload through the endpoint; and that an anonymous write with the
publishable key taken off the wire is refused — for the table *and* for the bucket.
The bundle scan runs here too, so a service key in `dist` fails the suite.

`work/verify-manual.mjs` is the fifteen-point checklist from the brief as something
you can just run, ending in `ESCAPES: []`.

Screenshots land in `work/shots*/`.

`work/verify-migration.mjs` is separate: it applies every file in
`supabase/migrations/` to a throwaway local PGlite database and prints the policy
list it ends up with. It never connects to Supabase.

The original write-dependent checks do not need Supabase credentials. Their harness
answers the token, user, sign-out, storage and content endpoints itself, so a save is
genuinely exercised end to end — and `verify-write-protection.mjs` then repeats the
important half with no developer token to prove the refusal is real rather than
stubbed. Those suites predate the platform, so the current gate is
`scripts/smoke.mjs`, `scripts/verify-responsive.mjs`,
`scripts/verify-registration-privacy.mjs` and `scripts/verify-schema.mjs`, with the
results recorded in [`docs/testing-report.md`](docs/testing-report.md).

Verified live against Supabase before this change:

| Check | Result |
| --- | --- |
| Anonymous read of `site_content` | `200` |
| Anonymous **write** of `site_content` | `401` — RLS enforced |
| Anonymous **upload** to `lab-assets` | `403` — storage RLS enforced |
| `service_role`, secret or administrator address in built bundle | absent |

> The storage policies for `experiments/part-datasets/` have not been read from the
> live project. Policies live in the platform's `storage` schema and in no file in
> this repository, so what the suite checks is the behaviour it can observe from
> outside. To read them directly:
>
> ```sql
> select policyname, cmd, roles from pg_policies
>  where schemaname = 'storage' and tablename = 'objects';
> ```

> Note: Playwright's Chromium ships without proprietary codecs, so it decodes
> the VP9 renditions rather than H.264. That is a property of the test browser,
> not of the site — Safari and hardware-decoding Chrome use the MP4.

---

## Design system

Tokens live in `src/styles/tokens.css`; the palette is sampled from the
official logo.

| Token | Value | Use |
|-------|-------|-----|
| `--mbu-red` | `#d11a22` | Institutional primary, focus rings, accents |
| `--mbu-gold` | `#ffcd0d` | Decorative accent on dark surfaces only |
| `--navy-800` | `#071228` | Dark surfaces, code background |
| `--ink-400` | `#5a6b85` | Muted body text (5.0:1 on canvas) |
| `--canvas` | `#f4f6fb` | Page background |

Typography is Playfair Display (institutional), Inter (interface) and JetBrains
Mono (code), each with a full system fallback stack so the portal degrades
gracefully when offline.

Code-block colours were checked against WCAG rather than eyeballed — the gutter,
line counts and comments all clear 4.5:1 against their backgrounds.

---

## Structure

```
public/
  assets/mbu-logo.png        official logo
  media/                     placeholder clips (mp4 + webm + poster)
  favicon.png                emblem, cropped from the official logo
src/
  config/site.js             institutional copy + student placeholders
  data/experiments.js        the experiment model, selectors, section letters
  components/                presentational components
  pages/                     one file per view
  hooks/                     clipboard, in-view, focus trap, shortlist
  lib/                       syntax highlighting, text formatting
  styles/                    tokens → base → components → media → pages
work/                        asset generators and verification suites
```

## Notes for maintainers

- **Client-side routing** needs a server rewrite to `index.html` so deep links
  resolve. `vite preview` already does this; a static host needs the usual
  "try files, then fall back to index.html" rule.
- **Modals are portalled to `<body>`** deliberately. The route-transition
  wrapper animates its `transform`, and any transformed ancestor becomes the
  containing block for `position: fixed` children — a drawer rendered in place
  would scroll with the page instead of pinning to the viewport.
- **No icon library.** Icons are inline SVG on one 24×24 grid, inheriting
  `currentColor`: no extra request, no flash of unstyled glyph.
- **`prefers-reduced-motion`** is honoured globally.
