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

/**
 * Primary navigation.
 *
 * Exactly five destinations, in the order the university platform brief asks
 * for. Subjects carries the two subject portals; the rest are single links.
 * Home is reached from the institutional mark, which is the normal convention
 * for a university site.
 */
export const PRIMARY_NAV = [
  {
    label: 'Subjects',
    to: '/subjects',
    children: [
      { label: 'All subjects', to: '/subjects' },
      { label: 'Data Science', to: '/subjects/data-science' },
      { label: 'Cloud Computing', to: '/subjects/cloud-computing' },
    ],
  },
  { label: 'Hackathon', to: '/hackathon' },
  { label: 'Projects', to: '/projects' },
  { label: 'Skill Learn', to: '/skill-learn' },
  { label: 'Careers', to: '/careers' },
]

/** Kept as a compatibility export for any code that still imports NAV_LINKS. */
export const NAV_LINKS = PRIMARY_NAV

export const FOOTER_LINKS = [
  { to: '/subjects', label: 'Subjects' },
  { to: '/hackathon', label: 'Hackathon' },
  { to: '/projects', label: 'Projects' },
  { to: '/skill-learn', label: 'Skill Learn' },
  { to: '/careers', label: 'Careers' },
  { to: '/developer', label: 'Developer Mode' },
]
