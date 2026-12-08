export function addLocalDays(date: Date, days: number) {
  return new Date(date.getFullYear(), date.getMonth(), date.getDate() + days)
}

export function localWeekStart(date: Date) {
  return addLocalDays(date, -((date.getDay() + 6) % 7))
}

export function overlaps(
  start: number,
  end: number,
  otherStart: number,
  otherEnd: number,
) {
  return start < otherEnd && end > otherStart
}

function localIso(date: Date) {
  const shifted = new Date(+date - date.getTimezoneOffset() * 60_000)
  return shifted.toISOString().slice(0, -1)
}

export function localDateTime(date: Date) {
  return localIso(date)
    .replace(/:00\.000$/, '')
    .replace(/\.000$/, '')
}

export function parseLocalDateTime(value: string, existing?: string) {
  if (existing) {
    const date = new Date(existing)
    if (localDateTime(date) === value) return date
  }
  const parsed = new Date(value)
  return Number.isFinite(+parsed) && localIso(parsed).startsWith(value)
    ? parsed
    : undefined
}
