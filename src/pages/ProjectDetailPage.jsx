import { Link, Navigate, useParams } from 'react-router-dom'

import Icon from '../components/Icon.jsx'
import { useContent } from '../store/ContentContext.jsx'
import { PROJECT_STAGES } from '../store/platformStore.js'

/** One project, with the team, technology and public links it actually has. */
export default function ProjectDetailPage() {
  const { projectId } = useParams()
  const { showcaseProjects, getSubjectById, canEdit } = useContent()
  const project = showcaseProjects.find((entry) => entry.id === projectId)

  if (!project || !project.published) {
    return <Navigate to="/projects" replace />
  }

  const subject = getSubjectById(project.subjectId)
  const stage = PROJECT_STAGES.find((entry) => entry.value === project.stage)?.label || project.stage
  const related = showcaseProjects
    .filter(
      (entry) =>
        entry.id !== project.id &&
        entry.published &&
        entry.subjectId === project.subjectId,
    )
    .slice(0, 3)

  return (
    <>
      <div className="detail-head">
        <div className="detail-head__text">
          <span className="badge badge--navy">
            <Icon name="grid" size={12} />
            {subject?.name || 'Projects'} &middot; {project.category}
          </span>
          <h1 className="detail-head__title">{project.title}</h1>
          <p className="detail-head__lead">{project.summary}</p>
          <div className="detail-head__badges">
            <span className={`badge${project.stage === 'completed' ? ' badge--success' : ' badge--navy'}`}>
              {stage}
            </span>
            {project.year && <span className="chip">{project.year}</span>}
            {project.featured && <span className="badge badge--gold">Featured project</span>}
            {!project.published && <span className="badge badge--gold">Draft</span>}
          </div>
        </div>
        <div className="detail-head__actions">
          <Link className="btn btn--ghost" to="/projects">
            <Icon name="arrowLeft" size={15} />
            All projects
          </Link>
          {canEdit && (
            <Link className="btn btn--ghost" to="/developer?tab=projects">
              <Icon name="fileText" size={15} />
              Manage
            </Link>
          )}
        </div>
      </div>

      <div className="project-detail">
        <div className="project-detail__media">
          {project.imageUrl ? (
            <img src={project.imageUrl} alt={`${project.title} preview`} loading="lazy" decoding="async" />
          ) : (
            <span className="project-detail__placeholder">
              <Icon name={project.subjectId === 'cloud-computing' ? 'layers' : 'code'} size={44} />
              <span>No preview image published</span>
            </span>
          )}
        </div>

        <div className="project-detail__body">
          {project.description && (
            <section className="detail-block">
              <h2 className="detail-block__title">About the project</h2>
              <p className="rich__p">{project.description}</p>
            </section>
          )}

          {project.features.length > 0 && (
            <section className="detail-block">
              <h2 className="detail-block__title">What it does</h2>
              <ul className="rich__list">
                {project.features.map((feature) => (
                  <li key={feature}>{feature}</li>
                ))}
              </ul>
            </section>
          )}

          {project.technologies.length > 0 && (
            <section className="detail-block">
              <h2 className="detail-block__title">Technologies</h2>
              <div className="chip-row">
                {project.technologies.map((technology) => (
                  <span className="chip" key={technology}>
                    {technology}
                  </span>
                ))}
              </div>
            </section>
          )}

          {project.team.length > 0 && (
            <section className="detail-block">
              <h2 className="detail-block__title">Team</h2>
              <ul className="rich__list">
                {project.team.map((member) => (
                  <li key={member}>{member}</li>
                ))}
              </ul>
            </section>
          )}

          {(project.githubUrl || project.demoUrl) && (
            <section className="detail-block">
              <h2 className="detail-block__title">Explore it</h2>
              <div className="detail-links">
                {project.githubUrl && (
                  <a
                    className="btn btn--primary"
                    href={project.githubUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                  >
                    <Icon name="github" size={16} />
                    Source on GitHub
                    <Icon name="externalLink" size={14} />
                  </a>
                )}
                {project.demoUrl && (
                  <a
                    className="btn btn--ghost"
                    href={project.demoUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                  >
                    <Icon name="externalLink" size={15} />
                    Live demo
                  </a>
                )}
              </div>
            </section>
          )}
        </div>
      </div>

      {related.length > 0 && (
        <section className="related-block" aria-labelledby="related-projects">
          <div className="section-heading">
            <div>
              <span className="eyebrow">More work</span>
              <h2 className="section-heading__title" id="related-projects">
                Other {subject?.name || 'subject'} projects
              </h2>
            </div>
            <Link className="btn btn--ghost" to="/projects">
              View all
            </Link>
          </div>
          <div className="platform-grid platform-grid--three">
            {related.map((entry) => (
              <Link className="platform-card card card--hover card--pad" key={entry.id} to={`/projects/${entry.id}`}>
                <div className="platform-card__head">
                  <span className="platform-card__icon">
                    <Icon name="grid" size={18} />
                  </span>
                  <span className="chip">{entry.category}</span>
                </div>
                <h3 className="platform-card__title">{entry.title}</h3>
                <p className="platform-card__text">{entry.summary}</p>
              </Link>
            ))}
          </div>
        </section>
      )}
    </>
  )
}
