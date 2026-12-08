/**
 * Membuat 1 tugas untuk masing-masing penanggung jawab yang dipilih.
 * Jika tidak ada penanggung jawab yang dipilih, tetap membuat 1 tugas tanpa PIC.
 */
export async function createTasksPerAssignee({
  assigneeIds = [],
  createOne,
  members = [],
}) {
  const uniqueIds = Array.from(new Set((assigneeIds || []).filter(Boolean)))

  if (uniqueIds.length === 0) {
    const task = await createOne(null)
    return { createdCount: 1, createdTasks: [task], failedIds: [], failedDetails: [] }
  }

  if (uniqueIds.length === 1) {
    const task = await createOne(uniqueIds[0])
    return { createdCount: 1, createdTasks: [task], failedIds: [], failedDetails: [] }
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
    const firstErr = new Error(failedDetails[0].message)
    firstErr.userMessage = failedDetails[0].message
    throw firstErr
  }

  return {
    createdCount: createdTasks.length,
    createdTasks,
    failedIds,
    failedDetails,
  }
}
