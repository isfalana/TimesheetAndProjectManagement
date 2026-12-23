import { useCallback, useEffect, useState } from 'react'
import { Link, useLocation, useNavigate } from 'react-router-dom'
import { ArrowLeft, Edit2, Play, Plus, Trash2 } from 'lucide-react'
import { useAuth } from '@/app/providers/authContext'
import { ROLES } from '@/constants/roles'
import {
  TEMPLATE_FREQUENCY,
  TEMPLATE_FREQUENCY_LABELS,
} from '@/constants/statuses'
import { formatMinutes } from '@/lib/format'
import { projectService, templateService, unitService, userService } from '@/services/api'
import { AlertBanner, EmptyState, LoadingSpinner, useToast } from '@/components/feedback'
import {
  Badge,
  Button,
  Card,
  ConfirmDialog,
  Input,
  Modal,
  MultiAssigneePicker,
  Select,
  Textarea,
} from '@/components/ui'
import { createTasksPerAssignee } from '@/features/tasks/createTasksPerAssignee'
import pageStyles from '@/styles/page.module.css'

const EMPTY_FORM = {
  unit_id: '',
  name: '',
  description: '',
  default_target: '',
  default_duration_minutes: 60,
  frequency: TEMPLATE_FREQUENCY.DAILY,
  is_active: true,
}

/** Project yang boleh memakai template: template unit hanya untuk unit yang sama. */
function projectsForTemplate(template, projects) {
  if (!template?.unit_id) return projects
  return projects.filter((p) => p.unit_id === template.unit_id)
}

export default function TemplatesPage() {
  const { user, roleName } = useAuth()
  const toast = useToast()
  const navigate = useNavigate()
  const location = useLocation()
  const taskDetailState = {
    from: location.pathname + location.search,
    fromLabel: 'Kembali ke Templates',
  }
  const canManage = roleName === ROLES.ADMIN || roleName === ROLES.KEPALA_UNIT

  const [templates, setTemplates] = useState([])
  const [projects, setProjects] = useState([])
  const [units, setUnits] = useState([])
  const [members, setMembers] = useState([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')

  const [modalOpen, setModalOpen] = useState(false)
  const [editing, setEditing] = useState(null)
  const [form, setForm] = useState(EMPTY_FORM)
  const [saving, setSaving] = useState(false)

  const [useModal, setUseModal] = useState({ open: false, template: null })
  const [useForm, setUseForm] = useState({
    project_id: '',
    assignee_ids: [],
    title: '',
    deadline: '',
  })
  const [creatingTask, setCreatingTask] = useState(false)

  const [deleteTarget, setDeleteTarget] = useState(null)
  const [deleting, setDeleting] = useState(false)

  const loadData = useCallback(async () => {
    setLoading(true)
    setError('')
    try {
      const reqs = [
        templateService.list({ limit: 100, include_global: true }),
        projectService.list({ limit: 100 }),
      ]
      if (roleName === ROLES.ADMIN) {
        reqs.push(unitService.list({ limit: 100, is_active: true }))
      }
      if (roleName !== ROLES.STAFF) {
        reqs.push(userService.list({ limit: 100, is_active: true }))
      }
      const res = await Promise.all(reqs)
      setTemplates(res[0]?.items || [])
      setProjects(res[1]?.items || [])
      let idx = 2
      if (roleName === ROLES.ADMIN) {
        setUnits(res[idx]?.items || [])
        idx += 1
      }
      if (roleName !== ROLES.STAFF) {
        setMembers(res[idx]?.items || [])
      }
    } catch (err) {
      setError(err.userMessage || 'Gagal memuat template aktivitas')
    } finally {
      setLoading(false)
    }
  }, [roleName])

  useEffect(() => {
    const id = setTimeout(loadData, 0)
    return () => clearTimeout(id)
  }, [loadData])

  const openCreate = () => {
    setEditing(null)
    setForm({
      ...EMPTY_FORM,
      unit_id: roleName === ROLES.ADMIN ? '' : user?.id_unit || '',
    })
    setModalOpen(true)
  }

  const openEdit = (t) => {
    setEditing(t)
    setForm({
      unit_id: t.unit_id || '',
      name: t.name || '',
      description: t.description || '',
      default_target: t.default_target || '',
      default_duration_minutes: t.default_duration_minutes || 60,
      frequency: t.frequency || TEMPLATE_FREQUENCY.DAILY,
      is_active: t.is_active ?? true,
    })
    setModalOpen(true)
  }

  const handleSave = async (e) => {
    e.preventDefault()
    setSaving(true)
    try {
      const payload = {
        unit_id: form.unit_id || null,
        name: form.name.trim(),
        description: form.description.trim() || null,
        default_target: form.default_target.trim() || null,
        default_duration_minutes: Number(form.default_duration_minutes) || 60,
        frequency: form.frequency,
        is_active: Boolean(form.is_active),
      }
      if (editing) {
        await templateService.update(editing.id, payload)
        toast.success('Template berhasil diperbarui')
      } else {
        await templateService.create(payload)
        toast.success('Template berhasil dibuat')
      }
      setModalOpen(false)
      loadData()
    } catch (err) {
      toast.error(err?.userMessage || err?.message || 'Gagal membuat tugas dari template')
    } finally {
      setSaving(false)
    }
  }

  const handleDelete = async () => {
    if (!deleteTarget) return
    setDeleting(true)
    try {
      await templateService.remove(deleteTarget.id)
      toast.success('Template dihapus')
      setDeleteTarget(null)
      loadData()
    } catch (err) {
      toast.error(err.userMessage)
    } finally {
      setDeleting(false)
    }
  }

  const openUseTemplate = (tpl) => {
    const eligible = projectsForTemplate(tpl, projects)
    setUseForm({
      project_id: eligible[0]?.id || '',
      assignee_ids: [],
      title: tpl.name,
      deadline: '',
    })
    setUseModal({ open: true, template: tpl })
  }

  const selectedUseProject = projects.find((p) => p.id === useForm.project_id)
  const eligibleUseMembers = selectedUseProject
    ? members.filter((m) => m.id_unit === selectedUseProject.unit_id)
    : members

  const handleCreateFromTemplate = async (e) => {
    e.preventDefault()
    if (!useModal.template) return
    setCreatingTask(true)
    try {
      const { createdCount, createdTasks, failedIds, failedDetails } = await createTasksPerAssignee({
        assigneeIds: roleName !== ROLES.STAFF ? useForm.assignee_ids : [],
        members: eligibleUseMembers,
        createBulk: ({ assignee_ids, client_request_id }) =>
          templateService.createTasksBulk(useModal.template.id, {
            project_id: useForm.project_id,
            title: useForm.title.trim() || undefined,
            deadline: useForm.deadline || null,
            assignee_ids,
            client_request_id,
          }),
        createOne: (assigneeId) =>
          templateService.createTask(useModal.template.id, {
            project_id: useForm.project_id,
            title: useForm.title.trim() || undefined,
            deadline: useForm.deadline || null,
            ...(assigneeId ? { assignee_id: assigneeId } : {}),
          }),
      })

      if (failedIds.length > 0) {
        toast.warning(
          `${createdCount} tugas berhasil dibuat, ${failedIds.length} gagal (${failedDetails[0].name}: ${failedDetails[0].message})`,
        )
        setUseForm((f) => ({ ...f, assignee_ids: failedIds }))
        return
      }

      toast.success(
        createdCount > 1
          ? `${createdCount} tugas berhasil dibuat dari template (1 tugas per penanggung jawab)`
          : 'Tugas berhasil dibuat dari template',
      )
      setUseModal({ open: false, template: null })
      if (createdCount === 1 && createdTasks[0]?.id) {
        navigate(`/tasks/${createdTasks[0].id}`, { state: taskDetailState })
      } else {
        navigate(`/tasks?project_id=${useForm.project_id}`)
      }
    } catch (err) {
      toast.error(err.userMessage)
    } finally {
      setCreatingTask(false)
    }
  }

  return (
    <div className={pageStyles.page}>
      {roleName === ROLES.ADMIN && (
        <Link
          to="/master"
          style={{
            display: 'inline-flex',
            alignItems: 'center',
            gap: 6,
            fontSize: 'var(--font-size-sm)',
            marginBottom: 8,
            width: 'fit-content',
          }}
        >
          <ArrowLeft size={15} /> Kembali ke Master Data
        </Link>
      )}
      <div className={pageStyles.pageHeader}>
        <div>
          <h1 className={pageStyles.pageTitle}>Template Aktivitas Rutin</h1>
          <p className={pageStyles.pageSubtitle}>
            Konfigurasi template kegiatan rutin untuk membuat tugas. Tugas dibuat sekali,
            lalu pencatatan harian dilakukan lewat worklog.
          </p>
        </div>
        {canManage && (
          <Button onClick={openCreate}>
            <Plus size={16} /> Tambah Template
          </Button>
        )}
      </div>

      {error && <AlertBanner message={error} onRetry={loadData} />}

      {loading ? (
        <LoadingSpinner label="Memuat template..." />
      ) : templates.length === 0 ? (
        <EmptyState
          title="Belum ada template"
          description="Tambahkan template aktivitas rutin untuk unit Anda."
        />
      ) : (
        <div className={pageStyles.grid3}>
          {templates.map((tpl) => {
            const canManageTemplate =
              roleName === ROLES.ADMIN || tpl.unit_id === user?.id_unit
            return (
              <Card key={tpl.id}>
                <div className={pageStyles.stack}>
                  <div className={pageStyles.rowBetween}>
                    <Badge tone="primary" soft>
                      {TEMPLATE_FREQUENCY_LABELS[tpl.frequency] || tpl.frequency}
                    </Badge>
                    <Badge tone={tpl.unit_id ? 'info' : 'secondary'} soft>
                      {tpl.unit?.nama_unit || 'Semua Unit'}
                    </Badge>
                  </div>

                  <div>
                    <h3 style={{ fontSize: 'var(--font-size-lg)', fontWeight: 'var(--font-weight-semibold)' }}>
                      {tpl.name}
                    </h3>
                    <span className={pageStyles.muted}>
                      Estimasi default: {formatMinutes(tpl.default_duration_minutes)}
                    </span>
                  </div>

                  {tpl.description && (
                    <p style={{ fontSize: 'var(--font-size-sm)', color: 'var(--color-text-secondary)' }}>
                      {tpl.description}
                    </p>
                  )}

                  <div
                    className={pageStyles.rowBetween}
                    style={{ borderTop: '1px solid var(--color-border)', paddingTop: 'var(--space-3)' }}
                  >
                    {(roleName === ROLES.ADMIN || !tpl.unit_id || tpl.unit_id === user?.id_unit) ? (
                      <Button
                        size="sm"
                        variant="secondary"
                        onClick={() => openUseTemplate(tpl)}
                        disabled={projectsForTemplate(tpl, projects).length === 0}
                      >
                        <Play size={14} /> Pakai Template
                      </Button>
                    ) : (
                      <span className={pageStyles.muted} style={{ fontSize: 'var(--font-size-xs)' }}>
                        Template unit lain
                      </span>
                    )}

                    {canManage && canManageTemplate && (
                      <div className={pageStyles.rowGap}>
                        <Button size="sm" variant="ghost" onClick={() => openEdit(tpl)}>
                          <Edit2 size={14} />
                        </Button>
                        <Button size="sm" variant="ghost" onClick={() => setDeleteTarget(tpl)}>
                          <Trash2 size={14} style={{ color: 'var(--color-error)' }} />
                        </Button>
                      </div>
                    )}
                  </div>
                </div>
              </Card>
            )
          })}
        </div>
      )}

      <Modal
        open={modalOpen}
        onClose={() => setModalOpen(false)}
        title={editing ? 'Perbarui Template' : 'Tambah Template Baru'}
        footer={
          <>
            <Button variant="ghost" onClick={() => setModalOpen(false)}>
              Batal
            </Button>
            <Button type="submit" form="template-form" loading={saving}>
              Simpan
            </Button>
          </>
        }
      >
        <form id="template-form" onSubmit={handleSave} className={pageStyles.stack}>
          {roleName === ROLES.ADMIN && (
            <Select
              label="Cakupan Unit"
              value={form.unit_id}
              onChange={(e) => setForm((f) => ({ ...f, unit_id: e.target.value }))}
            >
              <option value="">Semua Unit</option>
              {units.map((u) => (
                <option key={u.id_unit} value={u.id_unit}>
                  {u.nama_unit}
                </option>
              ))}
            </Select>
          )}
          <Input
            label="Nama Template"
            value={form.name}
            onChange={(e) => setForm((f) => ({ ...f, name: e.target.value }))}
            required
          />
          <Select
            label="Frekuensi"
            value={form.frequency}
            onChange={(e) => setForm((f) => ({ ...f, frequency: e.target.value }))}
          >
            {Object.entries(TEMPLATE_FREQUENCY_LABELS).map(([k, v]) => (
              <option key={k} value={k}>
                {v}
              </option>
            ))}
          </Select>
          <Input
            label="Estimasi Durasi Default (menit)"
            type="number"
            min={1}
            max={1440}
            value={form.default_duration_minutes}
            onChange={(e) =>
              setForm((f) => ({ ...f, default_duration_minutes: e.target.value }))
            }
            required
          />
          <Textarea
            label="Target Default"
            value={form.default_target}
            onChange={(e) => setForm((f) => ({ ...f, default_target: e.target.value }))}
          />
          <Textarea
            label="Deskripsi"
            value={form.description}
            onChange={(e) => setForm((f) => ({ ...f, description: e.target.value }))}
          />
        </form>
      </Modal>

      <Modal
        open={useModal.open}
        onClose={() => setUseModal({ open: false, template: null })}
        title={`Buat Tugas dari "${useModal.template?.name || ''}"`}
        footer={
          <>
            <Button variant="ghost" onClick={() => setUseModal({ open: false, template: null })}>
              Batal
            </Button>
            <Button type="submit" form="use-tpl-form" loading={creatingTask}>
              {roleName !== ROLES.STAFF && useForm.assignee_ids.length > 1
                ? `Buat ${useForm.assignee_ids.length} Tugas`
                : 'Buat Tugas'}
            </Button>
          </>
        }
      >
        <form id="use-tpl-form" onSubmit={handleCreateFromTemplate} className={pageStyles.stack}>
          <Select
            label="Proyek Tujuan"
            value={useForm.project_id}
            onChange={(e) =>
              setUseForm((f) => ({ ...f, project_id: e.target.value, assignee_ids: [] }))
            }
            required
          >
            <option value="">Pilih Proyek</option>
            {projectsForTemplate(useModal.template, projects).map((p) => (
              <option key={p.id} value={p.id}>
                {p.name}
              </option>
            ))}
          </Select>
          {roleName !== ROLES.STAFF && (
            <MultiAssigneePicker
              label="Penanggung Jawab (PIC)"
              members={eligibleUseMembers}
              value={useForm.assignee_ids}
              onChange={(ids) => setUseForm((f) => ({ ...f, assignee_ids: ids }))}
            />
          )}
          <Input
            label="Judul Tugas"
            value={useForm.title}
            onChange={(e) => setUseForm((f) => ({ ...f, title: e.target.value }))}
            required
          />
          <Input
            label="Deadline (Opsional)"
            type="date"
            value={useForm.deadline}
            onChange={(e) => setUseForm((f) => ({ ...f, deadline: e.target.value }))}
          />
        </form>
      </Modal>

      <ConfirmDialog
        open={Boolean(deleteTarget)}
        onClose={() => setDeleteTarget(null)}
        onConfirm={handleDelete}
        loading={deleting}
        title="Hapus Template"
        message={`Hapus template "${deleteTarget?.name}"?`}
        confirmLabel="Hapus"
      />
    </div>
  )
}
