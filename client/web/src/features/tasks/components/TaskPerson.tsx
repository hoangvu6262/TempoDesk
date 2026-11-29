import { IconUser } from '@tabler/icons-react'
import type { TaskAssignee } from '../../../api/task-api'

export function TaskPerson({
  email,
  avatarOnly = false,
}: {
  email: string
  avatarOnly?: boolean
}) {
  const name = email.split('@')[0] || email
  const words = name.split(/[._-]+/).filter(Boolean)
  const initials =
    words.length > 1
      ? `${Array.from(words[0])[0]}${Array.from(words[1])[0]}`
      : Array.from(name).slice(0, 2).join('')

  return (
    <span className="td-task-person" title={email}>
      <span className="td-task-person__avatar" aria-hidden="true">
        {initials.toLocaleUpperCase()}
      </span>
      <span
        className={avatarOnly ? 'td-visually-hidden' : 'td-task-person__name'}
      >
        {name}
      </span>
    </span>
  )
}
function TaskUnassignedAvatar({
  decorative = false,
}: {
  decorative?: boolean
}) {
  return (
    <span
      className="td-task-person__avatar td-task-person__avatar--unassigned"
      title={decorative ? undefined : 'Unassigned'}
      role={decorative ? undefined : 'img'}
      aria-hidden={decorative || undefined}
      aria-label={decorative ? undefined : 'Unassigned'}
    >
      <IconUser aria-hidden="true" />
    </span>
  )
}

export function TaskUnassignedLabel() {
  return (
    <span className="td-task-person">
      <TaskUnassignedAvatar decorative />
      <span>Unassigned</span>
    </span>
  )
}

export function TaskAssigneeAvatars({
  assignees,
}: {
  assignees: TaskAssignee[]
}) {
  if (!assignees.length) return <TaskUnassignedAvatar />

  return (
    <>
      {assignees.slice(0, 2).map(({ userId, email }) => (
        <TaskPerson key={userId} email={email} avatarOnly />
      ))}
      {assignees.length > 2 && (
        <span
          title={assignees
            .slice(2)
            .map(({ email }) => email)
            .join(', ')}
        >
          +{assignees.length - 2}
        </span>
      )}
    </>
  )
}
