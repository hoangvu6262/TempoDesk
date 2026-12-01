import { Dialog } from '@base-ui/react/dialog'
import { useState } from 'react'
import type { WorkTask } from '../../../api/task-api'
import { Button, Input } from '../../../ui'
import { TaskAssigneePicker } from '../../tasks/components/TaskMetadataEditors'
import type { BacklogTaskAction } from './BacklogTaskActions'

type Props = {
  kind: BacklogTaskAction
  task: WorkTask
  trigger: HTMLElement
  saving: boolean
  pending: boolean
  onClose: () => void
  onAssignees: (ids: string[]) => Promise<void>
  onEstimate: (minutes: number | null) => void
  onDelete: () => void
}

const titles = {
  assignees: 'Assignees',
  estimate: 'Estimate',
  delete: 'Delete',
}
const maxEstimate = 2_147_483_647

export function BacklogTaskActionDialog({
  kind,
  task,
  trigger,
  saving,
  pending,
  onClose,
  onAssignees,
  onEstimate,
  onDelete,
}: Props) {
  const [estimate, setEstimate] = useState(
    task.estimatedMinutes?.toString() ?? '',
  )
  const [invalid, setInvalid] = useState(false)
  return (
    <Dialog.Root open onOpenChange={(open) => !open && !saving && onClose()}>
      <Dialog.Portal>
        <Dialog.Backdrop className="td-task-details__backdrop" />
        <Dialog.Viewport className="td-task-details__viewport">
          <Dialog.Popup
            className="td-task-modal__dialog td-backlog__dialog td-backlog__action-dialog"
            finalFocus={() => (trigger.isConnected ? trigger : false)}
          >
            <Dialog.Title>
              {titles[kind]} · {task.key}
            </Dialog.Title>
            {kind === 'assignees' && (
              <>
                <TaskAssigneePicker
                  task={task}
                  disabled={pending}
                  onSave={onAssignees}
                />
                <div className="td-backlog__dialog-actions">
                  <Button
                    variant="secondary"
                    disabled={saving}
                    onClick={onClose}
                  >
                    Close
                  </Button>
                </div>
              </>
            )}
            {kind === 'estimate' && (
              <form
                className="td-backlog__form"
                noValidate
                onSubmit={(event) => {
                  event.preventDefault()
                  const input = event.currentTarget.querySelector('input')
                  const value = estimate === '' ? null : Number(estimate)
                  if (
                    input?.validity.badInput ||
                    (value !== null &&
                      (!Number.isInteger(value) ||
                        value < 1 ||
                        value > maxEstimate))
                  ) {
                    setInvalid(true)
                    return
                  }
                  onEstimate(value)
                }}
              >
                <label>
                  Estimate (minutes)
                  <Input
                    type="number"
                    min={1}
                    step={1}
                    max={maxEstimate}
                    value={estimate}
                    disabled={pending}
                    aria-invalid={invalid}
                    onChange={(event) => {
                      setEstimate(event.target.value)
                      setInvalid(false)
                    }}
                  />
                </label>
                {invalid && (
                  <p role="alert">Enter a positive whole number of minutes.</p>
                )}
                <div className="td-backlog__dialog-actions">
                  <Button
                    type="button"
                    variant="secondary"
                    disabled={saving}
                    onClick={onClose}
                  >
                    Cancel
                  </Button>
                  <Button type="submit" disabled={pending}>
                    Save estimate
                  </Button>
                </div>
              </form>
            )}
            {kind === 'delete' && (
              <>
                <Dialog.Description>
                  Delete {task.title}?
                  {!task.parentTaskId && ' This also deletes its subtasks.'}
                </Dialog.Description>
                <div className="td-backlog__dialog-actions">
                  <Button
                    variant="secondary"
                    disabled={saving}
                    onClick={onClose}
                  >
                    Cancel
                  </Button>
                  <Button
                    variant="danger"
                    disabled={pending}
                    onClick={onDelete}
                  >
                    Delete
                  </Button>
                </div>
              </>
            )}
          </Dialog.Popup>
        </Dialog.Viewport>
      </Dialog.Portal>
    </Dialog.Root>
  )
}
