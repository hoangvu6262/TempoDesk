import { Popover } from '@base-ui/react/popover'
import { IconFilter, IconSearch } from '@tabler/icons-react'
import type { TaskPriority, WorkTask } from '../../../api/task-api'
import type { ProjectTaskStatus } from '../../../api/project-task-status-api'
import { Button, Checkbox, Input } from '../../../ui'
import type { TaskBoardView } from '../task-board-view'
import { TASK_PRIORITIES } from '../task-display'
import { TaskPriorityLabel } from './TaskPriority'

type TaskBoardToolbarProps = {
  tasks: WorkTask[]
  statuses: ProjectTaskStatus[]
  view: TaskBoardView
  onChange: (view: TaskBoardView) => void
}

function toggle<T>(selected: T[], value: T) {
  return selected.includes(value)
    ? selected.filter((item) => item !== value)
    : [...selected, value]
}

export function TaskBoardToolbar({
  tasks,
  statuses,
  view,
  onChange,
}: TaskBoardToolbarProps) {
  const assignees = new Map<string, string>()
  for (const task of tasks) {
    if (task.parentTaskId !== null) continue
    for (const { userId, email } of task.assignees) assignees.set(userId, email)
  }
  const assigneeOptions = [...assignees].sort(([, left], [, right]) =>
    left.localeCompare(right),
  )
  const filterCount =
    view.priorities.length + view.assigneeIds.length + view.statusIds.length

  function toggleAssignee(userId: string | null) {
    onChange({ ...view, assigneeIds: toggle(view.assigneeIds, userId) })
  }

  function togglePriority(priority: TaskPriority) {
    onChange({ ...view, priorities: toggle(view.priorities, priority) })
  }

  return (
    <div className="td-task-toolbar">
      <div className="td-task-toolbar__search">
        <IconSearch
          className="td-task-toolbar__search-icon"
          aria-hidden="true"
        />
        <Input
          className="td-task-toolbar__search-input"
          type="search"
          aria-label="Search board"
          placeholder="Search board"
          value={view.query}
          onChange={(event) => onChange({ ...view, query: event.target.value })}
        />
      </div>
      <Popover.Root>
        <Popover.Trigger
          render={
            <Button
              variant="secondary"
              size="small"
              startIcon={<IconFilter />}
            />
          }
        >
          Filter
          {filterCount > 0 && ` (${filterCount})`}
        </Popover.Trigger>
        <Popover.Portal>
          <Popover.Positioner
            align="start"
            sideOffset={4}
            className="td-task-board__popup-positioner"
          >
            <Popover.Popup className="td-task-board__popup td-task-toolbar__filters">
              <Popover.Title className="td-task-toolbar__filter-title">
                Filter board
              </Popover.Title>
              <fieldset>
                <legend>Status</legend>
                {statuses.map(({ id, name }) => (
                  <Checkbox
                    key={id}
                    label={name}
                    checked={view.statusIds.includes(id)}
                    onCheckedChange={() =>
                      onChange({
                        ...view,
                        statusIds: toggle(view.statusIds, id),
                      })
                    }
                  />
                ))}
              </fieldset>
              <fieldset>
                <legend>Priority</legend>
                {TASK_PRIORITIES.map((priority) => (
                  <Checkbox
                    key={priority}
                    label={<TaskPriorityLabel priority={priority} />}
                    checked={view.priorities.includes(priority)}
                    onCheckedChange={() => togglePriority(priority)}
                  />
                ))}
              </fieldset>
              <fieldset>
                <legend>Assignee</legend>
                <Checkbox
                  label="Unassigned"
                  checked={view.assigneeIds.includes(null)}
                  onCheckedChange={() => toggleAssignee(null)}
                />
                {assigneeOptions.map(([userId, email]) => (
                  <Checkbox
                    key={userId}
                    label={email}
                    checked={view.assigneeIds.includes(userId)}
                    onCheckedChange={() => toggleAssignee(userId)}
                  />
                ))}
              </fieldset>
              <Button
                size="small"
                variant="secondary"
                disabled={filterCount === 0}
                onClick={() =>
                  onChange({
                    ...view,
                    priorities: [],
                    assigneeIds: [],
                    statusIds: [],
                  })
                }
              >
                Reset filters
              </Button>
            </Popover.Popup>
          </Popover.Positioner>
        </Popover.Portal>
      </Popover.Root>
    </div>
  )
}
