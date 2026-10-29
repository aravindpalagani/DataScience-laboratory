# MBU Data Science Laboratory

The official Data Science Laboratory portal for **Mohan Babu University** — a
multi-view React application covering the full flow from the university header
and experiment search, through previews and overviews, into per-section video,
code and results.

---

## Quick start

```bash
npm install
npm run dev        # development server  -> http://localhost:5173
npm run build      # production bundle   -> dist/
npm run preview    # serve the build     -> http://localhost:4173
```

Requires Node 18+ (developed and verified on Node 24).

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
subjectCode: '[ SUBJECT CODE ]',   // renders as "SUBJECT CODE: [ SUBJECT CODE ]"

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
| **⋮** in the footer, beside the subject code | The site content editor, with the site-wide tools below it |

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

The text already on the page is editable. The footer's **⋮ → Edit site
content** opens the site editor:

```
SUBJECT CODE: [ SUBJECT CODE ]   ->   SUBJECT CODE: DS401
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

That is what makes a save permanent without a sign-in step: there is no session to
hold, because the session is not what authorises a write any more. The server's
credential is.

| | Reads | Writes |
| --- | --- | --- |
| Path | PostgREST, publishable key | `POST /api/content`, then the server |
| Who may do it | Everyone, by design | Anything that can reach the endpoint |
| Holds the credential | No | Yes — server-side only |

### Security

**There is no authentication in the interface.** Not a PIN, not a Developer Mode, not
a sign-in form, not a password field. Press **+ ADD**, or a card's **⋮**, and the
editor opens; press **Save** and it is stored. Nothing is asked for, so there is
nothing in the page to find or defeat.

Two separate claims, which are easy to conflate and are both asserted in the tests:

**The database is closed.** Row Level Security is unchanged. An anonymous write with
the publishable key is refused, exactly as before — `verify-write-protection.mjs`
performs that write and requires the `401`. The browser makes no direct write at all,
which the same suite requires by recording every attempt.

**The endpoint is the trust boundary.** Anything that can reach `/api/content` can
store a document. That is the unavoidable consequence of "no sign-in UI": a browser
that can write without authenticating cannot be distinguished from anyone else. It is
hardened accordingly —

| Control | What it does |
| --- | --- |
| `ALLOWED_ORIGIN` | A browser cannot forge `Origin`, so this stops another site driving the endpoint through a visitor. Off by default; a wrong guess would break the site rather than protect it. |
| `CONTENT_WRITE_TOKEN` | An extra shared secret in `x-content-write-token`, for a deployment behind Vercel Firewall or a proxy that injects a header the public cannot set. |
| Rate limiting | 30 writes a minute per address, per instance. Bounds a runaway loop. |
| Validation | Method, size (2 MB), JSON, and document shape are all checked before anything reaches Supabase. |
| Failure honesty | A misconfigured deployment answers `503` and names the missing variable. A refused write is reported as a refusal, never as a save. |

If you need stronger than that, the answer is to put something in front of the
endpoint — Vercel Deployment Protection or Firewall — rather than to change this code.

`grep` the built `dist/assets/*.js` for a service-role key, a secret, or an
administrator address and you find none of them. The suite asserts it on every run.

The SQL that records who last saved is shown in
**⋮ → Edit site content → Editing security**, so nobody has to guess it.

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
**⋮ → Edit site content → Editing security**:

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
src/components/ContextMenu.jsx   the reusable three-dot menu (student, footer site menu)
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

Fifteen suites ship with the project. They run against the dev server, answer every
request from a local fixture, and capture every write rather than sending it, so
none of them can read or damage the live row.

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

**1,258 checks pass, 0 failures**, and no WCAG 2.1 A/AA violations. Every suite
prints the escape guard — `ESCAPES: []` — which is the harness refusing anything
that tried to reach the real project.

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

The write-dependent checks do not need credentials. The harness seeds a signed-in
session locally and answers the token, user, sign-out, storage and content
endpoints itself, so a save is genuinely exercised end to end — and
`verify-write-protection.mjs` then repeats the important half with **no** session
to prove the refusal is real rather than stubbed. There is no sign-in step anywhere,
so a seeded session is the only way to arrange one; it changes nothing about the
interface.

Verified live against Supabase before this change:

| Check | Result |
| --- | --- |
| Anonymous read of `site_content` | `200` |
| Anonymous **write** of `site_content` | `401` — RLS enforced |
| Anonymous **upload** to `lab-assets` | `403` — storage RLS enforced |
| `service_role` in built bundle | absent |
| PIN literal in built bundle | absent |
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
