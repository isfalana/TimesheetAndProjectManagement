/**
 * Hitung progres task dari checklist subtask.
 *
 * Dipakai saat checklist berubah agar progres (dan nilai yang dikirim ke
 * worklog/PATCH task) langsung mengikuti jumlah subtask yang selesai.
 */

/** @returns {number|null} null bila task belum punya subtask. */
export function computeSubtaskProgress(subtasks) {
  const list = Array.isArray(subtasks) ? subtasks : []
  if (list.length === 0) return null
  const completed = list.filter((subtask) => Boolean(subtask.is_completed)).length
  return Math.round((completed / list.length) * 100)
}
