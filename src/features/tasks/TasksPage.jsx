import { useCallback, useEffect, useState } from 'react'
import { Link, useLocation, useSearchParams } from 'react-router-dom'
import { Plus, Search } from 'lucide-react'
import { useAuth } from '@/app/providers/authContext'
import { ROLES } from '@/constants/roles'
import { isRoutinePattern } from '@/features/projects/patternMeta'
import {
  PRIORITY,
  PRIORITY_META,
  TASK_STATUS_META,
  WORK_MODE,
  WORK_MODE_LABELS,
} from '@/constants/statuses'
import { formatDate, formatMinutes } from '@/lib/format'
import { prioritySuggestionHint, suggestPriorityFromDates } from '@/lib/priority'
import { projectService, taskService, unitService, userService } from '@/services/api'
import { AlertBanner, EmptyState, LoadingSpinner, useToast } from '@/components/feedback'
import {
  Badge,
  Button,
  Input,
  Modal,
  MultiAssigneePicker,
  Pagination,
  PriorityBadge,
  Select,
  StatusBadge,
  Textarea,
} from '@/components/ui'
import { createTasksPerAssignee } from './createTasksPerAssignee'
import pageStyles from '@/styles/page.module.css'

const EMPTY_TASK_FORM = {
  project_id: '',
  assignee_ids: [],
  title: '',
  description: '',
  target: '',
  work_mode: WORK_MODE.PROJECT,
  priority: PRIORITY.MEDIUM,
  status: 'IN_PROGRESS',
  estimated_minutes: 60,
  start_date: '',
  deadline: '',
  reminder_note: '',
  subtasksText: '',
}

export default function TasksPage() {
  const { roleName } = useAuth()
  const toast = useToast()
  const location = useLocation()
  const [searchParams, setSearchParams] = useSearchParams()
  const taskDetailState = {
    from: location.pathname + location.search,
    fromLabel: 'Kembali ke Daftar Tugas',
  }

  const [tasks, setTasks] = useState([])
  const [meta, setMeta] = useState(null)
  const [projects, setProjects] = useState([])
  const [units, setUnits] = useState([])
  const [members, setMembers] = useState([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')

  const [filters, setFilters] = useState(() => ({
    search: searchParams.get('search') || '',
    unit_id: searchParams.get('unit_id') || '',
    project_id: searchParams.get('project_id') || '',
    status: searchParams.get('status') || '',
    work_mode: searchParams.get('work_mode') || '',
    priority: searchParams.get('priority') || '',
    overdue: searchParams.get('overdue') === 'true',
    page: 1,
  }))

  const [modalOpen, setModalOpen] = useState(() => searchParams.get('create') === '1')
  const [form, setForm] = useState(EMPTY_TASK_FORM)
  const [saving, setSaving] = useState(false)

  useEffect(() => {
    const loadDropdowns = async () => {
      try {
        const reqs = [projectService.list({ limit: 100 })]
        if (roleName === ROLES.ADMIN) {
          reqs.push(unitService.list({ limit: 100, is_active: true }))
        }
        if (roleName !== ROLES.STAFF) {
          reqs.push(userService.list({ limit: 100, is_active: true }))
        }
        const res = await Promise.all(reqs)
        const loadedProjects = res[0]?.items || []
        setProjects(loadedProjects)
        setForm((f) => {
          if (f.project_id || loadedProjects.length === 0) return f
          return {
            ...f,
            project_id: loadedProjects[0].id,
            work_mode: loadedProjects[0].project_type || f.work_mode,
          }
        })
        let idx = 1
        if (roleName === ROLES.ADMIN) {
          setUnits(res[idx]?.items || [])
          idx += 1
        }
        if (roleName !== ROLES.STAFF) {
          setMembers(res[idx]?.items || [])
        }
      } catch {
        // Dropdown opsional
      }
    }
    loadDropdowns()
  }, [roleName])

  const loadTasks = useCallback(async () => {
    setLoading(true)
    setError('')
    try {
      const params = { page: filters.page, limit: 12 }
      if (filters.search.trim()) params.search = filters.search.trim()
      if (roleName === ROLES.ADMIN && filters.unit_id) params.unit_id = filters.unit_id
      if (filters.project_id) params.project_id = filters.project_id
      if (filters.status) params.status = filters.status
      if (filters.work_mode) params.work_mode = filters.work_mode
      if (filters.priority) params.priority = filters.priority
      if (filters.overdue) params.overdue = true

      const res = await taskService.list(params)
      setTasks(res.items)
      setMeta(res.meta)
    } catch (err) {
      setError(err.userMessage || 'Gagal memuat daftar task')
    } finally {
      setLoading(false)
    }
  }, [filters, roleName])

  useEffect(() => {
    const id = setTimeout(loadTasks, 0)
    return () => clearTimeout(id)
  }, [loadTasks])

  const selectedProject = projects.find((p) => p.id === form.project_id)
  const eligibleMembers = selectedProject
    ? members.filter((m) => m.id_unit === selectedProject.unit_id)
    : members

  const handleOpenCreate = () => {
    const defaultProject = projects[0]
    setForm({
      ...EMPTY_TASK_FORM,
      project_id: filters.project_id || defaultProject?.id || '',
      work_mode: defaultProject?.project_type || WORK_MODE.PROJECT,
    })
    setModalOpen(true)
  }

  const handleCreateTask = async (e) => {
    e.preventDefault()
    setSaving(true)
    try {
      const subtasks = form.subtasksText
        .split('\n')
        .map((s) => s.trim())
        .filter(Boolean)
        .map((title, idx) => ({ title, sort_order: idx }))

      const basePayload = {
        project_id: form.project_id,
        title: form.title.trim(),
        description: form.description.trim() || null,
        target: form.target.trim() || null,
        work_mode: form.work_mode,
        priority: form.priority,
        status: form.status,
        estimated_minutes: Number(form.estimated_minutes) || 0,
        start_date: form.start_date || null,
        deadline: form.deadline || null,
        reminder_note: form.reminder_note.trim() || null,
        ...(subtasks.length > 0 ? { subtasks } : {}),
      }

      const { createdCount, failedIds, failedDetails } = await createTasksPerAssignee({
        assigneeIds: roleName !== ROLES.STAFF ? form.assignee_ids : [],
        members: eligibleMembers,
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
        setForm((f) => ({ ...f, assignee_ids: failedIds }))
        loadTasks()
        return
      }

      toast.success(
        createdCount > 1
          ? `${createdCount} tugas berhasil dibuat (1 tugas untuk masing-masing penanggung jawab)`
          : 'Tugas baru berhasil dibuat',
      )
      setModalOpen(false)
      loadTasks()
    } catch (err) {
      toast.error(err?.userMessage || err?.message || 'Gagal membuat tugas')
    } finally {
      setSaving(false)
    }
  }

  const handleStatusTab = (statusVal) => {
    const next = { ...filters, status: statusVal, overdue: false, page: 1 }
    setFilters(next)
    setSearchParams(statusVal ? { status: statusVal } : {})
  }

  const scopedProjects = filters.unit_id
    ? projects.filter((p) => p.unit_id === filters.unit_id)
    : projects

  const handleFormDateChange = (field, value) => {
    setForm((f) => {
      const next = { ...f, [field]: value }
      const suggested = suggestPriorityFromDates(next.start_date, next.deadline)
      return suggested ? { ...next, priority: suggested } : next
    })
  }

  return (
    <div className={pageStyles.page}>
      <div className={pageStyles.pageHeader}>
        <div>
          <h1 className={pageStyles.pageTitle}>Daftar Tugas</h1>
          <p className={pageStyles.pageSubtitle}>
            Satu task berkelanjutan lintas hari dengan checklist subtugas, worklog harian, dan riwayat progres.
          </p>
        </div>
        <div className={pageStyles.headerActions}>
          <Button onClick={handleOpenCreate} disabled={projects.length === 0}>
            <Plus size={16} /> Tambah Tugas
          </Button>
        </div>
      </div>

      <div className={pageStyles.tabBar}>
        <button
          type="button"
          className={[pageStyles.tabBtn, !filters.status && !filters.overdue ? pageStyles.tabBtnActive : ''].join(' ')}
          onClick={() => handleStatusTab('')}
        >
          Semua
        </button>
        {Object.entries(TASK_STATUS_META).map(([key, item]) => (
          <button
            key={key}
            type="button"
            className={[pageStyles.tabBtn, filters.status === key ? pageStyles.tabBtnActive : ''].join(' ')}
            onClick={() => handleStatusTab(key)}
          >
            {item.label}
          </button>
        ))}
        <button
          type="button"
          className={[pageStyles.tabBtn, filters.overdue ? pageStyles.tabBtnActive : ''].join(' ')}
          onClick={() => {
            setFilters((f) => ({ ...f, status: '', overdue: true, page: 1 }))
            setSearchParams({ overdue: 'true' })
          }}
        >
          Terlambat
        </button>
      </div>

      <div className={pageStyles.filterBar}>
        <Input
          label="Cari Tugas"
          placeholder="Judul atau target tugas..."
          leftIcon={<Search size={15} />}
          value={filters.search}
          onChange={(e) => setFilters((f) => ({ ...f, search: e.target.value, page: 1 }))}
        />
        {roleName === ROLES.ADMIN && (
          <Select
            label="Unit"
            value={filters.unit_id}
            onChange={(e) => {
              const nextUnit = e.target.value
              setFilters((f) => {
                const next = { ...f, unit_id: nextUnit, page: 1 }
                if (next.project_id) {
                  const nextProjects = nextUnit ? projects.filter((p) => p.unit_id === nextUnit) : projects
                  if (!nextProjects.some((p) => p.id === next.project_id)) next.project_id = ''
                }
                return next
              })
            }}
          >
            <option value="">Semua Unit</option>
            {units.map((u) => (
              <option key={u.id_unit} value={u.id_unit}>
                {u.nama_unit}
              </option>
            ))}
          </Select>
        )}
        <Select
          label="Proyek"
          value={filters.project_id}
          onChange={(e) => setFilters((f) => ({ ...f, project_id: e.target.value, page: 1 }))}
        >
          <option value="">{filters.unit_id ? 'Semua Proyek Unit' : 'Semua Proyek'}</option>
          {scopedProjects.map((p) => (
            <option key={p.id} value={p.id}>
              {p.name}
            </option>
          ))}
        </Select>
        <Select
          label="Jenis Pekerjaan"
          value={filters.work_mode}
          onChange={(e) => setFilters((f) => ({ ...f, work_mode: e.target.value, page: 1 }))}
        >
          <option value="">Semua Jenis</option>
          {Object.entries(WORK_MODE_LABELS).map(([k, v]) => (
            <option key={k} value={k}>
              {v}
            </option>
          ))}
        </Select>
        <Select
          label="Prioritas"
          value={filters.priority}
          onChange={(e) => setFilters((f) => ({ ...f, priority: e.target.value, page: 1 }))}
        >
          <option value="">Semua Prioritas</option>
          {Object.entries(PRIORITY_META).map(([k, v]) => (
            <option key={k} value={k}>
              {v.label}
            </option>
          ))}
        </Select>
      </div>

      {error && <AlertBanner message={error} onRetry={loadTasks} />}

      {loading ? (
        <LoadingSpinner label="Memuat daftar tugas..." />
      ) : tasks.length === 0 ? (
        <EmptyState
          title="Tidak ada tugas ditemukan"
          description="Coba ubah filter atau buat tugas baru pada proyek unit Anda."
          action={
            projects.length > 0 && (
              <Button onClick={handleOpenCreate}>
                <Plus size={16} /> Tambah Tugas
              </Button>
            )
          }
        />
      ) : (
        <>
          <div className={pageStyles.grid2}>
            {tasks.map((task) => {
              const actualMins = task.actual_minutes ?? task.actual_duration_minutes ?? 0
              return (
                <Link
                  key={task.id}
                  to={`/tasks/${task.id}`}
                  state={taskDetailState}
                  className={pageStyles.itemCard}
                  style={{ textDecoration: 'none', color: 'inherit' }}
                >
                  <div className={pageStyles.rowBetween}>
                    <div className={pageStyles.rowGap}>
                      <StatusBadge status={task.status} />
                      <PriorityBadge priority={task.priority} />
                    </div>
                    <Badge tone="primary" soft>
                      {WORK_MODE_LABELS[task.work_mode] || task.work_mode}
                    </Badge>
                  </div>

                  <div>
                    <h3 style={{ fontSize: 'var(--font-size-lg)', fontWeight: 'var(--font-weight-semibold)' }}>
                      {task.title}
                    </h3>
                    <span className={pageStyles.muted}>
                      {task.project?.name || '-'} · {task.unit?.nama_unit || '-'}
                    </span>
                  </div>

                  <div>
                    <div className={pageStyles.rowBetween} style={{ marginBottom: 4 }}>
                      <span className={pageStyles.muted}>Progress</span>
                      <span style={{ fontSize: 'var(--font-size-xs)', fontWeight: 'var(--font-weight-semibold)' }}>
                        {task.progress_percent}%
                      </span>
                    </div>
                    <div className={pageStyles.progressTrack}>
                      <div
                        className={pageStyles.progressFill}
                        style={{ width: `${task.progress_percent}%` }}
                      />
                    </div>
                  </div>

                  <div className={pageStyles.rowBetween}>
                    <span className={pageStyles.muted}>
                      PIC: <strong>{task.assignee?.nama_karyawan || 'Belum ditugaskan'}</strong>
                    </span>
                    <span className={pageStyles.muted}>
                      Deadline: {formatDate(task.deadline)} · Realisasi: {formatMinutes(actualMins)}
                    </span>
                  </div>
                </Link>
              )
            })}
          </div>
          <Pagination
            meta={meta}
            onPageChange={(page) => setFilters((f) => ({ ...f, page }))}
          />
        </>
      )}

      <Modal
        open={modalOpen}
        onClose={() => setModalOpen(false)}
        title="Buat Tugas Baru"
        size="lg"
        footer={
          <>
            <Button variant="ghost" onClick={() => setModalOpen(false)}>
              Batal
            </Button>
            <Button type="submit" form="create-task-form" loading={saving}>
              {roleName !== ROLES.STAFF && form.assignee_ids.length > 1
                ? `Simpan ${form.assignee_ids.length} Tugas`
                : 'Simpan Tugas'}
            </Button>
          </>
        }
      >
        <form id="create-task-form" onSubmit={handleCreateTask} className={pageStyles.formGrid}>
          <div className={pageStyles.fullSpan}>
            <Select
              label="Proyek"
              value={form.project_id}
              onChange={(e) => {
                const prj = projects.find((p) => p.id === e.target.value)
                setForm((f) => ({
                  ...f,
                  project_id: e.target.value,
                  work_mode: prj?.project_type || f.work_mode,
                  assignee_ids: [],
                }))
              }}
              hint={
                selectedProject && isRoutinePattern(selectedProject.project_type)
                  ? 'Proyek rutin: tugas ini bersifat tetap dan dicatat melalui worklog harian, tidak dibuat ulang setiap hari.'
                  : undefined
              }
              required
            >
              <option value="">Pilih Proyek</option>
              {projects.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.name} ({p.unit?.nama_unit || '-'})
                </option>
              ))}
            </Select>
          </div>

          {roleName !== ROLES.STAFF && (
            <div className={pageStyles.fullSpan}>
              <MultiAssigneePicker
                label="Penanggung Jawab (PIC)"
                members={eligibleMembers}
                value={form.assignee_ids}
                onChange={(ids) => setForm((f) => ({ ...f, assignee_ids: ids }))}
              />
            </div>
          )}

          <div className={pageStyles.fullSpan}>
            <Input
              label="Judul Tugas"
              placeholder="Contoh: Membuat halaman beranda"
              value={form.title}
              onChange={(e) => setForm((f) => ({ ...f, title: e.target.value }))}
              required
            />
          </div>

          <Select
            label="Jenis Pekerjaan"
            value={form.work_mode}
            onChange={(e) => setForm((f) => ({ ...f, work_mode: e.target.value }))}
          >
            {Object.entries(WORK_MODE_LABELS).map(([k, v]) => (
              <option key={k} value={k}>
                {v}
              </option>
            ))}
          </Select>

          <Select
            label="Prioritas"
            value={form.priority}
            hint={prioritySuggestionHint(form.start_date, form.deadline)}
            onChange={(e) => setForm((f) => ({ ...f, priority: e.target.value }))}
          >
            {Object.entries(PRIORITY_META).map(([k, v]) => (
              <option key={k} value={k}>
                {v.label}
              </option>
            ))}
          </Select>

          <Select
            label="Status Awal"
            value={form.status}
            onChange={(e) => setForm((f) => ({ ...f, status: e.target.value }))}
          >
            <option value="DRAFT">Draf</option>
            <option value="IN_PROGRESS">Sedang Dikerjakan</option>
          </Select>

          <Input
            label="Estimasi Durasi (menit)"
            type="number"
            min={0}
            value={form.estimated_minutes}
            onChange={(e) => setForm((f) => ({ ...f, estimated_minutes: e.target.value }))}
          />

          <Input
            label="Tanggal Mulai"
            type="date"
            value={form.start_date}
            onChange={(e) => handleFormDateChange('start_date', e.target.value)}
          />

          <Input
            label="Deadline"
            type="date"
            min={form.start_date || undefined}
            value={form.deadline}
            onChange={(e) => handleFormDateChange('deadline', e.target.value)}
          />

          <div className={pageStyles.fullSpan}>
            <Textarea
              label="Target Pekerjaan"
              placeholder="Hasil atau indikator selesai yang diharapkan"
              value={form.target}
              onChange={(e) => setForm((f) => ({ ...f, target: e.target.value }))}
            />
          </div>

          <div className={pageStyles.fullSpan}>
            <Textarea
              label="Deskripsi"
              value={form.description}
              onChange={(e) => setForm((f) => ({ ...f, description: e.target.value }))}
            />
          </div>

          <div className={pageStyles.fullSpan}>
            <Textarea
              label="Daftar Subtask / Rincian Awal (1 baris per item)"
              placeholder={'Contoh:\nMembuat kartu ringkasan\nMenghubungkan data beranda'}
              value={form.subtasksText}
              onChange={(e) => setForm((f) => ({ ...f, subtasksText: e.target.value }))}
            />
          </div>
        </form>
      </Modal>
    </div>
  )
}
