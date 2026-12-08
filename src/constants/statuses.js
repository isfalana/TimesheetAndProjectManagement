export const TASK_STATUS = {
  DRAFT: 'DRAFT',
  IN_PROGRESS: 'IN_PROGRESS',
  SUBMITTED: 'SUBMITTED',
  APPROVED: 'APPROVED',
  REVISION: 'REVISION',
}

export const TASK_STATUS_META = {
  [TASK_STATUS.DRAFT]: { label: 'Draf', tone: 'neutral' },
  [TASK_STATUS.IN_PROGRESS]: { label: 'Sedang Dikerjakan', tone: 'info' },
  [TASK_STATUS.SUBMITTED]: { label: 'Menunggu Persetujuan', tone: 'secondary' },
  [TASK_STATUS.APPROVED]: { label: 'Disetujui', tone: 'success' },
  [TASK_STATUS.REVISION]: { label: 'Revisi', tone: 'warning' },
}

export const PROJECT_STATUS = {
  PLANNING: 'PLANNING',
  ACTIVE: 'ACTIVE',
  ON_HOLD: 'ON_HOLD',
  COMPLETED: 'COMPLETED',
  ARCHIVED: 'ARCHIVED',
}

export const PROJECT_STATUS_META = {
  [PROJECT_STATUS.PLANNING]: { label: 'Perencanaan', tone: 'neutral' },
  [PROJECT_STATUS.ACTIVE]: { label: 'Berjalan', tone: 'info' },
  [PROJECT_STATUS.ON_HOLD]: { label: 'Ditunda', tone: 'warning' },
  [PROJECT_STATUS.COMPLETED]: { label: 'Selesai', tone: 'success' },
  [PROJECT_STATUS.ARCHIVED]: { label: 'Diarsipkan', tone: 'neutral' },
}

export const WORK_MODE = {
  PROJECT: 'PROJECT',
  ROUTINE: 'ROUTINE',
}

export const WORK_MODE_LABELS = {
  [WORK_MODE.PROJECT]: 'Berbasis Proyek',
  [WORK_MODE.ROUTINE]: 'Aktivitas Rutin',
}

export const PRIORITY = {
  LOW: 'LOW',
  MEDIUM: 'MEDIUM',
  HIGH: 'HIGH',
  URGENT: 'URGENT',
}

export const PRIORITY_META = {
  [PRIORITY.LOW]: { label: 'Rendah', tone: 'neutral' },
  [PRIORITY.MEDIUM]: { label: 'Sedang', tone: 'info' },
  [PRIORITY.HIGH]: { label: 'Tinggi', tone: 'warning' },
  [PRIORITY.URGENT]: { label: 'Mendesak', tone: 'error' },
}

export const WORKLOG_APPROVAL_STATUS = {
  RECORDED: 'RECORDED',
  APPROVED: 'APPROVED',
  REVISION: 'REVISION',
}

export const WORKLOG_APPROVAL_META = {
  [WORKLOG_APPROVAL_STATUS.RECORDED]: { label: 'Tercatat', tone: 'info' },
  [WORKLOG_APPROVAL_STATUS.APPROVED]: { label: 'Disetujui', tone: 'success' },
  [WORKLOG_APPROVAL_STATUS.REVISION]: { label: 'Revisi', tone: 'warning' },
}

export const TEMPLATE_FREQUENCY = {
  DAILY: 'DAILY',
  WEEKLY: 'WEEKLY',
  MONTHLY: 'MONTHLY',
  AD_HOC: 'AD_HOC',
}

export const TEMPLATE_FREQUENCY_LABELS = {
  [TEMPLATE_FREQUENCY.DAILY]: 'Harian',
  [TEMPLATE_FREQUENCY.WEEKLY]: 'Mingguan',
  [TEMPLATE_FREQUENCY.MONTHLY]: 'Bulanan',
  [TEMPLATE_FREQUENCY.AD_HOC]: 'Insidental',
}

export const COMMENT_TYPE = {
  NOTE: 'NOTE',
  OBSTACLE: 'OBSTACLE',
  REVIEW: 'REVIEW',
  REVISION: 'REVISION',
  APPROVAL: 'APPROVAL',
}

export const COMMENT_TYPE_META = {
  [COMMENT_TYPE.NOTE]: { label: 'Catatan', tone: 'neutral' },
  [COMMENT_TYPE.OBSTACLE]: { label: 'Kendala', tone: 'error' },
  [COMMENT_TYPE.REVIEW]: { label: 'Review', tone: 'info' },
  [COMMENT_TYPE.REVISION]: { label: 'Revisi', tone: 'warning' },
  [COMMENT_TYPE.APPROVAL]: { label: 'Persetujuan', tone: 'success' },
}

export const ALLOWED_TASK_TRANSITIONS = {
  [TASK_STATUS.DRAFT]: [TASK_STATUS.IN_PROGRESS, TASK_STATUS.SUBMITTED],
  [TASK_STATUS.IN_PROGRESS]: [TASK_STATUS.DRAFT, TASK_STATUS.SUBMITTED],
  [TASK_STATUS.SUBMITTED]: [TASK_STATUS.APPROVED, TASK_STATUS.REVISION],
  [TASK_STATUS.APPROVED]: [TASK_STATUS.REVISION],
  [TASK_STATUS.REVISION]: [TASK_STATUS.IN_PROGRESS, TASK_STATUS.SUBMITTED],
}
