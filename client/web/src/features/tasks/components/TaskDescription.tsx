import { IconChevronRight, IconPencil } from '@tabler/icons-react'
import { useState, type FormEvent } from 'react'
import { Button, FormField } from '../../../ui'
import { previewTaskDescription } from '../task-preview'
import { getTaskRichTextPlainValue, readTaskRichText } from '../task-rich-text'
import { TaskDetailIconAction } from './TaskDetailIconAction'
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
  const richDescription = readTaskRichText(description ?? '')
  const { preview, isTruncated } = previewTaskDescription(
    richDescription
      ? getTaskRichTextPlainValue(richDescription)
      : (description ?? ''),
  )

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
        <div className="td-task-details__description-heading">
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
          {isSectionOpen && draft === undefined && isTruncated && (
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
        </div>
        {onSave && draft === undefined && (
          <TaskDetailIconAction
            label="Edit description"
            disabled={disabled}
            onClick={() => {
              setSectionOpen(true)
              setDraft(description ?? '')
            }}
          >
            <IconPencil />
          </TaskDetailIconAction>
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
        ) : description && richDescription ? (
          <TaskRichTextContent
            id="task-description-text"
            value={description}
            collapsed={isTruncated && !isExpanded}
          />
        ) : (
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
        )}
      </div>
    </section>
  )
}
