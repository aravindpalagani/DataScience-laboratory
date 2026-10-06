import { Link } from 'react-router-dom'
import { sectionPath } from './ContextBar.jsx'
import Icon from './Icon.jsx'
import PartVideo from './PartVideo.jsx'

/**
 * The clickable A / B / C ... list on the experiment overview page.
 *
 * Visitors are shown these as "Part A", "Part B" and so on. The data model still
 * calls them sessions - nothing about storage or ids or URLs changed - this is
 * purely the wording a visitor reads, and it is applied wherever a part is named.
 *
 * Letters come from the data, not from the markup, so a part inserted in the
 * middle renumbers every letter after it automatically. The count is derived the
 * same way, so an experiment with 4 sessions shows 4 parts and never a
 * hard-coded number.
 *
 * Each row is one link and nothing else. Part fields are edited inside the
 * experiment editor - the one editor that already holds every part - reached from
 * "+ ADD" on the home page, so no row carries a control of its own.
 */
export default function SectionList({ experiment }) {
  return (
    <nav className="section-list" aria-label={`Parts of ${experiment.displayNumber}`}>
      <div className="section-list__head">
        <span className="eyebrow eyebrow--red">Experiment</span>
        <span className="badge badge--navy">
          {experiment.sectionCount} {experiment.sectionCount === 1 ? 'part' : 'parts'}
        </span>
      </div>

      <ul className="section-list__items">
        {experiment.sections.map((section) => (
          <li key={section.id}>
            <Link className="section-item" to={sectionPath(experiment.id, section.id)}>
              <span className="section-item__letter" aria-hidden="true">
                {section.sectionLetter}
              </span>

              {/*
                This part's own video, as a hover-to-play preview. It is read from
                the part being rendered, so each row previews a different video -
                and a part without one shows an honest "no video" marker instead of
                borrowing the experiment's clip.
              */}
              <PartVideo
                part={section}
                heading={section.sectionTitle}
                variant="hover"
                className="section-item__video"
              />

              <span className="section-item__text">
                <span className="section-item__title">
                  <span className="visually-hidden">Part {section.sectionLetter}: </span>
                  {section.sectionTitle}
                </span>
                <span className="section-item__hint">
                  {describePart(section)}
                </span>
              </span>

              <span className="section-item__go" aria-hidden="true">
                <Icon name="chevronRight" size={18} />
              </span>
            </Link>
          </li>
        ))}
      </ul>
    </nav>
  )
}

/**
 * A one-line summary of what a part actually holds.
 *
 * The video is reported honestly: a part with no video of its own says so,
 * rather than implying one is there.
 */
function describePart(section) {
  const video = section.partVideo ? 'Video, ' : 'No video, '
  const rest = section.code ? 'code and result' : 'explanation'
  return video + rest
}