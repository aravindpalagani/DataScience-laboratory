import { useContent } from '../store/ContentContext.jsx'
import { SUBJECT_SECTIONS } from '../store/platformStore.js'
import SubjectSectionEntries from '../components/SubjectSectionEntries.jsx'

/**
 * The old top-level Tools, Resources and Lab addresses.
 *
 * They are kept so existing links and bookmarks still work. The content they
 * show belongs to the core subject, which is the subject the legacy routes
 * always described. No page here names that subject: the `core` flag on the
 * subject record decides it.
 */
export default function LegacySubjectSectionPage({ sectionId }) {
  const { publishedSubjects } = useContent()
  const subject = publishedSubjects.find((entry) => entry.core) || publishedSubjects[0] || null
  const section = SUBJECT_SECTIONS.find((entry) => entry.id === sectionId)

  if (!section) return null

  return <SubjectSectionEntries subject={subject} section={section} />
}
