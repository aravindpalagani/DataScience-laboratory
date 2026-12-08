import { useMemo, useState } from 'react'
import { Link } from 'react-router-dom'

import ContentToolbar from '../components/ContentToolbar.jsx'
import EmptyState from '../components/EmptyState.jsx'
import Icon from '../components/Icon.jsx'
import Stagger from '../components/Stagger.jsx'
import { useContent } from '../store/ContentContext.jsx'
import { matchesQuery } from '../lib/platform.js'
import { PROJECT_STAGES } from '../store/platformStore.js'

/**
 * Unified Projects portal.
 *
 * Reads the `showcaseProjects` collection. The original SkyCast project is
 * seeded into that collection, so the old /projects page is preserved as real
 * content rather than replaced by a new empty gallery.
 */
export default function ShowcaseProjectsPage({ fixedSubject = null }) {
  const { publishedProjects, subjects, canEdit, getSubjectById } = useContent()
  const [query, setQuery] = useState('')
  const [subjectFilter, setSubjectFilter] = useState('all')
  const [stageFilter, setStageFilter] = useState('all')
  const [categoryFilter, setCategoryFilter] = useState('all')

  const source = publishedProjects
  const scoped = fixedSubject ? source.filter((project) => project.subjectId === fixedSubject) : source

  const categories = useMemo(
    () => [...new Set(scoped.map((project) => project.category).filter(Boolean))].sort(),
    [scoped],
  )

  const projects = useMemo(() => {
    const filtered = scoped.filter((project) => {
      if (!fixedSubject && subjectFilter !== 'all' && project.subjectId !== subjectFilter) return false
      if (stageFilter !== 'all' && project.stage !== stageFilter) return false
      if (categoryFilter !== 'all' && project.category !== categoryFilter) return false
      return matchesQuery(query, [
        project.title,
        project.summary,
        project.description,
        project.category,
        project.technologies,
        project.team,
        project.year,
      ])
    })
    return filtered.sort((a, b) => Number(b.featured) - Number(a.featured) || a.title.localeCompare(b.title))
  }, [scoped, fixedSubject, subjectFilter, stageFilter, categoryFilter, query])

  const subjectName = fixedSubject ? getSubjectById(fixedSubject)?.name : null
  const stageLabel = (stage) => PROJECT_STAGES.find((entry) => entry.value === stage)?.label || stage || ''

  return (
    <>
      <div className="page-head">
        <div className="page-head__text">
          <span className="badge badge--navy">
            <Icon name="grid" size={12} />
            {subjectName ? `${subjectName} · Projects` : 'Projects'}
          </span>
          <h1 className="page-head__title">{subjectName ? `${subjectName} projects` : 'Student projects'}</h1>
          <p className="page-head__lead">
            Applications, analyses and experiments built by students. Every entry links to the
            technology it uses and, where the team published one, its repository or live demo.
          </p>
        </div>
        {canEdit && (
          <Link className="btn btn--primary" to="/developer?tab=projects">
            <Icon name="plus" size={15} />
            Manage projects
          </Link>
        )}
      </div>

      {scoped.length > 0 && (
        <ContentToolbar
          query={query}
          onQueryChange={setQuery}
          placeholder="Search projects, technology or team"
          count={projects.length}
          total={scoped.length}
          onClear={() => {
            setQuery('')
            setSubjectFilter('all')
            setStageFilter('all')
            setCategoryFilter('all')
          }}
          filters={[
            ...(fixedSubject
              ? []
              : [
                  {
                    label: 'Subject',
                    value: subjectFilter,
                    onChange: setSubjectFilter,
                    options: subjects
                      .filter((subject) => subject.published)
                      .map((subject) => ({ value: subject.id, label: subject.name })),
                  },
                ]),
            {
              label: 'Stage',
              value: stageFilter,
              onChange: setStageFilter,
              options: PROJECT_STAGES,
            },
            {
              label: 'Category',
              value: categoryFilter,
              onChange: setCategoryFilter,
              options: categories.map((category) => ({ value: category, label: category })),
            },
          ]}
        />
      )}

      {scoped.length === 0 ? (
        <EmptyState
          icon="grid"
          title="No projects published yet"
          text={
            subjectName
              ? `No ${subjectName} projects have been published. Student work will appear here once the subject team publishes it.`
              : 'The project gallery is ready. Student projects will appear here once a developer publishes them.'
          }
          action={
            canEdit ? (
              <Link className="btn btn--primary" to="/developer?tab=projects">
                Publish the first project
              </Link>
            ) : null
          }
        />
      ) : projects.length === 0 ? (
        <EmptyState
          icon="search"
          title="No projects match those filters"
          text="Clear the search or choose a different subject, stage or category."
          action={
            <button
              type="button"
              className="btn"
              onClick={() => {
                setQuery('')
                setSubjectFilter('all')
                setStageFilter('all')
                setCategoryFilter('all')
              }}
            >
              Clear filters
            </button>
          }
        />
      ) : (
        <Stagger className="project-gallery">
          {projects.map((project) => (
            <article className="project-tile" key={project.id} data-pointer-card>
              <Link className="project-tile__media" to={`/projects/${project.id}`} tabIndex={-1} aria-hidden="true">
                {project.imageUrl ? (
                  <img src={project.imageUrl} alt="" loading="lazy" decoding="async" />
                ) : (
                  <span className="project-tile__placeholder">
                    <Icon name={project.subjectId === 'cloud-computing' ? 'layers' : 'code'} size={30} />
                  </span>
                )}
                {project.featured && <span className="project-tile__featured">Featured</span>}
              </Link>

              <div className="project-tile__body">
                <div className="project-tile__badges">
                  <span className={`badge${project.stage === 'completed' ? ' badge--success' : ' badge--navy'}`}>
                    {stageLabel(project.stage)}
                  </span>
                  <span className="chip">{project.category}</span>
                  {!project.published && <span className="badge badge--gold">Draft</span>}
                </div>
                <h2 className="project-tile__title">
                  <Link to={`/projects/${project.id}`}>{project.title}</Link>
                </h2>
                <p className="project-tile__text">{project.summary}</p>

                {project.technologies.length > 0 && (
                  <div className="project-tile__tech">
                    {project.technologies.slice(0, 5).map((technology) => (
                      <span className="chip" key={technology}>
                        {technology}
                      </span>
                    ))}
                  </div>
                )}

                <div className="project-tile__foot">
                  <span className="project-tile__meta">
                    {project.year || getSubjectById(project.subjectId)?.name || 'Student project'}
                  </span>
                  <Link className="btn btn--link" to={`/projects/${project.id}`}>
                    View project
                    <Icon name="arrowRight" size={14} />
                  </Link>
                </div>
              </div>
            </article>
          ))}
        </Stagger>
      )}
    </>
  )
}
