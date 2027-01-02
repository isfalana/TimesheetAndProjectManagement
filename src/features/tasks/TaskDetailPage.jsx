import { useCallback, useEffect, useRef, useState } from 'react'
import { Link, useLocation, useNavigate, useOutletContext, useParams } from 'react-router-dom'
import {
  ArrowLeft,
  Check,
  Download,
  Eye,
  Paperclip,
  Pencil,
  Plus,
  Send,
  Trash2,
} from 'lucide-react'
import { useAuth } from '@/app/providers/authContext'
import { ROLES } from '@/constants/roles'
import {
  ALLOWED_TASK_TRANSITIONS,
  PRIORITY,
  PRIORITY_META,
  TASK_STATUS,
  TASK_STATUS_META,
  WORK_MODE,
  WORK_MODE_LABELS,
  WORKLOG_APPROVAL_STATUS,
} from '@/constants/statuses'
import {
  formatDate,
  formatDateTime,
  formatMinutes,
  getTodayDateInput,
} from '@/lib/format'
import { prioritySuggestionHint, suggestPriorityFromDates } from '@/lib/priority'
import { computeSubtaskProgress } from '@/lib/taskProgress'
import {
  validateWorklogDescription,
  validateWorklogProgress,
} from '@/lib/worklogValidation'
import { taskService, userService, worklogService } from '@/services/api'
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
import detailStyles from '@/styles/detailModal.module.css'

const EMPTY_EDIT_FORM = {
  title: '',
  description: '',
  target: '',
  work_mode: WORK_MODE.PROJECT,
  priority: PRIORITY.MEDIUM,
  estimated_minutes: 60,
  start_date: '',
  deadline: '',
  reminder_note: '',
  assignee_id: '',
}

const MAX_ATTACHMENT_MB = 2
const MAX_ATTACHMENT_BYTES = MAX_ATTACHMENT_MB * 1024 * 1024

async function compressImageForUpload(file, maxBytes = MAX_ATTACHMENT_BYTES) {
  if (!file?.type?.startsWith('image/')) return file
  if (file.size <= maxBytes) return file

  const dataUrl = await new Promise((resolve, reject) => {
    const reader = new FileReader()
    reader.onload = () => resolve(reader.result)
    reader.onerror = () => reject(new Error('Gagal membaca file gambar'))
    reader.readAsDataURL(file)
  })

  const img = await new Promise((resolve, reject) => {
    const image = new Image()
    image.onload = () => resolve(image)
    image.onerror = () => reject(new Error('Gagal memproses gambar'))
    image.src = dataUrl
  })

  const canvas = document.createElement('canvas')
  const ctx = canvas.getContext('2d')
  if (!ctx) return file

  let { width, height } = img
  const maxDim = 1920
  if (width > maxDim || height > maxDim) {
    const scale = Math.min(maxDim / width, maxDim / height)
    width = Math.round(width * scale)
    height = Math.round(height * scale)
  }

  let quality = 0.82
  for (let i = 0; i < 7; i += 1) {
    canvas.width = width
    canvas.height = height
    ctx.clearRect(0, 0, width, height)
    ctx.drawImage(img, 0, 0, width, height)
    const blob = await new Promise((resolve) => canvas.toBlob(resolve, 'image/jpeg', quality))
    if (!blob) break
    if (blob.size <= maxBytes) {
      const name = file.name.replace(/\.[^.]+$/, '') + '.jpg'
      return new File([blob], name, { type: 'image/jpeg', lastModified: Date.now() })
    }
    if (quality > 0.52) {
      quality -= 0.1
    } else {
      width = Math.max(640, Math.round(width * 0.85))
      height = Math.max(640, Math.round(height * 0.85))
      quality = 0.72
    }
  }

  canvas.width = width
  canvas.height = height
  ctx.clearRect(0, 0, width, height)
  ctx.drawImage(img, 0, 0, width, height)
  const blob = await new Promise((resolve) => canvas.toBlob(resolve, 'image/jpeg', 0.5))
  if (blob && blob.size <= maxBytes) {
    const name = file.name.replace(/\.[^.]+$/, '') + '.jpg'
    return new File([blob], name, { type: 'image/jpeg', lastModified: Date.now() })
  }
  return blob ? new File([blob], file.name.replace(/\.[^.]+$/, '') + '.jpg', { type: 'image/jpeg', lastModified: Date.now() }) : file
}

export default function TaskDetailPage() {
  const { id } = useParams()
  const navigate = useNavigate()
  const location = useLocation()
  const { user, roleName } = useAuth()
  const { reloadTree } = useOutletContext() || {}
  const toast = useToast()
  const backToRaw = location.state?.from
  const backTo = backToRaw && !backToRaw.startsWith('/tasks') ? backToRaw : '/timesheet'
  const backLabel = location.state?.fromLabel || 'Kembali'

  const [task, setTask] = useState(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')

  // Subtask / Checklist harian (rutin)
  const [newSubtask, setNewSubtask] = useState('')
  const [addingSubtask, setAddingSubtask] = useState(false)
  const [dailyChecklist, setDailyChecklist] = useState([])
  const workDateRef = useRef('')
  const lastChecklistFetchRef = useRef('')

  // Quick Worklog
  const [worklogForm, setWorklogForm] = useState({
    work_date: getTodayDateInput(),
    duration_minutes: 60,
    progress_percent: '',
    description: '',
    obstacles: '',
    next_reminder: '',
    mark_submitted: false,
  })
  const [savingWorklog, setSavingWorklog] = useState(false)
  const [worklogWarnings, setWorklogWarnings] = useState([])
  const [worklogReview, setWorklogReview] = useState({ id: null, status: '', note: '' })
  const [reviewingWorklog, setReviewingWorklog] = useState(false)
  const [selectedWorklog, setSelectedWorklog] = useState(null)

  // Attachment (task-level evidence in task_attachment)
  const [uploading, setUploading] = useState(false)
  const [previewAttachment, setPreviewAttachment] = useState(null)
  const [loadingPreviewId, setLoadingPreviewId] = useState(null)

  // Status Transition Modal
  const [statusModal, setStatusModal] = useState({ open: false, targetStatus: '' })
  const [statusNote, setStatusNote] = useState('')
  const [statusProgress, setStatusProgress] = useState(0)
  const [resultSummary, setResultSummary] = useState('')
  const [changingStatus, setChangingStatus] = useState(false)

  // Edit Task
  const [editOpen, setEditOpen] = useState(false)
  const [editForm, setEditForm] = useState(EMPTY_EDIT_FORM)
  const [savingEdit, setSavingEdit] = useState(false)
  const [unitMembers, setUnitMembers] = useState([])
  const [loadingMembers, setLoadingMembers] = useState(false)

  // Delete Task
  const [deleteConfirm, setDeleteConfirm] = useState(false)
  const [deleting, setDeleting] = useState(false)

  const loadTask = useCallback(async () => {
    setLoading(true)
    setError('')
    try {
      const data = await taskService.getById(id)
      const isRoutine =
        data.work_mode === WORK_MODE.ROUTINE ||
        data.project?.project_type === WORK_MODE.ROUTINE
      const checklistDate = workDateRef.current || getTodayDateInput()
      let dailyItems = []
      let loadedProgress = Number(data.progress_percent ?? 0)
      if (isRoutine) {
        const checklist = await taskService.getDailyChecklist(id, checklistDate)
        dailyItems = checklist?.items || []
        if (checklist?.progress_percent !== null && checklist?.progress_percent !== undefined) {
          loadedProgress = Number(checklist.progress_percent)
        }
        lastChecklistFetchRef.current = `${id}|${checklistDate}`
      }
      const loadedHasSubtasks = isRoutine
        ? dailyItems.length > 0
        : (data.subtasks || []).length > 0
      setTask(
        isRoutine && loadedProgress !== Number(data.progress_percent ?? 0)
          ? { ...data, progress_percent: loadedProgress }
          : data
      )
      setDailyChecklist(dailyItems)
      setWorklogForm((prev) => ({
        ...prev,
        progress_percent: loadedHasSubtasks
          ? String(loadedProgress)
          : loadedProgress >= 100
            ? 100
            : '',
      }))
      setStatusProgress(loadedProgress)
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

  useEffect(() => {
    const handleWorklogSaved = (event) => {
      if (event.detail?.taskId === id) {
        loadTask()
      }
    }
    window.addEventListener('timesheet:worklog-saved', handleWorklogSaved)
    return () => window.removeEventListener('timesheet:worklog-saved', handleWorklogSaved)
  }, [id, loadTask])

  useEffect(() => {
    workDateRef.current = worklogForm.work_date
  }, [worklogForm.work_date])

  useEffect(() => {
    if (!task) return undefined
    const isRoutine =
      task.work_mode === WORK_MODE.ROUTINE ||
      task.project?.project_type === WORK_MODE.ROUTINE
    if (!isRoutine) return undefined
    const date = worklogForm.work_date
    const key = `${id}|${date}`
    if (!date || lastChecklistFetchRef.current === key) return undefined
    let cancelled = false
    taskService
      .getDailyChecklist(id, date)
      .then((checklist) => {
        if (cancelled) return
        lastChecklistFetchRef.current = key
        const items = checklist?.items || []
        const progress =
          checklist?.progress_percent !== null && checklist?.progress_percent !== undefined
            ? Number(checklist.progress_percent)
            : null
        setDailyChecklist(items)
        if (progress !== null) {
          setTask((prev) =>
            prev && Number(prev.progress_percent ?? 0) !== progress
              ? { ...prev, progress_percent: progress }
              : prev
          )
          setWorklogForm((prev) => ({
            ...prev,
            progress_percent: items.length > 0 ? String(progress) : prev.progress_percent,
          }))
        }
      })
      .catch(() => {})
    return () => {
      cancelled = true
    }
  }, [id, task, worklogForm.work_date])

  const isLockedForStaff =
    roleName === ROLES.STAFF && task?.status === TASK_STATUS.APPROVED
  const isTaskOwner = task?.assignee_id === user?.id_nik || task?.created_by === user?.id_nik
  // Poin 6: Kepala Unit read-only untuk worklog (review saja). Admin/Staff owner boleh buat worklog.
  const canCreateWorklog = Boolean(task) && task.status !== TASK_STATUS.APPROVED && (
    roleName === ROLES.ADMIN || (roleName === ROLES.STAFF && isTaskOwner && task?.unit_id === user?.id_unit)
  )

  // Aturan edit mengikuti izin backend (assertTaskAccess):
  // - ADMIN: bebas
  // - KEPALA_UNIT: hanya task di unit sendiri
  // - STAFF: hanya task miliknya di unit sendiri dan belum APPROVED
  const canEditTask = (() => {
    if (!task || !user) return false
    if (roleName === ROLES.ADMIN) return true
    if (roleName === ROLES.KEPALA_UNIT) return task.unit_id === user.id_unit
    if (roleName === ROLES.STAFF) {
      const isOwner =
        task.assignee_id === user.id_nik || task.created_by === user.id_nik
      return (
        task.unit_id === user.id_unit &&
        isOwner &&
        task.status !== TASK_STATUS.APPROVED
      )
    }
    return false
  })()

  // Pastikan PIC saat ini tetap muncul walau bukan anggota unit (mis. ADMIN).
  const assigneeOptions = (() => {
    const list = [...unitMembers]
    if (task?.assignee && !list.some((m) => m.id_nik === task.assignee.id_nik)) {
      list.unshift(task.assignee)
    }
    return list
  })()

  const isRoutineTask =
    task?.work_mode === WORK_MODE.ROUTINE ||
    task?.project?.project_type === WORK_MODE.ROUTINE
  const activeChecklist = isRoutineTask ? dailyChecklist : (task?.subtasks || [])
  const hasSubtasks = activeChecklist.length > 0
  const totalSubtasks = activeChecklist.length
  const completedSubtasksCount = activeChecklist.filter((s) => s.is_completed).length
  const hasIncompleteSubtasks = totalSubtasks > 0 && completedSubtasksCount < totalSubtasks
  const remainingSubtasks = Math.max(0, totalSubtasks - completedSubtasksCount)
  const submitBlockedReason = !hasSubtasks
    ? 'Subtask wajib diisi minimal 1 sebelum tugas dikirim untuk persetujuan.'
    : hasIncompleteSubtasks
      ? `Semua subtask harus selesai sebelum tugas dikirim untuk persetujuan (${completedSubtasksCount}/${totalSubtasks} selesai, sisa ${remainingSubtasks})`
      : ''

  const availableTransitions = (ALLOWED_TASK_TRANSITIONS[task?.status] || []).filter(
    (nextStatus) => {
      if (roleName === ROLES.STAFF) {
        const blocked = [TASK_STATUS.APPROVED, TASK_STATUS.REVISION]
        if (isRoutineTask) {
          blocked.push(TASK_STATUS.SUBMITTED, TASK_STATUS.DRAFT)
        }
        return !blocked.includes(nextStatus)
      }
      return true
    },
  )

  const openStatusTransition = (nextStatus) => {
    if (nextStatus === TASK_STATUS.SUBMITTED && (!hasSubtasks || hasIncompleteSubtasks)) {
      toast.error(submitBlockedReason)
      return
    }
    setStatusNote('')
    setStatusProgress(
      nextStatus === TASK_STATUS.APPROVED
        ? 100
        : hasSubtasks
          ? Number(task?.progress_percent ?? 0)
          : Number(task?.progress_percent ?? 0),
    )
    setStatusModal({ open: true, targetStatus: nextStatus })
  }

  const handleConfirmStatusChange = async (e) => {
    e.preventDefault()
    if (statusModal.targetStatus === TASK_STATUS.SUBMITTED && (!hasSubtasks || hasIncompleteSubtasks)) {
      toast.error(submitBlockedReason)
      return
    }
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
      toast.success(`Status tugas diubah menjadi ${TASK_STATUS_META[statusModal.targetStatus]?.label}`)
      setStatusModal({ open: false, targetStatus: '' })
      loadTask()
    } catch (err) {
      toast.error(err.userMessage)
    } finally {
      setChangingStatus(false)
    }
  }

  const openEditTask = async () => {
    if (!task) {
      return
    }
    setEditForm({
      title: task.title || '',
      description: task.description || '',
      target: task.target || '',
      work_mode: task.work_mode || WORK_MODE.PROJECT,
      priority: task.priority || PRIORITY.MEDIUM,
      estimated_minutes: task.estimated_minutes ?? '',
      start_date: task.start_date ? String(task.start_date).slice(0, 10) : '',
      deadline: task.deadline ? String(task.deadline).slice(0, 10) : '',
      reminder_note: task.reminder_note || '',
      assignee_id: task.assignee_id || '',
    })
    setEditOpen(true)

    if (roleName !== ROLES.STAFF) {
      setLoadingMembers(true)
      try {
        const { items } = await userService.list({
          unit_id: task.unit_id,
          limit: 100,
        })
        setUnitMembers(items.filter((m) => m.is_active !== false))
      } catch (err) {
        toast.error(err.userMessage || 'Gagal memuat daftar anggota unit')
        setUnitMembers([])
      } finally {
        setLoadingMembers(false)
      }
    }
  }

  const handleEditDateChange = (field, value) => {
    setEditForm((f) => {
      const next = { ...f, [field]: value }
      const suggested = suggestPriorityFromDates(next.start_date, next.deadline)
      return suggested ? { ...next, priority: suggested } : next
    })
  }

  const handleSaveEdit = async (e) => {
    e.preventDefault()
    if (!editForm.title.trim()) {
      toast.error('Judul tugas wajib diisi')
      return
    }
    if (
      editForm.start_date &&
      editForm.deadline &&
      editForm.deadline < editForm.start_date
    ) {
      toast.error('Deadline tidak boleh lebih awal dari tanggal mulai')
      return
    }

    const payload = {
      title: editForm.title.trim(),
      description: editForm.description.trim() || null,
      target: editForm.target.trim() || null,
      work_mode: editForm.work_mode,
      priority: editForm.priority,
      estimated_minutes:
        editForm.estimated_minutes === '' ? null : Number(editForm.estimated_minutes),
      start_date: editForm.start_date || null,
      deadline: editForm.deadline || null,
      reminder_note: editForm.reminder_note.trim() || null,
    }
    if (roleName !== ROLES.STAFF) {
      payload.assignee_id = editForm.assignee_id || null
    }

    setSavingEdit(true)
    try {
      await taskService.update(task.id, payload)
      toast.success('Tugas berhasil diperbarui')
      setEditOpen(false)
      loadTask()
    } catch (err) {
      toast.error(err.userMessage || 'Gagal memperbarui tugas')
    } finally {
      setSavingEdit(false)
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
      if (isRoutineTask) {
        await taskService.updateDailyChecklistItem(task.id, sub.id, {
          is_completed: !sub.is_completed,
        })
        await loadTask()
        return
      }
      await taskService.updateSubtask(task.id, sub.id, {
        is_completed: !sub.is_completed,
      })
      const updated = await taskService.getById(task.id)
      const computedProgress = computeSubtaskProgress(updated.subtasks)
      // Simpan progres hasil checklist lewat PATCH task (endpoint yang tersedia).
      if (
        computedProgress !== null &&
        computedProgress !== Number(updated.progress_percent ?? 0)
      ) {
        try {
          await taskService.update(task.id, { progress_percent: computedProgress })
        } catch {
          // Bila gagal, biarkan progres lama tampil; pengguna masih bisa menyesuaikan manual.
        }
      }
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
    if (!hasSubtasks) {
      toast.error('Subtask wajib diisi terlebih dahulu sebelum menyimpan catatan kegiatan harian.')
      return
    }
    if (worklogForm.mark_submitted && hasSubtasks) {
      if (completedSubtasksCount < totalSubtasks) {
        toast.error(`Semua subtask harus selesai sebelum tugas dikirim untuk persetujuan (${completedSubtasksCount}/${totalSubtasks} selesai, sisa ${totalSubtasks - completedSubtasksCount})`)
        return
      }
    }
    const effectiveProgress = hasSubtasks ? Number(task?.progress_percent ?? 0) : worklogForm.progress_percent
    const progressCheck = validateWorklogProgress({
      rawValue: effectiveProgress,
      currentProgress: task?.progress_percent ?? 0,
      hasSubtasks,
    })
    if (!progressCheck.isValid) {
      toast.error(progressCheck.submitError || 'Nilai progress terbaru tidak valid')
      return
    }
    const descCheck = validateWorklogDescription(worklogForm.description)
    if (!descCheck.isValid) {
      toast.error(descCheck.error || 'Uraian pekerjaan harus berisi minimal 50 karakter')
      return
    }

    setSavingWorklog(true)
    setWorklogWarnings([])
    try {
      const { meta } = await worklogService.create({
        task_id: task.id,
        work_date: worklogForm.work_date,
        duration_minutes: Number(worklogForm.duration_minutes),
        progress_percent: Number(effectiveProgress),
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

  const handleUploadFile = async (e) => {
    const selected = e.target.files?.[0]
    if (!selected) return
    setUploading(true)
    try {
      const file = await compressImageForUpload(selected, MAX_ATTACHMENT_BYTES)
      if (file.size > MAX_ATTACHMENT_BYTES) {
        toast.error(`Ukuran lampiran maksimal ${MAX_ATTACHMENT_MB} MB. Untuk non-gambar, gunakan file yang lebih kecil.`)
        return
      }
      await taskService.uploadAttachment(task.id, file)
      toast.success(
        selected !== file
          ? `Lampiran berhasil diunggah (gambar dikompres otomatis ke ${(file.size / 1024 / 1024).toFixed(2)} MB).`
          : 'Lampiran bukti berhasil diunggah'
      )
      loadTask()
    } catch (err) {
      toast.error(err.userMessage || err.message || 'Gagal mengunggah lampiran')
    } finally {
      setUploading(false)
      e.target.value = ''
    }
  }

  const canReviewWorklog = roleName === ROLES.ADMIN || (roleName === ROLES.KEPALA_UNIT && task?.unit_id === user?.id_unit)

  const handleReviewWorklog = async (worklogId, approvalStatus, note = '') => {
    if (approvalStatus === WORKLOG_APPROVAL_STATUS.REVISION && !String(note).trim()) {
      toast.error('Catatan revisi worklog wajib diisi')
      return
    }
    setReviewingWorklog(true)
    try {
      await worklogService.review(worklogId, {
        approval_status: approvalStatus,
        review_note: String(note).trim() || null,
      })
      toast.success(approvalStatus === WORKLOG_APPROVAL_STATUS.APPROVED ? 'Worklog disetujui' : 'Worklog dikembalikan untuk revisi')
      setWorklogReview({ id: null, status: '', note: '' })
      loadTask()
    } catch (err) {
      toast.error(err.userMessage)
    } finally {
      setReviewingWorklog(false)
    }
  }

  const handleClosePreview = () => {
    if (previewAttachment?.url) {
      window.URL.revokeObjectURL(previewAttachment.url)
    }
    setPreviewAttachment(null)
  }

  const handlePreviewAttachment = async (att) => {
    setLoadingPreviewId(att.id)
    try {
      const url = await taskService.fetchAttachmentBlobUrl(task.id, att.id, att.mime_type)
      const isInlinePreviewable =
        att.mime_type?.startsWith('image/') || att.mime_type === 'application/pdf'
      if (isInlinePreviewable) {
        setPreviewAttachment({
          name: att.original_name,
          mimeType: att.mime_type,
          url,
        })
      } else {
        window.open(url, '_blank', 'noopener,noreferrer')
        setTimeout(() => window.URL.revokeObjectURL(url), 60000)
      }
    } catch (err) {
      toast.error(err.userMessage || 'Gagal membuka lampiran bukti')
    } finally {
      setLoadingPreviewId(null)
    }
  }

  const handleDeleteTask = async () => {
    setDeleting(true)
    try {
      await taskService.remove(task.id)
      // Segarkan pohon workspace & panel kanan agar tugas langsung hilang
      // tanpa perlu reload halaman.
      reloadTree?.()
      toast.success('Tugas berhasil dihapus')
      navigate(backTo, { replace: true })
    } catch (err) {
      toast.error(err.userMessage)
    } finally {
      setDeleting(false)
    }
  }

  if (loading) return <LoadingSpinner label="Memuat detail tugas..." />
  if (error) return <AlertBanner message={error} onRetry={loadTask} />
  if (!task) return null

  const isTaskAssignee = Boolean(user?.id_nik && task.assignee_id && task.assignee_id === user.id_nik)
  const canUploadEvidence = isTaskAssignee && task.status !== TASK_STATUS.APPROVED
  const taskAttachments = task.attachments || []
  const worklogProgressCheck = validateWorklogProgress({
    rawValue: worklogForm.progress_percent,
    currentProgress: task.progress_percent ?? 0,
    hasSubtasks,
  })
  const worklogDescCheck = validateWorklogDescription(worklogForm.description)

  return (
    <div className={pageStyles.page}>
      <div className={pageStyles.pageHeader}>
        <div>
          <Link
            to={backTo}
            style={{
              display: 'inline-flex',
              alignItems: 'center',
              gap: 6,
              fontSize: 'var(--font-size-sm)',
              marginBottom: 8,
            }}
          >
            <ArrowLeft size={15} /> {backLabel}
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
          {canEditTask && (
            <Button size="sm" variant="secondary" onClick={openEditTask}>
              <Pencil size={15} /> Ubah Tugas
            </Button>
          )}
          {availableTransitions.map((nextStatus) => {
            const meta = TASK_STATUS_META[nextStatus]
            const isSubmitBlocked = nextStatus === TASK_STATUS.SUBMITTED && (!hasSubtasks || hasIncompleteSubtasks)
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
                disabled={isSubmitBlocked}
                title={isSubmitBlocked ? submitBlockedReason : undefined}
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
              aria-label="Hapus tugas"
            >
              <Trash2 size={15} style={{ color: 'var(--color-error)' }} />
            </Button>
          )}
        </div>
      </div>

      {task.status === TASK_STATUS.REVISION && (
        <AlertBanner
          tone="warning"
          message="Tugas ini berstatus Revisi. Silakan tindak lanjuti catatan perbaikan, tambahkan worklog atau pembaruan progress, lalu kirim ulang untuk direview."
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
                <div className={pageStyles.muted}>Progress Saat Ini</div>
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

          {/* Subtasks / Checklist harian rutin + carry-over */}
          <Card
            title={isRoutineTask ? 'Checklist Harian (Rutin)' : 'Daftar Subtask / Tindak Lanjut'}
            subtitle={
              isRoutineTask
                ? `Tanggal ${formatDate(worklogForm.work_date)} · ${completedSubtasksCount} dari ${totalSubtasks} selesai · item belum selesai dibawa ke hari berikutnya`
                : hasSubtasks
                  ? `${completedSubtasksCount} dari ${totalSubtasks} selesai - progres otomatis dari subtask`
                  : 'Wajib: tambahkan minimal 1 subtask, lalu centang saat selesai'
            }
          >
            <div className={pageStyles.stack}>
              {!hasSubtasks && task.status !== TASK_STATUS.APPROVED && (
                <AlertBanner
                  tone="warning"
                  message="Subtask wajib diisi minimal 1 terlebih dahulu. Progres tugas akan terisi otomatis sesuai subtask yang dicentang."
                />
              )}
              {hasIncompleteSubtasks && task.status !== TASK_STATUS.APPROVED && (
                <AlertBanner
                  tone="warning"
                  message={`Tugas belum bisa dikirim untuk persetujuan. Selesaikan semua subtask terlebih dahulu (${completedSubtasksCount}/${totalSubtasks} selesai, sisa ${remainingSubtasks}).`}
                />
              )}
              {!hasSubtasks ? (
                <p className={pageStyles.muted}>
                  {isRoutineTask
                    ? 'Belum ada item rutin. Tambahkan item template di bawah untuk checklist harian.'
                    : 'Belum ada subtask.'}
                </p>
              ) : (
                activeChecklist.map((sub) => (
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
                      {sub.is_carry_over && (
                        <Badge tone="warning" soft>
                          Tertunda sejak {formatDate(sub.carry_from_date || worklogForm.work_date)}
                        </Badge>
                      )}
                    </label>
                    {!isLockedForStaff &&
                      (!isRoutineTask || (!sub.is_carry_over && sub.template_subtask_id)) && (
                        <button
                          type="button"
                          onClick={() =>
                            handleDeleteSubtask(
                              isRoutineTask ? sub.template_subtask_id : sub.id
                            )
                          }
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
                      placeholder={
                        isRoutineTask
                          ? '+ Tambah item rutin (dikerjakan tiap hari)...'
                          : '+ Tambah subtask / tindak lanjut baru...'
                      }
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
          {canCreateWorklog && (
              <Card
              title="Catatan Kegiatan Harian pada Tugas ini"
              subtitle="Progres otomatis mengikuti checklist subtask yang dicentang."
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
                  label="Progress Terbaru (%)"
                  type="number"
                  min={worklogProgressCheck.min}
                  max={worklogProgressCheck.max}
                  placeholder={!hasSubtasks ? `${worklogProgressCheck.min} - 100` : undefined}
                  value={hasSubtasks ? String(task.progress_percent ?? 0) : worklogForm.progress_percent}
                  error={worklogProgressCheck.error || undefined}
                  hint={hasSubtasks ? 'Progress otomatis dari checklist subtask dan tidak dapat diubah manual.' : worklogProgressCheck.hint}
                  onChange={(e) =>
                    setWorklogForm((f) => ({ ...f, progress_percent: e.target.value }))
                  }
                  readOnly={hasSubtasks}
                  disabled={hasSubtasks}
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
                    label="Uraian Pekerjaan Hari Ini"
                    placeholder="Jelaskan pekerjaan yang dilakukan hari ini secara rinci (minimal 50 karakter)..."
                    value={worklogForm.description}
                    error={worklogDescCheck.error}
                    hint={
                      worklogDescCheck.isValid ? (
                        <span style={{ color: 'var(--color-text)' }}>
                          {worklogDescCheck.labelText}
                        </span>
                      ) : undefined
                    }
                    onChange={(e) =>
                      setWorklogForm((f) => ({ ...f, description: e.target.value }))
                    }
                    required
                  />
                </div>
                <div className={pageStyles.fullSpan}>
                  <Textarea
                    label="Kendala Hari Ini (Opsional)"
                    placeholder="Catat kendala yang dihadapi jika ada..."
                    hint="Cukup dicatat di sini. Tidak perlu mengisi form catatan terpisah."
                    value={worklogForm.obstacles}
                    onChange={(e) =>
                      setWorklogForm((f) => ({ ...f, obstacles: e.target.value }))
                    }
                  />
                </div>
                {!(roleName === ROLES.STAFF && isRoutineTask) && (
                  <div className={pageStyles.fullSpan}>
                    <label style={{ display: 'flex', alignItems: 'center', gap: 8, opacity: (!hasSubtasks || hasIncompleteSubtasks) ? 0.6 : 1 }}>
                      <input
                        type="checkbox"
                        checked={worklogForm.mark_submitted}
                        disabled={!hasSubtasks || hasIncompleteSubtasks}
                        onChange={(e) =>
                          setWorklogForm((f) => ({ ...f, mark_submitted: e.target.checked }))
                        }
                      />
                      <span>Sekaligus kirim tugas untuk direview</span>
                    </label>
                    {(!hasSubtasks || hasIncompleteSubtasks) && (
                      <p className={pageStyles.muted} style={{ marginTop: 6, fontSize: 'var(--font-size-xs)' }}>
                        {submitBlockedReason}
                      </p>
                    )}
                  </div>
                )}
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
                description="Catat kegiatan kerja harian untuk merekam waktu nyata dan progress tugas."
              />
            ) : (
              <div className={pageStyles.stack}>
                {task.worklogs.map((w) => (
                  <div
                    key={w.id}
                    className={pageStyles.itemCard}
                    role="button"
                    tabIndex={0}
                    onClick={() => setSelectedWorklog(w)}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter' || e.key === ' ') {
                        e.preventDefault()
                        setSelectedWorklog(w)
                      }
                    }}
                    style={{ cursor: 'pointer' }}
                    title="Klik untuk lihat detail worklog"
                  >
                    <div className={pageStyles.rowBetween}>
                      <strong>
                        {formatDate(w.work_date)} · {formatMinutes(w.duration_minutes)}
                      </strong>
                      <div className={pageStyles.rowGap}>
                        <Badge tone="primary" soft>
                          Progress {w.progress_percent}%
                        </Badge>
                        <StatusBadge status={w.approval_status} type="worklog" />
                      </div>
                    </div>
                    <p style={{ overflowWrap: 'anywhere', wordBreak: 'break-word' }}>
                      {w.description}
                    </p>
                    {w.obstacles && (
                      <p style={{ fontSize: 'var(--font-size-xs)', color: 'var(--color-error)' }}>
                        Kendala: {w.obstacles}
                      </p>
                    )}
                    {w.review_note && (
                      <div
                        style={{
                          padding: '8px 10px',
                          borderRadius: 'var(--radius-md)',
                          backgroundColor: 'var(--color-primary-tint)',
                          fontSize: 'var(--font-size-xs)',
                        }}
                      >
                        <strong>Catatan review:</strong> {w.review_note}
                        {w.reviewer?.nama_karyawan && ` - ${w.reviewer.nama_karyawan}`}
                      </div>
                    )}
                    {canReviewWorklog && w.approval_status !== WORKLOG_APPROVAL_STATUS.APPROVED && (
                      <div
                        style={{ display: 'flex', gap: 8, flexWrap: 'wrap', marginTop: 8 }}
                        onClick={(e) => e.stopPropagation()}
                        onKeyDown={(e) => e.stopPropagation()}
                      >
                        <Button
                          size="sm"
                          variant="secondary"
                          loading={reviewingWorklog && worklogReview.id === w.id && worklogReview.status === WORKLOG_APPROVAL_STATUS.APPROVED}
                          onClick={() => {
                            setWorklogReview({ id: w.id, status: WORKLOG_APPROVAL_STATUS.APPROVED, note: '' })
                            handleReviewWorklog(w.id, WORKLOG_APPROVAL_STATUS.APPROVED, '')
                          }}
                        >
                          Setujui
                        </Button>
                        {worklogReview.id === w.id && worklogReview.status === WORKLOG_APPROVAL_STATUS.REVISION ? (
                          <div style={{ display: 'flex', gap: 8, width: '100%', alignItems: 'flex-end' }}>
                            <div style={{ flex: 1 }}>
                              <Textarea
                                label="Catatan revisi worklog"
                                placeholder="Jelaskan revisi yang diperlukan..."
                                value={worklogReview.note}
                                onChange={(e) => setWorklogReview((r) => ({ ...r, note: e.target.value }))}
                              />
                            </div>
                            <Button
                              size="sm"
                              variant="danger"
                              loading={reviewingWorklog}
                              onClick={() => handleReviewWorklog(w.id, WORKLOG_APPROVAL_STATUS.REVISION, worklogReview.note)}
                            >
                              Kirim Revisi
                            </Button>
                          </div>
                        ) : (
                          <Button
                            size="sm"
                            variant="ghost"
                            onClick={() => setWorklogReview({ id: w.id, status: WORKLOG_APPROVAL_STATUS.REVISION, note: '' })}
                          >
                            Minta Revisi
                          </Button>
                        )}
                      </div>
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
            title="Lampiran Tugas"
            subtitle={
              canUploadEvidence
                ? `Bukti tugas (maks. ${MAX_ATTACHMENT_MB} MB per berkas, gambar dikompres otomatis)`
                : 'Bukti tugas secara keseluruhan · Hanya penanggung jawab tugas yang dapat mengunggah bukti'
            }
            actions={
              canUploadEvidence && (
                <label
                  style={{
                    display: 'inline-flex',
                    alignItems: 'center',
                    gap: 6,
                    cursor: uploading ? 'not-allowed' : 'pointer',
                    fontSize: 'var(--font-size-xs)',
                    fontWeight: 'var(--font-weight-semibold)',
                    color: 'var(--color-primary)',
                  }}
                >
                  <Paperclip size={14} />
                  {uploading ? 'Mengunggah...' : 'Upload Bukti'}
                  <input
                    type="file"
                    hidden
                    accept=".jpg,.jpeg,.png,.webp,.pdf,.txt,.csv,.docx,.xlsx"
                    disabled={uploading}
                    onChange={handleUploadFile}
                  />
                </label>
              )
            }
          >
            {taskAttachments.length === 0 ? (
              <p className={pageStyles.muted}>Belum ada lampiran bukti.</p>
            ) : (
              <div className={pageStyles.stack}>
                {taskAttachments.map((att) => (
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
                          fontWeight: 'var(--font-weight-medium)',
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
                    <div className={pageStyles.rowGap}>
                      <Button
                        size="sm"
                        variant="ghost"
                        loading={loadingPreviewId === att.id}
                        onClick={() => handlePreviewAttachment(att)}
                        aria-label={`Lihat ${att.original_name}`}
                        title="Lihat bukti"
                      >
                        <Eye size={15} />
                      </Button>
                      <Button
                        size="sm"
                        variant="ghost"
                        onClick={() =>
                          taskService.downloadAttachment(task.id, att.id, att.original_name)
                        }
                        aria-label={`Unduh ${att.original_name}`}
                        title="Unduh bukti"
                      >
                        <Download size={15} />
                      </Button>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </Card>

          <Card title="Riwayat Catatan & Review">
            <div className={pageStyles.stack}>
              <p className={pageStyles.muted}>
                Kendala harian cukup dicatat pada form worklog di atas. Bagian ini
                menampilkan jejak catatan dan review yang dibuat saat status task berubah.
              </p>
              {!task.comments || task.comments.length === 0 ? (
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
            </div>
          </Card>

          <Card title="Riwayat Progress">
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
        open={editOpen}
        onClose={() => {
          if (!savingEdit) setEditOpen(false)
        }}
        title="Ubah Tugas"
        size="lg"
        footer={
          <>
            <Button
              variant="ghost"
              onClick={() => setEditOpen(false)}
              disabled={savingEdit}
            >
              Batal
            </Button>
            <Button type="submit" form="edit-task-form" loading={savingEdit}>
              Simpan Perubahan
            </Button>
          </>
        }
      >
        <form id="edit-task-form" onSubmit={handleSaveEdit} className={pageStyles.formGrid}>
          <div className={pageStyles.fullSpan}>
            <Input
              label="Judul Tugas"
              value={editForm.title}
              onChange={(e) => setEditForm((f) => ({ ...f, title: e.target.value }))}
              minLength={2}
              maxLength={200}
              required
            />
          </div>

          <div className={pageStyles.fullSpan}>
            <Textarea
              label="Deskripsi"
              rows={3}
              maxLength={4000}
              value={editForm.description}
              onChange={(e) =>
                setEditForm((f) => ({ ...f, description: e.target.value }))
              }
            />
          </div>

          <div className={pageStyles.fullSpan}>
            <Textarea
              label="Target / Hasil yang Diharapkan"
              rows={2}
              maxLength={2000}
              value={editForm.target}
              onChange={(e) => setEditForm((f) => ({ ...f, target: e.target.value }))}
            />
          </div>

          {roleName !== ROLES.STAFF && (
            <Select
              label="Penanggung Jawab (PIC)"
              value={editForm.assignee_id}
              disabled={loadingMembers}
              onChange={(e) =>
                setEditForm((f) => ({ ...f, assignee_id: e.target.value }))
              }
              hint={loadingMembers ? 'Memuat anggota unit...' : 'Kosongkan jika belum ditugaskan'}
            >
              <option value="">Belum ditugaskan</option>
              {assigneeOptions.map((m) => (
                <option key={m.id_nik} value={m.id_nik}>
                  {m.nama_karyawan} ({m.id_nik})
                </option>
              ))}
            </Select>
          )}

          <Select
            label="Jenis Pekerjaan"
            value={editForm.work_mode}
            onChange={(e) => setEditForm((f) => ({ ...f, work_mode: e.target.value }))}
          >
            {Object.entries(WORK_MODE_LABELS).map(([value, label]) => (
              <option key={value} value={value}>
                {label}
              </option>
            ))}
          </Select>

          <Select
            label="Prioritas"
            value={editForm.priority}
            hint={prioritySuggestionHint(editForm.start_date, editForm.deadline)}
            onChange={(e) => setEditForm((f) => ({ ...f, priority: e.target.value }))}
          >
            {Object.entries(PRIORITY_META).map(([value, meta]) => (
              <option key={value} value={value}>
                {meta.label}
              </option>
            ))}
          </Select>

          <Input
            label="Tanggal Mulai"
            type="date"
            value={editForm.start_date}
            onChange={(e) => handleEditDateChange('start_date', e.target.value)}
          />

          <Input
            label="Deadline"
            type="date"
            value={editForm.deadline}
            min={editForm.start_date || undefined}
            onChange={(e) => handleEditDateChange('deadline', e.target.value)}
            hint="Tidak boleh lebih awal dari tanggal mulai"
          />

          <div className={pageStyles.fullSpan}>
            <Textarea
              label="Catatan Pengingat"
              rows={2}
              maxLength={1000}
              value={editForm.reminder_note}
              onChange={(e) =>
                setEditForm((f) => ({ ...f, reminder_note: e.target.value }))
              }
            />
          </div>
        </form>
      </Modal>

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
            <Button
              type="submit"
              form="status-form"
              loading={changingStatus}
              disabled={statusModal.targetStatus === TASK_STATUS.SUBMITTED && hasIncompleteSubtasks}
            >
              <Check size={15} /> Konfirmasi
            </Button>
          </>
        }
      >
        <form id="status-form" onSubmit={handleConfirmStatusChange} className={pageStyles.stack}>
          <Input
            label="Persentase Progress (%)"
            type="number"
            min={0}
            max={100}
            value={statusProgress}
            hint={hasSubtasks
              ? 'Dihitung dari checklist subtask dan dapat disesuaikan manual'
              : undefined}
            onChange={(e) => setStatusProgress(e.target.value)}
          />
          <Textarea
            label={
              statusModal.targetStatus === TASK_STATUS.REVISION
                ? 'Catatan Revisi (Wajib)'
                : 'Catatan Perubahan Status'
            }
            required={statusModal.targetStatus === TASK_STATUS.REVISION}
            placeholder="Jelaskan progress, hasil, atau alasan revisi..."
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

      <Modal
        open={Boolean(selectedWorklog)}
        onClose={() => setSelectedWorklog(null)}
        title="Detail Worklog"
        size="md"
        footer={
          <Button variant="secondary" onClick={() => setSelectedWorklog(null)}>
            Tutup
          </Button>
        }
      >
        {selectedWorklog && (
          <div className={detailStyles.detailStack}>
            <section className={detailStyles.section}>
              <h4 className={detailStyles.sectionTitle}>Ringkasan Worklog</h4>
              <div className={detailStyles.metaGrid}>
                <div className={detailStyles.metaItem}>
                  <span className={detailStyles.metaLabel}>Tanggal</span>
                  <span className={detailStyles.metaValue}>{formatDate(selectedWorklog.work_date)}</span>
                </div>
                <div className={detailStyles.metaItem}>
                  <span className={detailStyles.metaLabel}>Durasi</span>
                  <span className={detailStyles.metaValue}>{formatMinutes(selectedWorklog.duration_minutes)}</span>
                </div>
                <div className={detailStyles.metaItem}>
                  <span className={detailStyles.metaLabel}>Progress</span>
                  <span className={detailStyles.metaValue}>{selectedWorklog.progress_percent}%</span>
                </div>
                <div className={detailStyles.metaItem}>
                  <span className={detailStyles.metaLabel}>Status</span>
                  <span className={detailStyles.metaValue}>
                    <StatusBadge status={selectedWorklog.approval_status} type="worklog" />
                  </span>
                </div>
              </div>
              <div className={detailStyles.metaItem}>
                <span className={detailStyles.metaLabel}>Dicatat oleh</span>
                <span className={detailStyles.metaValueMuted}>
                  {selectedWorklog.user?.nama_karyawan || selectedWorklog.user_id || '-'}
                </span>
              </div>
            </section>

            <section className={detailStyles.section}>
              <h4 className={detailStyles.sectionTitle}>Catatan Pekerjaan</h4>
              <div className={detailStyles.fieldBlock}>
                <span className={detailStyles.fieldLabel}>Uraian Pekerjaan</span>
                <p className={[
                  detailStyles.fieldText,
                  !selectedWorklog.description ? detailStyles.fieldTextEmpty : '',
                ].filter(Boolean).join(' ')}>
                  {selectedWorklog.description || 'Tidak ada uraian.'}
                </p>
              </div>
              <div className={detailStyles.fieldBlock}>
                <span className={detailStyles.fieldLabel}>Kendala</span>
                <p className={[
                  detailStyles.fieldText,
                  selectedWorklog.obstacles ? detailStyles.fieldTextObstacle : detailStyles.fieldTextEmpty,
                ].filter(Boolean).join(' ')}>
                  {selectedWorklog.obstacles || 'Tidak ada kendala.'}
                </p>
              </div>
              <div className={detailStyles.fieldBlock}>
                <span className={detailStyles.fieldLabel}>Pengingat Berikutnya</span>
                <p className={[
                  detailStyles.fieldText,
                  !selectedWorklog.next_reminder ? detailStyles.fieldTextEmpty : '',
                ].filter(Boolean).join(' ')}>
                  {selectedWorklog.next_reminder || 'Tidak ada pengingat.'}
                </p>
              </div>
            </section>

            {Array.isArray(selectedWorklog.dailyChecks) && selectedWorklog.dailyChecks.length > 0 && (
              <section className={detailStyles.section}>
                <h4 className={detailStyles.sectionTitle}>Checklist Harian</h4>
                <div className={detailStyles.checkList}>
                  {[...selectedWorklog.dailyChecks]
                    .sort((a, b) => (a.sort_order ?? 0) - (b.sort_order ?? 0))
                    .map((item) => (
                      <div key={item.id} className={detailStyles.checkRow}>
                        <span>{item.is_completed ? '☑' : '☐'}</span>
                        <span className={item.is_completed ? detailStyles.checkDone : undefined}>
                          {item.title}
                        </span>
                        {item.is_carry_over && (
                          <Badge tone="warning" soft>
                            Tertunda
                          </Badge>
                        )}
                      </div>
                    ))}
                </div>
              </section>
            )}

            {selectedWorklog.review_note && (
              <section className={detailStyles.section}>
                <h4 className={detailStyles.sectionTitle}>Catatan Review</h4>
                <div className={detailStyles.reviewNote}>
                  {selectedWorklog.review_note}
                  {selectedWorklog.reviewer?.nama_karyawan && (
                    <span className={detailStyles.reviewAuthor}>
                      {selectedWorklog.reviewer.nama_karyawan}
                    </span>
                  )}
                </div>
              </section>
            )}
          </div>
        )}
      </Modal>

      <Modal
        open={Boolean(previewAttachment)}
        onClose={handleClosePreview}
        title={previewAttachment?.name || 'Pratinjau Bukti'}
        size="lg"
        footer={
          <Button variant="secondary" onClick={handleClosePreview}>
            Tutup
          </Button>
        }
      >
        {previewAttachment?.mimeType?.startsWith('image/') ? (
          <img
            src={previewAttachment.url}
            alt={previewAttachment.name}
            style={{ maxWidth: '100%', maxHeight: '70vh', margin: '0 auto', borderRadius: 8 }}
          />
        ) : previewAttachment?.mimeType === 'application/pdf' ? (
          <iframe
            src={previewAttachment.url}
            title={previewAttachment.name}
            style={{ width: '100%', height: '70vh', border: 'none', borderRadius: 8 }}
          />
        ) : null}
      </Modal>

      <ConfirmDialog
        open={deleteConfirm}
        onClose={() => setDeleteConfirm(false)}
        onConfirm={handleDeleteTask}
        loading={deleting}
        title="Hapus Tugas"
        message={`Apakah Anda yakin ingin menghapus task "${task.title}"?`}
        confirmLabel="Hapus Tugas"
      />
    </div>
  )
}
