/**
 * Poin 8: Membuat 1 tugas terpisah untuk masing-masing PIC.
 * Kontrak utama: panggil endpoint bulk backend sekali (satu request, hasil per PIC).
 * Fallback: createOne per PIC (legacy) bila bulk tidak tersedia.
 */
function makeClientRequestId() {
  if (typeof crypto !== 'undefined' && crypto.randomUUID) return crypto.randomUUID()
  return `req-${Date.now()}-${Math.random().toString(16).slice(2)}`
}

export async function createTasksPerAssignee({
  assigneeIds = [],
  createOne,
  createBulk,
  members = [],
  clientRequestId,
}) {
  const uniqueIds = Array.from(new Set((assigneeIds || []).filter(Boolean)))
  const requestId = clientRequestId || makeClientRequestId()

  // Kontrak preferensi: bulk endpoint (satu request, hasil per PIC, aman dari loop ganda).
  if (typeof createBulk === 'function') {
    try {
      const result = await createBulk({ assignee_ids: uniqueIds, client_request_id: requestId })
      // Normalisasi bentuk respons backend bulk.
      const created = Array.isArray(result?.created) ? result.created : []
      const failed = Array.isArray(result?.failed) ? result.failed : []
      const createdTasks = created.map((x) => x.task || x).filter(Boolean)
      const failedIds = failed.map((f) => f.assignee_id).filter(Boolean)
      const failedDetails = failed.map((f) => {
        const member = members.find((m) => m.id_nik === f.assignee_id)
        return {
          id_nik: f.assignee_id,
          name: member?.nama_karyawan || f.assignee_id || 'Tanpa PIC',
          message: f.message || 'Gagal membuat tugas',
        }
      })

      if (createdTasks.length === 0 && failedDetails.length > 0) {
        const err = new Error(failedDetails[0].message)
        err.userMessage = failedDetails[0].message || 'Gagal membuat tugas'
        err.bulkResult = { createdCount: 0, createdTasks: [], failedIds, failedDetails }
        throw err
      }

      return {
        createdCount: result?.created_count ?? createdTasks.length,
        createdTasks,
        failedIds,
        failedDetails,
        clientRequestId: requestId,
      }
    } catch (err) {
      // Jika backend belum punya endpoint bulk (404/405) dan ada createOne, fallback legacy.
      const status = err?.status || err?.response?.status
      const code = err?.errorCode || err?.response?.data?.error?.code
      const isMissingApiMethod = err instanceof TypeError && /createBulk|createTasksBulk/.test(err?.message || '')
      const canFallback = typeof createOne === 'function' && (status === 404 || status === 405 || code === 'NOT_FOUND' || code === 'ROUTE_NOT_FOUND' || isMissingApiMethod)
      if (!canFallback) throw err
      // fallback ke jalur lama di bawah
    }
  }

  // Fallback legacy (per-request). Dipakai hanya bila bulk tidak tersedia.
  if (uniqueIds.length === 0) {
    const task = await createOne(null)
    return { createdCount: 1, createdTasks: [task], failedIds: [], failedDetails: [], clientRequestId: requestId }
  }

  const createdTasks = []
  const failedIds = []
  const failedDetails = []

  for (const nik of uniqueIds) {
    try {
      const task = await createOne(nik)
      createdTasks.push(task)
    } catch (err) {
      const member = members.find((m) => m.id_nik === nik)
      failedIds.push(nik)
      failedDetails.push({
        id_nik: nik,
        name: member?.nama_karyawan || nik,
        message: err?.userMessage || 'Gagal membuat tugas',
      })
    }
  }

  if (createdTasks.length === 0 && failedDetails.length > 0) {
    const firstErr = new Error(failedDetails[0].message || 'Gagal membuat tugas')
    firstErr.userMessage = failedDetails[0].message || 'Gagal membuat tugas'
    throw firstErr
  }

  return {
    createdCount: createdTasks.length,
    createdTasks,
    failedIds,
    failedDetails,
    clientRequestId: requestId,
  }
}
