import { Popover } from '@base-ui/react/popover'
import {
  IconCircle,
  IconCircleCheck,
  IconFilter,
  IconProgress,
  IconSearch,
} from '@tabler/icons-react'
import { useState } from 'react'
import type { TaskPriority, WorkTask } from '../../../api/task-api'
import type { ProjectTaskStatus } from '../../../api/project-task-status-api'
import { Button, Checkbox, Input } from '../../../ui'
import type { TaskBoardView } from '../task-board-view'
import { TASK_PRIORITIES } from '../task-display'
import { TaskPerson } from './TaskPerson'
import { TaskPriorityLabel } from './TaskPriority'

type TaskBoardToolbarProps = {
  surface?: 'board' | 'backlog'
  tasks: WorkTask[]
  statuses: ProjectTaskStatus[]
  view: TaskBoardView
  onChange: (view: TaskBoardView) => void
}

const filterSections = [
  { key: 'statusIds', label: 'Status' },
  { key: 'priorities', label: 'Priority' },
  { key: 'assigneeIds', label: 'Assignees' },
] as const

type FilterSection = (typeof filterSections)[number]['key']

const statusIcons = {
  todo: IconCircle,
  in_progress: IconProgress,
  done: IconCircleCheck,
}

function toggle<T>(selected: T[], value: T) {
  return selected.includes(value)
    ? selected.filter((item) => item !== value)
    : [...selected, value]
}

export function TaskBoardToolbar({
  surface = 'board',
  tasks,
  statuses,
  view,
  onChange,
}: TaskBoardToolbarProps) {
  const [section, setSection] = useState<FilterSection>('statusIds')
  const sectionLabel = filterSections.find(({ key }) => key === section)?.label
  const assignees = new Map<string, string>()
  for (const task of tasks) {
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
          aria-label={`Search ${surface}`}
          placeholder={`Search ${surface}`}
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
                Filter {surface}
              </Popover.Title>
              <div className="td-task-toolbar__filter-body">
                <div
                  className="td-task-toolbar__filter-nav"
                  role="group"
                  aria-label="Filter fields"
                >
                  {filterSections.map(({ key, label }) => (
                    <button
                      key={key}
                      type="button"
                      aria-pressed={section === key}
                      onClick={() => setSection(key)}
                    >
                      {label}
                      {view[key].length > 0 && (
                        <span aria-hidden="true">{view[key].length}</span>
                      )}
                    </button>
                  ))}
                </div>
                <fieldset className="td-task-toolbar__filter-options">
                  <legend>{sectionLabel}</legend>
                  {section === 'statusIds' &&
                    statuses.map(({ id, name, category, color }) => {
                      const StatusIcon = statusIcons[category]
                      return (
                        <Checkbox
                          key={id}
                          label={
                            <span
                              className="td-task-toolbar__status-badge"
                              data-color={color}
                            >
                              <StatusIcon aria-hidden="true" />
                              {name}
                            </span>
                          }
                          checked={view.statusIds.includes(id)}
                          onCheckedChange={() =>
                            onChange({
                              ...view,
                              statusIds: toggle(view.statusIds, id),
                            })
                          }
                        />
                      )
                    })}
                  {section === 'priorities' &&
                    TASK_PRIORITIES.map((priority) => (
                      <Checkbox
                        key={priority}
                        label={<TaskPriorityLabel priority={priority} />}
                        checked={view.priorities.includes(priority)}
                        onCheckedChange={() => togglePriority(priority)}
                      />
                    ))}
                  {section === 'assigneeIds' && (
                    <>
                      <Checkbox
                        label="Unassigned"
                        checked={view.assigneeIds.includes(null)}
                        onCheckedChange={() => toggleAssignee(null)}
                      />
                      {assigneeOptions.map(([userId, email]) => (
                        <Checkbox
                          key={userId}
                          label={<TaskPerson email={email} />}
                          checked={view.assigneeIds.includes(userId)}
                          onCheckedChange={() => toggleAssignee(userId)}
                        />
                      ))}
                    </>
                  )}
                </fieldset>
              </div>
              <div className="td-task-toolbar__filter-footer">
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
              </div>
            </Popover.Popup>
          </Popover.Positioner>
        </Popover.Portal>
      </Popover.Root>
    </div>
  )
}
