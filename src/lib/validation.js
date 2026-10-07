/**
 * Form validation.
 *
 * Kept separate from the editors so the rules are stated once and reused. Each
 * validator returns a map of field -> message, so a form can render messages
 * inline next to the field they belong to.
 */

/** Trims and treats whitespace-only input as empty. */
const clean = (value) => String(value ?? '').trim()

export function isBlank(value) {
  return clean(value).length === 0
}

/** Any http(s) URL, or a bare domain the browser would accept. */
export function isValidUrl(value) {
  const text = clean(value)
  if (!text) return true // optional fields may legitimately be empty
  try {
    const url = new URL(/^https?:/i.test(text) ? text : `https://${text}`)
    return Boolean(url.hostname) && url.hostname.includes('.')
  } catch {
    return false
  }
}

/** Images only. Mirrors the accept list on the file input. */
export function isValidImageType(file) {
  if (!file) return false
  return /^image\/(png|jpeg|jpg|webp|gif|avif|bmp)$/i.test(file.type)
}

/* ------------------------------------------------------------------ *
 * Field groups
 * ------------------------------------------------------------------ */

export function validateStudent(student) {
  const errors = {}

  if (isBlank(student.name)) errors.name = 'Student name cannot be empty.'
  if (isBlank(student.idNumber)) errors.idNumber = 'ID number cannot be empty.'
  if (isBlank(student.section)) errors.section = 'Section cannot be empty.'
  if (isBlank(student.faculty)) errors.faculty = 'Faculty cannot be empty.'
  if (isBlank(student.profession)) errors.profession = 'Profession cannot be empty.'

  /*
   * The four optional profile links.
   *
   * Each is checked only when it has been filled in, because all four are optional
   * and an empty one is a deliberate "this student has no account there". The card
   * hides the icon for a blank URL, so a blank is a valid state, not a missing one.
   */
  for (const field of ['githubUrl', 'linkedinUrl', 'youtubeUrl', 'instagramUrl']) {
    if (!isValidUrl(student[field])) {
      errors[field] = 'Enter a valid URL, or leave this empty.'
    }
  }

  return errors
}

export function validateExperiment(experiment) {
  const errors = {}

  if (isBlank(experiment.experimentName)) {
    errors.experimentName = 'Experiment name cannot be empty.'
  }
  if (!isValidUrl(experiment.githubLink)) {
    errors.githubLink = 'Enter a valid URL, for example https://github.com/you/repo'
  }
  if (experiment.youtubeLink && !isValidUrl(experiment.youtubeLink)) {
    errors.youtubeLink = 'Enter a valid URL, or leave this empty.'
  }

  // Sections need a title; blank ones are almost always accidental.
  const seenTitles = new Set()
  ;(experiment.sections || []).forEach((section, index) => {
    if (isBlank(section.sectionTitle)) {
      errors[`section.${section.id}.title`] = `Section ${index + 1} needs a title.`
    } else if (seenTitles.has(clean(section.sectionTitle).toLowerCase())) {
      errors[`section.${section.id}.title`] = 'Two sections cannot share the same title.'
    } else {
      seenTitles.add(clean(section.sectionTitle).toLowerCase())
    }

    /*
     * A part's own repository link, which is separate from the experiment's. Only
     * checked when filled in - an empty one simply means the part page shows no
     * GitHub icon at all.
     */
    if (!isValidUrl(section.githubLink)) {
      errors[`section.${section.id}.githubLink`] =
        'Enter a valid URL, for example https://github.com/you/repo, or leave this empty.'
    }
  })

  ;(experiment.videos || []).forEach((video, index) => {
    if (isBlank(video.url)) {
      errors[`video.${video.id}.url`] = `Video ${index + 1} needs a link.`
    } else if (!isValidUrl(video.url)) {
      errors[`video.${video.id}.url`] = `Video ${index + 1} has an invalid URL.`
    }
  })

  return errors
}

export function validateSite(site) {
  const errors = {}

  if (isBlank(site.universityName)) errors.universityName = 'University name cannot be empty.'
  if (isBlank(site.universityNameDisplay)) {
    errors.universityNameDisplay = 'The displayed university name cannot be empty.'
  }
  if (isBlank(site.labName)) errors.labName = 'Laboratory name cannot be empty.'
  if (isBlank(site.labNameDisplay)) {
    errors.labNameDisplay = 'The displayed laboratory name cannot be empty.'
  }
  if (isBlank(site.subjectCode)) errors.subjectCode = 'Subject code cannot be empty.'
  if (isBlank(site.subjectCodeLabel)) {
    errors.subjectCodeLabel = 'The subject code label cannot be empty.'
  }

  return errors
}

/** True when at least one field has an error. */
export const hasErrors = (errors) => Object.keys(errors).length > 0

/** Flattens the error map into one sentence for a toast or summary. */
export function summarise(errors, limit = 3) {
  const messages = Object.values(errors)
  if (!messages.length) return ''
  if (messages.length <= limit) return messages.join(' ')
  return `${messages.slice(0, limit).join(' ')} (+${messages.length - limit} more)`
}