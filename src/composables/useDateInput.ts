const datePartLength = 2

export function toDateInputValue(date: Date): string {
  const month = String(date.getMonth() + 1).padStart(datePartLength, '0')
  const day = String(date.getDate()).padStart(datePartLength, '0')
  return `${date.getFullYear()}-${month}-${day}`
}

export function parseDateInputValue(value: string): Date | null {
  const [year, month, day] = value.split('-').map(Number)
  if (!year || !month || !day) return null
  return new Date(year, month - 1, day)
}
