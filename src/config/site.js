/**
 * Single source of truth for every piece of institutional copy on the site.
 *
 * Everything here is intentionally a placeholder so the lab can swap in real
 * values from a single file. Nothing in the components hardcodes these strings.
 */

export const SITE = {
  /* ---------------------------------------------------------------- brand */
  universityName: 'Mohan Babu University',
  /** Rendered in the display serif, upper case, in the header card. */
  universityNameDisplay: 'MOHAN BABU UNIVERSITY',
  labName: 'Data Science Laboratory',
  labNameDisplay: 'DATA SCIENCE LABORATORY',
  location: 'Sankararamam, Nellore, Andhra Pradesh, India',

  /* ------------------------------------------------- the subject code line */
  subjectCodeLabel: 'SUBJECT CODE',
  /** Placeholder - replace with the real course code, e.g. '23CS2101'. */
  subjectCode: '[ SUBJECT CODE ]',

  /* ----------------------------------------------------------------- logo */
  logo: {
    src: '/assets/mbu-logo.png',
    /** Intrinsic pixel size of the supplied artwork - used to lock the ratio. */
    width: 278,
    height: 143,
    alt: 'Mohan Babu University official logo',
  },
  favicon: '/favicon.png',
}

/**
 * Student identity shown on the ID card. Left as generic placeholders on
 * purpose - no real student data is invented anywhere in this project.
 *
 * `photo: null` renders the built-in photo placeholder frame.
 */
export const STUDENT = {
  photo: null,
  name: 'Your Name',
  idNumber: 'Your ID',
  section: 'Your Section',
  faculty: 'Data Science',
  profession: 'Student',
  cardLabel: 'LAB IDENTIFICATION CARD',
}

/** Ordered rows rendered on the student ID card, in the required order. */
export const STUDENT_FIELDS = [
  { key: 'name', label: 'Name' },
  { key: 'idNumber', label: 'ID Number' },
  { key: 'section', label: 'Section' },
  { key: 'faculty', label: 'Faculty' },
  { key: 'profession', label: 'Profession' },
]

/** Primary navigation targets for the top bar. */
export const NAV_LINKS = [
  { to: '/', label: 'Home', end: true },
  { to: '/#experiments', label: 'Experiments' },
  /*
   * Modules is a first-class destination, not a section of Home.
   *
   * A real route rather than a hash, so it has its own page, its own URL, and a
   * genuine "you are here" state from NavLink - exactly as Home does. Home does not
   * also carry a modules section: one place, one click.
   */
  { to: '/modules', label: 'Modules' },
  { to: '/tools', label: 'Tools' },
  { to: '/projects', label: 'Projects' },
  { to: '/resources', label: 'Resources' },
  { to: '/lab', label: 'Lab' },
]

export const FOOTER_LINKS = [
  { to: '/', label: 'Dashboard' },
  { to: '/#experiments', label: 'Experiment Catalogue' },
  { to: '/#student', label: 'Student Card' },
]
