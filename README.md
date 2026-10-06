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
| **⋮** on the institutional header card | The site content editor, with the site-wide tools below it |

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

The text already on the page is editable. The header card's **⋮ → Edit site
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

### Security

**There is no authentication in the interface.** Not a PIN, not a Developer Mode,
not a sign-in form, not a password field. Press **+ ADD**, or a card's **⋮**, and
the editor opens. Nothing is asked for, so there is nothing in the page to find,
defeat, or mistake for the real thing.

That is safe because it was never the prompt that authorised anything. A canonical
write is decided by **Row Level Security, in the database**:

| Where it happens | What it does |
| --- | --- |
| `saveRemoteState` | Refuses to **send** a write from a browser holding no session — so no unauthorised request is made at all |
| Row Level Security | Decides whether the write it is sent is accepted |

The consequence, stated plainly: **on a browser the database does not recognise, a
save does not reach it.** The edit still stands in that tab, and the panel says
exactly this — that nothing was sent, that other visitors will not see the change,
and that the change is being held rather than discarded. It never says "saved". A
write that is held is written out if that browser ever holds a session the database
accepts.

So removing the prompt did not remove the check, and the tests prove both halves: a
session-less browser sends nothing, and the identical flow on an accepted browser
does put the write on the wire.

`grep` the built `dist/assets/*.js` for a service-role key, a secret, or an
administrator address and you will find none of them. A visitor who copies the
publishable key out of the bundle still gets read-only access, because RLS decides
what it can do.

The SQL that connects an account to `is_admin()` is shown in
**⋮ → Edit site content → Editing security**, so nobody has to guess it. The
browser cannot change it, by design.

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

### Two schema checks worth running once

Run these in the Supabase SQL Editor — they are also shown in
**⋮ → Edit site content → Editing security**:

```sql
-- Expect: t — is_admin() must recognise the signed-in account.
select public.is_admin() is_admin, 'palaganiaravind@gmail.com'::text signed_in_as;

-- Optional: records who last saved. The app retries without it if absent.
alter table public.site_content add column if not exists updated_by text;
```

`is_admin()` is the one that matters. If it does not list the account behind the
session, that browser's writes are refused by RLS — and the app reports that plainly
rather than failing silently, or worse, appearing to have saved.

### Where the code lives

```
src/store/
  contentStore.js      seed data, persistence, mutations, derived views
  ContentContext.jsx   provider + useExperiments / useExperiment / useActiveStudent
src/components/ContextMenu.jsx   the reusable three-dot menu (student, site)
src/styles/context-menu.css      its placement, panel and touch target sizes
src/components/dev/    the panel, the three editors, confirm dialog, form fields
src/lib/youtube.js     URL parsing and placeholder-URL detection
src/lib/imageResize.js browser-side downscaling before storage
src/styles/dev.css     built entirely from the existing design tokens
```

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
node work/verify-write-protection.mjs       #  42 - no auth at all, and the write is protected
node work/verify-datasets-add-code.mjs      # 135 - datasets, playground, upload path
node work/verify-part-videos.mjs            #  63 - per-part video, end to end
node work/verify-storage-rls.mjs            #  40 - what the app requests of Storage
node work/verify-dev-responsive.mjs         # 216 - every surface at 4 widths
node work/verify-manual.mjs                 #  15 - the manual checklist, executable
node work/a11y.mjs                          # axe-core, WCAG 2.1 A + AA
node work/verify-migration-behaviour.mjs    #  37 - the one-time migration
```

**1,126 checks pass, 0 failures**, and no WCAG 2.1 A/AA violations. Every suite
prints the escape guard — `ESCAPES: []` — which is the harness refusing anything
that tried to reach the real project.

`work/verify-experiment-management.mjs` is the one that pins the `+ ADD` contract.
It asserts against the document the database is being asked to hold rather than
against the screen, because the failure it guards against is a record appearing
before Save and the screen is only a symptom of that.

`work/verify-write-protection.mjs` exists because removing every prompt is exactly
the change that has to be proved safe. Removing a prompt does not remove a check, so
it proves the check is Row Level Security: on a browser holding no session, a save
puts nothing on the wire at all; on one the database accepts, the identical flow
does store. Both halves are asserted, on the same interface, because that is what
shows the prompt was never the thing doing the protecting.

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
