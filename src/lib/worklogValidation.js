export const WORKLOG_DESCRIPTION_MIN_CHARS = 100

/**
 * Validasi uraian pekerjaan harian: wajib minimal 100 karakter (>= 100 karakter).
 */
export function validateWorklogDescription(rawText = '') {
  const length = String(rawText || '').trim().length
  const isValid = length >= WORKLOG_DESCRIPTION_MIN_CHARS
  const labelText = isValid
    ? `Uraian harus berisi minimal 100 karakter (${length} karakter)`
    : `Uraian harus berisi minimal 100 karakter (${length}/${WORKLOG_DESCRIPTION_MIN_CHARS} karakter)`

  return {
    length,
    isValid,
    labelText,
    error: isValid ? undefined : labelText,
  }
}

/**
 * Validasi progress terbaru pada catatan kegiatan harian:
 * - Jika task memiliki subtask: mengikuti checklist subtask (skala 0 - 100%).
 * - Jika task tidak memiliki subtask (diisi manual):
 *   skala 1 - 100%, dan untuk catatan baru harus lebih besar dari progress saat ini
 *   (kecuali progress sudah 100%, maka tetap 100%).
 */
export function validateWorklogProgress({
  rawValue,
  currentProgress = 0,
  hasSubtasks = false,
  isEditing = false,
}) {
  const current = Math.max(0, Math.min(100, Number(currentProgress ?? 0) || 0))
  const minAllowed = hasSubtasks
    ? 0
    : isEditing
      ? 1
      : current >= 100
        ? 100
        : Math.max(1, current + 1)
  const maxAllowed = 100

  const isEmpty = rawValue === '' || rawValue === null || rawValue === undefined
  if (isEmpty) {
    const defaultHint = hasSubtasks
      ? 'Progress otomatis dari checklist subtask (tidak dapat diubah manual).'
      : current >= 100
        ? 'Progress tugas sudah mencapai 100%.'
        : `Skala 1 – 100%. Harus lebih tinggi dari progress saat ini (${current}%), minimal ${minAllowed}%.`

    return {
      min: minAllowed,
      max: maxAllowed,
      isEmpty: true,
      isValid: false,
      error: '',
      submitError: hasSubtasks
        ? 'Progress terbaru wajib diisi (0 – 100%).'
        : `Progress terbaru wajib diisi (${minAllowed} – 100%).`,
      hint: defaultHint,
    }
  }

  const num = Number(rawValue)
  if (!Number.isFinite(num) || !Number.isInteger(num)) {
    const msg = hasSubtasks
      ? 'Progress harus berupa bilangan bulat (0 – 100%).'
      : 'Progress harus berupa bilangan bulat (skala 1 – 100%).'
    return {
      min: minAllowed,
      max: maxAllowed,
      isEmpty: false,
      isValid: false,
      error: msg,
      submitError: msg,
      hint: undefined,
    }
  }

  if (num > maxAllowed) {
    const msg = 'Progress tidak boleh melebihi 100% (skala 1 – 100%).'
    return {
      min: minAllowed,
      max: maxAllowed,
      isEmpty: false,
      isValid: false,
      error: msg,
      submitError: msg,
      hint: undefined,
    }
  }

  if (hasSubtasks) {
    if (num < 0) {
      const msg = 'Progress tidak boleh kurang dari 0%.'
      return {
        min: minAllowed,
        max: maxAllowed,
        isEmpty: false,
        isValid: false,
        error: msg,
        submitError: msg,
        hint: undefined,
      }
    }
    return {
      min: minAllowed,
      max: maxAllowed,
      isEmpty: false,
      isValid: true,
      error: '',
      submitError: '',
      hint: 'Progress otomatis dari checklist subtask (tidak dapat diubah manual).',
    }
  }

  if (num < 1) {
    const msg = 'Progress minimal adalah 1% (skala 1 – 100%).'
    return {
      min: minAllowed,
      max: maxAllowed,
      isEmpty: false,
      isValid: false,
      error: msg,
      submitError: msg,
      hint: undefined,
    }
  }

  if (!isEditing && current < 100 && num <= current) {
    const msg = `Progress terbaru harus lebih tinggi dari progress saat ini (${current}%), minimal ${minAllowed}%.`
    return {
      min: minAllowed,
      max: maxAllowed,
      isEmpty: false,
      isValid: false,
      error: msg,
      submitError: msg,
      hint: undefined,
    }
  }

  if (!isEditing && current >= 100 && num < 100) {
    const msg = 'Progress tugas sudah mencapai 100% dan tidak dapat diturunkan.'
    return {
      min: minAllowed,
      max: maxAllowed,
      isEmpty: false,
      isValid: false,
      error: msg,
      submitError: msg,
      hint: undefined,
    }
  }

  return {
    min: minAllowed,
    max: maxAllowed,
    isEmpty: false,
    isValid: true,
    error: '',
    submitError: '',
    hint:
      current >= 100
        ? 'Progress tugas sudah mencapai 100%.'
        : `Skala 1 – 100%. Lebih tinggi dari progress saat ini (${current}%).`,
  }
}
