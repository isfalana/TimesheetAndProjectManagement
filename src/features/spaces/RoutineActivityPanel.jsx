import { useCallback, useEffect, useMemo, useState } from 'react'
import { Link, useLocation } from 'react-router-dom'
import { CheckCircle2, Circle, Clock, Info, PencilLine } from 'lucide-react'
import { getTodayDateInput, formatMinutes } from '@/lib/format'
import { TASK_STATUS } from '@/constants/statuses'
import { worklogService } from '@/services/api'
import { AlertBanner, EmptyState } from '@/components/feedback'
import { Avatar, Badge } from '@/components/ui'
import pageStyles from '@/styles/page.module.css'
import styles from './SpacesPage.module.css'

/**
 * Tab "Aktivitas" untuk project 🔁 Rutin (B3):
 * daftar aktivitas + penanda "sudah/belum dicatat hari ini" + kelengkapan periode.
 * Data worklog diambil per periode project (s/d hari ini) lewat GET /worklogs.
 */
export default function RoutineActivityPanel({ project, tasks, emptyAction }) {
  const location = useLocation()
  const taskDetailState = {
    from: location.pathname + location.search,
    fromLabel: 'Kembali',
  }
  const [logs, setLogs] = useState([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')

  const today = getTodayDateInput()
  const periodStart = project?.start_date
    ? String(project.start_date).slice(0, 10)
    : `${today.slice(0, 8)}01`

  const loadLogs = useCallback(async () => {
    if (!project?.id) return
    const dateNow = getTodayDateInput()
    const dateStart = project.start_date
      ? String(project.start_date).slice(0, 10)
      : `${dateNow.slice(0, 8)}01`
    setLoading(true)
    setError('')
    try {
      const items = []
      let page = 1
      let totalPages = 1
      // limit backend maks 100/halaman → paginate (maks 10 halaman = 1000 catatan)
      while (page <= 10) {
        const res = await worklogService.list({
          project_id: project.id,
          start_date: dateStart,
          end_date: dateNow,
          page,
          limit: 100,
        })
        items.push(...(res.items || []))
        totalPages = res.meta?.pagination?.total_pages || 1
        if (page >= totalPages) break
        page += 1
      }
      setLogs(items)
    } catch (err) {
      setError(err.userMessage || 'Gagal memuat catatan kerja')
    } finally {
      setLoading(false)
    }
  }, [project])

  useEffect(() => {
    const id = setTimeout(loadLogs, 0)
    return () => clearTimeout(id)
  }, [loadLogs])

  const info = useMemo(() => {
    const minutesByTask = {}
    const activeDates = new Set()
    for (const w of logs) {
      const d = String(w.work_date || '').slice(0, 10)
      if (d) activeDates.add(d)
      const taskId = w.task_id || w.task?.id
      if (d === today && taskId) {
        minutesByTask[taskId] = (minutesByTask[taskId] || 0) + Number(w.duration_minutes || 0)
      }
    }
    const startMs = Date.parse(`${periodStart}T00:00:00Z`)
    const endMs = Date.parse(`${today}T00:00:00Z`)
    const elapsedDays = Number.isNaN(startMs) || Number.isNaN(endMs)
      ? 1
      : Math.max(1, Math.round((endMs - startMs) / 86400000) + 1)
    const loggedDays = [...activeDates].filter((d) => d >= periodStart && d <= today).length
    const percent = Math.min(100, Math.round((loggedDays / elapsedDays) * 100))
    const unlogged = tasks.filter((t) => !minutesByTask[t.id]).length
    return { minutesByTask, loggedDays, elapsedDays, percent, unlogged }
  }, [logs, tasks, periodStart, today])

  const todayLabel = new Date().toLocaleDateString('id-ID', {
    weekday: 'long',
    day: 'numeric',
    month: 'long',
    year: 'numeric',
  })

  // Task APPROVED tidak bisa menerima worklog baru (diblokir backend).
  // Petunjuk ini membantu PIC memahami kenapa belum bisa mencatat hari ini.
  const approvedUnlogged = tasks.filter(
    (t) => t.status === TASK_STATUS.APPROVED && !(info.minutesByTask[t.id] > 0),
  )

  if (error) {
    return <AlertBanner message={error} onRetry={loadLogs} />
  }

  if (tasks.length === 0) {
    return (
      <div style={{ padding: 28 }}>
        <EmptyState
          title="Belum ada aktivitas rutin"
          description="Tambahkan aktivitas dari template agar tim bisa mulai mencatat kerja harian."
          action={emptyAction}
        />
      </div>
    )
  }

  return (
    <div className={styles.activityCard}>
      <div className={styles.activityHead}>
        <div>
          <strong className={styles.activityToday}>Hari ini</strong>
          <span className={pageStyles.muted}>{todayLabel}</span>
        </div>
        {loading ? (
          <Badge tone="neutral" soft>
            Memuat catatan...
          </Badge>
        ) : info.unlogged > 0 ? (
          <Badge tone="warning" soft>
            🔔 {info.unlogged} aktivitas belum dicatat hari ini
          </Badge>
        ) : (
          <Badge tone="success" soft>
            ✅ Semua aktivitas sudah dicatat hari ini
          </Badge>
        )}
      </div>

      <div className={styles.activityInfo}>
        <Info size={15} style={{ flexShrink: 0, marginTop: 1 }} />
        <span>
          Aktivitas di bawah ini <strong>tetap</strong> dan tidak diulang dari awal setiap hari. Setiap hari
          cukup catat <strong>jam kerja</strong> pada tugas yang sama — Anda tidak perlu membuat tugas
          baru. Tugas hanya hilang jika memang dihapus.
        </span>
      </div>

      {approvedUnlogged.length > 0 && (
        <AlertBanner
          tone="warning"
          message={
            <span>
              {approvedUnlogged.length} aktivitas sudah disetujui dan belum bisa dicatat hari ini.
              Tugas yang sudah <strong>disetujui</strong> dikunci oleh sistem. Minta Kepala Unit
              membuka statusnya ke <strong>Revisi</strong> terlebih dahulu, lalu catat kegiatan kerja
              harian seperti biasa.
            </span>
          }
        />
      )}

      <div className={styles.activityList}>
        {tasks.map((t) => {
          const minutes = info.minutesByTask[t.id] || 0
          const logged = minutes > 0
          return (
            <div key={t.id} className={styles.activityRow}>
              <span
                className={[styles.activityDot, logged ? styles.activityDotOn : '']
                  .filter(Boolean)
                  .join(' ')}
                aria-hidden="true"
              >
                {logged ? <CheckCircle2 size={17} /> : <Circle size={17} />}
              </span>

              <div className={styles.activityMain}>
                <Link
                  to={`/tasks/${t.id}`}
                  state={taskDetailState}
                  className={styles.activityTitle}
                >
                  {t.title}
                </Link>
                <span className={[pageStyles.muted, styles.activityAssignee].filter(Boolean).join(' ')}>
                  <Avatar name={t.assignee?.nama_karyawan} size={18} />{' '}
                  {t.assignee?.nama_karyawan || 'Belum ditugaskan'}
                  {t.estimated_minutes ? ` · ±${formatMinutes(t.estimated_minutes)}` : ''}
                </span>
              </div>

              <div className={styles.activityRight}>
                {logged ? (
                  <Badge tone="success" soft>
                    <Clock size={11} style={{ marginRight: 3, verticalAlign: -1 }} />
                    tercatat {formatMinutes(minutes)} hari ini
                  </Badge>
                ) : t.status === TASK_STATUS.APPROVED ? (
                  <Badge tone="warning" soft>
                    disetujui — minta buka ke Revisi
                  </Badge>
                ) : (
                  <Badge tone="warning" soft>
                    belum dicatat
                  </Badge>
                )}
                {!(t.status === TASK_STATUS.APPROVED && !logged) && (
                  <Link to="/timesheet" className={styles.activityAction}>
                    <PencilLine size={12} /> Catat
                  </Link>
                )}
              </div>
            </div>
          )
        })}
      </div>

      <div className={styles.activityFoot}>
        <div className={styles.activityCompletion}>
          <div className={styles.activityTrack}>
            <div
              className={styles.activityFill}
              style={{ width: `${info.percent}%` }}
            />
          </div>
          <span className={pageStyles.muted}>
            Periode ini: <strong>{info.loggedDays}</strong> dari{' '}
            <strong>{info.elapsedDays}</strong> hari tercatat ({info.percent}%)
          </span>
        </div>
        <Link to="/timesheet" className={styles.activityAction}>
          Buka di Timesheet →
        </Link>
      </div>
    </div>
  )
}
