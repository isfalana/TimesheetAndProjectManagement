import { PRIORITY, PRIORITY_META } from '@/constants/statuses'

const MS_PER_DAY = 24 * 60 * 60 * 1000

function toUtcDay(value) {
  if (!value) return null
  const [year, month, day] = String(value).slice(0, 10).split('-').map(Number)
  if (!year || !month || !day) return null
  return Date.UTC(year, month - 1, day)
}

/** Jumlah hari antara tanggal mulai dan deadline (null jika tidak lengkap/invalid). */
export function getDateRangeDays(startDate, deadline) {
  const start = toUtcDay(startDate)
  const end = toUtcDay(deadline)
  if (start === null || end === null || end < start) return null
  return Math.round((end - start) / MS_PER_DAY)
}

/**
 * Saran prioritas otomatis dari rentang tanggal mulai → deadline.
 * Rentang makin sempit, prioritas makin tinggi. Tetap bisa diubah manual.
 */
export function suggestPriorityFromDates(startDate, deadline) {
  const days = getDateRangeDays(startDate, deadline)
  if (days === null) return null
  if (days <= 0) return PRIORITY.URGENT
  if (days <= 2) return PRIORITY.HIGH
  if (days <= 7) return PRIORITY.MEDIUM
  return PRIORITY.LOW
}

/** Teks bantuan untuk field prioritas pada form tugas. */
export function prioritySuggestionHint(startDate, deadline) {
  const days = getDateRangeDays(startDate, deadline)
  const suggested = suggestPriorityFromDates(startDate, deadline)
  if (days === null || !suggested) {
    return 'Otomatis mengikuti tanggal mulai dan deadline. Tetap bisa diubah.'
  }
  const label = PRIORITY_META[suggested]?.label || suggested
  const rangeLabel = days === 0 ? 'hari yang sama' : `${days} hari`
  return `Saran otomatis: ${label} (rentang ${rangeLabel}). Tetap bisa diubah.`
}
