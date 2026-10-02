import Icon from './Icon.jsx'

/** "SUMMARY OF EXPERIMENT" panel: readable prose plus the key takeaways. */
export default function SummaryPanel({ summary = [], takeaways = [] }) {
  if (!summary.length && !takeaways.length) return null

  return (
    <section className="summary" aria-labelledby="summary-title">
      <h2 className="summary__label" id="summary-title">
        <Icon name="fileText" size={15} />
        Summary of Experiment
      </h2>

      <div className="summary__body">
        {summary.map((paragraph, index) => (
          <p key={index}>{paragraph}</p>
        ))}
      </div>

      {takeaways.length > 0 && (
        <div className="summary__takeaways">
          <p className="summary__takeaways-title">
            <Icon name="lightbulb" size={14} />
            Key takeaways
          </p>
          <ul>
            {takeaways.map((item, index) => (
              <li key={index}>
                <Icon name="check" size={14} strokeWidth={2.4} />
                <span>{item}</span>
              </li>
            ))}
          </ul>
        </div>
      )}
    </section>
  )
}
