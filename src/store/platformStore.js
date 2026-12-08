/**
 * Platform content model.
 *
 * The original portal stores one JSON document in `public.site_content`. That
 * document remains the single source of truth; this module adds the records the
 * multi-subject platform needs without introducing a second store, a second
 * write path or a disconnected admin.
 *
 * Everything here is deliberately plain data:
 *
 *   subjects          the two academic subjects and their own content
 *   hackathons        events, problem statements, teams, winners
 *   showcaseProjects  the unified Projects portal
 *   learningPaths     Skill Learn paths and their steps
 *   careers           internships and jobs
 *
 * Records are normalised on every read. A document written by an older build
 * therefore keeps loading, and a half-filled editor row never becomes a broken
 * card on the public site.
 */

import { SUBJECT_SECTION_DEFAULTS } from '../data/subjectSectionDefaults.js'

/** The subject the original, pre-subject records belong to. */
export const DEFAULT_SUBJECT_ID = 'data-science'

/* ------------------------------------------------------------------ *
 * Small, shared helpers
 * ------------------------------------------------------------------ */

export const SUBJECT_SECTIONS = [
  {
    id: 'experiments',
    label: 'Experiments',
    icon: 'flask',
    description: 'Guided laboratory work with code, datasets and results.',
  },
  {
    id: 'modules',
    label: 'Modules',
    icon: 'layers',
    description: 'Lecture notes, slides and worksheets grouped by topic.',
  },
  {
    id: 'tools',
    label: 'Tools',
    icon: 'terminal',
    description: 'The software and libraries used across the subject.',
  },
  {
    id: 'projects',
    label: 'Projects',
    icon: 'grid',
    description: 'Student work, from experiments to complete applications.',
  },
  {
    id: 'resources',
    label: 'Resources',
    icon: 'book',
    description: 'Reference material, datasets and further reading.',
  },
  {
    id: 'lab',
    label: 'Lab',
    icon: 'code',
    description: 'The working environment, setup and lab guidance.',
  },
]

export const HACKATHON_PHASES = [
  { value: 'upcoming', label: 'Upcoming' },
  { value: 'ongoing', label: 'Ongoing' },
  { value: 'completed', label: 'Completed' },
]

export const PROJECT_STAGES = [
  { value: 'planned', label: 'Planned' },
  { value: 'ongoing', label: 'In progress' },
  { value: 'completed', label: 'Completed' },
]

export const LEARNING_LEVELS = [
  { value: 'beginner', label: 'Beginner' },
  { value: 'intermediate', label: 'Intermediate' },
  { value: 'advanced', label: 'Advanced' },
]

export const CAREER_TYPES = [
  { value: 'Internship', label: 'Internship' },
  { value: 'Job', label: 'Job' },
]

export const WORK_MODES = [
  { value: 'On-site', label: 'On-site' },
  { value: 'Hybrid', label: 'Hybrid' },
  { value: 'Remote', label: 'Remote' },
]

const ICON_NAMES = new Set([
  'alert', 'arrowDown', 'arrowLeft', 'arrowRight', 'arrowUpRight', 'bell', 'book',
  'camera', 'chart', 'check', 'checkCircle', 'chevronDown', 'chevronLeft',
  'chevronRight', 'clock', 'cloudSun', 'code', 'copy', 'database', 'externalLink',
  'eye', 'fileText', 'filter', 'flask', 'github', 'grid', 'hash', 'home', 'inbox',
  'info', 'layers', 'lightbulb', 'link', 'listOrdered', 'mapPin', 'menu', 'more',
  'play', 'plus', 'refresh', 'search', 'sparkles', 'terminal', 'trash', 'user',
  'video', 'youtube',
])

const clean = (value) => String(value ?? '').trim()
const text = (value) => String(value ?? '')
const oneOf = (value, allowed, fallback) =>
  allowed.includes(value) ? value : fallback

export function slugify(value, fallback = 'item') {
  const slug = clean(value)
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 64)
  return slug || fallback
}

export function newRecordId(prefix) {
  return `${prefix}-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`
}

const normaliseIcon = (value, fallback = 'grid') =>
  ICON_NAMES.has(value) ? value : fallback

const normaliseStringList = (value) => {
  if (!Array.isArray(value)) return []
  return value.map((item) => clean(item)).filter(Boolean)
}

const normaliseSimpleList = (value) => {
  if (Array.isArray(value)) return normaliseStringList(value)
  const source = clean(value)
  if (!source) return []
  return source
    .split(/[\n,]/)
    .map((item) => clean(item))
    .filter(Boolean)
}

/** Only http(s), mailto and site-relative URLs are ever rendered as links. */
export function safeUrl(value) {
  const url = clean(value)
  if (!url) return ''
  if (url.startsWith('/') && !url.startsWith('//')) return url
  if (/^https?:\/\//i.test(url) || /^mailto:/i.test(url)) return url
  return ''
}

const safeImageUrl = (value) => {
  const url = safeUrl(value)
  return url && !url.startsWith('mailto:') ? url : ''
}

const isoDate = (value) => {
  const date = clean(value)
  return /^\d{4}-\d{2}-\d{2}$/.test(date) ? date : ''
}

const timestamp = (value) => {
  const raw = clean(value)
  if (!raw) return ''
  const parsed = Date.parse(raw)
  return Number.isFinite(parsed) ? new Date(parsed).toISOString() : ''
}

/* ------------------------------------------------------------------ *
 * Subject content
 *
 * Data Science uses the original, richer collections: experiments, modules,
 * tools, resources and the lab page. Cloud Computing has not inherited those
 * records, so it owns a content block of its own. A cloud entry is intentionally
 * simple - title, description, link and a little metadata - because inventing a
 * second experiment schema would duplicate the laboratory rather than extend it.
 * ------------------------------------------------------------------ */

export function normaliseSubjectEntry(value) {
  if (!value || typeof value !== 'object') return null
  const title = clean(value.title)
  if (!title) return null
  return {
    id: clean(value.id) || newRecordId('entry'),
    title,
    description: text(value.description),
    url: safeUrl(value.url),
    /*
     * A resource entry can be a group of links (the original Data Science
     * Resources page) or a bullet list of plain lines (the Lab page). Both use
     * the same shape: `{ label, url }`, with an empty url for a line that is
     * not a link.
     */
    items: normaliseEntryItems(value.items),
    icon: clean(value.icon),
    level: clean(value.level),
    duration: clean(value.duration),
    meta: clean(value.meta),
    type: clean(value.type),
    /*
     * Section entries are publishable in the same way as every other platform
     * record. A document written before this field existed has no `published`
     * key; it is treated as published so no existing entry disappears.
     */
    published: value.published !== false,
  }
}

function normaliseEntryItems(value) {
  if (!Array.isArray(value)) return []
  return value
    .map((item) => {
      if (typeof item === 'string') {
        const label = clean(item)
        return label ? { label, url: '' } : null
      }
      if (!item || typeof item !== 'object') return null
      const label = clean(item.label || item.title)
      if (!label) return null
      return { label, url: safeUrl(item.url) }
    })
    .filter(Boolean)
}

export function normaliseSubjectContent(value) {
  const source = value && typeof value === 'object' ? value : {}
  const content = {}
  for (const section of SUBJECT_SECTIONS) {
    const rows = Array.isArray(source[section.id]) ? source[section.id] : []
    content[section.id] = rows.map(normaliseSubjectEntry).filter(Boolean)
  }
  return content
}

export function normaliseSubject(value, index = 0) {
  if (!value || typeof value !== 'object') return null
  const name = clean(value.name)
  if (!name) return null
  const id = clean(value.id) || slugify(name, `subject-${index + 1}`)
  const content = normaliseSubjectContent(value.content)

  /*
   * Tools, Resources and Lab used to be static pages. Their original content
   * is seeded into the subject that owned those pages, but only when the
   * record has never had a content block of its own. `contentSeeded` is stored
   * with the record, so deleting the last entry later does not make the
   * defaults reappear: an empty section becomes a real, saved empty section.
   */
  const defaults = SUBJECT_SECTION_DEFAULTS[id]
  const empty = SUBJECT_SECTIONS.every((section) => !content[section.id]?.length)
  const seededDefaults = !value.contentSeeded && empty && Boolean(defaults)
  if (seededDefaults) {
    for (const section of SUBJECT_SECTIONS) {
      const rows = defaults[section.id]
      if (rows?.length) content[section.id] = rows.map(normaliseSubjectEntry).filter(Boolean)
    }
  }

  return {
    id,
    name,
    shortName: clean(value.shortName) || name,
    code: clean(value.code),
    tagline: text(value.tagline),
    description: text(value.description),
    icon: normaliseIcon(value.icon, 'layers'),
    accent: oneOf(value.accent, ['red', 'navy', 'gold'], 'navy'),
    order: Number.isFinite(Number(value.order)) ? Math.trunc(Number(value.order)) : index + 1,
    /*
     * A core subject is the one the legacy top-level routes depend on. It is
     * protected from deletion by data rather than by a hardcoded id, so any
     * future subject can be marked core without touching a component.
     */
    core: value.core === true,
    published: value.published !== false,
    /*
     * True once the content block has been created or defaulted. It stops the
     * legacy defaults above from returning after a developer empties a section.
     */
    contentSeeded: value.contentSeeded === true || !empty || !defaults || seededDefaults,
    highlights: normaliseStringList(value.highlights),
    content,
  }
}

export function normaliseSubjects(value) {
  if (!Array.isArray(value)) return []
  return value
    .map(normaliseSubject)
    .filter(Boolean)
    .sort((a, b) => a.order - b.order || a.name.localeCompare(b.name))
}

/* ------------------------------------------------------------------ *
 * Hackathons
 * ------------------------------------------------------------------ */

function normaliseProblemStatement(value, index) {
  if (!value || typeof value !== 'object') return null
  const title = clean(value.title)
  if (!title) return null
  return {
    id: clean(value.id) || `problem-${index + 1}`,
    title,
    description: text(value.description),
  }
}

function normaliseTeam(value, index) {
  if (!value || typeof value !== 'object') return null
  const name = clean(value.name)
  if (!name) return null
  return {
    id: clean(value.id) || `team-${index + 1}`,
    name,
    members: text(value.members),
  }
}

function normaliseWinner(value, index) {
  if (!value || typeof value !== 'object') return null
  const team = clean(value.team)
  const project = clean(value.project)
  if (!team && !project) return null
  return {
    id: clean(value.id) || `winner-${index + 1}`,
    place: clean(value.place) || `Winner ${index + 1}`,
    team,
    project,
  }
}

export function normaliseHackathon(value, index = 0) {
  if (!value || typeof value !== 'object') return null
  const title = clean(value.title)
  if (!title) return null
  const now = new Date().toISOString()
  return {
    id: clean(value.id) || slugify(title, `hackathon-${index + 1}`),
    title,
    phase: oneOf(value.phase, ['upcoming', 'ongoing', 'completed'], 'upcoming'),
    mode: clean(value.mode) || 'Hybrid',
    theme: text(value.theme),
    summary: text(value.summary),
    description: text(value.description),
    startDate: isoDate(value.startDate),
    endDate: isoDate(value.endDate),
    registrationDeadline: isoDate(value.registrationDeadline),
    submissionDeadline: isoDate(value.submissionDeadline),
    location: text(value.location),
    prize: clean(value.prize),
    banner: safeImageUrl(value.banner),
    rules: normaliseStringList(value.rules),
    problemStatements: Array.isArray(value.problemStatements)
      ? value.problemStatements.map(normaliseProblemStatement).filter(Boolean)
      : [],
    teams: Array.isArray(value.teams) ? value.teams.map(normaliseTeam).filter(Boolean) : [],
    winners: Array.isArray(value.winners) ? value.winners.map(normaliseWinner).filter(Boolean) : [],
    submissionUrl: safeUrl(value.submissionUrl),
    registrationEnabled: value.registrationEnabled !== false,
    published: value.published === true,
    featured: value.featured === true,
    createdAt: timestamp(value.createdAt) || now,
    updatedAt: timestamp(value.updatedAt) || now,
  }
}

export function normaliseHackathons(value) {
  if (!Array.isArray(value)) return []
  return value.map(normaliseHackathon).filter(Boolean)
}

/* ------------------------------------------------------------------ *
 * Showcase projects
 * ------------------------------------------------------------------ */

export function normaliseShowcaseProject(value, index = 0) {
  if (!value || typeof value !== 'object') return null
  const title = clean(value.title)
  if (!title) return null
  return {
    id: clean(value.id) || slugify(title, `project-${index + 1}`),
    title,
    subjectId: clean(value.subjectId) || 'data-science',
    category: clean(value.category) || 'Student project',
    summary: text(value.summary),
    description: text(value.description),
    technologies: normaliseSimpleList(value.technologies),
    features: normaliseStringList(value.features),
    team: normaliseSimpleList(value.team),
    githubUrl: safeUrl(value.githubUrl),
    demoUrl: safeUrl(value.demoUrl),
    imageUrl: safeImageUrl(value.imageUrl),
    stage: oneOf(value.stage, ['planned', 'ongoing', 'completed'], 'completed'),
    year: clean(value.year),
    featured: value.featured === true,
    published: value.published !== false,
  }
}

export function normaliseShowcaseProjects(value) {
  if (!Array.isArray(value)) return []
  return value.map(normaliseShowcaseProject).filter(Boolean)
}

/* ------------------------------------------------------------------ *
 * Skill Learn
 * ------------------------------------------------------------------ */

function normaliseLearningStep(value, index) {
  if (!value || typeof value !== 'object') return null
  const title = clean(value.title)
  if (!title) return null
  return {
    id: clean(value.id) || `step-${index + 1}`,
    title,
    description: text(value.description),
    url: safeUrl(value.url),
    type: oneOf(value.type, ['lesson', 'practice', 'project', 'resource'], 'lesson'),
    duration: clean(value.duration),
  }
}

export function normaliseLearningPath(value, index = 0) {
  if (!value || typeof value !== 'object') return null
  const title = clean(value.title)
  if (!title) return null
  return {
    id: clean(value.id) || slugify(title, `path-${index + 1}`),
    title,
    subjectId: clean(value.subjectId) || 'data-science',
    level: oneOf(value.level, ['beginner', 'intermediate', 'advanced'], 'beginner'),
    duration: clean(value.duration),
    summary: text(value.summary),
    description: text(value.description),
    icon: normaliseIcon(value.icon, 'book'),
    steps: Array.isArray(value.steps) ? value.steps.map(normaliseLearningStep).filter(Boolean) : [],
    featured: value.featured === true,
    published: value.published !== false,
  }
}

export function normaliseLearningPaths(value) {
  if (!Array.isArray(value)) return []
  return value.map(normaliseLearningPath).filter(Boolean)
}

/* ------------------------------------------------------------------ *
 * Careers
 * ------------------------------------------------------------------ */

export function normaliseCareer(value, index = 0) {
  if (!value || typeof value !== 'object') return null
  const title = clean(value.title)
  const company = clean(value.company)
  if (!title || !company) return null
  return {
    id: clean(value.id) || slugify(`${company}-${title}`, `career-${index + 1}`),
    title,
    company,
    companyUrl: safeUrl(value.companyUrl),
    companyAbout: text(value.companyAbout),
    type: oneOf(value.type, ['Internship', 'Job'], 'Internship'),
    location: clean(value.location) || 'Not specified',
    workMode: oneOf(value.workMode, ['On-site', 'Hybrid', 'Remote'], 'On-site'),
    skills: normaliseSimpleList(value.skills),
    eligibility: text(value.eligibility),
    description: text(value.description),
    applyUrl: safeUrl(value.applyUrl),
    deadline: isoDate(value.deadline),
    postedAt: isoDate(value.postedAt),
    featured: value.featured === true,
    published: value.published !== false,
  }
}

export function normaliseCareers(value) {
  if (!Array.isArray(value)) return []
  return value.map(normaliseCareer).filter(Boolean)
}

/* ------------------------------------------------------------------ *
 * Seed content
 *
 * Only records that already existed in the project, or that are built directly
 * from its real curriculum, are seeded. There are deliberately no invented
 * hackathons, jobs, cloud experiments or student teams: those portals open on a
 * professional empty state until a developer publishes real records.
 * ------------------------------------------------------------------ */

const SKYCAST = {
  id: 'skycast',
  title: 'SkyCast',
  subjectId: 'data-science',
  category: 'Weather application',
  summary:
    'A responsive weather dashboard for cities and villages, showing current conditions, the next 24 hours and a seven-day forecast.',
  description:
    'SkyCast is a student-built weather dashboard. It combines current conditions, an hourly outlook and a seven-day forecast with location search, geolocation, a light/dark theme and typography controls.',
  technologies: ['HTML5', 'CSS3', 'JavaScript', 'WeatherAPI', 'Open-Meteo', 'Lucide'],
  features: [
    'Current conditions with humidity, wind, pressure, UV index, visibility and air quality',
    'Next 24 hours and a seven-day forecast',
    'City and village search with location suggestions',
    'Geolocation, light/dark theme and typography controls',
  ],
  team: ['Aravind Palagani'],
  githubUrl: 'https://github.com/aravindpalagani/skycast',
  demoUrl: '',
  imageUrl: '',
  stage: 'completed',
  year: '2025',
  featured: true,
  published: true,
}

const LEARNING_PATHS = [
  {
    id: 'python-pandas-foundations',
    title: 'Python and pandas Foundations',
    subjectId: 'data-science',
    level: 'beginner',
    duration: '4 weeks',
    summary:
      'Build the Python and pandas habits every later experiment depends on, using the laboratory catalogue as practice.',
    description:
      'Start with the Python language, move into tabular thinking with pandas, then apply both to two real laboratory experiments. Each step links to material that already exists in this portal or to the official documentation.',
    icon: 'code',
    featured: true,
    steps: [
      {
        id: 'python-tutorial',
        title: 'The Python tutorial',
        description: 'Work through the language basics: types, control flow, functions and modules.',
        url: 'https://docs.python.org/3/tutorial/',
        type: 'lesson',
        duration: '3 hours',
      },
      {
        id: 'pandas-ten-minutes',
        title: 'pandas: ten minutes to basics',
        description: 'Learn Series, DataFrame, selection and summary statistics.',
        url: 'https://pandas.pydata.org/docs/user_guide/10min.html',
        type: 'lesson',
        duration: '1 hour',
      },
      {
        id: 'exp-01',
        title: 'Experiment 01 - Exploratory Data Analysis',
        description: 'Apply the basics to a retail sales dataset, from loading to a first written insight.',
        url: '/experiments/exp-01/overview',
        type: 'practice',
        duration: '2 hours',
      },
      {
        id: 'exp-07',
        title: 'Experiment 07 - GroupBy Operations',
        description: 'Practise splitting, aggregating and reshaping a student marks dataset.',
        url: '/experiments/exp-07/overview',
        type: 'practice',
        duration: '2 hours',
      },
      {
        id: 'skycast',
        title: 'Study the SkyCast project',
        description: 'Read how a complete student application is structured and documented.',
        url: '/projects/skycast',
        type: 'project',
        duration: '45 minutes',
      },
    ],
    published: true,
  },
  {
    id: 'data-visualisation-studio',
    title: 'Data Visualisation Studio',
    subjectId: 'data-science',
    level: 'intermediate',
    duration: '3 weeks',
    summary:
      'Turn a cleaned dataset into charts and dashboards that answer a question instead of decorating a page.',
    description:
      'A focused path through Matplotlib and Seaborn, anchored to the laboratory experiments where those libraries are used. The final step is a small visual story built from an experiment dataset.',
    icon: 'chart',
    featured: true,
    steps: [
      {
        id: 'matplotlib-quickstart',
        title: 'Matplotlib quick start',
        description: 'Figures, axes, labels, legends and saving a chart correctly.',
        url: 'https://matplotlib.org/stable/users/explain/quick_start.html',
        type: 'lesson',
        duration: '1 hour',
      },
      {
        id: 'exp-03',
        title: 'Experiment 03 - Data Visualisation and Dashboarding',
        description: 'Build the laboratory dashboard and compare chart choices.',
        url: '/experiments/exp-03/overview',
        type: 'practice',
        duration: '2 hours',
      },
      {
        id: 'seaborn-tutorial',
        title: 'Seaborn tutorial',
        description: 'Statistical plots, relational plots and figure-level interfaces.',
        url: 'https://seaborn.pydata.org/tutorial.html',
        type: 'lesson',
        duration: '2 hours',
      },
      {
        id: 'exp-05',
        title: 'Experiment 05 - Seaborn and Matplotlib',
        description: 'Apply both libraries to a shared dataset and justify each visual encoding.',
        url: '/experiments/exp-05/overview',
        type: 'practice',
        duration: '2 hours',
      },
      {
        id: 'visual-story',
        title: 'Build a one-page visual story',
        description: 'Choose one experiment dataset, ask a question, and answer it with no more than four charts.',
        type: 'project',
        duration: '4 hours',
      },
    ],
    published: true,
  },
  {
    id: 'machine-learning-foundations',
    title: 'Machine Learning Foundations',
    subjectId: 'data-science',
    level: 'advanced',
    duration: '6 weeks',
    summary:
      'Move from a clean dataset to a validated model, with the laboratory experiments as worked examples.',
    description:
      'Covers regression, clustering and text classification in the order the experiments introduce them. The emphasis is on splitting data correctly, reading evaluation metrics and explaining what a model actually learned.',
    icon: 'sparkles',
    featured: true,
    steps: [
      {
        id: 'sklearn-tutorial',
        title: 'scikit-learn: getting started',
        description: 'Estimators, predictors, transformers and the fit/predict interface.',
        url: 'https://scikit-learn.org/stable/getting_started.html',
        type: 'lesson',
        duration: '2 hours',
      },
      {
        id: 'exp-02',
        title: 'Experiment 02 - Simple Linear Regression',
        description: 'Train, inspect and evaluate a regression model on advertising data.',
        url: '/experiments/exp-02/overview',
        type: 'practice',
        duration: '2 hours',
      },
      {
        id: 'exp-09',
        title: 'Experiment 09 - Customer Segmentation with K-Means',
        description: 'Choose k, inspect clusters and describe each segment in plain language.',
        url: '/experiments/exp-09/overview',
        type: 'practice',
        duration: '3 hours',
      },
      {
        id: 'sklearn-kmeans',
        title: 'scikit-learn: K-Means clustering',
        description: 'Read the algorithm documentation and the evaluation guidance before returning to the experiment.',
        url: 'https://scikit-learn.org/stable/modules/clustering.html#k-means',
        type: 'resource',
        duration: '45 minutes',
      },
      {
        id: 'exp-10',
        title: 'Experiment 10 - Emotion Detection from Text',
        description: 'Apply a text pipeline end to end and review where the model fails.',
        url: '/experiments/exp-10/overview',
        type: 'practice',
        duration: '3 hours',
      },
    ],
    published: true,
  },
]

export function createPlatformSeed() {
  return {
    subjects: normaliseSubjects([
      {
        id: 'data-science',
        name: 'Data Science',
        shortName: 'Data Science',
        code: 'DS',
        tagline: 'Practical data analysis, machine learning and visualisation.',
        description:
          'The original laboratory: ten guided experiments, module material, datasets and the browser-based Python playground. Every experiment carries its own code, output and reference video.',
        icon: 'chart',
        accent: 'red',
        order: 1,
        core: true,
        published: true,
        highlights: [
          'Ten guided experiments with code and captured output',
          'Downloadable datasets, notebooks and module files',
          'A browser-based Python playground inside every part',
        ],
        contentSeeded: true,
        content: SUBJECT_SECTION_DEFAULTS['data-science'],
      },
      {
        id: 'cloud-computing',
        name: 'Cloud Computing',
        shortName: 'Cloud Computing',
        code: 'CC',
        tagline: 'Design, deploy and operate resilient systems on modern cloud platforms.',
        description:
          'A separate subject space for cloud fundamentals, deployment practice and operations. Its experiments, tools and resources are published independently, so nothing is copied from the Data Science catalogue.',
        icon: 'layers',
        accent: 'navy',
        order: 2,
        published: true,
        highlights: [
          'Independent content for every subject section',
          'Professional empty states until material is verified',
          'Developer Mode publishing with draft and preview',
        ],
        content: {
          experiments: [],
          modules: [],
          tools: [],
          resources: [],
          lab: [],
        },
        contentSeeded: true,
      },
    ]),
    hackathons: [],
    showcaseProjects: normaliseShowcaseProjects([SKYCAST]),
    learningPaths: normaliseLearningPaths(LEARNING_PATHS),
    careers: [],
  }
}

/* ------------------------------------------------------------------ *
 * Selectors
 * ------------------------------------------------------------------ */

export function selectSubjects(state) {
  return normaliseSubjects(state?.subjects)
}

export function selectPublishedSubjects(state) {
  return selectSubjects(state).filter((subject) => subject.published)
}

export function selectSubjectById(state, id) {
  return selectSubjects(state).find((subject) => subject.id === id) || null
}

export function selectHackathons(state) {
  return normaliseHackathons(state?.hackathons)
}

export function selectPublishedHackathons(state) {
  return selectHackathons(state).filter((hackathon) => hackathon.published)
}

export function selectHackathonById(state, id) {
  return selectHackathons(state).find((hackathon) => hackathon.id === id) || null
}

export function selectShowcaseProjects(state) {
  return normaliseShowcaseProjects(state?.showcaseProjects)
}

export function selectPublishedProjects(state) {
  return selectShowcaseProjects(state).filter((project) => project.published)
}

export function selectProjectById(state, id) {
  return selectShowcaseProjects(state).find((project) => project.id === id) || null
}

export function selectLearningPaths(state) {
  return normaliseLearningPaths(state?.learningPaths)
}

export function selectPublishedLearningPaths(state) {
  return selectLearningPaths(state).filter((path) => path.published)
}

export function selectLearningPathById(state, id) {
  return selectLearningPaths(state).find((path) => path.id === id) || null
}

export function selectCareers(state) {
  return normaliseCareers(state?.careers)
}

export function selectPublishedCareers(state) {
  return selectCareers(state).filter((career) => career.published)
}

export function selectCareerById(state, id) {
  return selectCareers(state).find((career) => career.id === id) || null
}

/** A career is expired after its deadline day, not at the start of it. */
export function isCareerExpired(career, today = new Date()) {
  if (!career?.deadline) return false
  const endOfDay = new Date(`${career.deadline}T23:59:59`)
  return Number.isFinite(endOfDay.getTime()) && endOfDay.getTime() < today.getTime()
}

export function isRegistrationClosed(hackathon, today = new Date()) {
  if (!hackathon) return true
  if (!hackathon.registrationEnabled) return true
  if (hackathon.phase === 'completed') return true
  if (!hackathon.registrationDeadline) return false
  const endOfDay = new Date(`${hackathon.registrationDeadline}T23:59:59`)
  return Number.isFinite(endOfDay.getTime()) && endOfDay.getTime() < today.getTime()
}

export function subjectSectionCount(subject, sectionId, context = {}) {
  if (!subject) return 0

  /*
   * Experiments, modules and projects are first-class collections shared by
   * every subject. Their counts come from the caller, because the collections
   * live outside the subject record. Tools, resources and lab are entries owned
   * by the subject itself.
   */
  if (sectionId === 'experiments') return context.experimentCount ?? 0
  if (sectionId === 'modules') return context.moduleCount ?? 0
  if (sectionId === 'projects') return context.projectCount ?? 0
  return subject.content?.[sectionId]?.length ?? 0
}

/* ------------------------------------------------------------------ *
 * Mutations
 * ------------------------------------------------------------------ */

function upsert(list, record) {
  const rows = Array.isArray(list) ? list : []
  return rows.some((row) => row.id === record.id)
    ? rows.map((row) => (row.id === record.id ? record : row))
    : [...rows, record]
}

export function upsertSubject(state, subject) {
  const record = normaliseSubject(subject, selectSubjects(state).length)
  if (!record) return state
  return { ...state, subjects: upsert(selectSubjects(state), record) }
}

export function removeSubject(state, id) {
  return {
    ...state,
    subjects: selectSubjects(state).filter((subject) => subject.id !== id),
  }
}

export function upsertHackathon(state, hackathon) {
  const record = normaliseHackathon(hackathon, selectHackathons(state).length)
  if (!record) return state
  record.updatedAt = new Date().toISOString()
  return { ...state, hackathons: upsert(selectHackathons(state), record) }
}

export function removeHackathon(state, id) {
  return {
    ...state,
    hackathons: selectHackathons(state).filter((hackathon) => hackathon.id !== id),
  }
}

export function upsertShowcaseProject(state, project) {
  const record = normaliseShowcaseProject(project, selectShowcaseProjects(state).length)
  if (!record) return state
  return { ...state, showcaseProjects: upsert(selectShowcaseProjects(state), record) }
}

export function removeShowcaseProject(state, id) {
  return {
    ...state,
    showcaseProjects: selectShowcaseProjects(state).filter((project) => project.id !== id),
  }
}

export function upsertLearningPath(state, path) {
  const record = normaliseLearningPath(path, selectLearningPaths(state).length)
  if (!record) return state
  return { ...state, learningPaths: upsert(selectLearningPaths(state), record) }
}

export function removeLearningPath(state, id) {
  return {
    ...state,
    learningPaths: selectLearningPaths(state).filter((path) => path.id !== id),
  }
}

export function upsertCareer(state, career) {
  const record = normaliseCareer(career, selectCareers(state).length)
  if (!record) return state
  return { ...state, careers: upsert(selectCareers(state), record) }
}

export function removeCareer(state, id) {
  return {
    ...state,
    careers: selectCareers(state).filter((career) => career.id !== id),
  }
}

/**
 * Inserts or replaces one entry inside one subject section.
 *
 * Every subject, including Data Science, owns its tools, resources and lab
 * entries in the same content block. Experiments, modules and projects have
 * richer collections of their own and are not written through this mutation.
 */
export function upsertSubjectEntry(state, subjectId, sectionId, entry) {
  const subject = selectSubjectById(state, subjectId)
  if (!subject || !SUBJECT_SECTIONS.some((section) => section.id === sectionId)) return state
  const record = normaliseSubjectEntry(entry)
  if (!record) return state
  const content = normaliseSubjectContent(subject.content)
  content[sectionId] = upsert(content[sectionId], record)
  return upsertSubject(state, { ...subject, content })
}

export function removeSubjectEntry(state, subjectId, sectionId, entryId) {
  const subject = selectSubjectById(state, subjectId)
  if (!subject) return state
  const content = normaliseSubjectContent(subject.content)
  if (!content[sectionId]) return state
  content[sectionId] = content[sectionId].filter((entry) => entry.id !== entryId)
  return upsertSubject(state, { ...subject, content })
}

/** Blank records for the developer forms.
 *
 * These deliberately do NOT go through the normalisers: every normaliser rejects
 * a record without a title, which is correct for storage but would make "New"
 * silently do nothing. The form is the place where a title is supplied; the
 * normaliser runs when the completed draft is saved.
 */
export function createEmptyHackathon() {
  const now = new Date().toISOString()
  return {
    id: newRecordId('hackathon'),
    title: '',
    phase: 'upcoming',
    mode: 'Hybrid',
    theme: '',
    summary: '',
    description: '',
    startDate: '',
    endDate: '',
    registrationDeadline: '',
    submissionDeadline: '',
    location: '',
    prize: '',
    banner: '',
    rules: [],
    problemStatements: [],
    teams: [],
    winners: [],
    submissionUrl: '',
    registrationEnabled: true,
    published: false,
    featured: false,
    createdAt: now,
    updatedAt: now,
  }
}

export function createEmptyShowcaseProject(subjectId = 'data-science') {
  return {
    id: newRecordId('project'),
    title: '',
    subjectId,
    category: 'Student project',
    summary: '',
    description: '',
    technologies: [],
    features: [],
    team: [],
    githubUrl: '',
    demoUrl: '',
    imageUrl: '',
    stage: 'completed',
    year: '',
    featured: false,
    published: false,
  }
}

export function createEmptyLearningPath() {
  return {
    id: newRecordId('path'),
    title: '',
    subjectId: 'data-science',
    level: 'beginner',
    duration: '',
    summary: '',
    description: '',
    icon: 'book',
    steps: [],
    featured: false,
    published: false,
  }
}

export function createEmptyCareer() {
  return {
    id: newRecordId('career'),
    title: '',
    company: '',
    companyUrl: '',
    companyAbout: '',
    type: 'Internship',
    workMode: 'On-site',
    location: '',
    skills: [],
    eligibility: '',
    description: '',
    applyUrl: '',
    deadline: '',
    postedAt: '',
    featured: false,
    published: false,
  }
}

export function createEmptySubjectEntry() {
  return {
    id: newRecordId('entry'),
    title: '',
    description: '',
    url: '',
    items: [],
    icon: '',
    level: '',
    duration: '',
    meta: '',
    type: '',
    published: false,
  }
}
