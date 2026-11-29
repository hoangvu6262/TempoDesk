import './Skeleton.scss'

type SkeletonLayout = 'line' | 'list' | 'form' | 'cards' | 'board' | 'backlog'

export function Skeleton({
  label,
  layout = 'list',
}: {
  label: string
  layout?: SkeletonLayout
}) {
  const panels =
    layout === 'board' || layout === 'cards' ? 3 : layout === 'backlog' ? 2 : 1
  const rows = layout === 'line' ? 1 : layout === 'form' ? 3 : 4
  return (
    <div
      className="td-skeleton"
      data-layout={layout}
      role="status"
      aria-label={label}
    >
      {Array.from({ length: panels }, (_, panel) => (
        <div className="td-skeleton__panel" aria-hidden="true" key={panel}>
          {Array.from({ length: rows }, (_, row) => (
            <div className="td-skeleton__row" key={row}>
              {layout === 'form' && <span className="td-skeleton__label" />}
              <span className="td-skeleton__block" />
              {(layout === 'list' || layout === 'backlog') && (
                <span className="td-skeleton__detail" />
              )}
            </div>
          ))}
        </div>
      ))}
    </div>
  )
}
