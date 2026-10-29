import { Link } from 'react-router-dom'
import Icon from './Icon.jsx'
import StudentIdCard from './StudentIdCard.jsx'

/**
 * Data Science Laboratory hero section.
 *
 * Left: headline, description, two calls to action and the catalogue counts.
 * Right: the existing student ID card, in the space that used to hold the
 * pointer-reactive data visualisation. The card is the same component used
 * elsewhere (and still carries its own edit menu) - it is only repositioned.
 */
export default function HeroSection({ experimentCount = 0, moduleCount = 0 }) {
  return (
    <section className="hero" aria-labelledby="hero-title">
      <div className="hero__inner">
        {/* ---- left: copy ---- */}
        <div className="hero__copy">
          <span className="hero__eyebrow">
            <Icon name="flask" size={14} strokeWidth={1.8} />
            Mohan Babu University &middot; Data Science Laboratory
          </span>

          <h1 className="hero__title" id="hero-title">
            Explore the World of Data Science
          </h1>

          <p className="hero__description">
            Learn Python, explore datasets, visualise insights and experiment
            with real-world data analysis in an interactive digital laboratory.
          </p>

          <div className="hero__actions">
            <Link
              to="/#experiments"
              className="btn btn--primary"
              style={{ paddingInline: 'var(--sp-7)' }}
            >
              <span className="btn__plus" aria-hidden="true">
                <Icon name="arrowRight" size={16} strokeWidth={2} />
              </span>
              Explore Experiments
            </Link>
            <Link
              to="/modules"
              className="btn btn--ghost"
              style={{ paddingInline: 'var(--sp-7)' }}
            >
              Explore Modules
            </Link>
          </div>

          <div className="hero__stats">
            <span className="hero__stat">
              <span className="hero__stat__value">{experimentCount}</span>
              <span className="hero__stat__label">experiments</span>
            </span>
            <span className="hero__stat">
              <span className="hero__stat__value">{moduleCount}</span>
              <span className="hero__stat__label">modules</span>
            </span>
            <span className="hero__stat">
              <span className="hero__stat__value">Python</span>
              <span className="hero__stat__label">notebooks</span>
            </span>
          </div>
        </div>

        {/* ---- right: the existing student identification card ---- */}
        <aside className="hero__student" id="student" aria-label="Student identification">
          <StudentIdCard />
        </aside>
      </div>
    </section>
  )
}

