import { Link } from 'react-router-dom'
import { highlightTerms } from '../lib/format.js'
import { experimentPath } from './ContextBar.jsx'
import Icon from './Icon.jsx'

/**
 * Catalogue card for one experiment.
 *
 * The card is a single link, which keeps the tab order to one stop per experiment
 * instead of several nested interactive elements. The poster is lazy-loaded
 * because a full catalogue shows several of these at once.
 *
 * There is deliberately no menu button on this card and no edit control inside it.
 * A catalogue card is the most-clicked thing on the page, so anything added to it
 * is something every visitor sees and every reader has to tab past; experiment
 * management lives in one place instead, reached from "+ ADD" on the Experiments
 * section. The card is therefore unchanged from its original form: one link, one
 * tab stop, one purpose.
 */
export default function ExperimentCard({ experiment, terms = [], isAdded = false }) {
  return (
    <Link
      className="exp-card"
      to={experimentPath(experiment.id)}
      aria-label={`Open ${experiment.displayNumber}: ${experiment.experimentName}`}
    >
      <span className="exp-card__thumb">
        <img
          src={experiment.previewPoster}
          alt=""
          width="640"
          height="360"
          loading="lazy"
          decoding="async"
        />
        <span className="exp-card__num">{experiment.displayNumber}</span>
        {isAdded && (
          <span className="exp-card__added">
            <Icon name="check" size={11} strokeWidth={2.4} />
            Added
          </span>
        )}
      </span>

      <span className="exp-card__body">
        <span
          className="exp-card__name"
          /* Terms were escaped in highlightTerms, so this cannot inject markup. */
          dangerouslySetInnerHTML={{ __html: highlightTerms(experiment.experimentName, terms) }}
        />
        <span className="exp-card__tagline">{experiment.tagline}</span>

        <span className="exp-card__foot">
          <span className="exp-card__sections">
            {experiment.sectionCount} {experiment.sectionCount === 1 ? 'part' : 'parts'}
          </span>
          <span className="exp-card__go">
            Preview
            <Icon name="arrowRight" size={15} />
          </span>
        </span>
      </span>
    </Link>
  )
}