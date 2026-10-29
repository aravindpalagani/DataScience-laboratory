import { Link } from 'react-router-dom'
import Icon from '../components/Icon.jsx'

/**
 * Learning resources page.
 *
 * Links to datasets, notebooks, source repositories and reference material
 * used across the laboratory. Everything here is either bundled with the
 * portal or points at a public, real destination.
 */
export default function ResourcesPage() {
  const resources = [
    {
      name: 'Datasets',
      description:
        'Datasets used in the experiments. Open the experiment that introduces each file to inspect or download it.',
      icon: 'database',
      items: [
        { label: 'monthly_sales_expenses.csv', to: '/experiments/exp-01/overview' },
        { label: 'advertising.csv', to: '/experiments/exp-02/overview' },
        { label: 'student_marks.csv', to: '/experiments/exp-07/overview' },
        { label: 'marketing_campaign.csv', to: '/experiments/exp-09/overview' },
        { label: 'product_reviews.csv', to: '/experiments/exp-08/overview' },
      ],
    },
    {
      name: 'Notebooks & Source',
      description:
        'Downloadable notebooks and Python source files from each experiment\'s Implementation section.',
      icon: 'book',
      items: [
        { label: '01_eda.py', to: '/experiments/exp-01/sections/implementation' },
        { label: '02_linear_regression.py', to: '/experiments/exp-02/sections/implementation' },
        { label: '03_visualisation.py', to: '/experiments/exp-03/sections/implementation' },
      ],
    },
    {
      name: 'Reference Documentation',
      description:
        'Public documentation for the libraries used in the laboratory.',
      icon: 'fileText',
      items: [
        { label: 'pandas', to: 'https://pandas.pydata.org/docs/' },
        { label: 'scikit-learn', to: 'https://scikit-learn.org/stable/' },
        { label: 'Matplotlib', to: 'https://matplotlib.org/stable/' },
        { label: 'vaderSentiment', to: 'https://github.com/cjhutto/vaderSentiment' },
        { label: 'Jupyter', to: 'https://jupyter.org/install' },
      ],
    },
    {
      name: 'YouTube References',
      description:
        'Experiment videos linked from each experiment\'s overview page.',
      icon: 'youtube',
      items: [
        { label: 'Experiment 01 - EDA', to: '/experiments/exp-01/overview' },
        { label: 'Experiment 02 - Regression', to: '/experiments/exp-02/overview' },
        { label: 'Experiment 03 - Visualisation', to: '/experiments/exp-03/overview' },
      ],
    },
  ]

  return (
    <>
      <div className="page-head">
        <div className="page-head__text">
          <span className="badge badge--navy">
            <Icon name="database" size={12} />
            Resources
          </span>
          <h1 className="page-head__title">Learning Resources</h1>
          <p className="page-head__lead">
            Datasets, notebooks, source files and reference documentation for
            Data Science Laboratory students.
          </p>
        </div>
      </div>

      <div className="resources-grid">
        {resources.map((group) => (
          <div key={group.name} className="card card--pad">
            <div className="card__head">
              <span className="badge badge--navy">
                <Icon name={group.icon} size={14} />
              </span>
              <h2 className="card__title" style={{ marginBottom: 0 }}>
                {group.name}
              </h2>
            </div>
            <p className="rich__p">{group.description}</p>
            <ul className="rich__list" style={{ marginTop: 'var(--sp-4)' }}>
              {group.items.map((item) => (
                <li key={item.label}>
                  <a
                    href={item.to}
                    className="chip"
                    target={item.to.startsWith('http') ? '_blank' : undefined}
                    rel={item.to.startsWith('http') ? 'noopener noreferrer' : undefined}
                  >
                    {item.label}
                  </a>
                </li>
              ))}
            </ul>
          </div>
        ))}
      </div>

      <div className="empty" style={{ marginTop: 'var(--sp-8)' }}>
        <span className="empty__icon">
          <Icon name="database" size={24} />
        </span>
        <h3 className="empty__title">Suggest a resource</h3>
        <p className="empty__text">
          Use the site content editor to add datasets, notebooks or reference
          links that should appear here for all students.
        </p>
      </div>
    </>
  )
}
