import { Link } from 'react-router-dom'
import { sectionPath } from './ContextBar.jsx'
import Icon from './Icon.jsx'

/**
 * The clickable A / B / C ... section list on the experiment overview page.
 *
 * Letters come from the data, not from the markup, so a section inserted in the
 * middle renumbers every letter after it automatically.
 */
export default function SectionList({ experiment }) {
  return (
    <nav className="section-list" aria-label={`Sections of ${experiment.displayNumber}`}>
      <div className="section-list__head">
        <span className="eyebrow eyebrow--red">Experiment</span>
        <span className="badge badge--navy">
          {experiment.sectionCount} sections
        </span>
      </div>

      <ul className="section-list__items">
        {experiment.sections.map((section) => (
          <li key={section.id}>
            <Link
              className="section-item"
              to={sectionPath(experiment.id, section.id)}
            >
              <span className="section-item__letter" aria-hidden="true">
                {section.sectionLetter}
              </span>

              <span className="section-item__text">
                <span className="section-item__title">
                  <span className="visually-hidden">Section {section.sectionLetter}: </span>
                  {section.sectionTitle}
                </span>
                <span className="section-item__hint">
                  {section.code ? 'Video, code and result' : 'Video and explanation'}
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
