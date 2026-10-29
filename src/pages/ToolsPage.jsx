import { Link } from 'react-router-dom'
import Icon from '../components/Icon.jsx'

/**
 * Data Science tools page.
 *
 * Lists the programming and analysis tools used across the laboratory,
 * with links to where each one appears in the portal and to external
 * documentation. No external service is called - every link points at
 * a real route or a public documentation page.
 */
export default function ToolsPage() {
  const tools = [
    {
      name: 'Python Playground',
      description:
        'Run Python code in the browser within any experiment part. The playground loads packages on demand and displays output inline.',
      icon: 'code',
      to: '/',
      label: 'Open the catalogue',
    },
    {
      name: 'pandas',
      description:
        'Data manipulation and analysis library used in Experiments 1, 7 and 8 for GroupBy, reshaping and summary statistics.',
      icon: 'fileText',
      to: 'https://pandas.pydata.org/docs/',
      label: 'pandas documentation',
    },
    {
      name: 'scikit-learn',
      description:
        'Machine learning library used in Experiments 2, 9 and 10 for regression, clustering and classification.',
      icon: 'chart',
      to: 'https://scikit-learn.org/stable/',
      label: 'scikit-learn documentation',
    },
    {
      name: 'Matplotlib',
      description:
        'Plotting library used in Experiment 3 for dashboards and in Experiments 8 and 9 for statistical visualisations.',
      icon: 'chart',
      to: 'https://matplotlib.org/stable/',
      label: 'Matplotlib documentation',
    },
    {
      name: 'Jupyter Notebook',
      description:
        'Interactive notebook environment referenced in experiment setup steps. Download notebooks from any experiment page.',
      icon: 'book',
      to: 'https://jupyter.org/install',
      label: 'Jupyter installation guide',
    },
    {
      name: 'vaderSentiment',
      description:
        'Lexicon-based sentiment analyser used in Experiment 8 to classify product reviews as Positive, Negative or Neutral.',
      icon: 'sparkles',
      to: 'https://github.com/cjhutto/vaderSentiment',
      label: 'vaderSentiment on GitHub',
    },
  ]

  return (
    <>
      <div className="page-head">
        <div className="page-head__text">
          <span className="badge badge--navy">
            <Icon name="chart" size={12} />
            Tools
          </span>
          <h1 className="page-head__title">Laboratory Tools</h1>
          <p className="page-head__lead">
            Programming libraries, analysis environments and documentation used across
            the Data Science Laboratory experiments.
          </p>
        </div>
      </div>

      <div className="module-grid">
        {tools.map((tool) => (
          <a
            key={tool.name}
            href={tool.to}
            className="card card--hover card--pad"
            target={tool.to.startsWith('http') ? '_blank' : undefined}
            rel={tool.to.startsWith('http') ? 'noopener noreferrer' : undefined}
          >
            <div className="card__head">
              <span className="badge badge--navy">
                <Icon name={tool.icon} size={14} />
              </span>
            </div>
            <h2 className="card__title" style={{ marginBottom: 'var(--sp-2)' }}>
              {tool.name}
            </h2>
            <p className="rich__p">{tool.description}</p>
            <span className="chip" style={{ display: 'inline-flex', marginTop: 'var(--sp-3)' }}>
              <Icon name="arrowUpRight" size={12} strokeWidth={1.6} />
              {tool.label}
            </span>
          </a>
        ))}
      </div>

      <div className="empty" style={{ marginTop: 'var(--sp-8)' }}>
        <span className="empty__icon">
          <Icon name="flask" size={24} />
        </span>
        <h3 className="empty__title">Need a tool that is not listed?</h3>
        <p className="empty__text">
          Request it through the site content editor, or add it to an experiment’s
          tools list from the experiment management panel.
        </p>
      </div>
    </>
  )
}
