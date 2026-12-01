import { useCallback, useEffect, useState } from 'react'
import { Link, useNavigate, useParams } from 'react-router-dom'
import {
  ArrowLeft,
  Check,
  Download,
  MessageSquarePlus,
  Paperclip,
  Plus,
  Send,
  Trash2,
} from 'lucide-react'
import { useAuth } from '@/app/providers/authContext'
import { ROLES } from '@/constants/roles'
import {
  ALLOWED_TASK_TRANSITIONS,
  COMMENT_TYPE_META,
  TASK_STATUS,
  TASK_STATUS_META,
  WORK_MODE_LABELS,
} from '@/constants/statuses'
import {
  formatDate,
  formatDateTime,
  formatMinutes,
  getTodayDateInput,
} from '@/lib/format'
import { taskService, worklogService } from '@/services/api'
import { AlertBanner, EmptyState, LoadingSpinner, useToast } from '@/components/feedback'
import {
  Badge,
  Button,
  Card,
  ConfirmDialog,
  Input,
  Modal,
  PriorityBadge,
  Select,
  StatusBadge,
  Textarea,
} from '@/components/ui'
import pageStyles from '@/styles/page.module.css'

export default function TaskDetailPage() {
  const { id } = useParams()
  const navigate = useNavigate()
  const { roleName } = useAuth()
  const toast = useToast()

  const [task, setTask] = useState(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')

  // Subtask
  const [newSubtask, setNewSubtask] = useState('')
  const [addingSubtask, setAddingSubtask] = useState(false)

  // Quick Worklog
  const [worklogForm, setWorklogForm] = useState({
    work_date: getTodayDateInput(),
    duration_minutes: 60,
    progress_percent: 0,
    description: '',
    obstacles: '',
    next_reminder: '',
    mark_submitted: false,
  })
  const [savingWorklog, setSavingWorklog] = useState(false)
  const [worklogWarnings, setWorklogWarnings] = useState([])

  // Comment
  const [commentType, setCommentType] = useState('NOTE')
  const [commentText, setCommentText] = useState('')
  const [savingComment, setSavingComment] = useState(false)

  // Attachment
  const [uploading, setUploading] = useState(false)

  // Status Transition Modal
  const [statusModal, setStatusModal] = useState({ open: false, targetStatus: '' })
  const [statusNote, setStatusNote] = useState('')
  const [statusProgress, setStatusProgress] = useState(0)
  const [resultSummary, setResultSummary] = useState('')
  const [changingStatus, setChangingStatus] = useState(false)

  // Delete Task
  const [deleteConfirm, setDeleteConfirm] = useState(false)
  const [deleting, setDeleting] = useState(false)

  const loadTask = useCallback(async () => {
    setLoading(true)
    setError('')
    try {
      const data = await taskService.getById(id)
      setTask(data)
      setWorklogForm((prev) => ({
        ...prev,
        progress_percent: data.progress_percent ?? 0,
      }))
      setStatusProgress(data.progress_percent ?? 0)
      setResultSummary(data.result_summary || '')
    } catch (err) {
      setError(err.userMessage || 'Gagal memuat detail task')
    } finally {
      setLoading(false)
    }
  }, [id])

  useEffect(() => {
    const timerId = setTimeout(loadTask, 0)
    return () => clearTimeout(timerId)
  }, [loadTask])

  const isLockedForStaff =
    roleName === ROLES.STAFF && task?.status === TASK_STATUS.APPROVED

  const availableTransitions = (ALLOWED_TASK_TRANSITIONS[task?.status] || []).filter(
    (nextStatus) => {
      if (roleName === ROLES.STAFF) {
        return ![TASK_STATUS.APPROVED, TASK_STATUS.REVISION].includes(nextStatus)
      }
      return true
    },
  )

  const openStatusTransition = (nextStatus) => {
    setStatusNote('')
    setStatusProgress(
      nextStatus === TASK_STATUS.APPROVED
        ? 100
        : task?.progress_percent ?? 0,
    )
    setStatusModal({ open: true, targetStatus: nextStatus })
  }

  const handleConfirmStatusChange = async (e) => {
    e.preventDefault()
    if (
      statusModal.targetStatus === TASK_STATUS.REVISION &&
      !statusNote.trim()
    ) {
      toast.error('Catatan revisi wajib diisi agar staff tahu perbaikan yang diperlukan')
      return
    }
    setChangingStatus(true)
    try {
      await taskService.changeStatus(task.id, {
        status: statusModal.targetStatus,
        progress_percent: Number(statusProgress),
        note: statusNote.trim() || null,
        result_summary: resultSummary.trim() || null,
      })
      toast.success(`Status task diubah menjadi ${TASK_STATUS_META[statusModal.targetStatus]?.label}`)
      setStatusModal({ open: false, targetStatus: '' })
      loadTask()
    } catch (err) {
      toast.error(err.userMessage)
    } finally {
      setChangingStatus(false)
    }
  }

  const handleAddSubtask = async (e) => {
    e.preventDefault()
    if (!newSubtask.trim()) return
    setAddingSubtask(true)
    try {
      await taskService.addSubtask(task.id, {
        title: newSubtask.trim(),
        sort_order: task.subtasks?.length || 0,
      })
      setNewSubtask('')
      loadTask()
    } catch (err) {
      toast.error(err.userMessage)
    } finally {
      setAddingSubtask(false)
    }
  }

  const handleToggleSubtask = async (sub) => {
    try {
      await taskService.updateSubtask(task.id, sub.id, {
        is_completed: !sub.is_completed,
      })
      loadTask()
    } catch (err) {
      toast.error(err.userMessage)
    }
  }

  const handleDeleteSubtask = async (subId) => {
    try {
      await taskService.deleteSubtask(task.id, subId)
      loadTask()
    } catch (err) {
      toast.error(err.userMessage)
    }
  }

  const handleAddWorklog = async (e) => {
    e.preventDefault()
    setSavingWorklog(true)
    setWorklogWarnings([])
    try {
      const { meta } = await worklogService.create({
        task_id: task.id,
        work_date: worklogForm.work_date,
        duration_minutes: Number(worklogForm.duration_minutes),
        progress_percent: Number(worklogForm.progress_percent),
        description: worklogForm.description.trim(),
        obstacles: worklogForm.obstacles.trim() || null,
        next_reminder: worklogForm.next_reminder.trim() || null,
        mark_submitted: worklogForm.mark_submitted,
      })
      if (meta?.warnings?.length) {
        setWorklogWarnings(meta.warnings)
        toast.warning(meta.warnings[0])
      } else {
        toast.success('Worklog harian berhasil dicatat')
      }
      setWorklogForm((f) => ({
        ...f,
        description: '',
        obstacles: '',
        next_reminder: '',
        mark_submitted: false,
      }))
      loadTask()
    } catch (err) {
      toast.error(err.userMessage)
    } finally {
      setSavingWorklog(false)
    }
  }

  const handleAddComment = async (e) => {
    e.preventDefault()
    if (!commentText.trim()) return
    setSavingComment(true)
    try {
      await taskService.addComment(task.id, {
        comment_type: commentType,
        content: commentText.trim(),
      })
      setCommentText('')
      toast.success('Catatan berhasil ditambahkan')
      loadTask()
    } catch (err) {
      toast.error(err.userMessage)
    } finally {
      setSavingComment(false)
    }
  }

  const handleUploadFile = async (e) => {
    const file = e.target.files?.[0]
    if (!file) return
    setUploading(true)
    try {
      await taskService.uploadAttachment(task.id, file)
      toast.success('Lampiran berhasil diunggah')
      loadTask()
    } catch (err) {
      toast.error(err.userMessage)
    } finally {
      setUploading(false)
      e.target.value = ''
    }
  }

  const handleDeleteTask = async () => {
    setDeleting(true)
    try {
      await taskService.remove(task.id)
      toast.success('Task berhasil dihapus')
      navigate('/tasks', { replace: true })
    } catch (err) {
      toast.error(err.userMessage)
    } finally {
      setDeleting(false)
    }
  }

  if (loading) return <LoadingSpinner label="Memuat detail task..." />
  if (error) return <AlertBanner message={error} onRetry={loadTask} />
  if (!task) return null

  const actualMins = task.actual_minutes ?? task.actual_duration_minutes ?? 0

  return (
    <div className={pageStyles.page}>
      <div className={pageStyles.pageHeader}>
        <div>
          <Link
            to="/tasks"
            style={{
              display: 'inline-flex',
              alignItems: 'center',
              gap: 6,
              fontSize: 'var(--font-size-sm)',
              marginBottom: 8,
            }}
          >
            <ArrowLeft size={15} /> Kembali ke Daftar Task
          </Link>
          <h1 className={pageStyles.pageTitle}>{task.title}</h1>
          <div className={pageStyles.rowGap} style={{ marginTop: 8 }}>
            <StatusBadge status={task.status} />
            <PriorityBadge priority={task.priority} />
            <Badge tone="primary" soft>
              {WORK_MODE_LABELS[task.work_mode] || task.work_mode}
            </Badge>
            <span className={pageStyles.muted}>
              {task.project?.name || '-'} · {task.unit?.nama_unit || '-'}
            </span>
          </div>
        </div>

        <div className={pageStyles.headerActions}>
          {availableTransitions.map((nextStatus) => {
            const meta = TASK_STATUS_META[nextStatus]
            const variant =
              nextStatus === TASK_STATUS.APPROVED || nextStatus === TASK_STATUS.SUBMITTED
                ? 'primary'
                : nextStatus === TASK_STATUS.REVISION
                  ? 'danger'
                  : 'secondary'
            return (
              <Button
                key={nextStatus}
                size="sm"
                variant={variant}
                onClick={() => openStatusTransition(nextStatus)}
              >
                Ubah ke {meta?.label || nextStatus}
              </Button>
            )
          })}
          {!isLockedForStaff && (
            <Button
              size="sm"
              variant="ghost"
              onClick={() => setDeleteConfirm(true)}
              aria-label="Hapus task"
            >
              <Trash2 size={15} style={{ color: 'var(--color-error)' }} />
            </Button>
          )}
        </div>
      </div>

      {task.status === TASK_STATUS.REVISION && (
        <AlertBanner
          tone="warning"
          message="Task ini berstatus Revisi. Silakan tindak lanjuti catatan perbaikan, tambahkan worklog atau pembaruan progres, lalu kirim ulang ke Submitted."
        />
      )}

      <div className={pageStyles.splitLayout}>
        {/* Left Column: Detail, Subtasks Checklist, Worklog Form & History */}
        <div className={pageStyles.stack}>
          <Card title="Informasi Tugas">
            <div className={pageStyles.formGrid}>
              <div>
                <div className={pageStyles.muted}>Penanggung Jawab (PIC)</div>
                <strong>{task.assignee?.nama_karyawan || 'Belum ditugaskan'}</strong>
              </div>
              <div>
                <div className={pageStyles.muted}>Deadline</div>
                <strong>{formatDate(task.deadline)}</strong>
              </div>
              <div>
                <div className={pageStyles.muted}>Estimasi vs Realisasi</div>
                <strong>
                  {formatMinutes(task.estimated_minutes)} / {formatMinutes(actualMins)}
                </strong>
              </div>
              <div>
                <div className={pageStyles.muted}>Progres Saat Ini</div>
                <strong>{task.progress_percent}%</strong>
              </div>
              <div className={pageStyles.fullSpan}>
                <div className={pageStyles.progressTrack}>
                  <div
                    className={pageStyles.progressFill}
                    style={{ width: `${task.progress_percent}%` }}
                  />
                </div>
              </div>
              {task.target && (
                <div className={pageStyles.fullSpan}>
                  <div className={pageStyles.muted}>Target</div>
                  <p>{task.target}</p>
                </div>
              )}
              {task.description && (
                <div className={pageStyles.fullSpan}>
                  <div className={pageStyles.muted}>Deskripsi</div>
                  <p>{task.description}</p>
                </div>
              )}
              {task.result_summary && (
                <div className={pageStyles.fullSpan}>
                  <div className={pageStyles.muted}>Ringkasan Hasil</div>
                  <p>{task.result_summary}</p>
                </div>
              )}
            </div>
          </Card>

          {/* Subtasks / Tindak Lanjut Checklist (matching MockUp strikethrough behavior) */}
          <Card
            title="Daftar Subtask / Tindak Lanjut"
            subtitle="Centang item yang telah selesai dikerjakan"
          >
            <div className={pageStyles.stack}>
              {(!task.subtasks || task.subtasks.length === 0) ? (
                <p className={pageStyles.muted}>Belum ada subtask.</p>
              ) : (
                task.subtasks.map((sub) => (
                  <div
                    key={sub.id}
                    className={pageStyles.rowBetween}
                    style={{
                      padding: '8px 10px',
                      borderRadius: 'var(--radius-md)',
                      backgroundColor: 'var(--color-background)',
                    }}
                  >
                    <label
                      style={{
                        display: 'flex',
                        alignItems: 'center',
                        gap: 10,
                        cursor: isLockedForStaff ? 'not-allowed' : 'pointer',
                        textDecoration: sub.is_completed ? 'line-through' : 'none',
                        color: sub.is_completed
                          ? 'var(--color-text-secondary)'
                          : 'var(--color-text)',
                      }}
                    >
                      <input
                        type="checkbox"
                        checked={Boolean(sub.is_completed)}
                        disabled={isLockedForStaff}
                        onChange={() => handleToggleSubtask(sub)}
                      />
                      <span>{sub.title}</span>
                    </label>
                    {!isLockedForStaff && (
                      <button
                        type="button"
                        onClick={() => handleDeleteSubtask(sub.id)}
                        aria-label="Hapus subtask"
                        style={{ color: 'var(--color-text-secondary)' }}
                      >
                        <Trash2 size={14} />
                      </button>
                    )}
                  </div>
                ))
              )}

              {!isLockedForStaff && (
                <form onSubmit={handleAddSubtask} className={pageStyles.rowGap}>
                  <div style={{ flex: 1 }}>
                    <Input
                      placeholder="+ Tambah subtask / tindak lanjut baru..."
                      value={newSubtask}
                      onChange={(e) => setNewSubtask(e.target.value)}
                    />
                  </div>
                  <Button type="submit" size="md" loading={addingSubtask}>
                    <Plus size={15} /> Tambah
                  </Button>
                </form>
              )}
            </div>
          </Card>

          {/* Daily Worklog Entry on this persistent Task */}
          {!isLockedForStaff && (
            <Card
              title="Catat Worklog Harian pada Task Ini"
              subtitle="Task tetap sama lintas hari — tambahkan catatan harian di sini tanpa membuat task baru"
            >
              {worklogWarnings.map((w, i) => (
                <div key={i} style={{ marginBottom: 'var(--space-3)' }}>
                  <AlertBanner tone="warning" message={w} />
                </div>
              ))}
              <form onSubmit={handleAddWorklog} className={pageStyles.formGrid}>
                <Input
                  label="Tanggal Kerja"
                  type="date"
                  value={worklogForm.work_date}
                  onChange={(e) =>
                    setWorklogForm((f) => ({ ...f, work_date: e.target.value }))
                  }
                  required
                />
                <Input
                  label="Durasi (menit)"
                  type="number"
                  min={1}
                  max={1440}
                  value={worklogForm.duration_minutes}
                  onChange={(e) =>
                    setWorklogForm((f) => ({ ...f, duration_minutes: e.target.value }))
                  }
                  required
                />
                <Input
                  label="Progres Terbaru (%)"
                  type="number"
                  min={0}
                  max={100}
                  value={worklogForm.progress_percent}
                  onChange={(e) =>
                    setWorklogForm((f) => ({ ...f, progress_percent: e.target.value }))
                  }
                  required
                />
                <Input
                  label="Pengingat Berikutnya"
                  placeholder="Opsional..."
                  value={worklogForm.next_reminder}
                  onChange={(e) =>
                    setWorklogForm((f) => ({ ...f, next_reminder: e.target.value }))
                  }
                />
                <div className={pageStyles.fullSpan}>
                  <Textarea
                    label="Deskripsi Pekerjaan Hari Ini"
                    placeholder="Apa yang dikerjakan hari ini..."
                    value={worklogForm.description}
                    onChange={(e) =>
                      setWorklogForm((f) => ({ ...f, description: e.target.value }))
                    }
                    required
                  />
                </div>
                <div className={pageStyles.fullSpan}>
                  <Textarea
                    label="Kendala / Catatan"
                    placeholder="Opsional: kendala yang dihadapi..."
                    value={worklogForm.obstacles}
                    onChange={(e) =>
                      setWorklogForm((f) => ({ ...f, obstacles: e.target.value }))
                    }
                  />
                </div>
                <div className={pageStyles.fullSpan}>
                  <label style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                    <input
                      type="checkbox"
                      checked={worklogForm.mark_submitted}
                      onChange={(e) =>
                        setWorklogForm((f) => ({ ...f, mark_submitted: e.target.checked }))
                      }
                    />
                    <span>Sekaligus kirim task untuk direview (Submitted)</span>
                  </label>
                </div>
                <div className={pageStyles.fullSpan}>
                  <Button type="submit" loading={savingWorklog}>
                    <Send size={15} /> Simpan Worklog
                  </Button>
                </div>
              </form>
            </Card>
          )}

          {/* Worklog History */}
          <Card title="Riwayat Worklog Harian">
            {!task.worklogs || task.worklogs.length === 0 ? (
              <EmptyState
                title="Belum ada worklog"
                description="Catat worklog harian untuk merekam realisasi waktu dan progres task."
              />
            ) : (
              <div className={pageStyles.stack}>
                {task.worklogs.map((w) => (
                  <div key={w.id} className={pageStyles.itemCard}>
                    <div className={pageStyles.rowBetween}>
                      <strong>
                        {formatDate(w.work_date)} · {formatMinutes(w.duration_minutes)}
                      </strong>
                      <div className={pageStyles.rowGap}>
                        <Badge tone="primary" soft>
                          Progres {w.progress_percent}%
                        </Badge>
                        <StatusBadge status={w.approval_status} type="worklog" />
                      </div>
                    </div>
                    <p>{w.description}</p>
                    {w.obstacles && (
                      <p style={{ fontSize: 'var(--font-size-xs)', color: 'var(--color-error)' }}>
                        Kendala: {w.obstacles}
                      </p>
                    )}
                    {w.next_reminder && (
                      <p className={pageStyles.muted}>Pengingat: {w.next_reminder}</p>
                    )}
                    <span className={pageStyles.muted}>
                      Dicatat oleh {w.user?.nama_karyawan || w.user_id}
                    </span>
                  </div>
                ))}
              </div>
            )}
          </Card>
        </div>

        {/* Right Column: Attachments, Comments & Notes, Progress History */}
        <div className={pageStyles.stack}>
          <Card
            title="Bukti & Lampiran"
            actions={
              !isLockedForStaff && (
                <label
                  style={{
                    display: 'inline-flex',
                    alignItems: 'center',
                    gap: 6,
                    cursor: 'pointer',
                    fontSize: 'var(--font-size-xs)',
                    fontWeight: 600,
                    color: 'var(--color-primary)',
                  }}
                >
                  <Paperclip size={14} />
                  {uploading ? 'Mengunggah...' : 'Upload Bukti'}
                  <input
                    type="file"
                    hidden
                    disabled={uploading}
                    onChange={handleUploadFile}
                  />
                </label>
              )
            }
          >
            {!task.attachments || task.attachments.length === 0 ? (
              <p className={pageStyles.muted}>Belum ada lampiran bukti.</p>
            ) : (
              <div className={pageStyles.stack}>
                {task.attachments.map((att) => (
                  <div
                    key={att.id}
                    className={pageStyles.rowBetween}
                    style={{
                      padding: '8px 10px',
                      backgroundColor: 'var(--color-background)',
                      borderRadius: 'var(--radius-md)',
                    }}
                  >
                    <div style={{ minWidth: 0 }}>
                      <div
                        style={{
                          fontSize: 'var(--font-size-sm)',
                          fontWeight: 500,
                          overflow: 'hidden',
                          textOverflow: 'ellipsis',
                          whiteSpace: 'nowrap',
                        }}
                      >
                        {att.original_name}
                      </div>
                      <span className={pageStyles.muted}>
                        {Math.round((att.size_bytes || 0) / 1024)} KB
                      </span>
                    </div>
                    <Button
                      size="sm"
                      variant="ghost"
                      onClick={() =>
                        taskService.downloadAttachment(task.id, att.id, att.original_name)
                      }
                      aria-label={`Unduh ${att.original_name}`}
                    >
                      <Download size={15} />
                    </Button>
                  </div>
                ))}
              </div>
            )}
          </Card>

          <Card title="Catatan, Kendala & Review">
            <div className={pageStyles.stack}>
              {(!task.comments || task.comments.length === 0) ? (
                <p className={pageStyles.muted}>Belum ada catatan.</p>
              ) : (
                task.comments.map((c) => (
                  <div
                    key={c.id}
                    style={{
                      padding: '10px 12px',
                      borderRadius: 'var(--radius-md)',
                      backgroundColor: 'var(--color-background)',
                    }}
                  >
                    <div className={pageStyles.rowBetween} style={{ marginBottom: 4 }}>
                      <strong style={{ fontSize: 'var(--font-size-sm)' }}>
                        {c.author?.nama_karyawan || c.author_id}
                      </strong>
                      <StatusBadge status={c.comment_type} type="comment" />
                    </div>
                    <p style={{ fontSize: 'var(--font-size-sm)' }}>{c.content}</p>
                    <span className={pageStyles.muted}>{formatDateTime(c.created_at)}</span>
                  </div>
                ))
              )}

              <form onSubmit={handleAddComment} className={pageStyles.stack}>
                <Select
                  label="Tipe Catatan"
                  value={commentType}
                  onChange={(e) => setCommentType(e.target.value)}
                >
                  {Object.entries(COMMENT_TYPE_META).map(([k, v]) => (
                    <option key={k} value={k}>
                      {v.label}
                    </option>
                  ))}
                </Select>
                <Textarea
                  placeholder="Tulis catatan atau kendala..."
                  value={commentText}
                  onChange={(e) => setCommentText(e.target.value)}
                />
                <Button type="submit" size="sm" loading={savingComment}>
                  <MessageSquarePlus size={15} /> Tambah Catatan
                </Button>
              </form>
            </div>
          </Card>

          <Card title="Riwayat Progres">
            {!task.progressHistories || task.progressHistories.length === 0 ? (
              <p className={pageStyles.muted}>Belum ada riwayat perubahan.</p>
            ) : (
              <div className={pageStyles.stack}>
                {task.progressHistories.map((h) => (
                  <div
                    key={h.id}
                    style={{
                      borderLeft: '3px solid var(--color-secondary)',
                      paddingLeft: 'var(--space-3)',
                    }}
                  >
                    <div className={pageStyles.rowBetween}>
                      <StatusBadge status={h.new_status} />
                      <span className={pageStyles.muted}>{h.new_progress}%</span>
                    </div>
                    {h.note && (
                      <p style={{ fontSize: 'var(--font-size-sm)', marginTop: 4 }}>
                        {h.note}
                      </p>
                    )}
                    <span className={pageStyles.muted}>
                      {h.actor?.nama_karyawan || h.actor_id} · {formatDateTime(h.created_at)}
                    </span>
                  </div>
                ))}
              </div>
            )}
          </Card>
        </div>
      </div>

      <Modal
        open={statusModal.open}
        onClose={() => setStatusModal({ open: false, targetStatus: '' })}
        title={`Ubah Status ke ${TASK_STATUS_META[statusModal.targetStatus]?.label || statusModal.targetStatus}`}
        footer={
          <>
            <Button
              variant="ghost"
              onClick={() => setStatusModal({ open: false, targetStatus: '' })}
            >
              Batal
            </Button>
            <Button type="submit" form="status-form" loading={changingStatus}>
              <Check size={15} /> Konfirmasi
            </Button>
          </>
        }
      >
        <form id="status-form" onSubmit={handleConfirmStatusChange} className={pageStyles.stack}>
          <Input
            label="Persentase Progres (%)"
            type="number"
            min={0}
            max={100}
            value={statusProgress}
            onChange={(e) => setStatusProgress(e.target.value)}
          />
          <Textarea
            label={
              statusModal.targetStatus === TASK_STATUS.REVISION
                ? 'Catatan Revisi (Wajib)'
                : 'Catatan Perubahan Status'
            }
            required={statusModal.targetStatus === TASK_STATUS.REVISION}
            placeholder="Jelaskan progres, hasil, atau alasan revisi..."
            value={statusNote}
            onChange={(e) => setStatusNote(e.target.value)}
          />
          <Textarea
            label="Ringkasan Hasil (Opsional)"
            value={resultSummary}
            onChange={(e) => setResultSummary(e.target.value)}
          />
        </form>
      </Modal>

      <ConfirmDialog
        open={deleteConfirm}
        onClose={() => setDeleteConfirm(false)}
        onConfirm={handleDeleteTask}
        loading={deleting}
        title="Hapus Task"
        message={`Apakah Anda yakin ingin menghapus task "${task.title}"?`}
        confirmLabel="Hapus Task"
      />
    </div>
  )
}
