import { useState, type FormEvent } from 'react'
import { Button, FormField } from '../../../ui'
import { previewTaskDescription } from '../task-preview'

type TaskDescriptionProps = {
  description: string | null
  disabled: boolean
  onSave?: (description: string | null) => Promise<boolean>
}

export function TaskDescription({
  description,
  disabled,
  onSave,
}: TaskDescriptionProps) {
  const [draft, setDraft] = useState<string>()
  const [isExpanded, setExpanded] = useState(false)
  const [isSubmitting, setSubmitting] = useState(false)
  const { preview, isTruncated } = previewTaskDescription(description ?? '')

  async function submit(event: FormEvent) {
    event.preventDefault()
    if (!onSave || draft === undefined || disabled || isSubmitting) return
    setSubmitting(true)
    try {
      if (await onSave(draft.trim() || null)) setDraft(undefined)
    } finally {
      setSubmitting(false)
    }
  }

  return (
    <section
      className="td-task-details__description-section"
      aria-labelledby="task-description-heading"
    >
      <div className="td-task-details__section-heading">
        <h3 id="task-description-heading">Description</h3>
        {onSave && draft === undefined && (
          <Button
            size="small"
            variant="ghost"
            disabled={disabled}
            onClick={() => setDraft(description ?? '')}
          >
            Edit description
          </Button>
        )}
      </div>
      {draft !== undefined ? (
        <form
          className="td-task-details__editor"
          onSubmit={(event) => void submit(event)}
        >
          <FormField label="Description">
            {(props) => (
              <textarea
                {...props}
                autoFocus
                className="td-task-form__control td-task-form__textarea"
                rows={5}
                value={draft}
                disabled={isSubmitting}
                onChange={(event) => setDraft(event.target.value)}
              />
            )}
          </FormField>
          <div className="td-task-form__actions">
            <Button size="small" type="submit" disabled={disabled}>
              Save description
            </Button>
            <Button
              size="small"
              variant="ghost"
              disabled={isSubmitting}
              onClick={() => setDraft(undefined)}
            >
              Cancel
            </Button>
          </div>
        </form>
      ) : (
        <>
          <p
            id="task-description-text"
            className={
              preview
                ? 'td-task-details__description'
                : 'td-task-details__empty'
            }
          >
            {preview ? (isExpanded ? description : preview) : 'No description'}
            {isTruncated && !isExpanded && '…'}
          </p>
          {isTruncated && (
            <Button
              size="small"
              variant="ghost"
              aria-expanded={isExpanded}
              aria-controls="task-description-text"
              onClick={() => setExpanded((value) => !value)}
            >
              {isExpanded ? 'Show less' : 'Show full description'}
            </Button>
          )}
        </>
      )}
    </section>
  )
}
