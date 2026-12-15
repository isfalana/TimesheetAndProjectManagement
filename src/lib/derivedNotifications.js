/**
 * Notifikasi turunan (derived) dari data task/worklog.
 *
 * Backend belum mengirim notifikasi untuk beberapa kejadian penting:
 * - task baru ditugaskan (TASK_ASSIGNED),
 * - task diserahkan lewat worklog "Sekaligus kirim untuk direview",
 * - hasil review worklog (disetujui / perlu revisi).
 *
 * Karena backend tidak boleh diubah, notifikasi tersebut diturunkan di
 * frontend dari data yang sudah tersedia agar tetap muncul di akun terkait.
 */

const STORAGE_PREFIX = 'ts:read-derived:'
const DAY_MS = 24 * 60 * 60 * 1000
const DEFAULT_MAX_AGE_DAYS = 14
const DEFAULT_LIMIT = 10
const WORKLOG_APPROVED = 'APPROVED'
const WORKLOG_REVISION = 'REVISION'

export function derivedReadStorageKey(userId) {
  return `${STORAGE_PREFIX}${userId || 'anon'}`
}

export function loadReadDerivedIds(userId) {
  try {
    const raw = window.localStorage.getItem(derivedReadStorageKey(userId))
    const parsed = raw ? JSON.parse(raw) : []
    return Array.isArray(parsed) ? parsed : []
  } catch {
    return []
  }
}

export function saveReadDerivedIds(userId, ids) {
  try {
    window.localStorage.setItem(
      derivedReadStorageKey(userId),
      JSON.stringify(Array.from(new Set(ids))),
    )
  } catch {
    // Penyimpanan lokal tidak tersedia — abaikan.
  }
}

function isRecent(value, maxAgeDays) {
  const time = new Date(value).getTime()
  if (!Number.isFinite(time)) return false
  return time >= Date.now() - maxAgeDays * DAY_MS
}

function newestFirst(dateKey) {
  return (a, b) => new Date(b[dateKey]) - new Date(a[dateKey])
}

/** Penugasan task baru dari atasan ke pengguna (staff). */
export function buildAssignmentNotifications(
  tasks,
  { userId, readIds = [], limit = DEFAULT_LIMIT, maxAgeDays = DEFAULT_MAX_AGE_DAYS } = {},
) {
  if (!userId) return []
  const readSet = new Set(readIds)

  return (tasks || [])
    .filter((task) => {
      if (!task?.id || task.assignee_id !== userId) return false
      const creatorId = task.creator?.id_nik
      if (!creatorId || creatorId === userId) return false
      return isRecent(task.created_at, maxAgeDays)
    })
    .sort(newestFirst('created_at'))
    .slice(0, limit)
    .map((task) => {
      const key = `assign:${task.id}`
      return {
        id_notification: `assign-${task.id}`,
        id_task: task.id,
        title: 'Penugasan Tugas Baru',
        body: `Anda ditugaskan pada tugas "${task.title}" oleh ${
          task.creator?.nama_karyawan || 'atasan Anda'
        }.`,
        type: 'TASK_ASSIGNED',
        is_read: readSet.has(key),
        created_at: task.created_at,
        __derived: true,
        __derivedKey: key,
        __derivedTaskId: task.id,
      }
    })
}

/**
 * Task yang menunggu review, untuk Kepala Unit yang membawahi unit terkait.
 * Menangani pengajuan lewat worklog yang tidak membuat notifikasi di backend.
 */
export function buildSubmittedNotifications(
  tasks,
  {
    userId,
    userUnitId = null,
    isKepalaUnit = false,
    units = [],
    readIds = [],
    limit = DEFAULT_LIMIT,
    maxAgeDays = DEFAULT_MAX_AGE_DAYS,
  } = {},
) {
  if (!userId) return []
  const readSet = new Set(readIds)
  const headedUnitIds = new Set()

  // Fallback: Kepala Unit dianggap membawahi unit tempat ia terdaftar, meski
  // kolom nik_karyawan pada unit belum diisi.
  if (isKepalaUnit && userUnitId) headedUnitIds.add(userUnitId)
  for (const unit of units || []) {
    const headId = unit?.nik_karyawan || unit?.headUser?.id_nik
    if (headId && headId === userId) headedUnitIds.add(unit.id_unit)
  }
  if (headedUnitIds.size === 0) return []

  return (tasks || [])
    .filter((task) => task?.id && task.status === 'SUBMITTED')
    .filter((task) => headedUnitIds.has(task.unit_id))
    .filter((task) => task.assignee_id !== userId)
    .filter((task) => isRecent(task.updated_at || task.created_at, maxAgeDays))
    .sort((a, b) =>
      new Date(b.updated_at || b.created_at) - new Date(a.updated_at || a.created_at),
    )
    .slice(0, limit)
    .map((task) => {
      const eventTime = task.updated_at || task.created_at
      const key = `submit:${task.id}:${eventTime}`
      return {
        id_notification: `submit-${task.id}-${eventTime}`,
        id_task: task.id,
        title: 'Tugas Menunggu Review',
        body: `Tugas "${task.title}" telah diserahkan oleh ${
          task.assignee?.nama_karyawan || 'anggota unit'
        } dan menunggu persetujuan Anda.`,
        type: 'TASK_SUBMITTED',
        is_read: readSet.has(key),
        created_at: eventTime,
        __derived: true,
        __derivedKey: key,
        __derivedTaskId: task.id,
      }
    })
}

/** Hasil review worklog dari Kepala Unit ke staff pemilik worklog. */
export function buildWorklogReviewNotifications(
  worklogs,
  { userId, readIds = [], limit = DEFAULT_LIMIT, maxAgeDays = DEFAULT_MAX_AGE_DAYS } = {},
) {
  if (!userId) return []
  const readSet = new Set(readIds)

  return (worklogs || [])
    .filter((worklog) => {
      if (!worklog?.id || worklog.user_id !== userId) return false
      if (
        worklog.approval_status !== WORKLOG_APPROVED &&
        worklog.approval_status !== WORKLOG_REVISION
      ) {
        return false
      }
      return isRecent(worklog.reviewed_at, maxAgeDays)
    })
    .sort(newestFirst('reviewed_at'))
    .slice(0, limit)
    .map((worklog) => {
      const key = `worklog:${worklog.id}:${worklog.reviewed_at}`
      const isRevision = worklog.approval_status === WORKLOG_REVISION
      const taskTitle = worklog.task?.title || 'tugas'
      const reviewerName = worklog.reviewer?.nama_karyawan || 'Kepala Unit'
      return {
        id_notification: `worklog-${worklog.id}-${worklog.reviewed_at}`,
        id_task: worklog.task_id || worklog.task?.id || null,
        title: isRevision ? 'Worklog Perlu Revisi' : 'Worklog Disetujui',
        body: isRevision
          ? `Worklog pada tugas "${taskTitle}" perlu diperbaiki: ${
              worklog.review_note || `cek catatan dari ${reviewerName}.`
            }`
          : `Worklog pada tugas "${taskTitle}" telah disetujui oleh ${reviewerName}.`,
        type: isRevision ? 'WORKLOG_REVISION' : 'WORKLOG_APPROVED',
        is_read: readSet.has(key),
        created_at: worklog.reviewed_at,
        __derived: true,
        __derivedKey: key,
        __derivedTaskId: worklog.task_id || worklog.task?.id || null,
      }
    })
}
