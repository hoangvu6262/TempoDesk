import { useProjectTaskRoute } from '../../tasks/routes/task-route-context'

const projectDate = new Intl.DateTimeFormat(undefined, { dateStyle: 'medium' })

export function ProjectOverviewPage() {
  const { project } = useProjectTaskRoute()

  return (
    <section
      className="td-project-overview"
      aria-labelledby="project-overview-heading"
    >
      <h2 id="project-overview-heading">Overview</h2>
      <dl className="td-project-overview__details">
        <div>
          <dt>Description</dt>
          <dd>{project.description || 'No description'}</dd>
        </div>
        <div>
          <dt>Last updated</dt>
          <dd>
            <time dateTime={project.updatedAt}>
              {projectDate.format(new Date(project.updatedAt))}
            </time>
          </dd>
        </div>
      </dl>
    </section>
  )
}
