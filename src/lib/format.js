export function formatMinutes(minutes) {
  const mins = Number(minutes || 0)
  if (!Number.isFinite(mins) || mins <= 0) return '0m'
  const hours = Math.floor(mins / 60)
  const remainder = mins % 60
  if (hours === 0) return `${remainder}m`
  if (remainder === 0) return `${hours}j`
  return `${hours}j ${remainder}m`
}

export function formatDate(dateStr) {
  if (!dateStr) return '-'
  const normalized = String(dateStr).slice(0, 10)
  const parts = normalized.split('-')
  if (parts.length !== 3) return dateStr
  return `${parts[2]}/${parts[1]}/${parts[0]}`
}

export function formatDateTime(isoStr) {
  if (!isoStr) return '-'
  const d = new Date(isoStr)
  if (Number.isNaN(d.getTime())) return isoStr
  return d.toLocaleString('id-ID', {
    day: '2-digit',
    month: '2-digit',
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

export function getRoleName(user) {
  return user?.role?.nama_role || user?.role_name || ''
}
