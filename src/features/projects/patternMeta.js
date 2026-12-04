import { WORK_MODE } from '@/constants/statuses'

/**
 * Metadata "Pola Kerja" project — 📦 Proyek vs 🔁 Rutin.
 * Dipakai di modal create project (Projects & Spaces) dan kartu/filter project.
 */
export const PATTERN_META = {
  [WORK_MODE.PROJECT]: {
    icon: '📦',
    name: 'PROYEK',
    shortLabel: 'Proyek',
    description: 'Ada target & tenggat, dikerjakan sampai selesai',
    example: 'Contoh: bikin aplikasi, pengadaan, renovasi',
  },
  [WORK_MODE.ROUTINE]: {
    icon: '🔁',
    name: 'KEGIATAN RUTIN',
    shortLabel: 'Rutin',
    description: 'Aktivitas tetap, dicatat lewat worklog tiap hari',
    example: 'Contoh: cek backup, verifikasi berkas, piket',
  },
}

/** Nilai lama ('PROJECT_BASED', 'STANDARD', dst) dinormalkan ke enum yang valid. */
export function normalizePattern(type) {
  return type === WORK_MODE.ROUTINE ? WORK_MODE.ROUTINE : WORK_MODE.PROJECT
}

export function patternMeta(type) {
  return PATTERN_META[normalizePattern(type)]
}

export function isRoutinePattern(type) {
  return normalizePattern(type) === WORK_MODE.ROUTINE
}
