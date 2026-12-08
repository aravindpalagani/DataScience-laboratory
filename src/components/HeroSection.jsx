import { Link } from 'react-router-dom'
import AnimatedCounter from './AnimatedCounter.jsx'
import Icon from './Icon.jsx'
import StudentIdCard from './StudentIdCard.jsx'

/**
 * Home hero.
 *
 * The student identity card stays exactly where it was - in the right column,
 * with its own edit menu - while the copy now introduces the whole university
 * platform rather than only the Data Science laboratory.
 */
export default function HeroSection({
  subjectCount = 0,
  projectCount = 0,
  hackathonCount = 0,
  experimentCount = 0,
}) {
  return (
    <section className="hero hero--platform" aria-labelledby="hero-title">
      <div className="hero__inner">
        <div className="hero__copy">
          <span className="hero__eyebrow">
            <Icon name="sparkles" size={14} strokeWidth={1.8} />
            Mohan Babu University &middot; Digital learning platform
          </span>

          <h1 className="hero__title" id="hero-title">
            One campus.
            <br />
            Every pathway.
          </h1>

          <p className="hero__description">
            Move between subjects, build in hackathons, publish student projects and follow a
            structured path from first principles to a working result. The original laboratory
            is still here, now part of a larger academic platform.
          </p>

          <div className="hero__actions">
            <Link className="btn btn--primary" to="/subjects" data-magnetic>
              <span className="btn__plus" aria-hidden="true">
                <Icon name="grid" size={16} strokeWidth={1.9} />
              </span>
              Explore subjects
            </Link>
            <Link className="btn btn--ghost" to="/skill-learn" data-magnetic>
              Browse Skill Learn
              <Icon name="arrowRight" size={15} />
            </Link>
          </div>

          <div className="hero__stats">
            <span className="hero__stat">
              <AnimatedCounter className="hero__stat__value" value={subjectCount} />
              <span className="hero__stat__label">subjects</span>
            </span>
            <span className="hero__stat">
              <AnimatedCounter className="hero__stat__value" value={experimentCount} />
              <span className="hero__stat__label">experiments</span>
            </span>
            <span className="hero__stat">
              <AnimatedCounter className="hero__stat__value" value={projectCount} />
              <span className="hero__stat__label">projects</span>
            </span>
            <span className="hero__stat">
              <AnimatedCounter className="hero__stat__value" value={hackathonCount} />
              <span className="hero__stat__label">live events</span>
            </span>
          </div>
        </div>

        <aside className="hero__student" id="student" aria-label="Student identification">
          <StudentIdCard />
        </aside>
      </div>
    </section>
  )
}
