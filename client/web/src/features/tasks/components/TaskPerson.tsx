export function TaskPerson({ email }: { email: string }) {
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
      <span className="td-task-person__name">{name}</span>
    </span>
  )
}
