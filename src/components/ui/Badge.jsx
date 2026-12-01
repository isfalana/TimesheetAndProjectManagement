import {
  COMMENT_TYPE_META,
  PRIORITY_META,
  PROJECT_STATUS_META,
  TASK_STATUS_META,
  WORKLOG_APPROVAL_META,
} from '@/constants/statuses'
import styles from './Badge.module.css'

export function Badge({ children, tone = 'neutral', soft = false, className = '' }) {
  const toneClass = soft ? styles[`soft_${tone}`] || styles.soft_neutral : styles[tone] || styles.neutral
  return (
    <span className={[styles.badge, toneClass, className].filter(Boolean).join(' ')}>
      {children}
    </span>
  )
}

export function StatusBadge({ status, type = 'task', className = '' }) {
  const map =
    type === 'project'
      ? PROJECT_STATUS_META
      : type === 'worklog'
        ? WORKLOG_APPROVAL_META
        : type === 'comment'
          ? COMMENT_TYPE_META
          : TASK_STATUS_META

  const meta = map[status] || { label: status || '-', tone: 'neutral' }
  return (
    <Badge tone={meta.tone} soft={type === 'comment'} className={className}>
      {meta.label}
    </Badge>
  )
}

export function PriorityBadge({ priority, className = '' }) {
  const meta = PRIORITY_META[priority] || { label: priority || '-', tone: 'neutral' }
  return (
    <Badge tone={meta.tone} soft className={className}>
      {meta.label}
    </Badge>
  )
}
