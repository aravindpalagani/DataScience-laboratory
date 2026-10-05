import { readFileSync } from 'node:fs'
import { join } from 'node:path'

/**
 * A complete, self-contained content document for tests to serve.
 *
 * WHY A FIXTURE AND NOT THE LIVE ROW
 * ---------------------------------
 * The tests must not read or write the real `site_content` row:
 *
 *   - reading it makes the suite depend on whatever production happens to hold,
 *     which stops being reproducible the moment an experiment is added;
 *   - writing to it destroys real content. That has already happened once: a
 *     suite performed a Developer Mode Save against the live row and replaced the
 *     catalogue with a test experiment.
 *
 * So `serveFixture` answers the content GET with this document, and `captureWrites`
 * answers the write with a local copy. Nothing reaches the database, and every
 * assertion below is about the application's behaviour rather than about whatever
 * production currently contains.
 *
 * Three experiments with different part counts, so "N parts" is genuinely varied:
 * exp-03 has 4 parts, exp-02 has 3, exp-01 has 2.
 *
 * The ids and names deliberately MATCH the seed catalogue in src/data/experiments.js.
 * That lets the older suites keep asserting against exp-01 and its real titles
 * while reading their content from here, so protecting production costs no coverage.
 */

const YT = [
  'dQw4w9WgXcQ', 'aqz-KE-bpKQ', '9bZkp7q19f0', 'kJQP7kiw5Fk',
  'fJ9rUzIMcZQ', 'JGwWNGJdvx8', 'hT_nvWreIhg', 'OPf0YbXqDm0',
]

/** Clips that ship with the app, so they really load in a browser. */
const BUNDLED_CLIPS = [
  '/media/preview-exp-01.mp4',
  '/media/preview-exp-02.mp4',
  '/media/preview-exp-03.mp4',
]

/** A bucket-shaped URL, so download links and `download` names behave realistically. */
const bucket = (folder, name) =>
  `https://fixture.invalid/storage/v1/object/public/lab-assets/${folder}/${name}`

/** A dataset descriptor, exactly as the app stores one. */
export function dataset(name, size = 2048) {
  return {
    url: bucket('experiments/part-datasets', name),
    name,
    size,
    path: `experiments/part-datasets/${name}`,
  }
}

/** A part's own video, alternating YouTube and a stored clip. */
export function partVideo(index) {
  return index % 2 === 0
    ? {
        kind: 'youtube',
        url: `https://www.youtube.com/watch?v=${YT[index % YT.length]}`,
        youtubeVideoId: YT[index % YT.length],
        title: `Part video ${index + 1}`,
      }
    : {
        kind: 'file',
        /*
         * A clip that actually exists in public/media, so the browser can load
         * and play it. A fabricated host would make the hover test meaningless:
         * the element would report "playing" while advancing zero frames.
         */
        url: BUNDLED_CLIPS[index % BUNDLED_CLIPS.length],
        title: `Part recording ${index + 1}`,
        fileName: `part_${index + 1}.mp4`,
        path: `experiments/part-videos/part_${index + 1}.mp4`,
        size: 1024 * (index + 1),
      }
}

/* The seed's own section ids, so a URL asserted against the seed still resolves
   here: /sections/implementation must mean the same part. */
const SECTION_IDS = [
  'introduction', 'objective', 'requirements', 'procedure',
  'implementation', 'result', 'conclusion',
]

/**
 * One part, with code, a video and a dataset list.
 *
 * `video: false` leaves a part with no video of its own, which is a state the
 * public pages must handle honestly rather than filling in with a placeholder.
 */
export function part(index, { code, datasets, video, id, sectionTitle, summary, experimentLabel } = {}) {
  return {
    /*
     * `id` can be overridden because section ids are arbitrary strings in the data
     * model, and a suite that navigates /sections/<id> must use a real one. The
     * seed's own ids are used everywhere else so a URL asserted against the seed
     * resolves to the same part here.
     */
    id: id ?? SECTION_IDS[index] ?? `stage-${index + 1}`,
    sectionTitle: sectionTitle
      ?? (SECTION_IDS[index]
        ? SECTION_IDS[index][0].toUpperCase() + SECTION_IDS[index].slice(1)
        : `Stage ${index + 1}`),
    description: `What part ${index + 1} covers.`,
    /* An array of paragraphs, which is the shape the data model uses. The
       experiment editor calls .join() on it, so a plain string crashes it.

       `summary: false` omits the field entirely, which is what a record written
       before per-part summaries existed looks like. That legacy shape has to
       keep loading, so one experiment in the fixture is deliberately left
       without any. */
    ...(summary === false
      ? {}
      : { summary: [`Summary paragraph one for part ${index + 1}.`] }),
    videoLink: video === false ? null : partVideo(index),
    datasetFiles: datasets ?? [],
    /*
     * A realistic listing, not a one-liner.
     *
     * It has to be long enough for the code body to overflow, because the
     * independent-scrolling and line-gutter checks are only meaningful against a
     * block that is taller than its container - a five-line snippet passes them
     * for the wrong reason. It stays pure Python with no imports or file I/O, so
     * the Run button produces real output and the stored "output" is honest.
     */
    code: code ?? `# Part ${index + 1} - ${experimentLabel ?? 'laboratory work'}
# Reads the dataset, reports its shape, and prints a short summary.
# Press Run to execute this; the result appears below the editor.

ROWS = [
    ["Month", "Units"],
    ["January", "120"],
    ["February", "145"],
    ["March", "160"],
]


def load(rows):
    """Return the header and the data rows separately."""
    header, *data = rows
    return header, data


def summarise(header, data):
    """Print how many columns and rows the dataset has."""
    print("columns:", len(header))
    print("rows:", len(data))
    return data


def part_${index + 1}():
    header, data = load(ROWS)
    summarise(header, data)


part_${index + 1}()`,
    codeLanguage: index % 3 === 2 ? 'PY' : 'python',
    codeFileName: `part_${index + 1}.py`,
    /* The honest result of running the snippet above, so the stored output and the
       Run button cannot disagree. */
    output: 'columns: 2\nrows: 3',
    outputLabel: 'Result',
  }
}

/** One experiment. */
export function experiment(id, name, partCount, options = {}) {
  return {
    id,
    experimentName: name,
    shortName: name,
    tagline: `${name} tagline`,
    tags: ['pandas', 'python'],
    /*
     * The overview is a nested object, and the overview page reads
     * overview.lead / dataset / highlights / outcomes / tools. A flat or partial
     * shape makes the page throw rather than render, so all five are provided.
     */
    overview: {
      lead: `${name} covers the work described below, end to end.`,
      dataset: {
        name: 'overview_dataset.csv',
        description: 'The dataset described on the overview.',
        fields: [
          { name: 'Month', type: 'string', note: 'Calendar month' },
          { name: 'Value', type: 'number', note: 'The measured value' },
        ],
      },
      highlights: ['Loads the file safely', 'Summarises the distribution'],
      outcomes: ['A reproducible result', 'A stated conclusion'],
      tools: ['Python 3.10+', 'pandas', 'Matplotlib'],
    },
    /* Also an array of paragraphs here, three of them, because the overview
       renders `.summary__body p` and a single-paragraph summary renders a single
       element - which would hide a regression in the paragraph rendering. */
    summary: [
      `${name} summary paragraph one.`,
      `${name} summary paragraph two.`,
      `${name} summary paragraph three.`,
    ],
    dataset: {
      name: 'overview_dataset.csv',
      description: 'The dataset described on the overview.',
      fields: [{ name: 'Month', type: 'string', note: 'Calendar month' }],
    },
    previewVideo: BUNDLED_CLIPS[0],
    previewPoster: '/media/preview-exp-01.jpg',
    youtubeLink: null,
    youtubeVideoId: null,
    /* Unset, as the seed ships them: a suite checks that unset links render no
       row rather than a broken one. */
    githubLink: null,
    experimentFile: null,
    datasetFile: null,
    videos: [],
    sections: Array.from({ length: partCount }, (_, i) =>
      part(i, { ...options.part?.(i), experimentLabel: name })),
  }
}

/**
 * The whole fixture document.
 *
 * `exp-03` is the workhorse: four parts, each with its own video, its own
 * code and its own datasets, including one part carrying a single-file dataset in
 * the OLD shape so the migration is covered.
 */
export function fixtureDocument() {
  return {
    version: 1,
    site: {
      university: 'Mohan Babu University',
      department: 'Data Science Laboratory',
      subjectCode: '2205102006',
    },
    students: [
      {
        id: 'student-1',
        name: 'Aravind Palagani',
        rollNumber: '2205102006',
        programme: 'B.Sc. Data Science',
        year: '2022',
        photo: { src: '/media/student.jpg', alt: '' },
      },
    ],
    activeStudentId: 'student-1',
    experiments: [
      /*
       * Order matters: displayNumber is derived from position, so this must be
       * exp-01, exp-02, exp-03 or the headings will not match the seed.
       *
       * exp-03 is the dataset workhorse (four parts, four datasets on part A);
       * exp-01's seventh part deliberately carries no video.
       */
      experiment('exp-01', 'Exploratory Data Analysis on a Retail Sales Dataset', 7, {
        part: (i) => ({ video: i === 6 ? false : undefined }),
      }),
      experiment('exp-02', 'Simple Linear Regression for Sales Prediction', 7, {
        /* No part summary anywhere: this experiment stands in for a record written
           before per-part summaries existed, so the "still loads" path is real. */
        part: () => ({ summary: false }),
      }),
      experiment('exp-03', 'Data Visualisation and Dashboarding with Matplotlib', 4, {
        part: (i) => ({
          /* Short, distinct ids so a suite can address one part unambiguously. */
          id: `part-${i + 1}`,
          sectionTitle: `Part ${String.fromCharCode(65 + i)}`,
          datasets:
            i === 0 ? [dataset('students.csv'), dataset('marks.csv'), dataset('attendance.xlsx'), dataset('data.json')]
              : i === 1 ? [dataset('sales.csv'), dataset('customers.csv')]
                : i === 2 ? dataset('legacy_single.csv') /* old single-object shape */
                  : [],
        }),
      }),
    ],
  }
}

/* -------------------------------------------------------------------------- */

/**
 * Serves the fixture and captures every write, without touching Supabase.
 *
 * Two mechanisms, because the app can read its content two ways and this harness
 * must win either way:
 *
 *  1. The document is written into the app's own local cache before any script
 *     runs, via an init script. `loadCachedState()` paints from it immediately,
 *     so the app always starts on the fixture.
 *  2. The network responses are answered too. The content GET is fulfilled with
 *     the fixture in the same array shape the real PostgREST endpoint returns,
 *     and every WRITE is recorded locally and accepted, so a save can be
 *     exercised end to end without a single byte reaching the database.
 *
 * @returns {{writes: () => Array<object>, writeCount: () => number,
 *            lastWrite: () => object|null, stored: () => object}}
 */
/* context -> the requests that reached the real host, shared by every page in it. */
const guardedContexts = new Map()

export function stubContent(page, { document = fixtureDocument() } = {}) {
  /** Everything the app tried to persist, newest last. Never leaves the browser. */
  const writes = []
  let current = document

  /*
   * A last-resort block on the real project host.
   *
   * Registered on the CONTEXT, not the page, and that detail matters: Playwright
   * checks page-level handlers before context-level ones regardless of
   * registration order, so this is the lowest-priority handler no matter when a
   * suite installs its own. Registering it on the page would have made it win over
   * the stubs - and Playwright otherwise matches the most recently registered
   * handler first.
   *
   * Anything that reaches this handler is a request no suite accounted for. It is
   * refused rather than sent, so a write can never escape to the live database even
   * if a suite forgets to stub something.
   */
  const context = page.context()
  let escapes = guardedContexts.get(context)
  if (!escapes) {
    escapes = []
    guardedContexts.set(context, escapes)
    context.route('https://*.supabase.co/**', (route) => {
      const request = route.request()
      escapes.push(`${request.method()} ${request.url().replace(/\?.*$/, '')}`)
      return route.abort('blockedbyclient')
    })
  }

  /* Written before the app's first script runs, so the first paint uses it. */
  page.addInitScript((seed) => {
    window.localStorage.setItem('mbu-dslab.content.v1', JSON.stringify(seed))
  }, document)

  page.route('**/rest/v1/site_content**', async (route) => {
    const request = route.request()
    const method = request.method()

    if (method === 'GET') {
      /*
       * An array of one row, which is the shape the real endpoint returns. The
       * app reads it with `.maybeSingle()`, so the payload must match what the
       * server actually sends or the read is rejected and the app silently falls
       * back to its seed content.
       */
      return route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify([{ data: current, updated_at: new Date().toISOString() }]),
      })
    }

    /* Record the intent, then accept it, so a save can be exercised safely. */
    let payload = null
    try {
      payload = JSON.parse(request.postData() || 'null')
    } catch {
      payload = request.postData()
    }
    writes.push({ method, payload })

    const incoming = payload?.data
    if (incoming && typeof incoming === 'object') current = incoming

    return route.fulfill({
      status: 200,
      contentType: 'application/json',
      headers: { Prefer: 'return=representation' },
      body: JSON.stringify([{ data: current, updated_at: new Date().toISOString() }]),
    })
  })

  /**
   * Applies a change to the document the app will read next.
   *
   * The only way to vary content. `route.fetch()` is not an option: it bypasses
   * the route handlers and would fetch the REAL database, which is both
   * non-deterministic and exactly the thing this harness exists to prevent.
   *
   * @param {(document: object) => void|object} mutate
   */
  const patchDocument = (mutate) => {
    const result = mutate(current)
    /* Returning a document replaces it, which is handy for a whole new fixture. */
    if (result && typeof result === 'object') current = result
    return current
  }

  return {
    writes: () => writes,
    writeCount: () => writes.length,
    lastWrite: () => writes[writes.length - 1] ?? null,
    stored: () => current,
    patchDocument,
    /**
     * Requests that reached the real project host despite every stub.
     *
     * Always expected to be empty. Any entry is a genuine gap in the harness, not
     * a test failure of the app.
     */
    escapes: () => [...escapes],
    /** Replaces the served document wholesale. */
    setDocument: (next) => {
      current = next
      return current
    },
  }
}

/**
 * Finds one experiment in a document, or undefined.
 *
 * Shared so a suite does not repeat the same defensive lookup.
 */
export function findExperiment(document, id) {
  return (document?.experiments || []).find((e) => e.id === id)
}

/**
 * The project ref, read from the local .env so the auth storage key matches.
 *
 * supabase-js keeps its session in localStorage under `sb-<ref>-auth-token`.
 * Seeding that is what makes `getSession()` return a session without driving the
 * sign-in form. The file is git-ignored and nothing read here is ever written to
 * disk or sent anywhere; only the project ref is used.
 */
function projectRef() {
  try {
    const env = readFileSync(join(process.cwd(), '.env'), 'utf8')
    const url = env.match(/VITE_SUPABASE_URL\s*=\s*(\S+)/)?.[1] || ''
    return url.match(/https:\/\/([a-z0-9]+)\.supabase\.co/)?.[1] || null
  } catch {
    return null
  }
}

/**
 * The PIN gate and an authenticated administrator, answered at the network layer.
 *
 * Two things are stubbed, and both are needed:
 *
 *  1. The PIN RPC, so Developer Mode can be unlocked without knowing a PIN.
 *  2. A stored Supabase session, because the PIN and the session are separate
 *     steps and RLS authorises writes from the session, not from the PIN. Without
 *     this the app correctly refuses to save, which would make a save untestable
 *     for a reason that has nothing to do with the behaviour under test.
 *
 * `session: false` omits the stored session while still answering the PIN RPC,
 * for the suite that has to exercise the sign-in form itself. Everything else
 * works the same; only the pre-existing session is withheld.
 */
export async function stubAdminAccess(page, { session: seedSession = true, pin } = {}) {
  const ref = projectRef()
  if (ref && seedSession) {
    const session = {
      access_token: 'stub-access-token',
      refresh_token: 'stub-refresh-token',
      token_type: 'bearer',
      expires_in: 3600,
      expires_at: Math.floor(Date.now() / 1000) + 3600,
      user: {
        id: '00000000-0000-0000-0000-000000000001',
        email: 'dev@example.com',
        role: 'authenticated',
        aud: 'authenticated',
        app_metadata: {},
        user_metadata: {},
      },
    }
    page.addInitScript(
      ({ key, value }) => window.localStorage.setItem(key, value),
      { key: `sb-${ref}-auth-token`, value: JSON.stringify(session) },
    )
  }
  /*
   * The PIN RPC.
   *
   * With `pin` set, the stub behaves like the real function: only that exact PIN
   * is accepted, and anything else is refused. That lets the access suite prove
   * the refusal path AND the unlock path in one run, without a secret and without
   * sending a guess to the live database.
   *
   * Without `pin` every attempt succeeds, which is what the layout and responsive
   * suites want - they are not testing the PIN.
   */
  await page.route('**/rest/v1/rpc/verify_dev_pin', (route) => {
    let accepted = true
    if (pin) {
      let sent = null
      try {
        sent = JSON.parse(route.request().postData() || '{}').pin
      } catch {
        sent = null
      }
      accepted = String(sent ?? '').trim() === String(pin).trim()
    }
    return route.fulfill({
      status: 200,
      contentType: 'application/json',
      body: JSON.stringify(accepted),
    })
  })

  await page.route('**/auth/v1/token**', (route) =>
    route.fulfill({
      status: 200,
      contentType: 'application/json',
      body: JSON.stringify({
        access_token: 'stub-access-token',
        token_type: 'bearer',
        expires_in: 3600,
        refresh_token: 'stub-refresh-token',
        user: { id: '00000000-0000-0000-0000-000000000001', email: 'dev@example.com' },
      }),
    }))

  /*
   * A signed-in administrator from the very first load.
   *
   * supabase-js persists the session it is given by the token endpoint and reads
   * it back from the user endpoint, so returning a real user here is what makes
   * RLS-authorised writes possible. Driving the sign-in form instead would make
   * every suite depend on which tab the panel happens to open on, which has
   * nothing to do with what is being tested.
   */
  await page.route('**/auth/v1/user**', (route) =>
    route.fulfill({
      status: 200,
      contentType: 'application/json',
      body: JSON.stringify({
        id: '00000000-0000-0000-0000-000000000001',
        email: 'dev@example.com',
        role: 'authenticated',
        app_metadata: {},
        user_metadata: {},
        aud: 'authenticated',
      }),
    }))

  /* Storage uploads are authorised by Supabase; answer them locally too. */
  await page.route('**/storage/v1/object/**', async (route) => {
    const request = route.request()
    const key = (request.url().split('/object/')[1] || '').split('?')[0]
    return route.fulfill({
      status: 200,
      contentType: 'application/json',
      body: JSON.stringify({ Key: key, Id: key }),
    })
  })
}

/**
 * Whether the panel currently shows a signed-in administrator.
 *
 * Only ever a check, never a prerequisite: `stubAdminAccess` already makes the
 * session authenticated, so a save is authorised without touching this form.
 */
export async function adminIsSignedIn(page) {
  const session = page.locator('section[aria-label="Administrator session"]')
  const signIn = page.locator('section[aria-label="Administrator sign-in"]')
  if ((await session.count()) === 1) return true
  /* The card lives on another tab; its absence there is not a failure. */
  return (await signIn.count()) === 0
}