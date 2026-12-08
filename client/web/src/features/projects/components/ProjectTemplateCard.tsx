import { IconTemplate } from '@tabler/icons-react'
import { Button } from '../../../ui'

export function ProjectTemplateCard({
  name,
  description,
  imageSrc,
  onUse,
}: {
  name: string
  description?: string | null
  imageSrc?: string
  onUse?: (trigger: HTMLButtonElement) => void
}) {
  return (
    <li className="td-project-template-card">
      <div className="td-project-template-card__art" aria-hidden="true">
        {imageSrc ? (
          <img src={imageSrc} alt="" width={600} height={400} />
        ) : (
          <IconTemplate />
        )}
      </div>
      <div className="td-project-template-card__details">
        <h3>{name}</h3>
        {description && <p>{description}</p>}
        {onUse && (
          <Button
            size="small"
            variant="secondary"
            aria-label={`Use template for ${name}`}
            onClick={(event) => onUse(event.currentTarget)}
          >
            Use template
          </Button>
        )}
      </div>
    </li>
  )
}
