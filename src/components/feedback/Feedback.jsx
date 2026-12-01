import { AlertCircle, AlertTriangle, Inbox, Info } from 'lucide-react'
import Button from '@/components/ui/Button'
import styles from './Feedback.module.css'

export function LoadingSpinner({ label = 'Memuat data...' }) {
  return (
    <div className={styles.spinnerWrap} role="status" aria-live="polite">
      <div className={styles.spinner} />
      <span>{label}</span>
    </div>
  )
}

export function EmptyState({
  title = 'Belum ada data',
  description = 'Data yang sesuai filter belum tersedia.',
  action = null,
  icon = <Inbox size={22} />,
}) {
  return (
    <div className={styles.emptyWrap}>
      <div className={styles.emptyIcon}>{icon}</div>
      <div className={styles.emptyTitle}>{title}</div>
      {description && <p className={styles.emptyDesc}>{description}</p>}
      {action && <div>{action}</div>}
    </div>
  )
}

export function AlertBanner({
  tone = 'error',
  message,
  onRetry = null,
  retryLabel = 'Coba Lagi',
}) {
  if (!message) return null
  const cls =
    tone === 'warning'
      ? styles.alertWarning
      : tone === 'info'
        ? styles.alertInfo
        : styles.alertError

  const Icon =
    tone === 'warning'
      ? AlertTriangle
      : tone === 'info'
        ? Info
        : AlertCircle

  return (
    <div className={[styles.alert, cls].join(' ')} role="alert">
      <div className={styles.alertBody}>
        <Icon size={18} style={{ flexShrink: 0, marginTop: 2 }} />
        <span>{message}</span>
      </div>
      {onRetry && (
        <Button size="sm" variant="secondary" onClick={onRetry}>
          {retryLabel}
        </Button>
      )}
    </div>
  )
}
