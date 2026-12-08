import { Fragment, useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { Link, useLocation, useNavigate } from 'react-router-dom'
import {
  Calendar,
  CheckCircle2,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  Clock,
  Download,
  Edit2,
  Flag,
  Kanban,
  List,
  Pause,
  Paperclip,
  Play,
  Plus,
  Table2,
  Trash2,
} from 'lucide-react'
import { useAuth } from '@/app/providers/authContext'
import { useTimer } from '@/app/providers/timerContext'
import { ROLES } from '@/constants/roles'
import {
  ALLOWED_TASK_TRANSITIONS,
  TASK_STATUS,
  TASK_STATUS_META,
} from '@/constants/statuses'
import {
  addDaysToDateStr,
  formatDate,
  formatMediumDate,
  formatMinutes,
  formatShortDate,
  formatTimerHMS,
  getMondayOfWeek,
  getTodayDateInput,
  getWeekDays,
} from '@/lib/format'
import { computeSubtaskProgress } from '@/lib/taskProgress'
import {
  projectService,
  reportService,
  taskService,
  unitService,
  userService,
  worklogService,
} from '@/services/api'
import { AlertBanner, EmptyState, LoadingSpinner, useToast } from '@/components/feedback'
import {
  Avatar,
  AvatarStack,
  Badge,
  Button,
  ConfirmDialog,
  Input,
  Modal,
  PriorityBadge,
  Select,
  StatusBadge,
  Textarea,
} from '@/components/ui'
import styles from './TimesheetWorkspacePage.module.css'
import pageStyles from '@/styles/page.module.css'

const STATUS_GROUP_ORDER = [
  TASK_STATUS.IN_PROGRESS,
  TASK_STATUS.DRAFT,
  TASK_STATUS.REVISION,
  TASK_STATUS.SUBMITTED,
  TASK_STATUS.APPROVED,
]

export default function TimesheetWorkspacePage() {
  const { roleName } = useAuth()
  const { timer, elapsedSeconds, startTimer, togglePause, stopTimer } = useTimer()
  const location = useLocation()
  const navigate = useNavigate()
  const processedTimerRequest = useRef(null)
  const toast = useToast()
  const toastRef = useRef(toast)
  const canReview = roleName === ROLES.ADMIN || roleName === ROLES.KEPALA_UNIT

  const [view, setView] = useState('grid') // 'grid' | 'list' | 'board'
  const [weekMonday, setWeekMonday] = useState(() => getMondayOfWeek(getTodayDateInput()))
  const todayIso = getTodayDateInput()

  const [tasks, setTasks] = useState([])
  const [worklogs, setWorklogs] = useState([])
  const [projects, setProjects] = useState([])
  const [members, setMembers] = useState([])
  const [units, setUnits] = useState([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')

  const [filterProject, setFilterProject] = useState('')
  const [filterMember, setFilterMember] = useState('')
  const [filterUnit, setFilterUnit] = useState('')

  const scopedMembers = filterUnit
    ? members.filter((m) => m.id_unit === filterUnit)
    : members
  const scopedProjects = filterUnit
    ? projects.filter((p) => p.unit_id === filterUnit)
    : projects
  const [collapsedGroups, setCollapsedGroups] = useState({})

  // Selected Cell / Log Time Modal
  const [selectedCell, setSelectedCell] = useState(null) // { taskId, dateIso }
  const [logModalOpen, setLogModalOpen] = useState(false)
  const [editingWorklogId, setEditingWorklogId] = useState(null)
  const [logForm, setLogForm] = useState({
    task_id: '',
    work_date: todayIso,
    duration_minutes: 60,
    progress_percent: 50,
    description: '',
    obstacles: '',
    next_reminder: '',
    mark_submitted: false,
  })
  const [savingLog, setSavingLog] = useState(false)
  const [dailyWarnings, setDailyWarnings] = useState([])

  // Delete worklog confirm
  const [deleteTarget, setDeleteTarget] = useState(null)
  const [deleting, setDeleting] = useState(false)

  // Start Timer Picker Modal
  const [timerPickerOpen, setTimerPickerOpen] = useState(false)
  const [timerPanelExpanded, setTimerPanelExpanded] = useState(null)
  const [timerLogForm, setTimerLogForm] = useState({
    work_date: todayIso,
    progress_percent: null,
    description: '',
    obstacles: '',
    next_reminder: '',
    mark_submitted: false,
  })
  const [timerAttachments, setTimerAttachments] = useState([])
  const [pendingTimerDuration, setPendingTimerDuration] = useState(null)
  const [createdTimerWorklogId, setCreatedTimerWorklogId] = useState(null)
  const [savingTimerWorklog, setSavingTimerWorklog] = useState(false)
  const [pendingTimerTaskId, setPendingTimerTaskId] = useState(null)
  const [loadedTimerTask, setLoadedTimerTask] = useState(null)

  const timerTaskId = timer?.taskId || pendingTimerTaskId
  const taskDetailState = {
    from: location.pathname + location.search,
    fromLabel: 'Kembali ke Timesheet',
  }
  const listedTimerTask = tasks.find((task) => task.id === timerTaskId)
  const timerTask =
    loadedTimerTask?.id === timerTaskId
      ? loadedTimerTask
      : listedTimerTask
  const isTimerPanelExpanded =
    timerPanelExpanded ?? Boolean(timer?.taskId || pendingTimerDuration !== null)

  const weekDays = useMemo(() => getWeekDays(weekMonday), [weekMonday])
  const weekStart = weekDays[0].iso
  const weekEnd = weekDays[6].iso

  const loadData = useCallback(async () => {
    setLoading(true)
    setError('')
    try {
      const taskParams = { limit: 100 }
      const wlParams = { start_date: weekStart, end_date: weekEnd, limit: 100 }
      if (roleName === ROLES.ADMIN && filterUnit) {
        taskParams.unit_id = filterUnit
        wlParams.unit_id = filterUnit
      }
      if (filterProject) {
        taskParams.project_id = filterProject
        wlParams.project_id = filterProject
      }
      if (roleName !== ROLES.STAFF && filterMember) {
        taskParams.assignee_id = filterMember
        wlParams.user_id = filterMember
      }

      const reqs = [
        taskService.list(taskParams),
        worklogService.list(wlParams),
        projectService.list({ limit: 100 }),
      ]
      if (roleName !== ROLES.STAFF) {
        reqs.push(userService.list({ limit: 100, is_active: true }))
      }
      if (roleName === ROLES.ADMIN) {
        reqs.push(unitService.list({ limit: 100, is_active: true }))
      }

      const res = await Promise.all(reqs)
      setTasks(res[0]?.items || [])
      setWorklogs(res[1]?.items || [])
      setProjects(res[2]?.items || [])
      let idx = 3
      if (roleName !== ROLES.STAFF) {
        setMembers(res[idx]?.items || [])
        idx += 1
      }
      if (roleName === ROLES.ADMIN) {
        setUnits(res[idx]?.items || [])
      }
    } catch (err) {
      setError(err.userMessage || 'Gagal memuat data timesheet')
    } finally {
      setLoading(false)
    }
  }, [weekStart, weekEnd, filterProject, filterMember, filterUnit, roleName])

  const handleStartTimer = useCallback((task) => {
    if (task.status === TASK_STATUS.APPROVED) {
      toastRef.current.error('Tugas yang sudah disetujui tidak bisa ditimer')
      return
    }

    if (pendingTimerDuration !== null) {
      setTimerPanelExpanded(true)
      toastRef.current.warning('Simpan worklog dari timer yang dihentikan sebelum memulai timer lagi.')
      return
    }

    if (timer) {
      setTimerPanelExpanded(true)
      if (timer.taskId === task.id) {
        toastRef.current.info(`Timer masih berjalan: ${task.title}`)
      } else {
        toastRef.current.warning(`Timer "${timer.taskTitle}" masih berjalan. Selesaikan dulu sebelum memulai tugas lain.`)
      }
      return
    }

    setTimerPanelExpanded(true)
    setPendingTimerTaskId(null)
    setCreatedTimerWorklogId(null)
    setTimerAttachments([])
    setTimerLogForm({
      work_date: todayIso,
      // null = ikuti progres task terkini (termasuk hasil hitung checklist).
      progress_percent: null,
      description: '',
      obstacles: '',
      next_reminder: '',
      mark_submitted: false,
    })
    startTimer(task)
    toastRef.current.info(`Timer dimulai: ${task.title}`)
  }, [pendingTimerDuration, startTimer, timer, todayIso])

  useEffect(() => {
    toastRef.current = toast
  }, [toast])

  useEffect(() => {
    const id = setTimeout(loadData, 0)
    return () => clearTimeout(id)
  }, [loadData])

  useEffect(() => {
    if (!timerTaskId || loadedTimerTask?.id === timerTaskId) return undefined
    if (Array.isArray(listedTimerTask?.subtasks)) return undefined

    let cancelled = false
    taskService.getById(timerTaskId)
      .then((task) => {
        if (!cancelled) setLoadedTimerTask(task)
      })
      .catch((err) => {
        if (!cancelled) {
          toastRef.current.error(err.userMessage || 'Gagal memuat detail task timer')
        }
      })

    return () => {
      cancelled = true
    }
  }, [timerTaskId, listedTimerTask, loadedTimerTask?.id])

  useEffect(() => {
    const requestedTaskId = location.state?.startTimerTaskId
    if (!requestedTaskId || loading) return
    if (processedTimerRequest.current === location.key) return
    processedTimerRequest.current = location.key

    let cancelled = false
    const clearRequest = () => {
      if (!cancelled) {
        navigate(location.pathname, { replace: true, state: null })
      }
    }

    const startForTask = (task) => {
      if (cancelled) return
      handleStartTimer(task)
      clearRequest()
    }

    const listedTask = tasks.find((item) => item.id === requestedTaskId)
    if (listedTask) {
      startForTask(listedTask)
    } else {
      taskService.getById(requestedTaskId)
        .then(startForTask)
        .catch((err) => {
          if (!cancelled) {
            toastRef.current.error(err.userMessage || 'Tugas tidak ditemukan untuk memulai timer')
            clearRequest()
          }
        })
    }

    return () => {
      cancelled = true
    }
  }, [
    location.state,
    location.key,
    location.pathname,
    loading,
    tasks,
    handleStartTimer,
    navigate,
  ])

  // Aggregate worklogs by [task_id][work_date]
  const cellMap = useMemo(() => {
    const map = {}
    for (const w of worklogs) {
      const d = String(w.work_date).slice(0, 10)
      if (!map[w.task_id]) map[w.task_id] = {}
      if (!map[w.task_id][d]) map[w.task_id][d] = { totalMinutes: 0, entries: [] }
      map[w.task_id][d].totalMinutes += Number(w.duration_minutes || 0)
      map[w.task_id][d].entries.push(w)
    }
    return map
  }, [worklogs])

  const dailyTotals = useMemo(() => {
    const totals = {}
    let weekGrandTotal = 0
    for (const day of weekDays) {
      totals[day.iso] = 0
    }
    for (const w of worklogs) {
      const d = String(w.work_date).slice(0, 10)
      if (totals[d] !== undefined) {
        totals[d] += Number(w.duration_minutes || 0)
      }
      weekGrandTotal += Number(w.duration_minutes || 0)
    }
    return { byDay: totals, weekGrandTotal }
  }, [worklogs, weekDays])

  const taskTotalsMap = useMemo(() => {
    const m = {}
    for (const w of worklogs) {
      m[w.task_id] = (m[w.task_id] || 0) + Number(w.duration_minutes || 0)
    }
    return m
  }, [worklogs])

  const groupedTasks = useMemo(() => {
    return STATUS_GROUP_ORDER.map((st) => {
      const list = tasks.filter((t) => t.status === st)
      const groupMinutes = list.reduce((sum, t) => sum + (taskTotalsMap[t.id] || 0), 0)
      return { status: st, items: list, totalMinutes: groupMinutes }
    }).filter((g) => g.items.length > 0)
  }, [tasks, taskTotalsMap])

  const openLogModalForCell = (task, dateIso) => {
    setSelectedCell({ taskId: task.id, dateIso })
    setEditingWorklogId(null)
    setDailyWarnings([])
    setLogForm({
      task_id: task.id,
      work_date: dateIso,
      duration_minutes: 60,
      progress_percent: task.progress_percent ?? 0,
      description: '',
      obstacles: '',
      next_reminder: '',
      mark_submitted: false,
    })
    setLogModalOpen(true)
  }

  const openGeneralLogModal = (prefillTask = null, prefillMinutes = 60) => {
    const fallbackTask = prefillTask || tasks[0]
    setSelectedCell(null)
    setEditingWorklogId(null)
    setDailyWarnings([])
    setLogForm({
      task_id: fallbackTask?.id || '',
      work_date: todayIso,
      duration_minutes: prefillMinutes,
      progress_percent: fallbackTask?.progress_percent ?? 0,
      description: '',
      obstacles: '',
      next_reminder: '',
      mark_submitted: false,
    })
    setLogModalOpen(true)
  }

  const handleToggleTimerSubtask = async (subtask) => {
    if (!timerTask || !timer || timerTask.status === TASK_STATUS.APPROVED) return
    try {
      await taskService.updateSubtask(timerTask.id, subtask.id, {
        is_completed: !subtask.is_completed,
      })
      const updatedTask = await taskService.getById(timerTask.id)
      const computedProgress = computeSubtaskProgress(updatedTask.subtasks)
      // Backend bisa telat/tidak menyinkronkan progres saat checklist berubah,
      // jadi hitung dari checklist lalu simpan lewat PATCH task yang tersedia.
      let syncedTask =
        computedProgress === null
          ? updatedTask
          : { ...updatedTask, progress_percent: computedProgress }
      if (
        computedProgress !== null &&
        computedProgress !== Number(updatedTask.progress_percent ?? 0)
      ) {
        try {
          syncedTask = await taskService.update(updatedTask.id, {
            progress_percent: computedProgress,
          })
        } catch {
          // Tetap pakai hasil hitung lokal agar checklist langsung terasa.
        }
      }
      setLoadedTimerTask(syncedTask)
      setTasks((current) =>
        current.map((task) => (task.id === syncedTask.id ? syncedTask : task)),
      )
      // Sinkronkan progres form worklog dengan progres otomatis dari subtask.
      setTimerLogForm((form) => ({
        ...form,
        progress_percent: syncedTask.progress_percent ?? 0,
      }))
      toast.success(subtask.is_completed ? 'Subtask dibuka kembali' : 'Subtask selesai')
    } catch (err) {
      toast.error(err.userMessage || 'Gagal memperbarui subtask')
    }
  }

  const handleTimerAttachmentChange = (e) => {
    const files = Array.from(e.target.files || [])
    const invalidFiles = files.filter((file) => file.size > 5 * 1024 * 1024)
    if (invalidFiles.length) {
      toast.error('Setiap lampiran maksimal 5 MB')
    }
    setTimerAttachments((current) => [
      ...current,
      ...files.filter((file) => file.size <= 5 * 1024 * 1024),
    ])
    e.target.value = ''
  }

  const handleSaveTimerWorklog = async (e) => {
    e.preventDefault()
    if (!timerTask) {
      toast.error('Detail tugas timer belum tersedia')
      return
    }
    if (!timerLogForm.description.trim() || timerLogForm.description.trim().length < 3) {
      toast.error('Deskripsi pekerjaan minimal 3 karakter')
      return
    }

    setSavingTimerWorklog(true)
    try {
      let durationMinutes = pendingTimerDuration
      if (durationMinutes === null) {
        const snapshot = stopTimer()
        if (!snapshot) {
          toast.error('Timer sudah tidak aktif dan durasinya belum tersimpan')
          return
        }
        durationMinutes = snapshot.durationMinutes
        setPendingTimerDuration(durationMinutes)
        setPendingTimerTaskId(snapshot.taskId)
      }

      let worklogId = createdTimerWorklogId
      if (!worklogId) {
        const { worklog, meta } = await worklogService.create({
          task_id: timerTask.id,
          work_date: timerLogForm.work_date,
          duration_minutes: durationMinutes,
          progress_percent: Number(
            timerLogForm.progress_percent ?? timerTask.progress_percent ?? 0,
          ),
          description: timerLogForm.description.trim(),
          obstacles: timerLogForm.obstacles.trim() || null,
          next_reminder: timerLogForm.next_reminder.trim() || null,
          mark_submitted: timerLogForm.mark_submitted,
        })
        worklogId = worklog.id
        setCreatedTimerWorklogId(worklogId)
        if (meta?.warnings?.length) {
          toast.warning(meta.warnings[0])
        }
      }

      const failedAttachments = []
      for (const file of timerAttachments) {
        try {
          await taskService.uploadAttachment(timerTask.id, file, worklogId)
        } catch (err) {
          failedAttachments.push(file)
          toast.error(err.userMessage || `Gagal mengunggah ${file.name}`)
        }
      }

      if (failedAttachments.length) {
        setTimerAttachments(failedAttachments)
        setPendingTimerDuration(durationMinutes)
        return
      }

      toast.success('Worklog berhasil disimpan')
      setTimerAttachments([])
      setPendingTimerDuration(null)
      setPendingTimerTaskId(null)
      setCreatedTimerWorklogId(null)
      setLoadedTimerTask(null)
      setTimerLogForm({
        work_date: todayIso,
        progress_percent: null,
        description: '',
        obstacles: '',
        next_reminder: '',
        mark_submitted: false,
      })
      setTimerPanelExpanded(false)
      loadData()
    } catch (err) {
      toast.error(err.userMessage || 'Gagal menyimpan worklog timer')
    } finally {
      setSavingTimerWorklog(false)
    }
  }

  const handleSaveLog = async (e) => {
    e.preventDefault()
    setSavingLog(true)
    setDailyWarnings([])
    try {
      if (editingWorklogId) {
        const { meta } = await worklogService.update(editingWorklogId, {
          work_date: logForm.work_date,
          duration_minutes: Number(logForm.duration_minutes),
          progress_percent: Number(logForm.progress_percent),
          description: logForm.description.trim(),
          obstacles: logForm.obstacles.trim() || null,
          next_reminder: logForm.next_reminder.trim() || null,
        })
        if (meta?.warnings?.length) {
          setDailyWarnings(meta.warnings)
          toast.warning(meta.warnings[0])
        } else {
          toast.success('Worklog diperbarui')
        }
      } else {
        const { meta } = await worklogService.create({
          task_id: logForm.task_id,
          work_date: logForm.work_date,
          duration_minutes: Number(logForm.duration_minutes),
          progress_percent: Number(logForm.progress_percent),
          description: logForm.description.trim(),
          obstacles: logForm.obstacles.trim() || null,
          next_reminder: logForm.next_reminder.trim() || null,
          mark_submitted: logForm.mark_submitted,
        })
        if (meta?.warnings?.length) {
          setDailyWarnings(meta.warnings)
          toast.warning(meta.warnings[0])
        } else {
          toast.success('Worklog berhasil dicatat')
        }
      }
      setLogModalOpen(false)
      loadData()
    } catch (err) {
      toast.error(err.userMessage)
    } finally {
      setSavingLog(false)
    }
  }

  const handleDeleteWorklog = async () => {
    if (!deleteTarget) return
    setDeleting(true)
    try {
      await worklogService.remove(deleteTarget.id)
      toast.success('Worklog dihapus')
      setDeleteTarget(null)
      loadData()
    } catch (err) {
      toast.error(err.userMessage)
    } finally {
      setDeleting(false)
    }
  }

  const changeBoardTaskStatus = async (task, nextStatus) => {
    if (!task || task.status === nextStatus) return
    if (!(ALLOWED_TASK_TRANSITIONS[task.status] || []).includes(nextStatus)) {
      toast.warning(
        `Status tidak dapat diubah dari ${TASK_STATUS_META[task.status]?.label || task.status} ke ${TASK_STATUS_META[nextStatus]?.label || nextStatus}.`,
      )
      return
    }
    if (nextStatus === TASK_STATUS.REVISION) {
      toast.warning('Buka detail tugas untuk mengisi catatan perbaikan')
      return
    }
    await handleQuickStatusChange(task, nextStatus)
  }

  const handleQuickStatusChange = async (task, nextStatus) => {
    try {
      await taskService.changeStatus(task.id, {
        status: nextStatus,
        progress_percent: nextStatus === TASK_STATUS.APPROVED ? 100 : task.progress_percent,
      })
      toast.success(`Status tugas diubah ke ${TASK_STATUS_META[nextStatus]?.label}`)
      loadData()
    } catch (err) {
      toast.error(err.userMessage)
    }
  }

  const cellEntries = useMemo(() => {
    if (!selectedCell) return []
    return cellMap[selectedCell.taskId]?.[selectedCell.dateIso]?.entries || []
  }, [selectedCell, cellMap])

  const teamNames = useMemo(
    () => tasks.map((t) => t.assignee?.nama_karyawan).filter(Boolean),
    [tasks],
  )

  const currentWeekMonday = getMondayOfWeek(todayIso)
  const lastWeekMonday = addDaysToDateStr(currentWeekMonday, -7)

  const pendingApprovalCount = tasks.filter((t) => t.status === TASK_STATUS.SUBMITTED).length
  const revisionCount = tasks.filter((t) => t.status === TASK_STATUS.REVISION).length

  return (
    <div className={styles.page}>
      <div className={styles.breadcrumb}>
        <Link to="/spaces">Unit</Link>
        <span>/</span>
        <span>Timesheet</span>
      </div>

      {/* Header matching Pages 5, 9, 11 */}
      <div className={styles.titleRow}>
        <div className={styles.titleLeft}>
          <div className={styles.titleIcon}>
            <Clock size={19} />
          </div>
          <div>
            <h1 className={styles.title}>Timesheet</h1>
            <span className={pageStyles.muted}>
              Pantau timesheet tim dan catat aktivitas harian pada tugas yang sedang dikerjakan.
            </span>
          </div>
        </div>

        <div className={pageStyles.rowGap}>
          <AvatarStack names={teamNames} max={4} size={28} />
          <Button
            size="sm"
            variant="secondary"
            onClick={() => reportService.exportCsv({ type: 'worklogs', start_date: weekStart, end_date: weekEnd })}
          >
            <Download size={14} /> Ekspor
          </Button>
          <Button
            size="sm"
            variant="secondary"
            onClick={() => setTimerPickerOpen(true)}
            disabled={tasks.length === 0}
          >
            <Play size={14} /> Mulai Hitung Waktu
          </Button>
          <Button
            size="sm"
            onClick={() => openGeneralLogModal()}
            disabled={tasks.length === 0}
          >
            <Plus size={14} /> Catat Waktu
          </Button>
        </div>
      </div>

      {/* View Switcher Tabs (Grid | List | Board) + Filters */}
      <div className={styles.viewTabsRow}>
        <div className={styles.viewTabs}>
          <button
            type="button"
            className={[styles.viewTab, view === 'grid' ? styles.viewTabActive : ''].join(' ')}
            onClick={() => setView('grid')}
          >
            <Table2 size={15} /> Tabel
          </button>
          <button
            type="button"
            className={[styles.viewTab, view === 'list' ? styles.viewTabActive : ''].join(' ')}
            onClick={() => setView('list')}
          >
            <List size={15} /> Daftar
          </button>
          <button
            type="button"
            className={[styles.viewTab, view === 'board' ? styles.viewTabActive : ''].join(' ')}
            onClick={() => setView('board')}
          >
            <Kanban size={15} /> Papan Status
          </button>
        </div>

        <div className={pageStyles.rowGap}>
          {roleName === ROLES.ADMIN && (
            <select
              value={filterUnit}
              onChange={(e) => {
                const nextUnit = e.target.value
                setFilterUnit(nextUnit)
                if (filterMember) {
                  const nextMembers = nextUnit ? members.filter((m) => m.id_unit === nextUnit) : members
                  if (!nextMembers.some((m) => m.id_nik === filterMember)) setFilterMember('')
                }
                if (filterProject) {
                  const nextProjects = nextUnit ? projects.filter((p) => p.unit_id === nextUnit) : projects
                  if (!nextProjects.some((p) => p.id === filterProject)) setFilterProject('')
                }
              }}
              style={{
                height: 32,
                padding: '0 10px',
                borderRadius: 'var(--radius-md)',
                border: '1px solid var(--color-divider)',
                backgroundColor: '#fff',
                fontSize: 12,
              }}
            >
              <option value="">Semua Unit</option>
              {units.map((u) => (
                <option key={u.id_unit} value={u.id_unit}>
                  {u.nama_unit}
                </option>
              ))}
            </select>
          )}

          <select
            value={filterProject}
            onChange={(e) => setFilterProject(e.target.value)}
            style={{
              height: 32,
              padding: '0 10px',
              borderRadius: 'var(--radius-md)',
              border: '1px solid var(--color-divider)',
              backgroundColor: '#fff',
              fontSize: 12,
            }}
          >
            <option value="">{filterUnit ? 'Semua Proyek Unit' : 'Semua Proyek'}</option>
            {scopedProjects.map((p) => (
              <option key={p.id} value={p.id}>
                {p.name}
              </option>
            ))}
          </select>

          {roleName !== ROLES.STAFF && (
            <select
              value={filterMember}
              onChange={(e) => setFilterMember(e.target.value)}
              style={{
                height: 32,
                padding: '0 10px',
                borderRadius: 'var(--radius-md)',
                border: '1px solid var(--color-divider)',
                backgroundColor: '#fff',
                fontSize: 12,
              }}
            >
              <option value="">{filterUnit ? 'Semua Anggota Unit' : 'Semua Anggota'}</option>
              {scopedMembers.map((m) => (
                <option key={m.id_nik} value={m.id_nik}>
                  {m.nama_karyawan}
                </option>
              ))}
            </select>
          )}
        </div>
      </div>

      {/* Live Running Task Timer Banner (Pages 9 & 11) */}
      {(timer || pendingTimerDuration !== null) && (
        <section className={styles.timerPanel}>
          <div className={styles.timerBanner}>
            <div className={styles.timerLeft}>
              <div className={styles.timerBadge}>
                <Clock size={18} />
              </div>
              <div>
                <Link
                  to={`/tasks/${timerTaskId}`}
                  state={taskDetailState}
                  style={{ fontSize: 14, fontWeight: 700, display: 'block', color: 'inherit' }}
                >
                  {timerTask?.title || timer?.taskTitle || 'Tugas'}
                </Link>
                <span style={{ fontSize: 12, color: 'var(--color-text-secondary)' }}>
                  {timer
                    ? timer.paused
                      ? 'Timer dijeda'
                      : 'Waktu kerja berjalan'
                    : 'Timer dihentikan · worklog belum selesai'}
                  {timer?.projectName ? ` · ${timer.projectName}` : ''}
                </span>
              </div>
            </div>

            <div className={styles.timerRight}>
              <span className={styles.timerClock}>
                {formatTimerHMS(timer ? elapsedSeconds : pendingTimerDuration * 60)}
              </span>
              {timer && (
                <>
                  <button
                    type="button"
                    className={styles.pauseBtn}
                    onClick={togglePause}
                    title={timer.paused ? 'Lanjutkan' : 'Jeda'}
                  >
                    {timer.paused ? <Play size={14} /> : <Pause size={14} />}
                  </button>
                </>
              )}
              <button
                type="button"
                className={styles.timerExpandBtn}
                onClick={() => setTimerPanelExpanded(!isTimerPanelExpanded)}
                aria-expanded={isTimerPanelExpanded}
                aria-label={isTimerPanelExpanded ? 'Tutup formulir worklog timer' : 'Buka formulir worklog timer'}
                title={isTimerPanelExpanded ? 'Tutup formulir' : 'Isi worklog'}
              >
                <ChevronDown
                  size={18}
                  className={isTimerPanelExpanded ? styles.timerExpandIconOpen : ''}
                />
              </button>
            </div>
          </div>

          {isTimerPanelExpanded && (
            <form className={styles.timerWorklogForm} onSubmit={handleSaveTimerWorklog}>
              <div className={styles.timerFormHeading}>
                <strong>{pendingTimerDuration === null ? 'Worklog sedang berjalan' : 'Selesaikan worklog'}</strong>
                <span className={pageStyles.muted}>
                  {timer && pendingTimerDuration === null
                    ? 'Timer tetap berjalan selama Anda mengisi detail.'
                    : `Durasi tercatat ${formatMinutes(pendingTimerDuration)}.`}
                </span>
              </div>

              {!timerTask && (
                <AlertBanner
                  tone="info"
                  message="Sedang memuat detail tugas. Simpan worklog setelah informasi tugas tersedia."
                />
              )}

              {timerTask && (
                <div className={styles.timerSubtasks}>
                  {timerTask.subtasks?.length > 0 ? (
                    <>
                      <div className={styles.timerSectionLabel}>
                        Subtask · {timerTask.subtasks.filter((subtask) => subtask.is_completed).length} dari {timerTask.subtasks.length} selesai
                      </div>
                      {timerTask.subtasks.map((subtask) => (
                        <label key={subtask.id} className={styles.timerSubtaskRow}>
                          <input
                            type="checkbox"
                            checked={Boolean(subtask.is_completed)}
                            disabled={savingTimerWorklog || timerTask.status === TASK_STATUS.APPROVED}
                            onChange={() => handleToggleTimerSubtask(subtask)}
                          />
                          <span className={subtask.is_completed ? styles.timerSubtaskCompleted : ''}>
                            {subtask.title}
                          </span>
                        </label>
                      ))}
                      <span className={pageStyles.muted}>
                        Progress {timerTask.progress_percent || 0}% · otomatis mengikuti daftar centang dan dapat disesuaikan manual.
                      </span>
                    </>
                  ) : (
                    <span className={pageStyles.muted}>
                      Tugas ini belum memiliki subtask. Kendala dan detail worklog dapat diisi di bawah.
                    </span>
                  )}
                </div>
              )}

              <div className={pageStyles.formGrid}>
                <Input
                  label="Tanggal Kerja"
                  type="date"
                  max={todayIso}
                  value={timerLogForm.work_date}
                  onChange={(e) =>
                    setTimerLogForm((form) => ({ ...form, work_date: e.target.value }))
                  }
                  required
                />
                <Input
                  label="Progress Tugas (%)"
                  type="number"
                  min={0}
                  max={100}
                  value={
                    timerLogForm.progress_percent ?? timerTask?.progress_percent ?? 0
                  }
                  hint={
                    timerTask?.subtasks?.length
                      ? 'Dihitung dari daftar centang subtask dan dapat disesuaikan manual'
                      : undefined
                  }
                  onChange={(e) =>
                    setTimerLogForm((form) => ({ ...form, progress_percent: e.target.value }))
                  }
                  required
                />
                <Input
                  label="Pengingat Berikutnya"
                  placeholder="Opsional"
                  value={timerLogForm.next_reminder}
                  onChange={(e) =>
                    setTimerLogForm((form) => ({ ...form, next_reminder: e.target.value }))
                  }
                />
                <div className={pageStyles.fullSpan}>
                  <Textarea
                    label="Uraian Pekerjaan"
                    placeholder="Apa yang dikerjakan pada sesi ini..."
                    value={timerLogForm.description}
                    onChange={(e) =>
                      setTimerLogForm((form) => ({ ...form, description: e.target.value }))
                    }
                    required
                  />
                </div>
                <div className={pageStyles.fullSpan}>
                  <Textarea
                    label="Kendala / Catatan"
                    placeholder="Opsional"
                    value={timerLogForm.obstacles}
                    onChange={(e) =>
                      setTimerLogForm((form) => ({ ...form, obstacles: e.target.value }))
                    }
                  />
                </div>
                <div className={pageStyles.fullSpan}>
                  <label className={styles.timerSubmitOption}>
                    <input
                      type="checkbox"
                      checked={timerLogForm.mark_submitted}
                      onChange={(e) =>
                        setTimerLogForm((form) => ({
                          ...form,
                          mark_submitted: e.target.checked,
                        }))
                      }
                    />
                    <span>Kirim tugas untuk direview setelah worklog disimpan</span>
                  </label>
                </div>
                <div className={pageStyles.fullSpan}>
                  <label className={styles.timerAttachmentPicker}>
                    <Paperclip size={15} />
                    Tambahkan bukti/lampiran
                    <input
                      type="file"
                      multiple
                      accept=".jpg,.jpeg,.png,.webp,.pdf,.txt,.csv,.docx,.xlsx"
                      onChange={handleTimerAttachmentChange}
                    />
                  </label>
                  {timerAttachments.length > 0 && (
                    <ul className={styles.timerAttachmentList}>
                      {timerAttachments.map((file, index) => (
                        <li key={`${file.name}-${file.lastModified}-${index}`}>
                          <span>{file.name} ({Math.ceil(file.size / 1024)} KB)</span>
                          <button
                            type="button"
                            onClick={() =>
                              setTimerAttachments((current) =>
                                current.filter((_, fileIndex) => fileIndex !== index),
                              )
                            }
                            aria-label={`Hapus ${file.name} dari lampiran`}
                          >
                            Hapus
                          </button>
                        </li>
                      ))}
                    </ul>
                  )}
                  {createdTimerWorklogId && (
                    <AlertBanner
                      tone="warning"
                      message="Worklog sudah tersimpan, tetapi masih ada lampiran yang belum berhasil diunggah. Simpan lagi untuk mencoba ulang lampiran."
                    />
                  )}
                </div>
                <div className={`${pageStyles.fullSpan} ${pageStyles.rowGap}`}>
                  <Button type="submit" loading={savingTimerWorklog} disabled={!timerTask}>
                    {createdTimerWorklogId
                      ? 'Coba Unggah Lampiran Lagi'
                      : pendingTimerDuration === null
                        ? 'Selesaikan & Simpan Catatan'
                        : 'Simpan Worklog'}
                  </Button>
                </div>
              </div>
            </form>
          )}
        </section>
      )}

      {/* Week Navigation Bar */}
      <div className={styles.weekBar}>
        <div className={styles.weekNav}>
          <Button
            size="sm"
            variant="secondary"
            onClick={() => setWeekMonday((m) => addDaysToDateStr(m, -7))}
            aria-label="Minggu sebelumnya"
          >
            <ChevronLeft size={15} />
          </Button>
          <span className={styles.weekLabel}>
            {formatShortDate(weekStart)} – {formatMediumDate(weekEnd)}
          </span>
          <Button
            size="sm"
            variant="secondary"
            onClick={() => setWeekMonday((m) => addDaysToDateStr(m, 7))}
            aria-label="Minggu berikutnya"
          >
            <ChevronRight size={15} />
          </Button>
          <Button
            size="sm"
            variant="ghost"
            onClick={() => setWeekMonday(currentWeekMonday)}
          >
            Today
          </Button>
        </div>

        <div className={styles.weekQuickGroup}>
          <button
            type="button"
            className={[
              styles.weekQuickBtn,
              weekMonday === currentWeekMonday ? styles.weekQuickBtnActive : '',
            ]
              .filter(Boolean)
              .join(' ')}
            onClick={() => setWeekMonday(currentWeekMonday)}
          >
            Minggu Ini
          </button>
          <button
            type="button"
            className={[
              styles.weekQuickBtn,
              weekMonday === lastWeekMonday ? styles.weekQuickBtnActive : '',
            ]
              .filter(Boolean)
              .join(' ')}
            onClick={() => setWeekMonday(lastWeekMonday)}
          >
            Minggu Lalu
          </button>
        </div>
      </div>

      {error && <AlertBanner message={error} onRetry={loadData} />}

      {loading ? (
        <LoadingSpinner label="Memuat data jam kerja..." />
      ) : view === 'grid' ? (
        /* ================= GRID VIEW (Pages 9 & 11) ================= */
        <div className={styles.gridCard}>
          <div className={styles.gridScroll}>
            <table className={styles.gridTable}>
              <thead>
                <tr>
                  <th>Nama Tugas</th>
                  <th style={{ width: 90 }}>Penanggung Jawab</th>
                  {weekDays.map((d) => (
                    <th key={d.iso} className={d.iso === todayIso ? styles.thToday : ''}>
                      <div>{d.dayName}</div>
                      <div style={{ fontSize: 13, fontWeight: 700 }}>{d.dayNum}</div>
                    </th>
                  ))}
                  <th style={{ width: 82 }}>Total</th>
                </tr>
              </thead>
              <tbody>
                {groupedTasks.length === 0 ? (
                  <tr>
                    <td colSpan={10} style={{ padding: 36, textAlign: 'center', color: 'var(--color-text-secondary)' }}>
                      Belum ada task pada filter ini. Buat task baru atau ubah filter.
                    </td>
                  </tr>
                ) : (
                  groupedTasks.map((group) => {
                    const isCollapsed = Boolean(collapsedGroups[group.status])
                    return (
                      <Fragment key={group.status}>
                        <tr className={styles.groupRow}>
                          <td colSpan={9}>
                            <button
                              type="button"
                              onClick={() =>
                                setCollapsedGroups((prev) => ({
                                  ...prev,
                                  [group.status]: !prev[group.status],
                                }))
                              }
                              style={{
                                display: 'inline-flex',
                                alignItems: 'center',
                                gap: 8,
                                fontWeight: 700,
                              }}
                            >
                              {isCollapsed ? <ChevronRight size={14} /> : <ChevronDown size={14} />}
                              <StatusBadge status={group.status} />
                              <span style={{ color: 'var(--color-text-secondary)', fontSize: 12 }}>
                                {group.items.length}
                              </span>
                            </button>
                          </td>
                          <td style={{ textAlign: 'center', color: 'var(--color-text-secondary)' }}>
                            {formatMinutes(group.totalMinutes)}
                          </td>
                        </tr>

                        {!isCollapsed &&
                          group.items.map((task) => {
                            const rowTotal = taskTotalsMap[task.id] || 0
                            return (
                              <tr key={task.id} className={styles.taskRow}>
                                <td>
                                  <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 8 }}>
                                    <div style={{ minWidth: 0 }}>
                                      <Link
                                        to={`/tasks/${task.id}`}
                                        state={taskDetailState}
                                        style={{ fontWeight: 600, color: 'var(--color-text)', fontSize: 13 }}
                                      >
                                        {task.title}
                                      </Link>
                                      <div style={{ fontSize: 11, color: 'var(--color-text-secondary)' }}>
                                        {task.project?.name || '-'}
                                      </div>
                                    </div>
                                    <button
                                      type="button"
                                      onClick={() => handleStartTimer(task)}
                                      title="Mulai timer pada tugas ini"
                                      style={{
                                        color: 'var(--color-primary)',
                                        padding: 4,
                                        borderRadius: 6,
                                        flexShrink: 0,
                                      }}
                                    >
                                      <Play size={13} />
                                    </button>
                                  </div>
                                </td>
                                <td style={{ textAlign: 'center' }}>
                                  <Avatar name={task.assignee?.nama_karyawan} size={26} />
                                </td>
                                {weekDays.map((d) => {
                                  const cell = cellMap[task.id]?.[d.iso]
                                  const mins = cell?.totalMinutes || 0
                                  const isSelected =
                                    selectedCell?.taskId === task.id &&
                                    selectedCell?.dateIso === d.iso
                                  return (
                                    <td key={d.iso} style={{ textAlign: 'center' }}>
                                      <button
                                        type="button"
                                        onClick={() => openLogModalForCell(task, d.iso)}
                                        className={[
                                          styles.timeCell,
                                          mins > 0 ? styles.timeCellFilled : styles.timeCellEmpty,
                                          isSelected ? styles.timeCellSelected : '',
                                        ]
                                          .filter(Boolean)
                                          .join(' ')}
                                        title={`Catat aktivitas kerja ${task.title} (${formatDate(d.iso)})`}
                                      >
                                        {mins > 0 ? formatMinutes(mins) : '—'}
                                      </button>
                                    </td>
                                  )
                                })}
                                <td style={{ textAlign: 'center', fontWeight: 700, fontSize: 13 }}>
                                  {rowTotal > 0 ? formatMinutes(rowTotal) : '—'}
                                </td>
                              </tr>
                            )
                          })}
                      </Fragment>
                    )
                  })
                )}

                {/* Daily Total Footer Row matching Pages 9 & 11 */}
                <tr className={styles.totalRow}>
                  <td colSpan={2}>∑ Total Harian</td>
                  {weekDays.map((d) => (
                    <td key={d.iso}>
                      {dailyTotals.byDay[d.iso] > 0
                        ? formatMinutes(dailyTotals.byDay[d.iso])
                        : '—'}
                    </td>
                  ))}
                  <td>{formatMinutes(dailyTotals.weekGrandTotal)}</td>
                </tr>
              </tbody>
            </table>
          </div>

          <div className={styles.gridFooter}>
            <span style={{ display: 'inline-flex', alignItems: 'center', gap: 6, color: 'var(--color-success)' }}>
              <CheckCircle2 size={14} /> Semua perubahan tersimpan
            </span>
            <span>
              {tasks.length} tugas · {new Set(teamNames).size} anggota tim ·{' '}
              <strong style={{ color: 'var(--color-primary)' }}>
                {formatMinutes(dailyTotals.weekGrandTotal)} minggu ini
              </strong>
            </span>
          </div>
        </div>
      ) : view === 'list' ? (
        /* ================= LIST VIEW ================= */
        worklogs.length === 0 ? (
          <EmptyState
            title="Belum ada catatan waktu minggu ini"
            description="Klik sel pada Tabel atau tombol Catat Waktu untuk mencatat kegiatan harian."
          />
        ) : (
          <div className={pageStyles.stack}>
            {worklogs.map((w) => (
              <div key={w.id} className={pageStyles.itemCard}>
                <div className={pageStyles.rowBetween}>
                  <div className={pageStyles.rowGap}>
                    <strong>{formatDate(w.work_date)}</strong>
                    <Badge tone="primary" soft>
                      {formatMinutes(w.duration_minutes)}
                    </Badge>
                    <Badge tone="info" soft>
                      {w.progress_percent}%
                    </Badge>
                  </div>
                  <StatusBadge status={w.approval_status} type="worklog" />
                </div>
                <Link to={`/tasks/${w.task_id}`} state={taskDetailState} style={{ fontWeight: 600 }}>
                  {w.task?.title || '-'}
                </Link>
                <p style={{ fontSize: 13 }}>{w.description}</p>
                {w.obstacles && (
                  <p style={{ fontSize: 12, color: 'var(--color-error)' }}>
                    Kendala: {w.obstacles}
                  </p>
                )}
                <div className={pageStyles.rowBetween}>
                  <span className={pageStyles.muted}>
                    {w.user?.nama_karyawan || w.user_id} · {w.unit?.nama_unit || '-'}
                  </span>
                  <div className={pageStyles.rowGap}>
                    {w.approval_status !== 'APPROVED' && (
                      <>
                        <Button
                          size="sm"
                          variant="ghost"
                          onClick={() => {
                            setEditingWorklogId(w.id)
                            setSelectedCell(null)
                            setLogForm({
                              task_id: w.task_id,
                              work_date: String(w.work_date).slice(0, 10),
                              duration_minutes: w.duration_minutes,
                              progress_percent: w.progress_percent,
                              description: w.description || '',
                              obstacles: w.obstacles || '',
                              next_reminder: w.next_reminder || '',
                              mark_submitted: false,
                            })
                            setLogModalOpen(true)
                          }}
                        >
                          <Edit2 size={14} />
                        </Button>
                        <Button
                          size="sm"
                          variant="ghost"
                          onClick={() => setDeleteTarget(w)}
                        >
                          <Trash2 size={14} style={{ color: 'var(--color-error)' }} />
                        </Button>
                      </>
                    )}
                  </div>
                </div>
              </div>
            ))}
          </div>
        )
      ) : (
        /* ================= BOARD (KANBAN) VIEW (Page 5) ================= */
        <div className={pageStyles.stack}>
          <div className={styles.kpiStrip}>
            <div className={styles.kpiCard}>
              <span className={pageStyles.muted}>Total jam tercatat (minggu ini)</span>
              <span className={styles.kpiValue}>
                {formatMinutes(dailyTotals.weekGrandTotal)}
              </span>
              <span className={pageStyles.muted}>{worklogs.length} catatan waktu</span>
            </div>
            <div className={styles.kpiCard}>
              <span className={pageStyles.muted}>Total tugas</span>
              <span className={styles.kpiValue} style={{ color: 'var(--color-text)' }}>
                {tasks.length}
              </span>
              <span className={pageStyles.muted}>
                {tasks.filter((t) => t.status === TASK_STATUS.IN_PROGRESS).length} sedang berjalan
              </span>
            </div>
            <div className={styles.kpiCard}>
              <span className={pageStyles.muted}>Perlu Revisi</span>
              <span className={styles.kpiValue} style={{ color: '#b45309' }}>
                {revisionCount}
              </span>
              <span className={pageStyles.muted}>Tindak lanjut segera</span>
            </div>
            <div className={styles.kpiCard}>
              <span className={pageStyles.muted}>Menunggu persetujuan</span>
              <span className={styles.kpiValue} style={{ color: 'var(--color-info)' }}>
                {pendingApprovalCount}
              </span>
              <span className={pageStyles.muted}>Sudah dikirim untuk direview</span>
            </div>
          </div>

          <div className={styles.boardGrid}>
            {STATUS_GROUP_ORDER.map((colStatus) => {
              const colTasks = tasks.filter((t) => t.status === colStatus)
              return (
                <div
                  key={colStatus}
                  className={styles.boardCol}
                  onDragOver={(e) => {
                    e.preventDefault()
                    e.dataTransfer.dropEffect = 'move'
                    e.currentTarget.style.backgroundColor = 'rgba(108,63,153,0.08)'
                  }}
                  onDragLeave={(e) => {
                    if (!e.currentTarget.contains(e.relatedTarget)) {
                      e.currentTarget.style.backgroundColor = ''
                    }
                  }}
                  onDrop={(e) => {
                    e.preventDefault()
                    e.currentTarget.style.backgroundColor = ''
                    const taskId = e.dataTransfer.getData('text/task-id')
                    changeBoardTaskStatus(tasks.find((item) => item.id === taskId), colStatus)
                  }}
                >
                  <div className={styles.boardColHeader}>
                    <StatusBadge status={colStatus} />
                    <span style={{ color: 'var(--color-text-secondary)' }}>
                      {colTasks.length}
                    </span>
                  </div>

                  {colTasks.map((t) => {
                    const mins = t.actual_minutes ?? t.actual_duration_minutes ?? 0
                    return (
                      <div
                        key={t.id}
                        className={styles.boardCard}
                        draggable
                        onDragStart={(e) => {
                          e.dataTransfer.setData('text/task-id', t.id)
                          e.dataTransfer.effectAllowed = 'move'
                        }}
                      >
                        <div className={pageStyles.rowBetween}>
                          <PriorityBadge priority={t.priority} />
                          <button
                            type="button"
                            onClick={() => handleStartTimer(t)}
                            title="Mulai timer"
                            style={{ color: 'var(--color-primary)' }}
                          >
                            <Play size={13} />
                          </button>
                        </div>

                        <Link
                          to={`/tasks/${t.id}`}
                          state={taskDetailState}
                          style={{ fontWeight: 600, fontSize: 13, color: 'var(--color-text)' }}
                        >
                          {t.title}
                        </Link>

                        <div className={pageStyles.rowBetween}>
                          <Avatar name={t.assignee?.nama_karyawan} size={24} />
                          {t.deadline && (
                            <span style={{ fontSize: 11, color: 'var(--color-text-secondary)', display: 'inline-flex', alignItems: 'center', gap: 4 }}>
                              <Calendar size={11} /> {formatShortDate(t.deadline)}
                            </span>
                          )}
                        </div>

                        <div className={pageStyles.rowBetween}>
                          <span className={styles.loggedPill}>
                            <Clock size={11} /> {formatMinutes(mins)} logged
                          </span>
                          <Flag size={12} style={{ color: 'var(--color-text-secondary)' }} />
                        </div>

                        {colStatus === TASK_STATUS.DRAFT && (
                          <Button
                            size="sm"
                            variant="ghost"
                            onClick={() => handleQuickStatusChange(t, TASK_STATUS.IN_PROGRESS)}
                          >
                            Mulai Kerjakan
                          </Button>
                        )}
                        {colStatus === TASK_STATUS.IN_PROGRESS && (
                          <Button
                            size="sm"
                            variant="ghost"
                            onClick={() => handleQuickStatusChange(t, TASK_STATUS.SUBMITTED)}
                          >
                            Kirim untuk Diperiksa
                          </Button>
                        )}
                        {canReview && colStatus === TASK_STATUS.SUBMITTED && (
                          <Button
                            size="sm"
                            variant="secondary"
                            onClick={() => handleQuickStatusChange(t, TASK_STATUS.APPROVED)}
                          >
                            Setujui
                          </Button>
                        )}

                        <select
                          className={styles.mobileStatusSelect}
                          aria-label={`Ubah status ${t.title}`}
                          value={t.status}
                          onChange={(e) => changeBoardTaskStatus(t, e.target.value)}
                        >
                          {Object.entries(TASK_STATUS_META).map(([key, item]) => (
                            <option key={key} value={key}>
                              {item.label}
                            </option>
                          ))}
                        </select>
                      </div>
                    )
                  })}

                  <Link
                    to="/tasks?create=1"
                    style={{
                      padding: '8px',
                      borderRadius: 8,
                      fontSize: 12,
                      color: 'var(--color-text-secondary)',
                      display: 'inline-flex',
                      alignItems: 'center',
                      gap: 6,
                    }}
                  >
                    <Plus size={14} /> Tambah Tugas
                  </Link>
                </div>
              )
            })}
          </div>
        </div>
      )}

      {/* Modal Log Time / Cell Inspector */}
      <Modal
        open={logModalOpen}
        onClose={() => setLogModalOpen(false)}
        title={
          editingWorklogId
            ? 'Perbarui Catatan Waktu'
            : selectedCell
              ? `Catat Waktu · ${formatDate(selectedCell.dateIso)}`
              : 'Catat Kegiatan Kerja Harian'
        }
        size="md"
        footer={
          <>
            <Button variant="ghost" onClick={() => setLogModalOpen(false)}>
              Batal
            </Button>
            <Button type="submit" form="cell-worklog-form" loading={savingLog}>
              {editingWorklogId ? 'Perbarui' : 'Simpan Catatan Waktu'}
            </Button>
          </>
        }
      >
        {dailyWarnings.map((w, i) => (
          <div key={i} style={{ marginBottom: 12 }}>
            <AlertBanner tone="warning" message={w} />
          </div>
        ))}

        {cellEntries.length > 0 && !editingWorklogId && (
          <div style={{ marginBottom: 16 }}>
            <div style={{ fontSize: 12, fontWeight: 600, marginBottom: 6, color: 'var(--color-text-secondary)' }}>
              Catatan yang sudah tersimpan pada tanggal ini:
            </div>
            <div className={pageStyles.stack}>
              {cellEntries.map((entry) => (
                <div
                  key={entry.id}
                  style={{
                    padding: '8px 10px',
                    borderRadius: 8,
                    backgroundColor: 'var(--color-background)',
                    border: '1px solid var(--color-border)',
                    display: 'flex',
                    justifyContent: 'space-between',
                    alignItems: 'center',
                    gap: 8,
                  }}
                >
                  <div style={{ fontSize: 12 }}>
                    <strong>{formatMinutes(entry.duration_minutes)}</strong> — {entry.description}
                  </div>
                  {entry.approval_status !== 'APPROVED' && (
                    <div className={pageStyles.rowGap}>
                      <Button
                        size="sm"
                        variant="ghost"
                        onClick={() => {
                          setEditingWorklogId(entry.id)
                          setLogForm({
                            task_id: entry.task_id,
                            work_date: String(entry.work_date).slice(0, 10),
                            duration_minutes: entry.duration_minutes,
                            progress_percent: entry.progress_percent,
                            description: entry.description || '',
                            obstacles: entry.obstacles || '',
                            next_reminder: entry.next_reminder || '',
                            mark_submitted: false,
                          })
                        }}
                      >
                        <Edit2 size={13} />
                      </Button>
                      <Button
                        size="sm"
                        variant="ghost"
                        onClick={() => {
                          setLogModalOpen(false)
                          setDeleteTarget(entry)
                        }}
                      >
                        <Trash2 size={13} style={{ color: 'var(--color-error)' }} />
                      </Button>
                    </div>
                  )}
                </div>
              ))}
            </div>
          </div>
        )}

        <form id="cell-worklog-form" onSubmit={handleSaveLog} className={pageStyles.formGrid}>
          <div className={pageStyles.fullSpan}>
            <Select
              label="Tugas"
              disabled={Boolean(editingWorklogId) || Boolean(selectedCell)}
              value={logForm.task_id}
              onChange={(e) => {
                const t = tasks.find((x) => x.id === e.target.value)
                setLogForm((f) => ({
                  ...f,
                  task_id: e.target.value,
                  progress_percent: t?.progress_percent ?? f.progress_percent,
                }))
              }}
              required
            >
              <option value="">Pilih Tugas</option>
              {tasks.map((t) => (
                <option key={t.id} value={t.id}>
                  {t.title} ({t.project?.name || '-'})
                </option>
              ))}
            </Select>
          </div>
          <Input
            label="Tanggal Kerja"
            type="date"
            value={logForm.work_date}
            onChange={(e) => setLogForm((f) => ({ ...f, work_date: e.target.value }))}
            required
          />
          <Input
            label="Durasi (menit)"
            type="number"
            min={1}
            max={1440}
            hint={`Setara ${formatMinutes(logForm.duration_minutes)}`}
            value={logForm.duration_minutes}
            onChange={(e) => setLogForm((f) => ({ ...f, duration_minutes: e.target.value }))}
            required
          />
          <Input
            label="Progress Tugas (%)"
            type="number"
            min={0}
            max={100}
            hint="Dihitung dari daftar centang subtask dan dapat disesuaikan manual"
            value={logForm.progress_percent}
            onChange={(e) => setLogForm((f) => ({ ...f, progress_percent: e.target.value }))}
            required
          />
          <Input
            label="Pengingat Berikutnya"
            placeholder="Opsional..."
            value={logForm.next_reminder}
            onChange={(e) => setLogForm((f) => ({ ...f, next_reminder: e.target.value }))}
          />
          <div className={pageStyles.fullSpan}>
            <Textarea
              label="Uraian Pekerjaan"
              placeholder="Apa yang dikerjakan pada hari ini..."
              value={logForm.description}
              onChange={(e) => setLogForm((f) => ({ ...f, description: e.target.value }))}
              required
            />
          </div>
          <div className={pageStyles.fullSpan}>
            <Textarea
              label="Kendala (Opsional)"
              value={logForm.obstacles}
              onChange={(e) => setLogForm((f) => ({ ...f, obstacles: e.target.value }))}
            />
          </div>
          {!editingWorklogId && (
            <div className={pageStyles.fullSpan}>
              <label style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                <input
                  type="checkbox"
                  checked={logForm.mark_submitted}
                  onChange={(e) =>
                    setLogForm((f) => ({ ...f, mark_submitted: e.target.checked }))
                  }
                />
                <span>Kirim tugas untuk persetujuan</span>
              </label>
            </div>
          )}
        </form>
      </Modal>

      {/* Modal Start Timer Task Picker */}
      <Modal
        open={timerPickerOpen}
        onClose={() => setTimerPickerOpen(false)}
        title="Pilih Tugas untuk Dihitung Waktunya"
        size="sm"
      >
        <div className={pageStyles.stack}>
          {tasks
            .filter((t) => t.status !== TASK_STATUS.APPROVED)
            .map((t) => (
              <button
                key={t.id}
                type="button"
                onClick={() => {
                  handleStartTimer(t)
                  setTimerPickerOpen(false)
                }}
                style={{
                  textAlign: 'left',
                  padding: '10px 12px',
                  borderRadius: 8,
                  border: '1px solid var(--color-border)',
                  display: 'flex',
                  justifyContent: 'space-between',
                  alignItems: 'center',
                }}
              >
                <div>
                  <strong style={{ fontSize: 13, display: 'block' }}>{t.title}</strong>
                  <span style={{ fontSize: 11, color: 'var(--color-text-secondary)' }}>
                    {t.project?.name || '-'}
                  </span>
                </div>
                <Play size={15} style={{ color: 'var(--color-primary)' }} />
              </button>
            ))}
        </div>
      </Modal>

      <ConfirmDialog
        open={Boolean(deleteTarget)}
        onClose={() => setDeleteTarget(null)}
        onConfirm={handleDeleteWorklog}
        loading={deleting}
        title="Hapus Worklog"
        message="Hapus catatan waktu ini?"
        confirmLabel="Hapus"
      />
    </div>
  )
}
