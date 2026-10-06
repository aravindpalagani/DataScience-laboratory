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
 *     suite saved against the live row and replaced the catalogue with a test
 *     experiment.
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
    /*
     * The real student shape.
     *
     * This previously used rollNumber / programme / year, none of which exist in the
     * data model. normaliseStudent() therefore produced an empty section, faculty and
     * profession, validateStudent() refused the draft, and any test that saved a
     * student silently saved nothing. The names below are the ones
     * config/site.js STUDENT_FIELDS and normaliseStudent actually agree on.
     */
    students: [
      {
        id: 'student-1',
        name: 'Aravind Palagani',
        idNumber: '2205102006',
        section: 'A',
        faculty: 'Data Science',
        profession: 'Student',
        photo: '/media/student.jpg',
        /* Absent on purpose: exercises the "no profile links yet" path, which must
           keep working for every record written before these fields existed. */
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
  /** Everything the app asked the server to store, newest last. Never leaves the browser. */
  const writes = []
  /**
   * Direct writes to PostgREST, which the browser must never make.
   *
   * Empty in a correct build: reads are public and arrive at the table, but writes
   * go through /api/content. `verify-write-protection.mjs` asserts this stays empty.
   */
  const directWrites = []
  /**
   * Storage writes the browser attempted itself.
   *
   * Recorded and refused rather than treated as an escape, so a suite can ask
   * "did the app write to the bucket?" and get a clean answer.
   */
  const storageWrites = []
  /** The Supabase project this stub pretends to be, for building stored URLs. */
  const projectBase = 'https://fixture.invalid'
  /** The apikey the app sent on its own read. See the GET branch below. */
  let observedReadKey = null
  /** The Supabase project the app actually read from, from that same request. */
  let observedProjectUrl = null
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
    /*
     * The write endpoint, guarded too.
     *
     * A suite that forgets to stub `/api/content` would otherwise reach the REAL
     * dev-server handler, which would attempt a real write with whatever
     * SUPABASE_SERVICE_ROLE_KEY the machine happens to hold. The server-side guard
     * is what makes a mistake non-destructive rather than a near miss.
     */
    /*
     * A direct write to Storage from the browser, recorded and refused.
     *
     * The app must never do this: `lab-assets` is closed to anonymous writes by
     * Storage RLS, and a browser that could write would mean the bucket was open.
     * Anything that lands here is either a bug or an attempt, and is treated as an
     * escape so it cannot be mistaken for a passing test.
     */
    context.route('https://*.supabase.co/storage/v1/object/**', (route) => {
      const request = route.request()
      if (request.method() !== 'GET') {
        /*
         * Recorded as a DIRECT STORAGE WRITE, not as an escape.
         *
         * The distinction matters: a suite may legitimately ask this question of the
         * harness itself, and the answer must be the refusal the bucket's RLS would
         * give. Putting it in the escape list would conflate "a suite tested that the
         * bucket is closed" with "a suite wrote to the live bucket".
         */
        storageWrites.push({
          method: request.method(),
          url: request.url().replace(/\?.*$/, ''),
          bucket: (request.url().split('/object/')[1] || '').split('/')[0],
        })
        return route.fulfill({
          status: 400,
          contentType: 'application/json',
          body: JSON.stringify({
            message: 'A browser must not write to Storage directly. Row-level policy denied it.',
          }),
        })
      }
      return route.fallback()
    })

    /*
     * A URL PREDICATE, not a glob.
     *
     * `**\/api/upload**` does not match `/api/upload/blob?...` - a trailing `**`
     * that does not follow a `/` does not match a slash, so the proxy-body request
     * would slip through this guard and hit the real dev server. A predicate says
     * exactly what is meant and cannot be surprised by a path segment.
     */
    context.route((url) => url.pathname === '/api/upload' || url.pathname.startsWith('/api/upload/'),
      (route) => {
      if (['POST', 'PUT', 'DELETE'].includes(route.request().method())) {
        const request = route.request()
        escapes.push(`${request.method()} ${request.url()}`)
        return route.fulfill({
          status: 503,
          contentType: 'application/json',
          body: JSON.stringify({
            error: 'escaped',
            message: 'The upload endpoint was reached by a suite that did not stub it.',
          }),
        })
      }
      return route.fallback()
    })

    context.route('**/api/content', (route) => {
      if (route.request().method() === 'POST') {
        const request = route.request()
        escapes.push(`${request.method()} ${request.url()}`)
        return route.fulfill({
          status: 503,
          contentType: 'application/json',
          body: JSON.stringify({
            error: 'escaped',
            message: 'The write endpoint was reached by a suite that did not stub it.',
          }),
        })
      }
      return route.fallback()
    })
  }

  /* Written before the app's first script runs, so the first paint uses it. */
  page.addInitScript((seed) => {
    window.localStorage.setItem('mbu-dslab.content.v1', JSON.stringify(seed))
  }, document)

  /*
   * The canonical write path.
   *
   * The app no longer writes to PostgREST; it POSTs the document to /api/content and
   * a server-side function performs the upsert. So this is what a write looks like
   * from the browser, and it is where the suites intercept.
   *
   * The response mirrors what the real handler returns - `ok: true` plus the row it
   * wrote - so the client's success handling is exercised for real rather than
   * against a shape it never sees. The handler's own decision-making is proven
   * separately in verify-write-endpoint.mjs, which runs the real code.
   */
  page.route('**/api/content', async (route) => {
    if (route.request().method() !== 'POST') return route.fallback()

    let payload = null
    try {
      payload = JSON.parse(route.request().postData() || 'null')
    } catch {
      payload = null
    }

    if (!payload || typeof payload !== 'object') {
      return route.fulfill({
        status: 400,
        contentType: 'application/json',
        body: JSON.stringify({ error: 'invalid_document', message: 'Nothing to store.' }),
      })
    }

    writes.push({ method: 'POST', payload })
    current = payload

    return route.fulfill({
      status: 200,
      contentType: 'application/json',
      body: JSON.stringify({
        ok: true,
        id: 'main',
        stored_at: new Date().toISOString(),
        stored_by: null,
      }),
    })
  })

  page.route('**/rest/v1/site_content**', async (route) => {
    const request = route.request()
    const method = request.method()

    if (method === 'GET') {
      /*
       * The apikey the app really sent.
       *
       * Read from the wire rather than scraped out of the bundle: this is the
       * credential the browser genuinely holds, which is the one a suite must prove
       * cannot write.
       */
      observedReadKey = request.headers().apikey || null
      observedProjectUrl = `${request.url().split('/rest/')[0]}`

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

    /*
     * A direct write to the database, which the app must never make.
     *
     * Reads are public by design and still arrive here. Writes do not: they go to
     * /api/content, so a POST, PATCH or PUT to this table means the browser tried to
     * write with the publishable key - exactly the thing that must not happen.
     *
     * It is recorded rather than quietly allowed, and refused the way Row Level
     * Security refuses it, so a suite can assert that the list is empty instead of
     * taking the absence of a crash as proof.
     */
    directWrites.push({
      method,
      url: request.url().replace(/\?.*$/, ''),
      hasServiceRole: /service_role/i.test(request.headers().authorization || ''),
    })
    return route.fulfill({
      status: 401,
      contentType: 'application/json',
      body: JSON.stringify({
        code: '42501',
        message: 'row-level security',
      }),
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

  /*
   * The upload endpoint, stubbed at the network layer.
   *
   * It mirrors the real server's contract closely enough that the client code under
   * test is exercised for real: a small file is told to use the proxy route and its
   * bytes go back through the endpoint, which is what the browser does in production.
   *
   * The Storage call itself is not made - the endpoint's own decision-making is
   * proven separately in verify-asset-upload.mjs, which runs the real handler.
   */
  const uploads = []

  page.route((url) => url.pathname === '/api/upload' || url.pathname.startsWith('/api/upload/'),
    async (route) => {
    const request = route.request()
    const url = new URL(request.url())
    const method = request.method()

    if (method === 'DELETE') {
      const path = url.searchParams.get('path') || ''
      if (!path.startsWith('experiments/') && !path.startsWith('students/') && !path.startsWith('site/')) {
        return route.fulfill({
          status: 400,
          contentType: 'application/json',
          body: JSON.stringify({ error: 'path_not_allowed', message: 'Not a managed path.' }),
        })
      }
      uploads.push({ method: 'DELETE', path })
      return route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify({ ok: true, removed: path }),
      })
    }

    if (method === 'PUT') {
      const path = url.searchParams.get('path') || ''
      const bytes = (request.postDataBuffer() || Buffer.alloc(0)).length
      uploads.push({ method: 'PUT', path, bytes })
      return route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify({
          ok: true,
          path,
          url: `${projectBase}/storage/v1/object/public/lab-assets/${path}`,
          bytes,
        }),
      })
    }

    if (method === 'POST') {
      let spec = null
      try {
        spec = JSON.parse(request.postData() || 'null')
      } catch {
        spec = null
      }
      if (!spec?.folder || !spec?.name) {
        return route.fulfill({
          status: 400,
          contentType: 'application/json',
          body: JSON.stringify({ error: 'invalid_request', message: 'Describe the file.' }),
        })
      }

      const prefix = {
        logo: 'site', student: 'students', experiment: 'experiments',
        experimentFile: 'experiments/files', datasetFile: 'experiments/datasets',
        partVideo: 'experiments/part-videos', partDataset: 'experiments/part-datasets',
      }[spec.folder]
      if (!prefix) {
        return route.fulfill({
          status: 400,
          contentType: 'application/json',
          body: JSON.stringify({ error: 'unknown_folder', message: 'Not allowed here.' }),
        })
      }

      const stamp = new Date().toISOString().replace(/[:.]/g, '-')
      const unique = Math.random().toString(36).slice(2, 8)
      const path = `${prefix}/${stamp}-${unique}-${spec.name.replace(/[^a-z0-9._-]+/gi, '-')}`

      uploads.push({ method: 'POST', folder: spec.folder, path, size: spec.size })

      return route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify({
          mode: 'proxy',
          uploadUrl: `/api/upload/blob?path=${encodeURIComponent(path)}`,
          path,
          url: `${projectBase}/storage/v1/object/public/lab-assets/${path}`,
          name: spec.name,
          size: spec.size,
        }),
      })
    }

    return route.fallback()
  })

  return {
    writes: () => writes,
    writeCount: () => writes.length,
    /** Every upload the app asked the server to perform. */
    uploads: () => [...uploads],
    uploadCount: () => uploads.length,
    /**
     * Writes the browser attempted straight at the database with the publishable key.
     *
     * Expected to be empty. A non-empty list means the server-side write path is not
     * being used and the publishable key is being trusted to write - which RLS would
     * refuse in production anyway.
     */
    directWrites: () => [...directWrites],
    /** Storage writes the browser attempted with its own credential. */
    directStorageWrites: () => [...storageWrites],
    /**
     * The publishable key the app used for its read, taken from the request it made.
     *
     * This is exactly what an attacker lifting the credential out of the bundle would
     * have, so it is the right thing to try a direct write with.
     */
    readKey: () => observedReadKey,
    /** The Supabase project URL the app read from, seen on the wire. */
    projectUrl: () => observedProjectUrl,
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
 * An authenticated administrator, answered at the network layer.
 *
 * A stored Supabase session is the whole of what authorises a canonical write, so
 * that is the one thing a suite has to be given. Without it the app correctly
 * refuses to save, which would make a save untestable for a reason that has
 * nothing to do with the behaviour under test - and that refusal is covered on its
 * own, deliberately, by the suite that passes `session: false`.
 *
 * Everything else here is a leak plug: sign-in, sign-out, the user endpoint,
 * storage uploads, and the PIN RPC. All of it answered locally, so a suite cannot
 * reach the real project even if it exercises the sign-out path.
 *
 * `session: false` omits the stored session, for the suite that has to exercise
 * the sign-in form itself. Everything else works the same; only the pre-existing
 * session is withheld.
 */
export async function stubAdminAccess(page, { session: seedSession = true } = {}) {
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
   * The PIN RPC, as a tripwire.
   *
   * Nothing in the interface asks for a PIN any more, so a correct build never
   * calls this. The route is kept precisely so that if it ever is called again the
   * call is caught locally and REFUSED rather than becoming a guess against the
   * live database - which is the same thing the escape guard exists for.
   */
  await page.route('**/rest/v1/rpc/verify_dev_pin', (route) =>
    route.fulfill({
      status: 200,
      contentType: 'application/json',
      body: 'false',
    }),
  )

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
  /*
   * Sign-out, answered locally.
   *
   * supabase-js posts to /auth/v1/logout?scope=global to clear the session.
   * Nothing stubbed that, so a suite that exercised signing out sent a real
   * request to the real project - exactly the class of leak this harness exists to
   * prevent. The glob allows the query string, which a bare path would not match.
   */
  await page.route('**/auth/v1/logout**', (route) =>
    route.fulfill({ status: 204, contentType: 'application/json', body: '' }))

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

/*
 * Whether this browser holds a session the database would accept.
 *
 * Read from the Supabase client the app itself uses, NOT from the interface: the
 * panel shows no sign-in form and no session card, so there is nothing on screen to
 * inspect. That is deliberate - a suite must be able to assert the property directly
 * rather than inferring it from a UI that is meant to be absent.
 */
export async function hasWritableSession(page) {
  return page.evaluate(async () => {
    const key = Object.keys(window.localStorage).find((k) => /^sb-.*-auth-token$/.test(k))
    if (!key) return false
    try {
      const parsed = JSON.parse(window.localStorage.getItem(key) || 'null')
      return Boolean(parsed?.user?.email)
    } catch {
      return false
    }
  })
}

/*
 * Nothing in the interface can produce or end a session.
 *
 * Asserted by every suite that opens an editor, because it is the whole of the
 * claim: there is no PIN field, no password field, no sign-in form and no sign-out
 * control anywhere in the built app. Returns the labels of any that are found, so a
 * failure says which one appeared rather than only that something did.
 */
export async function authControls(page) {
  const found = []
  const probes = [
    ['#dev-access-pin', 'a PIN field'],
    ['#dev-signin-password', 'a password field'],
    ['#dev-signin-email', 'a sign-in email field'],
    ['section[aria-label="Administrator sign-in"]', 'a sign-in form'],
    ['section[aria-label="Administrator session"]', 'a session card'],
    ['.dev-access__card', 'an access card'],
    ['.dev-access__scrim', 'an access scrim'],
  ]
  for (const [selector, label] of probes) {
    if ((await page.locator(selector).count()) > 0) found.push(label)
  }
  const signOut = page.locator('button', { hasText: /^Sign out$/ })
  if ((await signOut.count()) > 0) found.push('a sign-out control')
  return found
}

/* ==========================================================================
   Opening an editor the way a person does
   ==========================================================================

   There are three ways in now and this is all of them:

     "+ ADD" on the home page  -> the experiment MANAGEMENT panel
     Student card \u22ee             -> the student editor
     Site card \u22ee                 -> the site content editor

   There is no toggle, no tab strip and no PIN, so nothing here has to get past a
   gate before the editor appears. Keeping the sequence in one place is what stops
   each suite inventing its own way in - and it means every suite exercises the
   real path a person takes.
   ========================================================================== */

/**
 * Clicks a contextual menu and waits for the editor it opens.
 *
 * @param {import('playwright').Page} page
 * @param {object} options
 * @param {string} options.trigger  CSS selector for the three-dot trigger
 * @param {string} options.item     visible text of the menu item
 * @param {number} [options.index]  which trigger, when the page has several
 */
export async function openEditorViaMenu(page, { trigger, item, index = 0 }) {
  await page.locator(trigger).nth(index).click()
  await page.locator('.ctx-menu__panel').waitFor({ timeout: 15000 })
  await page.locator('.ctx-menu__item', { hasText: item }).click()
  await page.locator('.dev-panel').waitFor({ timeout: 25000 })
}

/** The site settings editor, reached from the institutional header card. */
export async function openSiteEditor(page) {
  await openEditorViaMenu(page, {
    trigger: '.uni-card__menu .ctx-menu__trigger',
    item: 'Edit site content',
  })
  await page.locator('section[aria-label="University and laboratory text"]')
    .waitFor({ timeout: 20000 })
}

/** The student editor, reached from the student ID card. */
export async function openStudentEditor(page) {
  await openEditorViaMenu(page, {
    trigger: '.id-card__menu .ctx-menu__trigger',
    item: 'Edit student',
  })
  await page.locator('section[aria-label="Student details"]').waitFor({ timeout: 20000 })
}

/**
 * The experiment management panel, reached from "+ ADD".
 *
 * Returns the list card, addressed by its own label rather than by position: the
 * panel also holds the session card, which is not what a suite editing the
 * catalogue means by "the panel".
 *
 * If the panel is already open - a suite that has just pressed Cancel is still
 * standing in the management list - it is left alone. The panel is modal, so its
 * scrim would swallow a click on the button behind it, and dismissing a panel only
 * to reopen the same one would be noise.
 */
export async function openExperimentsManager(page) {
  const list = page.locator('section[aria-label="Experiment list"]')

  if ((await list.count()) === 0) {
    if ((await page.locator('.dev-panel').count()) > 0) {
      await page.keyboard.press('Escape')
      await page.locator('.dev-panel').waitFor({ state: 'detached', timeout: 15000 })
    }
    await page.locator('.btn--add').click()
  }

  await page.locator('.dev-panel').waitFor({ timeout: 25000 })
  await list.waitFor({ timeout: 20000 })
  return list
}

/**
 * One existing experiment's editor, reached from the management panel.
 *
 * @param {number} [index] which row of the management list, counting from the top
 */
export async function openExperimentEditor(page, index = 0) {
  const panel = await openExperimentsManager(page)
  await panel.locator('.dev-line').nth(index).locator('button', { hasText: 'Edit' }).click()
  await page.locator('section[aria-label="Experiment details"]').waitFor({ timeout: 20000 })
}

/**
 * A blank NEW experiment editor, reached from inside the management panel.
 *
 * This opens the form and nothing else: no record exists yet, so a suite that wants
 * one has to fill the form in and save.
 */
export async function openNewExperimentEditor(page) {
  const panel = await openExperimentsManager(page)
  await panel.locator('button', { hasText: '+ Add new experiment' }).click()
  await page.locator('section[aria-label="Experiment details"]').waitFor({ timeout: 20000 })
}
