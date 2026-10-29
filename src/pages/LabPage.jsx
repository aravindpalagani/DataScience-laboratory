import Icon from '../components/Icon.jsx'
import { useContent } from '../store/ContentContext.jsx'

/**
 * Laboratory information page.
 *
 * Details about the MBU Data Science Laboratory: location, subject code,
 * facilities and how to use the portal. All copy comes from the content store.
 */
export default function LabPage() {
  const { site } = useContent()

  return (
    <>
      <div className="page-head">
        <div className="page-head__text">
          <span className="badge badge--navy">
            <Icon name="flask" size={12} />
            Lab
          </span>
          <h1 className="page-head__title">About the Laboratory</h1>
          <p className="page-head__lead">
            Mohan Babu University Data Science Laboratory - a digital portal for
            hands-on learning with Python, pandas, scikit-learn and Matplotlib.
          </p>
        </div>
      </div>

      <div className="lab-grid">
        <div className="card card--pad">
          <div className="card__head">
            <span className="badge badge--navy">
              <Icon name="mapPin" size={14} />
            </span>
            <h2 className="card__title" style={{ marginBottom: 0 }}>
              Location
            </h2>
          </div>
          <p className="rich__p">
            Sankararamam, Nellore, Andhra Pradesh, India
          </p>
        </div>

        <div className="card card--pad">
          <div className="card__head">
            <span className="badge badge--navy">
              <Icon name="fileText" size={14} />
            </span>
            <h2 className="card__title" style={{ marginBottom: 0 }}>
              Subject Code
            </h2>
          </div>
          <div className="lab-code">
            <span className="lab-code__label">{site.subjectCodeLabel}</span>
            <span className="lab-code__value">{site.subjectCode}</span>
          </div>
        </div>

        <div className="card card--pad">
          <div className="card__head">
            <span className="badge badge--navy">
              <Icon name="book" size={14} />
            </span>
            <h2 className="card__title" style={{ marginBottom: 0 }}>
              How to use the portal
            </h2>
          </div>
          <ul className="rich__list">
            <li>
              Browse experiments in the horizontal carousel on the home page.
            </li>
            <li>
              Open any experiment to read its overview, dataset and sections.
            </li>
            <li>
              Watch each part's video, read the code and study the captured result.
            </li>
            <li>
              Download notebooks and datasets from the experiment overview page.
            </li>
            <li>
              Visit Modules for teaching material and file downloads.
            </li>
          </ul>
        </div>

        <div className="card card--pad">
          <div className="card__head">
            <span className="badge badge--navy">
              <Icon name="code" size={14} />
            </span>
            <h2 className="card__title" style={{ marginBottom: 0 }}>
              Tech stack
            </h2>
          </div>
          <ul className="rich__list">
            <li>React 18 with Vite</li>
            <li>React Router for client-side navigation</li>
            <li>Supabase for content storage</li>
            <li>PrismJS for code syntax highlighting</li>
            <li>Pyodide for browser-based Python execution</li>
          </ul>
        </div>
      </div>
    </>
  )
}
