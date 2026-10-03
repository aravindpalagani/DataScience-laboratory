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

## Developer Mode

A small toggle sits in the bottom-right corner. While it is **off** the site is
byte-for-byte the original experience and nothing is written to storage.

While it is **on**, a banner appears on each page with a **Manage content**
button that opens the editor, plus small edit/delete affordances. The panel has
three tabs.

### What can be managed

| Tab | Capabilities |
|-----|--------------|
| **Experiments** | Add, edit, delete, reorder. Edit name, short name, tagline, tags, overview, objectives, outcomes, tools, summary, takeaways, dataset, preview video/poster, YouTube URL, GitHub URL. Add, edit and delete sections, each with title, description, **code**, language, file name and result. Add, edit and delete **videos** with a title and description. |
| **Students** | Add, edit, delete. Edit the five existing fields and upload, replace or remove the photo. Choose which student is displayed on the card. |
| **Site Text** | Edit the institutional copy that already exists: university name, displayed university name, laboratory name, displayed laboratory name, subject code label, subject code, location and the portal label. Replace or remove the logo. Optional PIN. |
| **Data** | Storage usage, JSON export, and restore the original content. |

### Editing existing page text

The text already on the page is editable. In Developer Mode an **Edit text**
button appears inside the university header card, which opens the Site Text tab:

```
SUBJECT CODE: [ SUBJECT CODE ]   ->   SUBJECT CODE: DS401
```

The components that render these values were not restructured — they read the
same keys, now sourced from the content store instead of the frozen constant.

### Validation and save feedback

- Student name, ID number, section, faculty, profession and experiment title
  cannot be empty; Save stays disabled until the form is valid.
- YouTube and GitHub fields are checked for URL format.
- Section titles must be unique within an experiment.
- Uploads accept images only.
- Summary, description, code and result fields are multi-line with no length cap.

Every save reports its outcome — **✓ Changes saved successfully** or
**✕ Failed to save changes** — and a failed write is never presented as a
success. A browser warning also appears if you reload the page with unsaved
edits in progress.

### Requesting access to Developer Mode

Clicking **Developer Mode** no longer prompts for a PIN. It opens an in-page
card and the flow is:

```
email address
  -> six-digit code emailed to it      (proves you control the address)
  -> access request queued for the administrator
  -> administrator approves
  -> a PIN is generated and emailed to you
  -> you enter that PIN in the same card
  -> Developer Mode opens
```

Each arrow is a separate server decision. Nothing unlocks until Postgres says
so, and a PIN that is wrong, expired, belonging to a rejected request, or
already redeemed is refused there - the browser has no way to override any of
them.

**Where each piece lives**

| Piece | Where | Why |
| --- | --- | --- |
| Email + OTP + approved-PIN steps | `src/components/dev/DevAccessCard.jsx` | The card, built from existing `.dev-*` classes |
| Calls and error wording | `src/lib/devAccess.js` | No secret is ever held here |
| Admin approve/reject queue | `src/components/dev/DevAccessRequests.jsx` | Data tab, administrator sessions only |
| Tables, RPCs, RLS | `supabase/migrations/001_dev_access.sql` | Run once in the SQL Editor |
| Email delivery | `supabase/functions/dev-access/index.ts` | Postgres cannot send email |

**Why an Edge Function is required.** Sending the one-time code and the approved
PIN both need an outbound mail provider, and Postgres has no way to send email.
The function holds the provider key as a Supabase secret and is the only place
the generated PIN exists in plaintext: it is emailed and then discarded, so no
browser receives it and no function callable by a browser returns one. Approval
is deliberately routed through the function rather than called directly, which
is what makes that true by construction rather than by convention.

Codes and PINs are stored only as `crypt()` hashes, the same way `admin_pin`
already is, and RLS is enabled on every new table with no anonymous policy.

**Deployment**

```bash
# 1. Tables, functions and RLS
#    Paste supabase/migrations/001_dev_access.sql into the Supabase SQL Editor

# 2. Mail provider secret
supabase secrets set RESEND_API_KEY=re_... MAIL_FROM="MBU Lab <lab@yourdomain>"

# 3. The function
supabase functions deploy dev-access
```

Until step 3 is done the card still opens, validates input and rejects a wrong
PIN - only the email legs report that delivery is unavailable.

**The laboratory owner route.** The bottom of the card keeps the original
laboratory PIN, verified by the unchanged `verify_dev_pin()`. It exists so the
owner is never locked out by an email outage, and because it preserves the
behaviour that was already there. Remove that link from `DevAccessCard.jsx` if
you would rather the email flow were the only way in.

### Security

Developer Mode is guarded by two independent checks, and neither is a
front-end comparison.

| Check | What it does | Where it runs |
| --- | --- | --- |
| **Access** | Unlocks the editor interface | An approved PIN, or the laboratory PIN - both verified in Postgres |
| **Administrator session** | Authorises the actual write | Supabase Auth, enforced by Row Level Security |

Requesting access never grants the ability to save. Unlocking the interface and
being allowed to write remain two different gates, exactly as before.

The PIN is never compared in browser code and never appears in the bundle —
`grep` the built `dist/assets/*.js` for it and you will find nothing. A visitor
who copies the publishable key out of the bundle still gets read-only access,
because RLS decides what it can do.

Be clear-eyed about what a 5-digit PIN is: **100,000 combinations**, and a
published portal is findable. It deters casual and accidental edits from a
shared laboratory computer; it is not a security boundary. The account password
behind the session is what actually matters. Anyone with the password can bypass
the PIN entirely by signing in through the Supabase dashboard.

To change the PIN, run the `insert … crypt(…)` statement shown in
**Site Text → Developer Mode security**. The browser cannot change it by design.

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
**Site Text → Developer Mode security**:

```sql
-- Expect: t — is_admin() must recognise the signed-in account.
select public.is_admin() is_admin, 'palaganiaravind@gmail.com'::text signed_in_as;

-- Optional: records who last saved. The app retries without it if absent.
alter table public.site_content add column if not exists updated_by text;
```

`is_admin()` is the one that matters. If it does not list the administrator
email, sign-in succeeds but every write is refused by RLS with *"you are not
signed in as the administrator"* — the app reports this clearly rather than
failing silently.

### Where the code lives

```
src/store/
  contentStore.js      seed data, persistence, mutations, derived views
  ContentContext.jsx   provider + useExperiments / useExperiment / useActiveStudent
src/components/dev/    toggle, panel, editors, confirm dialog, form fields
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

Two suites ship with the project and were run against the production build.

```bash
npm run build
npm run preview                    # in one terminal

node work/verify.mjs                    # 161 checks - the original site
node work/verify-dev.mjs                # 66 checks - the Developer Mode flow
node work/verify-dev-full.mjs           # 64 checks - all 31 acceptance items
node work/verify-dev-responsive.mjs     # 72 checks - editor at 4 breakpoints
node work/a11y.mjs                      # axe-core, WCAG 2.1 A + AA
```

Set `BASE_URL` to target another origin (defaults to `http://localhost:4173`).

`work/verify.mjs` walks every route and asserts: no runtime errors, the logo
loads undistorted, the ID card field order, real-time search filtering and the
empty state, the ADD drawer and its viewport pinning, hover-to-play (starts on
hover, pauses and rewinds on leave), dynamic section letters, independent code
scrolling with pinned line numbers, copy-to-clipboard contents, back/home/
breadcrumb navigation, absence of horizontal overflow at 375/768/1280/1600, and
that navigation never reloads the document.

`work/verify-dev.mjs` runs the acceptance script from the brief in a real
browser: normal mode is clean, Developer Mode turns on, a student is added with
a real uploaded photo, everything survives a refresh, Experiment 04 is created
with summary/overview/code/links, it renders, it is edited, and it is deleted —
asserting that numbering becomes contiguous with no gap. It also confirms
Cancel does not delete, and that restore brings the original content back.

`work/verify-dev-responsive.mjs` checks the panel and editor at 375/768/1280/
1600: fits the viewport, no horizontal overflow, background scroll locked and
released, all tabs reachable.

`work/verify-dev-full.mjs` walks all 31 items from the brief's testing list:
mode on/off, editing every piece of site text, replacing the logo, student CRUD
with a real uploaded photo, experiment CRUD, overview and summary editing, code
editing, YouTube and GitHub links, video add/edit/delete, validation failures,
save confirmation, persistence across a refresh, deletion with confirmation and
contiguous renumbering, PIN protection, and confirmation that the original
navigation, search, section letters and code block still behave correctly.

All five suites need the dev server running (`npm run dev`, port 5173) and set
`$env:BASE_URL` accordingly.

**The write-dependent checks need administrator credentials.** Supabase refuses
writes without a signed-in session, so the suites split into an always-runnable
half and a half that requires:

```powershell
$env:ADMIN_PASSWORD = '<the Supabase auth password>'
node work/verify-dev.mjs
node work/verify-dev-full.mjs
```

Without it, the suites assert the guard — the sign-in prompt appears, a save is
refused with a clear message, and nothing reaches the database — then report the
skipped items instead of a wall of false failures. The PIN itself is supplied
automatically by the harness and lives nowhere in application source.

Screenshots land in `work/shots/` and `work/shots-dev/`.

Current status, unsigned: **161 + 17 + 12 + 72 = 262 checks pass, 0 failures**,
**0 WCAG 2.1 A/AA violations**. The remaining authenticated write/upload
items (3–31 of the acceptance list) are the one gap, and they need a password
this session never had.

Verified live against Supabase:

| Check | Result |
| --- | --- |
| `verify_dev_pin('<PIN>')` | `200 true` |
| `verify_dev_pin('11111')` | `200 false` |
| Anonymous read of `site_content` | `200` |
| Anonymous **write** of `site_content` | `401` — RLS enforced |
| Anonymous **upload** to `lab-assets` | `403` — storage RLS enforced |
| `service_role` in built bundle | absent |
| PIN literal in built bundle | absent |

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
