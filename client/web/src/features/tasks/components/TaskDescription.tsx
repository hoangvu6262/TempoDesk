import { IconChevronRight, IconPencil } from '@tabler/icons-react'
import { useLayoutEffect, useRef, useState, type FormEvent } from 'react'
import { Button, FormField } from '../../../ui'
import { TaskIconAction } from './TaskIconAction'
import { TaskRichTextContent } from './TaskRichTextContent'
import { TaskRichTextEditor } from './TaskRichTextEditor'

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
  const [isSectionOpen, setSectionOpen] = useState(true)
  const [isExpanded, setExpanded] = useState(false)
  const [isSubmitting, setSubmitting] = useState(false)
  const [isTruncated, setTruncated] = useState(false)
  const previewRef = useRef<HTMLDivElement>(null)
  const isEditing = draft !== undefined

  useLayoutEffect(() => {
    const preview = previewRef.current
    const content = preview?.firstElementChild
    if (!preview || !content || isExpanded || !isSectionOpen || isEditing)
      return
    const measure = () =>
      setTruncated(preview.scrollHeight > preview.clientHeight)
    measure()
    const observer = new ResizeObserver(measure)
    observer.observe(content)
    return () => observer.disconnect()
  }, [description, isEditing, isExpanded, isSectionOpen])

  async function submit(event: FormEvent) {
    event.preventDefault()
    if (!onSave || draft === undefined || disabled || isSubmitting) return
    setSubmitting(true)
    try {
      if (await onSave(draft.trim() || null)) {
        setExpanded(false)
        setDraft(undefined)
      }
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
        <h3 id="task-description-heading">
          <button
            type="button"
            className="td-task-details__disclosure"
            aria-expanded={isSectionOpen}
            aria-controls="task-description-content"
            onClick={() => setSectionOpen((value) => !value)}
          >
            Description <IconChevronRight aria-hidden="true" />
          </button>
        </h3>
        {onSave && draft === undefined && (
          <TaskIconAction
            label="Edit description"
            disabled={disabled}
            onClick={() => {
              setSectionOpen(true)
              setDraft(description ?? '')
            }}
          >
            <IconPencil />
          </TaskIconAction>
        )}
      </div>
      <div
        className="td-task-details__description-content"
        id="task-description-content"
        hidden={!isSectionOpen}
      >
        {draft !== undefined ? (
          <form
            className="td-task-details__editor"
            onSubmit={(event) => void submit(event)}
          >
            <FormField label="Description">
              {(props) => (
                <TaskRichTextEditor
                  {...props}
                  label="Description"
                  placeholder="Write a description"
                  autoFocus
                  value={draft}
                  disabled={disabled || isSubmitting}
                  onChange={setDraft}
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
        ) : description?.trim() ? (
          <>
            <div
              ref={previewRef}
              id="task-description-text"
              className="td-task-details__description-preview"
              data-expanded={isExpanded || undefined}
              data-truncated={isTruncated || undefined}
            >
              <TaskRichTextContent value={description} />
            </div>
            {isTruncated && (
              <button
                type="button"
                className="td-task-details__description-toggle"
                aria-expanded={isExpanded}
                aria-controls="task-description-text"
                onClick={() => setExpanded((value) => !value)}
              >
                {isExpanded ? 'Show less' : 'Show full description'}
              </button>
            )}
          </>
        ) : (
          <p className="td-task-details__empty">No description</p>
        )}
      </div>
    </section>
  )
}
