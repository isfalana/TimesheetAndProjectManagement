import { useEffect, useState } from 'react'
import { Link, useLocation } from 'react-router-dom'
import {
  Clock,
  ExternalLink,
  Maximize2,
  Minimize2,
  Minus,
  Pause,
  Play,
  Square,
  X,
} from 'lucide-react'
import { useTimer } from '@/app/providers/timerContext'
import { TASK_STATUS } from '@/constants/statuses'
import {
  formatDurationWithSeconds,
  formatMinutes,
  formatTimerHMS,
  getTodayDateInput,
} from '@/lib/format'
import { computeSubtaskProgress } from '@/lib/taskProgress'
import {
  validateWorklogDescription,
  validateWorklogProgress,
} from '@/lib/worklogValidation'
import { taskService, worklogService } from '@/services/api'
import { AlertBanner, useToast } from '@/components/feedback'
import { Button, Input, Textarea } from '@/components/ui'
import pageStyles from '@/styles/page.module.css'
import styles from './FloatingTimerWidget.module.css'

export default function FloatingTimerWidget() {
  const { timer } = useTimer()
  if (!timer) return null
  return <FloatingTimerContent key={timer.taskId} />
}

function FloatingTimerContent() {
  const location = useLocation()
  const {
    timer,
    elapsedSeconds,
    viewMode,
    setViewMode,
    minimizeTimer,
    expandTimer,
    restoreTimer,
    togglePause,
    discardTimer,
  } = useTimer()
  const toast = useToast()

  const todayIso = getTodayDateInput()
  const [confirmClose, setConfirmClose] = useState(false)
  const [taskDetail, setTaskDetail] = useState(null)
  const [saving, setSaving] = useState(false)
  // Poin 8 (MVP): timer hanya untuk satu hari kerja. Jika melewati tengah malam,
  // jangan alokasikan durasi lintas hari otomatis; simpan hanya pada tanggal mulai timer.
  const timerStartedDate = timer?.startedDate || null
  const isCrossDay = Boolean(timerStartedDate && timerStartedDate !== todayIso)
  const [form, setForm] = useState({
    work_date: isCrossDay && timerStartedDate ? timerStartedDate : todayIso,
    progress_percent: null,
    description: '',
    obstacles: '',
    next_reminder: '',
    mark_submitted: false,
  })

  const activeTaskId = timer?.taskId || null
  const taskDetailState = {
    from:
      location.pathname === `/tasks/${activeTaskId}`
        ? '/timesheet'
        : location.pathname + location.search,
    fromLabel:
      location.pathname === `/tasks/${activeTaskId}`
        ? 'Kembali ke Timesheet'
        : 'Kembali',
  }

  useEffect(() => {
    if (!activeTaskId) return undefined

    let cancelled = false
    taskService
      .getById(activeTaskId)
      .then((detail) => {
        if (!cancelled) {
          setTaskDetail(detail)
        }
      })
      .catch(() => {
        // Detail tugas tetap opsional sampai mode fullscreen dibuka
      })

    return () => {
      cancelled = true
    }
  }, [activeTaskId])

  if (!timer) return null

  const estimatedDurationMinutes = Math.max(1, Math.round(elapsedSeconds / 60))
  const hasSubtasks = Boolean(taskDetail?.subtasks?.length)
  const currentProgress = Number(taskDetail?.progress_percent ?? 0)
  const progressValue =
    form.progress_percent ??
    (hasSubtasks ? currentProgress : currentProgress >= 100 ? 100 : '')

  const progressCheck = validateWorklogProgress({
    rawValue: progressValue,
    currentProgress,
    hasSubtasks,
  })
  const descCheck = validateWorklogDescription(form.description)

  const handleRequestClose = () => {
    if (elapsedSeconds > 0 && viewMode !== 'minimized') {
      setConfirmClose(true)
    } else if (elapsedSeconds > 0 && viewMode === 'minimized') {
      setViewMode('compact')
      setConfirmClose(true)
    } else {
      discardTimer()
    }
  }

  const handleConfirmClose = () => {
    setConfirmClose(false)
    discardTimer()
    toast.info('Timer ditutup')
  }

  const handleToggleSubtask = async (subtask) => {
    if (!taskDetail || taskDetail.status === TASK_STATUS.APPROVED) return
    try {
      await taskService.updateSubtask(taskDetail.id, subtask.id, {
        is_completed: !subtask.is_completed,
      })
      const updated = await taskService.getById(taskDetail.id)
      const computedProgress = computeSubtaskProgress(updated.subtasks)
      let synced =
        computedProgress === null
          ? updated
          : { ...updated, progress_percent: computedProgress }
      if (
        computedProgress !== null &&
        computedProgress !== Number(updated.progress_percent ?? 0)
      ) {
        try {
          synced = await taskService.update(updated.id, {
            progress_percent: computedProgress,
          })
        } catch {
          // Gunakan hasil hitung lokal
        }
      }
      setTaskDetail(synced)
      setForm((prev) => ({
        ...prev,
        progress_percent: synced.progress_percent ?? 0,
      }))
    } catch (err) {
      toast.error(err.userMessage || 'Gagal memperbarui subtask')
    }
  }

  const handleSaveWorklog = async (e) => {
    e.preventDefault()
    if (!progressCheck.isValid) {
      toast.error(progressCheck.submitError || 'Nilai progress tugas tidak valid')
      return
    }
    if (!descCheck.isValid) {
      toast.error('Uraian pekerjaan harus berisi minimal 100 karakter')
      return
    }

    const durationMinutes = Math.max(1, Math.round(elapsedSeconds / 60))
    const savedTaskId = timer.taskId
    // Satu hari kerja: jika timer melewati tengah malam, simpan pada tanggal mulai timer.
    const workDate = isCrossDay && timerStartedDate ? timerStartedDate : form.work_date

    setSaving(true)
    try {
      const { meta } = await worklogService.create({
        task_id: savedTaskId,
        work_date: workDate,
        duration_minutes: durationMinutes,
        progress_percent: Number(progressValue),
        description: form.description.trim(),
        obstacles: form.obstacles.trim() || null,
        next_reminder: form.next_reminder.trim() || null,
        mark_submitted: form.mark_submitted,
      })

      if (meta?.warnings?.length) {
        toast.warning(meta.warnings[0])
      } else {
        toast.success(`Catatan kegiatan (${formatMinutes(durationMinutes)}) berhasil disimpan`)
      }

      discardTimer()
      setConfirmClose(false)
      window.dispatchEvent(
        new CustomEvent('timesheet:worklog-saved', { detail: { taskId: savedTaskId } }),
      )
    } catch (err) {
      toast.error(err.userMessage || 'Gagal menyimpan catatan kegiatan')
    } finally {
      setSaving(false)
    }
  }

  /* 1. MINIMIZED MODE */
  if (viewMode === 'minimized') {
    return (
      <div className={styles.minimizedWrap} role="region" aria-label="Timer stopwatch ringkas">
        <Clock size={15} style={{ color: 'var(--color-accent)', flexShrink: 0 }} />
        <span className={styles.minTask} title={timer.taskTitle}>
          {timer.taskTitle}
        </span>
        <span className={styles.minClock}>{formatTimerHMS(elapsedSeconds)}</span>
        <button
          type="button"
          className={styles.minWinBtn}
          onClick={togglePause}
          title={timer.paused ? 'Lanjutkan' : 'Jeda'}
          aria-label={timer.paused ? 'Lanjutkan stopwatch' : 'Jeda stopwatch'}
        >
          {timer.paused ? <Play size={12} /> : <Pause size={12} />}
        </button>
        <button
          type="button"
          className={styles.minWinBtn}
          onClick={restoreTimer}
          title="Perbesar popup"
          aria-label="Perbesar popup timer"
        >
          <Maximize2 size={12} />
        </button>
        <button
          type="button"
          className={`${styles.minWinBtn} ${styles.minWinBtnClose}`}
          onClick={handleRequestClose}
          title="Tutup timer (×)"
          aria-label="Tutup timer"
        >
          <X size={13} />
        </button>
      </div>
    )
  }

  /* 2. FULLSCREEN MODE */
  if (viewMode === 'fullscreen') {
    return (
      <div className={styles.fullscreenBackdrop} role="dialog" aria-modal="true" aria-label="Stopwatch & Simpan Catatan Kegiatan">
        <div className={styles.fullscreenDialog}>
          <div className={styles.header}>
            <div className={styles.headerTitle}>
              <Clock size={16} />
              <span style={{ overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                Stopwatch Tugas — {timer.taskTitle}
              </span>
            </div>
            <div className={styles.headerControls}>
              <button
                type="button"
                className={styles.winBtn}
                onClick={minimizeTimer}
                title="Minimize (-)"
                aria-label="Minimize timer"
              >
                <Minus size={14} />
              </button>
              <button
                type="button"
                className={styles.winBtn}
                onClick={restoreTimer}
                title="Kecilkan ke popup"
                aria-label="Kecilkan ke popup"
              >
                <Minimize2 size={14} />
              </button>
              <button
                type="button"
                className={`${styles.winBtn} ${styles.winBtnClose}`}
                onClick={handleRequestClose}
                title="Tutup timer (×)"
                aria-label="Tutup timer"
              >
                <X size={14} />
              </button>
            </div>
          </div>

          {confirmClose && (
            <div className={styles.confirmBox}>
              <span>Tutup stopwatch? Waktu berjalan tidak akan disimpan ke catatan kerja.</span>
              <div className={pageStyles.rowGap}>
                <Button size="sm" variant="ghost" onClick={() => setConfirmClose(false)}>
                  Batal
                </Button>
                <Button size="sm" variant="danger" onClick={handleConfirmClose}>
                  Ya, Tutup
                </Button>
              </div>
            </div>
          )}

          <div className={styles.fullscreenBody}>
            {isCrossDay && (
              <div style={{ marginBottom: 'var(--space-3)' }}>
                <AlertBanner
                  tone="warning"
                  message={`Timer berjalan melewati pergantian hari (mulai ${timerStartedDate}). Selesaikan dan simpan sesuai tanggal kerja yang dipilih (${timerStartedDate}), atau tutup timer lalu gunakan worklog manual untuk hari berikutnya. Durasi tidak dialokasikan lintas hari otomatis.`}
                />
              </div>
            )}
            <div className={styles.clockRow}>
              <div>
                <div className={styles.taskName}>{timer.taskTitle}</div>
                <div className={styles.projectName}>
                  {timer.projectName || 'Tugas Aktif'} · Estimasi tercatat:{' '}
                  {formatDurationWithSeconds(elapsedSeconds)}
                </div>
              </div>
              <div className={pageStyles.rowGap}>
                <span className={styles.clock}>{formatTimerHMS(elapsedSeconds)}</span>
                <Button size="sm" variant="secondary" onClick={togglePause}>
                  {timer.paused ? <Play size={14} /> : <Pause size={14} />}
                  {timer.paused ? 'Lanjutkan' : 'Jeda'}
                </Button>
              </div>
            </div>
            <p className={pageStyles.muted} style={{ marginTop: 0 }}>
              Stopwatch ini alat bantu. Durasi final yang dicatat adalah durasi worklog yang diterima backend (dibulatkan ke menit terdekat, minimum 1 menit).
            </p>

            {taskDetail && (
              <div className={styles.subtaskBox}>
                <strong style={{ fontSize: 'var(--font-size-sm)' }}>Checklist Subtask</strong>
                {taskDetail.subtasks?.length ? (
                  <>
                    {taskDetail.subtasks.map((sub) => (
                      <label key={sub.id} className={styles.subtaskItem}>
                        <input
                          type="checkbox"
                          checked={Boolean(sub.is_completed)}
                          disabled={taskDetail.status === TASK_STATUS.APPROVED}
                          onChange={() => handleToggleSubtask(sub)}
                        />
                        <span className={sub.is_completed ? styles.subtaskDone : ''}>
                          {sub.title}
                        </span>
                      </label>
                    ))}
                    <span className={pageStyles.muted}>
                      Progress saat ini {taskDetail.progress_percent}% (otomatis mengikuti checklist dan dapat disesuaikan manual).
                    </span>
                  </>
                ) : (
                  <span className={pageStyles.muted}>
                    Tugas ini tidak memiliki subtask · Progress saat ini {taskDetail.progress_percent ?? 0}%.
                  </span>
                )}
              </div>
            )}

            <form onSubmit={handleSaveWorklog} className={pageStyles.formGrid}>
              <Input
                label="Tanggal Kerja"
                type="date"
                max={todayIso}
                value={form.work_date}
                onChange={(e) => setForm((f) => ({ ...f, work_date: e.target.value }))}
                disabled={isCrossDay}
                hint={isCrossDay ? `Timer dimulai pada ${timerStartedDate}; tanggal dikunci agar tidak dialokasikan lintas hari.` : undefined}
                required
              />
              <Input
                label="Progress Terbaru (%)"
                type="number"
                min={progressCheck.min}
                max={progressCheck.max}
                placeholder={!hasSubtasks ? `${progressCheck.min} – 100` : undefined}
                value={progressValue}
                error={progressCheck.error || undefined}
                hint={progressCheck.hint}
                onChange={(e) => setForm((f) => ({ ...f, progress_percent: e.target.value }))}
                required
              />
              <Input
                label="Pengingat Berikutnya"
                placeholder="Opsional..."
                value={form.next_reminder}
                onChange={(e) => setForm((f) => ({ ...f, next_reminder: e.target.value }))}
              />
              <div className={pageStyles.fullSpan}>
                <Textarea
                  label="Uraian Pekerjaan Hari Ini"
                  placeholder="Jelaskan pekerjaan pada sesi ini secara rinci (minimal 100 karakter)..."
                  value={form.description}
                  error={descCheck.error}
                  hint={
                    descCheck.isValid ? (
                      <span style={{ color: 'var(--color-text)' }}>
                        {descCheck.labelText}
                      </span>
                    ) : undefined
                  }
                  onChange={(e) => setForm((f) => ({ ...f, description: e.target.value }))}
                  required
                />
              </div>
              <div className={pageStyles.fullSpan}>
                <Textarea
                  label="Kendala Hari Ini (Opsional)"
                  placeholder="Catat kendala yang dihadapi jika ada..."
                  value={form.obstacles}
                  onChange={(e) => setForm((f) => ({ ...f, obstacles: e.target.value }))}
                />
              </div>
              <div className={pageStyles.fullSpan}>
                <label style={{ display: 'flex', alignItems: 'center', gap: 8, fontSize: 'var(--font-size-sm)' }}>
                  <input
                    type="checkbox"
                    checked={form.mark_submitted}
                    onChange={(e) =>
                      setForm((f) => ({ ...f, mark_submitted: e.target.checked }))
                    }
                  />
                  <span>Sekaligus kirim tugas untuk direview</span>
                </label>
              </div>
              <div className={`${pageStyles.fullSpan} ${pageStyles.rowBetween}`}>
                <Link
                  to={`/tasks/${timer.taskId}`}
                  state={taskDetailState}
                  onClick={minimizeTimer}
                  style={{ fontSize: 'var(--font-size-sm)', display: 'inline-flex', alignItems: 'center', gap: 5 }}
                >
                  <ExternalLink size={14} /> Buka Detail Tugas
                </Link>
                <Button type="submit" loading={saving}>
                  <Square size={13} fill="currentColor" /> Selesaikan &amp; Simpan Catatan ({formatMinutes(estimatedDurationMinutes)})
                </Button>
              </div>
            </form>
          </div>
        </div>
      </div>
    )
  }

  /* 3. COMPACT FLOATING POPUP MODE (Default) */
  return (
    <div className={styles.floatingWrap} role="region" aria-label="Stopwatch tugas aktif">
      <div className={styles.header}>
        <div className={styles.headerTitle}>
          <Clock size={15} />
          <span>Stopwatch Tugas</span>
        </div>
        <div className={styles.headerControls}>
          <button
            type="button"
            className={styles.winBtn}
            onClick={minimizeTimer}
            title="Minimize (-)"
            aria-label="Minimize timer"
          >
            <Minus size={14} />
          </button>
          <button
            type="button"
            className={styles.winBtn}
            onClick={expandTimer}
            title="Perbesar / Fullscreen (+)"
            aria-label="Perbesar timer"
          >
            <Maximize2 size={13} />
          </button>
          <button
            type="button"
            className={`${styles.winBtn} ${styles.winBtnClose}`}
            onClick={handleRequestClose}
            title="Tutup timer (×)"
            aria-label="Tutup timer"
          >
            <X size={14} />
          </button>
        </div>
      </div>

      {confirmClose && (
        <div className={styles.confirmBox}>
          <span>Tutup stopwatch? Waktu berjalan akan dibatalkan.</span>
          <div className={pageStyles.rowGap}>
            <Button size="sm" variant="ghost" onClick={() => setConfirmClose(false)}>
              Batal
            </Button>
            <Button size="sm" variant="danger" onClick={handleConfirmClose}>
              Tutup
            </Button>
          </div>
        </div>
      )}

      <div className={styles.compactBody}>
        <div>
          <Link
            to={`/tasks/${timer.taskId}`}
            state={taskDetailState}
            className={styles.taskName}
            style={{ display: 'block' }}
          >
            {timer.taskTitle}
          </Link>
          <span className={styles.projectName}>
            {timer.paused ? 'Dijeda' : 'Berjalan'} · {timer.projectName || 'Tugas Aktif'}
          </span>
        </div>

        <div className={styles.clockRow}>
          <span className={styles.clock}>{formatTimerHMS(elapsedSeconds)}</span>
          <span className={pageStyles.muted}>
            ±{formatDurationWithSeconds(elapsedSeconds)}
          </span>
        </div>

        <div className={pageStyles.rowBetween}>
          <Button size="sm" variant="secondary" onClick={togglePause}>
            {timer.paused ? <Play size={14} /> : <Pause size={14} />}
            {timer.paused ? 'Lanjut' : 'Jeda'}
          </Button>
          <Button size="sm" onClick={expandTimer}>
            <Square size={12} fill="currentColor" /> Selesai &amp; Simpan
          </Button>
        </div>
      </div>
    </div>
  )
}
