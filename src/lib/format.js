export function formatMinutes(minutes) {
  const mins = Number(minutes || 0)
  if (!Number.isFinite(mins) || mins <= 0) return '0m'
  const hours = Math.floor(mins / 60)
  const remainder = mins % 60
  if (hours === 0) return `${remainder}m`
  if (remainder === 0) return `${hours}h`
  return `${hours}h ${remainder}m`
}

export function formatTimerHMS(totalSeconds) {
  const secs = Math.max(0, Math.floor(Number(totalSeconds) || 0))
  const h = String(Math.floor(secs / 3600)).padStart(2, '0')
  const m = String(Math.floor((secs % 3600) / 60)).padStart(2, '0')
  const s = String(secs % 60).padStart(2, '0')
  return `${h}:${m}:${s}`
}

/** Format durasi ringkas dengan detik, mis. 2m 05s atau 1h 03m 09s. */
export function formatDurationWithSeconds(totalSeconds) {
  const secs = Math.max(0, Math.floor(Number(totalSeconds) || 0))
  const h = Math.floor(secs / 3600)
  const m = Math.floor((secs % 3600) / 60)
  const s = secs % 60
  if (h > 0) {
    return `${h}h ${String(m).padStart(2, '0')}m ${String(s).padStart(2, '0')}s`
  }
  if (m > 0) return `${m}m ${String(s).padStart(2, '0')}s`
  return `${s}s`
}

export function formatDate(dateStr) {
  if (!dateStr) return '-'
  const normalized = String(dateStr).slice(0, 10)
  const parts = normalized.split('-')
  if (parts.length !== 3) return dateStr
  return `${parts[2]}/${parts[1]}/${parts[0]}`
}

const MONTHS_SHORT = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec']
const DAYS_SHORT = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat']

export function formatShortDate(dateStr) {
  if (!dateStr) return '-'
  const normalized = String(dateStr).slice(0, 10)
  const [y, m, d] = normalized.split('-').map(Number)
  if (!y || !m || !d) return dateStr
  return `${d} ${MONTHS_SHORT[m - 1]}`
}

export function formatMediumDate(dateStr) {
  if (!dateStr) return '-'
  const normalized = String(dateStr).slice(0, 10)
  const [y, m, d] = normalized.split('-').map(Number)
  if (!y || !m || !d) return dateStr
  return `${MONTHS_SHORT[m - 1]} ${d}, ${y}`
}

export function formatDateTime(isoStr) {
  if (!isoStr) return '-'
  const d = new Date(isoStr)
  if (Number.isNaN(d.getTime())) return isoStr
  return d.toLocaleString('id-ID', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  })
}

export function getTodayDateInput() {
  const now = new Date()
  const tzOffsetMs = 7 * 60 * 60 * 1000
  const jakarta = new Date(now.getTime() + tzOffsetMs)
  return jakarta.toISOString().slice(0, 10)
}

export function addDaysToDateStr(dateStr, days) {
  const dt = new Date(`${String(dateStr).slice(0, 10)}T00:00:00Z`)
  dt.setUTCDate(dt.getUTCDate() + days)
  return dt.toISOString().slice(0, 10)
}

export function getMondayOfWeek(dateStr) {
  const dt = new Date(`${String(dateStr).slice(0, 10)}T00:00:00Z`)
  const day = dt.getUTCDay() // 0 Sun .. 6 Sat
  const diffToMon = day === 0 ? -6 : 1 - day
  dt.setUTCDate(dt.getUTCDate() + diffToMon)
  return dt.toISOString().slice(0, 10)
}

export function getWeekDays(mondayStr) {
  return Array.from({ length: 7 }, (_, i) => {
    const iso = addDaysToDateStr(mondayStr, i)
    const dt = new Date(`${iso}T00:00:00Z`)
    return {
      iso,
      dayName: DAYS_SHORT[dt.getUTCDay()],
      dayNum: dt.getUTCDate(),
    }
  })
}

export function getInitials(name) {
  if (!name) return '?'
  return String(name)
    .trim()
    .split(/\s+/)
    .slice(0, 2)
    .map((p) => p[0])
    .join('')
    .toUpperCase()
}

export function getRoleName(user) {
  return user?.role?.nama_role || user?.role_name || ''
}
