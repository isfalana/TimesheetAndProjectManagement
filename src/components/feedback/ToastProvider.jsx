import { useCallback, useState } from 'react'
import { AlertCircle, AlertTriangle, CheckCircle2, Info, X } from 'lucide-react'
import { ToastContext } from './toastContext'
import styles from './Toast.module.css'

export function ToastProvider({ children }) {
  const [toasts, setToasts] = useState([])

  const dismiss = useCallback((id) => {
    setToasts((prev) => prev.filter((t) => t.id !== id))
  }, [])

  const pushToast = useCallback(
    (message, tone = 'info', duration = 4000) => {
      const safeMessage = message || (tone === 'error' ? 'Terjadi kesalahan' : tone === 'warning' ? 'Perhatian' : 'Notifikasi')
      const id = `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`
      setToasts((prev) => [...prev, { id, message: safeMessage, tone }])
      if (duration > 0) {
        setTimeout(() => {
          dismiss(id)
        }, duration)
      }
      return id
    },
    [dismiss],
  )

  const api = {
    show: pushToast,
    success: (msg, dur) => pushToast(msg, 'success', dur),
    error: (msg, dur) => pushToast(msg, 'error', dur ?? 5000),
    warning: (msg, dur) => pushToast(msg, 'warning', dur ?? 5500),
    info: (msg, dur) => pushToast(msg, 'info', dur),
  }

  return (
    <ToastContext.Provider value={api}>
      {children}
      <div className={styles.container} aria-live="polite">
        {toasts.map((t) => {
          const Icon =
            t.tone === 'success'
              ? CheckCircle2
              : t.tone === 'error'
                ? AlertCircle
                : t.tone === 'warning'
                  ? AlertTriangle
                  : Info
          const iconColor =
            t.tone === 'success'
              ? 'var(--color-success)'
              : t.tone === 'error'
                ? 'var(--color-error)'
                : t.tone === 'warning'
                  ? 'var(--color-warning)'
                  : 'var(--color-info)'

          return (
            <div key={t.id} className={[styles.toast, styles[t.tone]].join(' ')}>
              <div className={styles.content}>
                <Icon size={18} style={{ color: iconColor, flexShrink: 0, marginTop: 2 }} />
                <span>{t.message}</span>
              </div>
              <button
                type="button"
                className={styles.close}
                onClick={() => dismiss(t.id)}
                aria-label="Tutup notifikasi"
              >
                <X size={15} />
              </button>
            </div>
          )
        })}
      </div>
    </ToastContext.Provider>
  )
}
