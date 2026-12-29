import { useCallback, useEffect, useMemo, useState } from 'react'
import { Link, useLocation, useOutletContext, useParams } from 'react-router-dom'
import {
  ArrowLeft,
  CheckCircle2,
  Edit2,
  Folder,
  Kanban,
  LayoutList,
  ListTree,
  Plus,
  Search,
} from 'lucide-react'
import { useAuth } from '@/app/providers/authContext'
import { ROLES } from '@/constants/roles'
import {
  ALLOWED_TASK_TRANSITIONS,
  PRIORITY,
  PRIORITY_META,
  PROJECT_STATUS,
  PROJECT_STATUS_META,
  TASK_STATUS,
  TASK_STATUS_META,
  WORK_MODE,
  WORK_MODE_LABELS,
} from '@/constants/statuses'
import { formatMinutes, formatShortDate } from '@/lib/format'
import { prioritySuggestionHint, suggestPriorityFromDates } from '@/lib/priority'
import { projectService, taskService, unitService, userService } from '@/services/api'
import { AlertBanner, EmptyState, LoadingSpinner, useToast } from '@/components/feedback'
import {
  Avatar,
  AvatarStack,
  Badge,
  Button,
  Input,
  Modal,
  MultiAssigneePicker,
  PriorityBadge,
  Select,
  StatusBadge,
  Textarea,
} from '@/components/ui'
import { createTasksPerAssignee } from '@/features/tasks/createTasksPerAssignee'
import tsStyles from '@/features/timesheet/TimesheetWorkspacePage.module.css'
import pageStyles from '@/styles/page.module.css'
import TemplateStepModal from '@/features/projects/TemplateStepModal'
import { PatternCards } from '@/features/projects/ProjectPattern'
import {
  isRoutinePattern,
  normalizePattern,
  patternMeta,
} from '@/features/projects/patternMeta'
import RoutineActivityPanel from './RoutineActivityPanel'
import ProjectInsights from './ProjectInsights'
import styles from './SpacesPage.module.css'

export default function SpacesPage() {
  const { unitId, projectId } = useParams()
  const { user, roleName } = useAuth()
  const { reloadTree } = useOutletContext() || {}
  const location = useLocation()
  const toast = useToast()
  const taskDetailState = { from: location.pathname + location.search, fromLabel: 'Kembali' }

  const canManageProject = roleName === ROLES.ADMIN || roleName === ROLES.KEPALA_UNIT
  const [projectDetail, setProjectDetail] = useState(null)
  const [projectMembers, setProjectMembers] = useState([])
  const [membersModalOpen, setMembersModalOpen] = useState(false)
  const [memberForm, setMemberForm] = useState({ user_id: '', membership_role: 'CONTRIBUTOR' })
  const [savingMember, setSavingMember] = useState(false)
  const [tab, setTab] = useState('overview') // 'overview' | 'list' | 'board'
  const [search, setSearch] = useState('')

  const [units, setUnits] = useState([])
  const [projects, setProjects] = useState([])
  const [tasks, setTasks] = useState([])
  const [members, setMembers] = useState([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')

  // Add Project modal
  const [projModalOpen, setProjModalOpen] = useState(false)
  const [projForm, setProjForm] = useState({
    unit_id: '',
    name: '',
    code: '',
    project_type: WORK_MODE.PROJECT,
    start_date: '',
    end_date: '',
    target_completion_percent: 100,
    current_progress_percent: 0,
    status: PROJECT_STATUS.ACTIVE,
  })
  const [savingProj, setSavingProj] = useState(false)
  // Edit Project modal (Admin & Kepala Unit)
  const [editProjModalOpen, setEditProjModalOpen] = useState(false)
  const [editProjForm, setEditProjForm] = useState({
    name: '',
    start_date: '',
    end_date: '',
    target_completion_percent: 100,
    current_progress_percent: 0,
    status: PROJECT_STATUS.ACTIVE,
  })
  const [savingEditProj, setSavingEditProj] = useState(false)
  const [boardWarning, setBoardWarning] = useState({ open: false, title: '', message: '' })
  // Langkah 2 (khusus project 🔁 Rutin): pilih template aktivitas
  const [templateProject, setTemplateProject] = useState(null)

  // Add Task modal
  const [taskModalOpen, setTaskModalOpen] = useState(false)
  const [taskForm, setTaskForm] = useState({
    project_id: '',
    assignee_ids: [],
    title: '',
    priority: PRIORITY.MEDIUM,
    status: TASK_STATUS.IN_PROGRESS,
    start_date: '',
    deadline: '',
    estimated_minutes: 60,
    target: '',
  })
  const [savingTask, setSavingTask] = useState(false)

  const activeUnitId = useMemo(() => {
    if (projectId) {
      const p = projects.find((x) => x.id === projectId)
      return p?.unit_id || unitId || user?.id_unit || ''
    }
    return unitId || (roleName === ROLES.ADMIN ? units[0]?.id_unit || '' : user?.id_unit || '')
  }, [projectId, projects, unitId, roleName, units, user?.id_unit])

  const loadData = useCallback(async () => {
    setLoading(true)
    setError('')
    try {
      const reqs = [
        unitService.list({ limit: 50, is_active: true }),
        projectService.list({ limit: 100 }),
        taskService.list({ limit: 100 }),
      ]
      if (roleName !== ROLES.STAFF) {
        reqs.push(userService.list({ limit: 100, is_active: true }))
      }
      const res = await Promise.all(reqs)
      setUnits(res[0]?.items || [])
      setProjects(res[1]?.items || [])
      setTasks(res[2]?.items || [])
      if (roleName !== ROLES.STAFF) {
        setMembers(res[3]?.items || [])
      }
    } catch (err) {
      setError(err.userMessage || 'Gagal memuat data space')
    } finally {
      setLoading(false)
    }
  }, [roleName])

  useEffect(() => {
    const id = setTimeout(loadData, 0)
    return () => clearTimeout(id)
  }, [loadData])

  const loadProjectDetail = useCallback(async () => {
    if (!projectId) {
      setProjectDetail(null)
      setProjectMembers([])
      return
    }
    try {
      const detail = await projectService.getById(projectId)
      setProjectDetail(detail || null)
      if (canManageProject) {
        const members = await projectService.listMembers(projectId)
        setProjectMembers(Array.isArray(members) ? members : [])
      } else {
        setProjectMembers([])
      }
    } catch {
      // detail gagal dimuat; list view tetap memakai data project yang ada
    }
  }, [projectId, canManageProject])

  useEffect(() => {
    const id = setTimeout(loadProjectDetail, 0)
    return () => clearTimeout(id)
  }, [loadProjectDetail])

  const changeBoardTaskStatus = async (task, nextStatus) => {
    if (!task || task.status === nextStatus) return
    const currentLabel = TASK_STATUS_META[task.status]?.label || task.status
    const nextLabel = TASK_STATUS_META[nextStatus]?.label || nextStatus
    const progress = Number(task.progress_percent ?? 0)
    const isReviewer = roleName === ROLES.ADMIN || roleName === ROLES.KEPALA_UNIT

    if (!isReviewer && [TASK_STATUS.APPROVED, TASK_STATUS.REVISION].includes(nextStatus)) {
      setBoardWarning({
        open: true,
        title: 'Akses Tidak Tersedia',
        message: `Sebagai Staf, Anda tidak memiliki akses untuk memindahkan tugas "${task.title}" ke status ${nextLabel}. Status tersebut hanya dapat ditetapkan oleh Kepala Unit atau Administrator setelah tugas dikirim.`,
      })
      return
    }

    const allowedForRole = (ALLOWED_TASK_TRANSITIONS[task.status] || []).filter((st) =>
      isReviewer ? true : ![TASK_STATUS.APPROVED, TASK_STATUS.REVISION].includes(st),
    )
    if (!allowedForRole.includes(nextStatus)) {
      const allowedLabels = allowedForRole
        .map((st) => TASK_STATUS_META[st]?.label || st)
        .join(', ')
      setBoardWarning({
        open: true,
        title: 'Alur Status Tidak Sesuai',
        message: allowedLabels
          ? `Tugas "${task.title}" saat ini berstatus ${currentLabel} dan tidak dapat dipindahkan langsung ke ${nextLabel}. Status tujuan yang diperbolehkan untuk Anda dari ${currentLabel}: ${allowedLabels}.`
          : `Tugas "${task.title}" saat ini berstatus ${currentLabel}. Tidak ada perpindahan status lanjutan yang dapat Anda lakukan dari status ini.`,
      })
      return
    }

    if ([TASK_STATUS.SUBMITTED, TASK_STATUS.APPROVED].includes(nextStatus) && progress < 100) {
      setBoardWarning({
        open: true,
        title: 'Tugas Belum Selesai',
        message: `Tugas "${task.title}" belum selesai (progres saat ini ${progress}%). Buka detail tugas dan selesaikan semua subtask hingga progres mencapai 100% sebelum memindahkan ke ${nextLabel}.`,
      })
      return
    }

    if (nextStatus === TASK_STATUS.REVISION) {
      setBoardWarning({
        open: true,
        title: 'Perlu Catatan Revisi',
        message: `Untuk mengembalikan tugas "${task.title}" ke status Revisi, silakan buka halaman detail tugas lalu isi catatan perbaikan agar staf mengetahui bagian yang harus diperbaiki.`,
      })
      return
    }

    try {
      await taskService.changeStatus(task.id, {
        status: nextStatus,
        progress_percent: nextStatus === TASK_STATUS.APPROVED ? 100 : task.progress_percent,
      })
      toast.success(`Status diubah ke ${nextLabel}`)
      loadData()
    } catch (err) {
      setBoardWarning({
        open: true,
        title: 'Tidak Dapat Mengubah Status',
        message: err.userMessage || 'Gagal mengubah status task',
      })
    }
  }

  const handleBoardDrop = (e, nextStatus) => {
    e.preventDefault()
    const taskId = e.dataTransfer.getData('text/task-id')
    if (!taskId) return
    changeBoardTaskStatus(tasks.find((item) => item.id === taskId), nextStatus)
  }

  const currentUnit = units.find((u) => u.id_unit === activeUnitId)
  const currentProject = projectId ? projects.find((p) => p.id === projectId) : null
  const isRoutineProject = currentProject ? isRoutinePattern(currentProject.project_type) : false
  const myMembershipRole = projectDetail?.my_membership?.membership_role || null
  const canAddTask = currentProject
    ? canManageProject || myMembershipRole === 'CONTRIBUTOR'
    : canManageProject

  const scopedProjects = useMemo(() => {
    const q = search.trim().toLowerCase()
    return projects.filter((p) => {
      if (activeUnitId && p.unit_id !== activeUnitId) return false
      if (q && !p.name.toLowerCase().includes(q)) return false
      return true
    })
  }, [projects, activeUnitId, search])

  const scopedTasks = useMemo(() => {
    const q = search.trim().toLowerCase()
    return tasks.filter((t) => {
      if (projectId && t.project_id !== projectId) return false
      if (!projectId && activeUnitId && t.unit_id !== activeUnitId) return false
      if (q && !t.title.toLowerCase().includes(q)) return false
      return true
    })
  }, [tasks, projectId, activeUnitId, search])

  // Compute progress % for each project from its tasks
  const projectProgressMap = useMemo(() => {
    const map = {}
    for (const p of scopedProjects) {
      const pTasks = tasks.filter((t) => t.project_id === p.id)
      const avg = pTasks.length
        ? Math.round(pTasks.reduce((s, t) => s + Number(t.progress_percent || 0), 0) / pTasks.length)
        : 0
      const team = pTasks.map((t) => t.assignee?.nama_karyawan).filter(Boolean)
      map[p.id] = { progress: avg, team, taskCount: pTasks.length }
    }
    return map
  }, [scopedProjects, tasks])

  const totalRealizedMinutes = useMemo(
    () =>
      scopedTasks.reduce(
        (sum, t) => sum + Number(t.actual_minutes ?? t.actual_duration_minutes ?? 0),
        0,
      ),
    [scopedTasks],
  )

  const scopedTeamNames = useMemo(
    () => scopedTasks.map((t) => t.assignee?.nama_karyawan).filter(Boolean),
    [scopedTasks],
  )

  const loadMembers = async () => {
    if (!currentProject?.id || !canManageProject) return
    try {
      const items = await projectService.listMembers(currentProject.id)
      setProjectMembers(Array.isArray(items) ? items : [])
    } catch (err) {
      toast.error(err.userMessage || 'Gagal memuat anggota project')
    }
  }

  useEffect(() => {
    if (!membersModalOpen || !currentProject?.id || !canManageProject) return
    let active = true
    projectService
      .listMembers(currentProject.id)
      .then((items) => {
        if (active) setProjectMembers(Array.isArray(items) ? items : [])
      })
      .catch((err) => {
        if (active) toast.error(err.userMessage || 'Gagal memuat anggota project')
      })
    return () => {
      active = false
    }
  }, [membersModalOpen, currentProject?.id, canManageProject, toast])

  const handleAddMember = async (e) => {
    e.preventDefault()
    if (!currentProject?.id || !memberForm.user_id) return
    setSavingMember(true)
    try {
      await projectService.addMember(currentProject.id, {
        user_id: memberForm.user_id,
        membership_role: memberForm.membership_role,
      })
      toast.success('Anggota project berhasil ditambahkan')
      setMemberForm({ user_id: '', membership_role: 'CONTRIBUTOR' })
      loadMembers()
    } catch (err) {
      toast.error(err.userMessage || 'Gagal menambah anggota project')
    } finally {
      setSavingMember(false)
    }
  }

  const handleChangeMemberRole = async (userId, membershipRole) => {
    if (!currentProject?.id) return
    try {
      await projectService.updateMember(currentProject.id, userId, { membership_role: membershipRole })
      toast.success('Role anggota diperbarui')
      loadMembers()
    } catch (err) {
      toast.error(err.userMessage || 'Gagal memperbarui role anggota')
    }
  }

  const handleRemoveMember = async (userId) => {
    if (!currentProject?.id) return
    try {
      await projectService.removeMember(currentProject.id, userId)
      toast.success('Anggota project dihapus')
      loadMembers()
    } catch (err) {
      toast.error(err.userMessage || 'Gagal menghapus anggota project')
    }
  }

  // Kode project create ditentukan backend saat submit; preview/kode tidak ditampilkan di form create.

  const handleOpenEditProject = () => {
    const p = currentProject
    if (!p) return
    setEditProjForm({
      name: p.name || '',
      start_date: p.start_date ? String(p.start_date).slice(0, 10) : '',
      end_date: p.end_date ? String(p.end_date).slice(0, 10) : '',
      target_completion_percent:
        p.target_completion_percent !== undefined && p.target_completion_percent !== null
          ? Number(p.target_completion_percent)
          : 100,
      current_progress_percent:
        p.current_progress_percent !== undefined && p.current_progress_percent !== null
          ? Number(p.current_progress_percent)
          : 0,
      status: p.status || PROJECT_STATUS.ACTIVE,
    })
    setEditProjModalOpen(true)
  }

  const handleUpdateProject = async (e) => {
    e.preventDefault()
    if (!currentProject?.id) return
    const targetPercent = Number(editProjForm.target_completion_percent)
    const progressPercent = Number(editProjForm.current_progress_percent)
    if (!Number.isInteger(targetPercent) || targetPercent < 0 || targetPercent > 100) {
      toast.error('Target penyelesaian harus bilangan bulat 0-100')
      return
    }
    if (!Number.isInteger(progressPercent) || progressPercent < 0 || progressPercent > 100) {
      toast.error('Progres saat ini harus bilangan bulat 0-100')
      return
    }
    setSavingEditProj(true)
    try {
      await projectService.update(currentProject.id, {
        name: editProjForm.name.trim(),
        start_date: editProjForm.start_date || null,
        end_date: editProjForm.end_date || null,
        target_completion_percent: targetPercent,
        current_progress_percent: progressPercent,
        status: editProjForm.status,
      })
      toast.success('Proyek berhasil diperbarui')
      setEditProjModalOpen(false)
      await Promise.allSettled([loadData(), loadProjectDetail()])
      reloadTree?.()
    } catch (err) {
      toast.error(err?.userMessage || err?.message || 'Gagal memperbarui proyek')
    } finally {
      setSavingEditProj(false)
    }
  }

  const handleOpenAddProject = () => {
    setProjForm({
      unit_id: activeUnitId || units[0]?.id_unit || '',
      name: '',
      code: '',
      project_type: WORK_MODE.PROJECT,
      start_date: '',
      end_date: '',
      target_completion_percent: 100,
      current_progress_percent: 0,
      status: PROJECT_STATUS.ACTIVE,
    })
    setProjModalOpen(true)
  }

  const handleCreateProject = async (e) => {
    e.preventDefault()
    const targetPercent = Number(projForm.target_completion_percent)
    const progressPercent = Number(projForm.current_progress_percent)
    if (!Number.isInteger(targetPercent) || targetPercent < 0 || targetPercent > 100) {
      toast.error('Target penyelesaian harus bilangan bulat 0–100')
      return
    }
    if (!Number.isInteger(progressPercent) || progressPercent < 0 || progressPercent > 100) {
      toast.error('Progres saat ini harus bilangan bulat 0–100')
      return
    }
    setSavingProj(true)
    try {
      const created = await projectService.create({
        ...(roleName === ROLES.ADMIN && projForm.unit_id ? { unit_id: projForm.unit_id } : {}),
        name: projForm.name.trim(),
        project_type: projForm.project_type,
        start_date: projForm.start_date || null,
        // Project Rutin boleh tanpa tanggal selesai.
        end_date: projForm.end_date || null,
        target_completion_percent: targetPercent,
        current_progress_percent: progressPercent,
        status: projForm.status,
      })
      toast.success('Proyek berhasil ditambahkan')
      setProjModalOpen(false)
      const finalCode = created?.code
      toast.success(finalCode ? `Proyek berhasil dibuat. Kode final: ${finalCode}` : 'Proyek berhasil dibuat')
      if (projForm.project_type === WORK_MODE.ROUTINE && created?.id) {
        // Lanjut ke Langkah 2: pilih aktivitas rutin dari template
        setTemplateProject({
          id: created.id,
          name: created.name || projForm.name.trim(),
          unit_id: created.unit_id || projForm.unit_id || null,
        })
      }
      loadData()
      reloadTree?.()
    } catch (err) {
      toast.error(err?.userMessage || err?.message || 'Gagal membuat tugas')
    } finally {
      setSavingProj(false)
    }
  }

  const handleOpenAddTask = () => {
    setTaskForm({
      project_id: currentProject?.id || scopedProjects[0]?.id || '',
      assignee_ids: [],
      title: '',
      priority: PRIORITY.MEDIUM,
      status: TASK_STATUS.IN_PROGRESS,
      start_date: '',
      deadline: '',
      estimated_minutes: 60,
      target: '',
    })
    setTaskModalOpen(true)
  }

  const selectedTaskProject = scopedProjects.find((p) => p.id === taskForm.project_id)
  const unitMembers = members.filter((m) => {
    const targetUnit = selectedTaskProject?.unit_id || activeUnitId
    return !targetUnit || m.id_unit === targetUnit
  })

  const handleTaskDateChange = (field, value) => {
    setTaskForm((f) => {
      const next = { ...f, [field]: value }
      const suggested = suggestPriorityFromDates(next.start_date, next.deadline)
      return suggested ? { ...next, priority: suggested } : next
    })
  }

  const handleCreateTask = async (e) => {
    e.preventDefault()
    setSavingTask(true)
    try {
      const basePayload = {
        project_id: taskForm.project_id,
        title: taskForm.title.trim(),
        priority: taskForm.priority,
        status: taskForm.status,
        start_date: taskForm.start_date || null,
        deadline: taskForm.deadline || null,
        estimated_minutes: Number(taskForm.estimated_minutes) || 0,
        target: taskForm.target.trim() || null,
      }

      const { createdCount, failedIds, failedDetails } = await createTasksPerAssignee({
        assigneeIds: roleName !== ROLES.STAFF ? taskForm.assignee_ids : [],
        members: unitMembers,
        createBulk: ({ assignee_ids, client_request_id }) =>
          taskService.createBulk({
            ...basePayload,
            assignee_ids,
            client_request_id,
          }),
        createOne: (assigneeId) =>
          taskService.create({
            ...basePayload,
            ...(assigneeId ? { assignee_id: assigneeId } : {}),
          }),
      })

      if (failedIds.length > 0) {
        toast.warning(
          `${createdCount} tugas berhasil dibuat, ${failedIds.length} gagal (${failedDetails[0].name}: ${failedDetails[0].message})`,
        )
        setTaskForm((f) => ({ ...f, assignee_ids: failedIds }))
        loadData()
        reloadTree?.()
        return
      }

      toast.success(
        createdCount > 1
          ? `${createdCount} tugas berhasil ditambahkan (1 tugas per penanggung jawab)`
          : 'Tugas berhasil ditambahkan',
      )
      setTaskModalOpen(false)
      loadData()
      reloadTree?.()
    } catch (err) {
      toast.error(err.userMessage)
    } finally {
      setSavingTask(false)
    }
  }

  return (
    <div className={pageStyles.page}>
      {currentProject && (() => {
        const backTo =
          location.state?.from ||
          (activeUnitId ? `/spaces/${activeUnitId}` : '/projects')
        const backLabel =
          location.state?.fromLabel ||
          (activeUnitId ? 'Kembali ke Unit' : 'Kembali ke Daftar Proyek')
        return (
          <Link
            to={backTo}
            style={{
              display: 'inline-flex',
              alignItems: 'center',
              gap: 6,
              fontSize: 'var(--font-size-sm)',
              marginBottom: 8,
              width: 'fit-content',
            }}
          >
            <ArrowLeft size={15} /> {backLabel}
          </Link>
        )
      })()}

      {/* Breadcrumb matching Pages 3, 4, 7 */}
      <div className={tsStyles.breadcrumb}>
        <Link to="/spaces">Unit</Link>
        {currentUnit && (
          <>
            <span>/</span>
            <Link to={`/spaces/${currentUnit.id_unit}`}>{currentUnit.nama_unit}</Link>
          </>
        )}
        {currentProject && (
          <>
            <span>/</span>
            <span>{currentProject.name}</span>
          </>
        )}
      </div>

      {/* Space / Project Title Row */}
      <div className={pageStyles.pageHeader}>
        <div className={tsStyles.titleLeft}>
          <div className={tsStyles.titleIcon}>
            <Folder size={19} />
          </div>
          <div>
            <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
              <h1 className={pageStyles.pageTitle}>
                {currentProject?.name || currentUnit?.nama_unit || 'Workspace'}
              </h1>
              {currentProject && (
                <Badge tone={isRoutineProject ? 'info' : 'primary'} soft>
                  
                  {patternMeta(currentProject.project_type).shortLabel}
                </Badge>
              )}
            </div>
            <p className={pageStyles.pageSubtitle}>
              {currentProject
                ? isRoutineProject
                  ? currentProject.start_date
                    ? `Kegiatan Rutin · mulai ${formatShortDate(String(currentProject.start_date))}`
                    : 'Kegiatan Rutin · berjalan terus-menerus'
                  : `${WORK_MODE_LABELS[normalizePattern(currentProject.project_type)] || currentProject.project_type} · Progres ${currentProject.current_progress_percent ?? 0}% / target ${currentProject.target_completion_percent ?? 100}%`
                : 'Ringkasan proyek dan tugas dalam unit kerja'}
            </p>
          </div>
        </div>

        <AvatarStack names={scopedTeamNames} max={4} size={28} />
      </div>

      {/* Overview | List | Board Tabs + Search + Add button (Pages 3, 4, 7) */}
      <div className={tsStyles.viewTabsRow}>
        <div className={tsStyles.viewTabs}>
          <button
            type="button"
            className={[tsStyles.viewTab, tab === 'overview' ? tsStyles.viewTabActive : ''].join(' ')}
            onClick={() => setTab('overview')}
          >
            <LayoutList size={15} /> {isRoutineProject ? 'Aktivitas' : 'Ringkasan'}
          </button>
          <button
            type="button"
            className={[tsStyles.viewTab, tab === 'list' ? tsStyles.viewTabActive : ''].join(' ')}
            onClick={() => setTab('list')}
          >
            <ListTree size={15} /> Daftar
          </button>
          {!isRoutineProject && (
            <button
              type="button"
              className={[tsStyles.viewTab, tab === 'board' ? tsStyles.viewTabActive : ''].join(' ')}
              onClick={() => setTab('board')}
            >
              <Kanban size={15} /> Papan Status
            </button>
          )}
        </div>

        <div className={pageStyles.rowGap}>
          <div style={{ position: 'relative' }}>
            <Search
              size={14}
              style={{
                position: 'absolute',
                left: 10,
                top: '50%',
                transform: 'translateY(-50%)',
                color: 'var(--color-text-secondary)',
              }}
            />
            <input
              type="search"
              placeholder="Cari..."
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              style={{
                height: 32,
                padding: '0 10px 0 30px',
                borderRadius: 8,
                border: '1px solid var(--color-divider)',
                fontSize: 'var(--font-size-xs)',
                backgroundColor: 'var(--color-surface)',
              }}
            />
          </div>

          {currentProject ? (
            <>
              {canManageProject && (
                <>
                  <Button size="sm" variant="ghost" onClick={handleOpenEditProject}>
                    <Edit2 size={14} /> Ubah Proyek
                  </Button>
                  <Button size="sm" variant="ghost" onClick={() => setMembersModalOpen(true)}>
                    Kelola Anggota
                  </Button>
                </>
              )}
              {isRoutineProject && canAddTask && (
                <Button size="sm" variant="ghost" onClick={() => setTemplateProject(currentProject)}>
                  <Plus size={14} /> Dari Template
                </Button>
              )}
              {canAddTask && (
                <Button size="sm" onClick={handleOpenAddTask}>
                  <Plus size={14} /> Tambah Tugas
                </Button>
              )}
            </>
          ) : (
            canManageProject && (
              <Button size="sm" onClick={handleOpenAddProject}>
                <Plus size={14} /> Tambah Proyek
              </Button>
            )
          )}
        </div>
      </div>

      {error && <AlertBanner message={error} onRetry={loadData} />}

      {loading ? (
        <LoadingSpinner label="Memuat workspace..." />
      ) : isRoutineProject && tab !== 'list' ? (
        /* ================= TAB AKTIVITAS (project 🔁 Rutin, B3) ================= */
        <>
          <RoutineActivityPanel
            project={currentProject}
            tasks={scopedTasks}
            emptyAction={
              canAddTask ? (
                <Button size="sm" onClick={() => setTemplateProject(currentProject)}>
                  <Plus size={14} /> Tambah dari Template
                </Button>
              ) : null
            }
          />

          {currentProject && scopedTasks.length > 0 && (
            <ProjectInsights tasks={scopedTasks} />
          )}
        </>
      ) : tab === 'overview' ? (
        /* ================= OVERVIEW TABLE (Pages 3 & 7) ================= */
        <>
          <div className={styles.overviewCard}>
          <div style={{ overflowX: 'auto' }}>
            {currentProject ? (
              scopedTasks.length === 0 ? (
                <div style={{ padding: 28 }}>
                  <EmptyState
                    title="Belum ada tugas di proyek ini"
                    description={
                      canAddTask
                        ? 'Klik tombol Tambah Tugas untuk membuat tugas untuk diri sendiri (tanpa memilih PIC).'
                        : roleName === ROLES.STAFF && myMembershipRole === 'VIEWER'
                          ? 'Role anggota Anda masih Penonton. Hubungi Admin/Kepala Unit untuk mengubah menjadi Kontributor agar dapat membuat tugas untuk diri sendiri.'
                          : 'Belum ada tugas yang dapat ditampilkan untuk proyek ini.'
                    }
                  />
                </div>
              ) : (
                <table className={styles.overviewTable}>
                  <thead>
                    <tr>
                      <th>Tugas</th>
                      <th>Progress</th>
                      <th>Mulai</th>
                      <th>Selesai</th>
                      <th>Prioritas</th>
                      <th>Penanggung Jawab</th>
                    </tr>
                  </thead>
                  <tbody>
                    {scopedTasks.map((t) => (
                      <tr key={t.id}>
                        <td>
                          <Link
                            to={`/tasks/${t.id}`}
                            state={taskDetailState}
                            style={{ fontWeight: 'var(--font-weight-semibold)', color: 'var(--color-text)' }}
                          >
                            {t.title}
                          </Link>
                        </td>
                        <td>
                          <div className={styles.pillTrack}>
                            <div className={styles.pillBar}>
                              <div
                                className={styles.pillFill}
                                style={{ width: `${t.progress_percent}%` }}
                              />
                            </div>
                            <span style={{ fontSize: 'var(--font-size-xs)', fontWeight: 'var(--font-weight-semibold)', minWidth: 34 }}>
                              {t.progress_percent}%
                            </span>
                          </div>
                        </td>
                        <td>{t.start_date ? formatShortDate(t.start_date) : '—'}</td>
                        <td>{t.deadline ? formatShortDate(t.deadline) : '—'}</td>
                        <td>
                          <PriorityBadge priority={t.priority} />
                        </td>
                        <td>
                          <Avatar name={t.assignee?.nama_karyawan} size={26} />
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              )
            ) : scopedProjects.length === 0 ? (
              <div style={{ padding: 28 }}>
                <EmptyState
                  title="Belum ada proyek di unit ini"
                  description="Tambahkan proyek untuk mengelompokkan tugas unit."
                />
              </div>
            ) : (
              <table className={styles.overviewTable}>
                <thead>
                  <tr>
                    <th>Nama Proyek</th>
                    <th>Progress</th>
                    <th>Mulai</th>
                    <th>Selesai</th>
                    <th>Status</th>
                    <th>Tim</th>
                  </tr>
                </thead>
                <tbody>
                  {scopedProjects.map((p) => {
                    const info = projectProgressMap[p.id] || { progress: 0, team: [], taskCount: 0 }
                    const routine = isRoutinePattern(p.project_type)
                    return (
                      <tr key={p.id}>
                        <td>
                          <Link
                            to={`/projects/${p.id}`}
                            state={{ from: location.pathname + location.search, fromLabel: 'Kembali' }}
                            style={{ fontWeight: 'var(--font-weight-semibold)', color: 'var(--color-text)' }}
                          >
                            {p.name}
                          </Link>
                        </td>
                        <td>
                          {routine ? (
                            <span className={pageStyles.muted}>
                              🔁 {info.taskCount} aktivitas
                            </span>
                          ) : (
                            <div className={styles.pillTrack}>
                              <div className={styles.pillBar}>
                                <div
                                  className={styles.pillFill}
                                  style={{ width: `${info.progress}%` }}
                                />
                              </div>
                              <span style={{ fontSize: 'var(--font-size-xs)', fontWeight: 'var(--font-weight-semibold)', minWidth: 34 }}>
                                {info.progress}%
                              </span>
                            </div>
                          )}
                        </td>
                        <td>{p.start_date ? formatShortDate(p.start_date) : '—'}</td>
                        <td>{routine ? '-' : p.end_date ? formatShortDate(p.end_date) : '-'}</td>
                        <td>
                          <StatusBadge status={p.status} type="project" />
                        </td>
                        <td>
                          <AvatarStack names={info.team} max={3} size={25} />
                        </td>
                      </tr>
                    )
                  })}
                </tbody>
              </table>
            )}
          </div>

          <div className={tsStyles.gridFooter}>
            <span style={{ display: 'inline-flex', alignItems: 'center', gap: 6, color: 'var(--color-success)' }}>
              <CheckCircle2 size={14} /> Semua perubahan tersimpan
            </span>
            <span>
              {scopedTasks.length} tugas · {new Set(scopedTeamNames).size} anggota tim ·{' '}
              <strong style={{ color: 'var(--color-primary)' }}>
                {formatMinutes(totalRealizedMinutes)}
              </strong>{' '}
              jam tercatat
            </span>
          </div>
          </div>

          {currentProject && scopedTasks.length > 0 && (
            <ProjectInsights tasks={scopedTasks} />
          )}
        </>
      ) : tab === 'list' ? (
        /* ================= HIERARCHY LIST VIEW (Page 4) ================= */
        <div className={styles.treeBox}>
          {scopedProjects
            .filter((p) => !currentProject || p.id === currentProject.id)
            .map((p) => {
              const pTasks = scopedTasks.filter((t) => t.project_id === p.id)
              return (
                <div key={p.id}>
                  <div className={pageStyles.rowBetween}>
                    <Link to={`/projects/${p.id}`} state={{ from: location.pathname + location.search, fromLabel: 'Kembali' }} style={{ fontWeight: 'var(--font-weight-bold)', fontSize: 'var(--font-size-md)' }}>
                      {currentUnit?.nama_unit || p.unit?.nama_unit} / {p.name}
                    </Link>
                    <StatusBadge status={p.status} type="project" />
                  </div>
                  <div className={styles.treeBranch}>
                    {pTasks.length === 0 ? (
                      <span className={pageStyles.muted}>
                        {isRoutinePattern(p.project_type) ? 'Belum ada aktivitas.' : 'Belum ada tugas.'}
                      </span>
                    ) : (
                      pTasks.map((t) => (
                        <div key={t.id} className={pageStyles.rowBetween}>
                          <Link
                            to={`/tasks/${t.id}`}
                            state={taskDetailState}
                            style={{ fontSize: 'var(--font-size-sm)', color: 'var(--color-text)', fontWeight: 'var(--font-weight-medium)' }}
                          >
                            {t.title}
                          </Link>
                          <div className={pageStyles.rowGap}>
                            <StatusBadge status={t.status} />
                            <span className={pageStyles.muted}>{t.progress_percent}%</span>
                          </div>
                        </div>
                      ))
                    )}
                  </div>
                </div>
              )
            })}
        </div>
      ) : (
        /* ================= BOARD VIEW ================= */
        <div className={tsStyles.boardGrid}>
          {[
            TASK_STATUS.DRAFT,
            TASK_STATUS.IN_PROGRESS,
            TASK_STATUS.REVISION,
            TASK_STATUS.SUBMITTED,
            TASK_STATUS.APPROVED,
          ].map((colStatus) => {
            const colTasks = scopedTasks.filter((t) => t.status === colStatus)
            return (
              <div
                key={colStatus}
                className={tsStyles.boardCol}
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
                  e.currentTarget.style.backgroundColor = ''
                  handleBoardDrop(e, colStatus)
                }}
              >
                <div className={tsStyles.boardColHeader}>
                  <StatusBadge status={colStatus} />
                  <span style={{ color: 'var(--color-text-secondary)' }}>{colTasks.length}</span>
                </div>
                {colTasks.map((t) => {
                  const projectName = !currentProject
                    ? t.project?.name || projects.find((p) => p.id === t.project_id)?.name
                    : null
                  return (
                  <div
                    key={t.id}
                    className={tsStyles.boardCard}
                    draggable
                    onDragStart={(e) => {
                      e.dataTransfer.setData('text/task-id', t.id)
                      e.dataTransfer.effectAllowed = 'move'
                    }}
                  >
                    <PriorityBadge priority={t.priority} />
                    {projectName && t.project_id && (
                      <Link to={`/projects/${t.project_id}`} className={tsStyles.boardCardProject}>
                        {projectName}
                      </Link>
                    )}
                    <Link
                      to={`/tasks/${t.id}`}
                      state={taskDetailState}
                      style={{ fontSize: 'var(--font-size-sm)', fontWeight: 'var(--font-weight-semibold)', color: 'var(--color-text)' }}
                    >
                      {t.title}
                    </Link>
                    <div className={pageStyles.rowBetween}>
                      <Avatar name={t.assignee?.nama_karyawan} size={24} />
                      <span className={pageStyles.muted}>{t.progress_percent}%</span>
                    </div>
                    <select
                      className={tsStyles.mobileStatusSelect}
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
              </div>
            )
          })}
        </div>
      )}

      {/* Modal Add Project */}
      <Modal
        open={projModalOpen}
        onClose={() => setProjModalOpen(false)}
        title="Tambah Proyek Baru"
        footer={
          <>
            <Button variant="ghost" onClick={() => setProjModalOpen(false)}>
              Batal
            </Button>
            <Button type="submit" form="space-proj-form" loading={savingProj}>
              Simpan Proyek
            </Button>
          </>
        }
      >
        <form id="space-proj-form" onSubmit={handleCreateProject} className={pageStyles.formGrid}>
          <div className={pageStyles.fullSpan}>
            <span
              style={{
                display: 'block',
                marginBottom: 8,
                fontSize: 'var(--font-size-xs)',
                fontWeight: 'var(--font-weight-semibold)',
                color: 'var(--color-text-secondary)',
              }}
            >
              Pola kerja project ini seperti apa? *
            </span>
            <PatternCards
              value={projForm.project_type}
              onChange={(v) => setProjForm((f) => ({ ...f, project_type: v }))}
            />
          </div>
          {roleName === ROLES.ADMIN && (
            <Select
              label="Unit"
              value={projForm.unit_id}
              onChange={(e) => {
                const nextUnit = e.target.value
                setProjForm((f) => ({ ...f, unit_id: nextUnit, code: '' }))
              }}
              required
            >
              <option value="">Pilih Unit</option>
              {units.map((u) => (
                <option key={u.id_unit} value={u.id_unit}>
                  {u.nama_unit}
                </option>
              ))}
            </Select>
          )}
          <Input
            label="Nama Proyek"
            value={projForm.name}
            onChange={(e) => setProjForm((f) => ({ ...f, name: e.target.value }))}
            required
          />
          <Input
            label={
              isRoutinePattern(projForm.project_type)
                ? 'Mulai Berlaku (awal periode)'
                : 'Tanggal Mulai'
            }
            type="date"
            value={projForm.start_date}
            onChange={(e) => setProjForm((f) => ({ ...f, start_date: e.target.value }))}
          />
          <Input
            label={
              isRoutinePattern(projForm.project_type)
                ? 'Tanggal Selesai (opsional)'
                : 'Tanggal Selesai'
            }
            type="date"
            value={projForm.end_date}
            onChange={(e) => setProjForm((f) => ({ ...f, end_date: e.target.value }))}
          />
          <Input
            label="Target Penyelesaian (%)"
            type="number"
            min="0"
            max="100"
            step="1"
            value={projForm.target_completion_percent}
            onChange={(e) =>
              setProjForm((f) => ({ ...f, target_completion_percent: e.target.value }))
            }
            required
          />
          <Input
            label="Progres Saat Ini (%)"
            type="number"
            min="0"
            max="100"
            step="1"
            value={projForm.current_progress_percent}
            onChange={(e) =>
              setProjForm((f) => ({ ...f, current_progress_percent: e.target.value }))
            }
          />
          <Select
            label="Status"
            value={projForm.status}
            onChange={(e) => setProjForm((f) => ({ ...f, status: e.target.value }))}
          >
            {Object.entries(PROJECT_STATUS_META).map(([k, v]) => (
              <option key={k} value={k}>
                {v.label}
              </option>
            ))}
          </Select>
        </form>
      </Modal>

      {/* Modal Edit Project */}
      <Modal
        open={editProjModalOpen}
        onClose={() => setEditProjModalOpen(false)}
        title="Ubah Proyek"
        footer={
          <>
            <Button variant="ghost" onClick={() => setEditProjModalOpen(false)}>
              Batal
            </Button>
            <Button type="submit" form="space-edit-proj-form" loading={savingEditProj}>
              Perbarui
            </Button>
          </>
        }
      >
        <form
          id="space-edit-proj-form"
          onSubmit={handleUpdateProject}
          className={pageStyles.formGrid}
        >
          <Input
            label="Nama Proyek"
            value={editProjForm.name}
            onChange={(e) => setEditProjForm((f) => ({ ...f, name: e.target.value }))}
            required
          />
          <Input
            label={
              isRoutinePattern(currentProject?.project_type)
                ? 'Mulai Berlaku (awal periode)'
                : 'Tanggal Mulai'
            }
            type="date"
            value={editProjForm.start_date}
            onChange={(e) => setEditProjForm((f) => ({ ...f, start_date: e.target.value }))}
          />
          <Input
            label={
              isRoutinePattern(currentProject?.project_type)
                ? 'Tanggal Selesai (opsional)'
                : 'Tanggal Selesai'
            }
            type="date"
            value={editProjForm.end_date}
            onChange={(e) => setEditProjForm((f) => ({ ...f, end_date: e.target.value }))}
          />
          <Input
            label="Target Penyelesaian (%)"
            type="number"
            min="0"
            max="100"
            step="1"
            value={editProjForm.target_completion_percent}
            onChange={(e) =>
              setEditProjForm((f) => ({ ...f, target_completion_percent: e.target.value }))
            }
            required
          />
          <Input
            label="Progres Saat Ini (%)"
            type="number"
            min="0"
            max="100"
            step="1"
            value={editProjForm.current_progress_percent}
            onChange={(e) =>
              setEditProjForm((f) => ({ ...f, current_progress_percent: e.target.value }))
            }
          />
          <Select
            label="Status"
            value={editProjForm.status}
            onChange={(e) => setEditProjForm((f) => ({ ...f, status: e.target.value }))}
          >
            {Object.entries(PROJECT_STATUS_META).map(([k, v]) => (
              <option key={k} value={k}>
                {v.label}
              </option>
            ))}
          </Select>
        </form>
      </Modal>

      {/* Modal Add Task */}
      <Modal
        open={taskModalOpen}
        onClose={() => setTaskModalOpen(false)}
        title="Tambah Tugas Baru"
        footer={
          <>
            <Button variant="ghost" onClick={() => setTaskModalOpen(false)}>
              Batal
            </Button>
            <Button type="submit" form="space-task-form" loading={savingTask}>
              {roleName !== ROLES.STAFF && taskForm.assignee_ids.length > 1
                ? `Simpan ${taskForm.assignee_ids.length} Tugas`
                : 'Simpan Tugas'}
            </Button>
          </>
        }
      >
        <form id="space-task-form" onSubmit={handleCreateTask} className={pageStyles.formGrid}>
          <div className={pageStyles.fullSpan}>
            <Select
              label="Proyek"
              value={taskForm.project_id}
              onChange={(e) =>
                setTaskForm((f) => ({ ...f, project_id: e.target.value, assignee_ids: [] }))
              }
              required
            >
              <option value="">Pilih Proyek</option>
              {scopedProjects.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.name}
                </option>
              ))}
            </Select>
          </div>
          <div className={pageStyles.fullSpan}>
            <Input
              label="Judul Tugas"
              value={taskForm.title}
              onChange={(e) => setTaskForm((f) => ({ ...f, title: e.target.value }))}
              required
            />
          </div>
          {roleName !== ROLES.STAFF && (
            <div className={pageStyles.fullSpan}>
              <MultiAssigneePicker
                label="Penanggung Jawab"
                members={unitMembers}
                value={taskForm.assignee_ids}
                onChange={(ids) => setTaskForm((f) => ({ ...f, assignee_ids: ids }))}
              />
            </div>
          )}
          <Select
            label="Prioritas"
            value={taskForm.priority}
            hint={prioritySuggestionHint(taskForm.start_date, taskForm.deadline)}
            onChange={(e) => setTaskForm((f) => ({ ...f, priority: e.target.value }))}
          >
            {Object.entries(PRIORITY_META).map(([k, v]) => (
              <option key={k} value={k}>
                {v.label}
              </option>
            ))}
          </Select>
          <Input
            label="Tanggal Mulai"
            type="date"
            value={taskForm.start_date}
            onChange={(e) => handleTaskDateChange('start_date', e.target.value)}
          />
          {!isRoutineProject && (
            <Input
              label="Deadline"
              type="date"
              min={taskForm.start_date || undefined}
              value={taskForm.deadline}
              onChange={(e) => handleTaskDateChange('deadline', e.target.value)}
            />
          )}
          <div className={pageStyles.fullSpan}>
            <Textarea
              label="Target"
              value={taskForm.target}
              onChange={(e) => setTaskForm((f) => ({ ...f, target: e.target.value }))}
            />
          </div>
        </form>
      </Modal>

      {/* Kelola Anggota Project (Admin / Kepala Unit) */}
      <Modal
        open={membersModalOpen}
        onClose={() => setMembersModalOpen(false)}
        title="Kelola Anggota Project"
        footer={
          <Button variant="ghost" onClick={() => setMembersModalOpen(false)}>
            Tutup
          </Button>
        }
      >
        <div className={pageStyles.stack}>
          <p className={pageStyles.muted} style={{ margin: 0 }}>
            Tambahkan Staff unit ini ke project agar dapat melihat dan mengerjakan task sesuai rolenya.
          </p>

          <form onSubmit={handleAddMember} className={pageStyles.formGrid}>
            <Select
              label="Staff"
              value={memberForm.user_id}
              onChange={(e) => setMemberForm((f) => ({ ...f, user_id: e.target.value }))}
              required
            >
              <option value="">Pilih Staff</option>
              {members
                .filter((m) => {
                  const inUnit = !currentProject?.unit_id || m.id_unit === currentProject.unit_id
                  const role = m.role?.nama_role || m.role
                  const isStaff = role === ROLES.STAFF
                  const already = projectMembers.some((pm) => pm.user_id === m.id_nik)
                  return inUnit && isStaff && !already
                })
                .map((m) => (
                  <option key={m.id_nik} value={m.id_nik}>
                    {m.nama_karyawan} ({m.id_nik})
                  </option>
                ))}
            </Select>
            <Select
              label="Role Anggota"
              value={memberForm.membership_role}
              onChange={(e) => setMemberForm((f) => ({ ...f, membership_role: e.target.value }))}
            >
              <option value="CONTRIBUTOR">Contributor (bisa lihat & buat/update task)</option>
              <option value="VIEWER">Viewer (hanya lihat)</option>
            </Select>
            <div className={pageStyles.fullSpan}>
              <Button type="submit" loading={savingMember} disabled={!memberForm.user_id}>
                Tambah Anggota
              </Button>
            </div>
          </form>

          <div style={{ borderTop: '1px solid var(--color-border)', paddingTop: 'var(--space-3)' }}>
            <strong style={{ fontSize: 'var(--font-size-sm)' }}>Anggota saat ini</strong>
            {projectMembers.length === 0 ? (
              <p className={pageStyles.muted} style={{ marginTop: 8 }}>Belum ada anggota project.</p>
            ) : (
              <div className={pageStyles.stack} style={{ marginTop: 10 }}>
                {projectMembers.map((pm) => (
                  <div
                    key={pm.id}
                    className={pageStyles.rowBetween}
                    style={{ gap: 8, alignItems: 'center', flexWrap: 'wrap' }}
                  >
                    <div>
                      <div style={{ fontSize: 'var(--font-size-sm)', fontWeight: 'var(--font-weight-semibold)' }}>
                        {pm.user?.nama_karyawan || pm.user_id}
                      </div>
                      <div className={pageStyles.muted}>
                        {pm.user?.id_nik || pm.user_id} · {pm.membership_role === 'CONTRIBUTOR' ? 'Contributor' : 'Viewer'}
                      </div>
                    </div>
                    <div className={pageStyles.rowGap}>
                      <select
                        value={pm.membership_role}
                        onChange={(e) => handleChangeMemberRole(pm.user_id, e.target.value)}
                        style={{
                          height: 30,
                          borderRadius: 8,
                          border: '1px solid var(--color-divider)',
                          padding: '0 8px',
                          fontSize: 'var(--font-size-xs)',
                        }}
                        aria-label={`Role ${pm.user?.nama_karyawan || pm.user_id}`}
                      >
                        <option value="CONTRIBUTOR">Contributor</option>
                        <option value="VIEWER">Viewer</option>
                      </select>
                      <Button size="sm" variant="ghost" onClick={() => handleRemoveMember(pm.user_id)}>
                        Hapus
                      </Button>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      </Modal>

      <Modal
        open={boardWarning.open}
        onClose={() => setBoardWarning({ open: false, title: '', message: '' })}
        title={boardWarning.title || 'Peringatan Status'}
        size="sm"
        footer={
          <Button onClick={() => setBoardWarning({ open: false, title: '', message: '' })}>
            Mengerti
          </Button>
        }
      >
        <p style={{ margin: 0, lineHeight: 1.6 }}>{boardWarning.message}</p>
      </Modal>

      {/* Langkah 2 (khusus project 🔁): pilih aktivitas dari template */}
      {templateProject && (
        <TemplateStepModal
          project={templateProject}
          unitId={templateProject.unit_id || undefined}
          onClose={() => setTemplateProject(null)}
          onCreated={() => {
            loadData()
            reloadTree?.()
          }}
        />
      )}
    </div>
  )
}
