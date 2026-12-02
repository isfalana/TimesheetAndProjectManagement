import { useCallback, useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { Edit2, FolderPlus, Search, Trash2 } from 'lucide-react'
import { useAuth } from '@/app/providers/authContext'
import { ROLES } from '@/constants/roles'
import {
  PROJECT_STATUS,
  PROJECT_STATUS_META,
  WORK_MODE,
} from '@/constants/statuses'
import { formatDate } from '@/lib/format'
import { projectService, unitService } from '@/services/api'
import { AlertBanner, EmptyState, LoadingSpinner, useToast } from '@/components/feedback'
import {
  Badge,
  Button,
  Card,
  ConfirmDialog,
  Input,
  Modal,
  Pagination,
  Select,
  StatusBadge,
  Textarea,
} from '@/components/ui'
import pageStyles from '@/styles/page.module.css'
import TemplateStepModal from './TemplateStepModal'
import { PatternCards, PatternSegmented } from './ProjectPattern'
import {
  PATTERN_META,
  isRoutinePattern,
  normalizePattern,
  patternMeta,
} from './patternMeta'
import patternStyles from './ProjectPattern.module.css'

const EMPTY_FORM = {
  unit_id: '',
  name: '',
  code: '',
  description: '',
  project_type: WORK_MODE.PROJECT,
  target: '',
  start_date: '',
  deadline: '',
  status: PROJECT_STATUS.ACTIVE,
}

export default function ProjectsPage() {
  const { user, roleName } = useAuth()
  const toast = useToast()
  const canManage = roleName === ROLES.ADMIN || roleName === ROLES.KEPALA_UNIT

  const [projects, setProjects] = useState([])
  const [meta, setMeta] = useState(null)
  const [units, setUnits] = useState([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')

  const [filters, setFilters] = useState({
    search: '',
    unit_id: '',
    status: '',
    project_type: '',
    page: 1,
  })

  const [modalOpen, setModalOpen] = useState(false)
  const [editing, setEditing] = useState(null)
  const [form, setForm] = useState(EMPTY_FORM)
  const [saving, setSaving] = useState(false)

  const [deleteTarget, setDeleteTarget] = useState(null)
  const [deleting, setDeleting] = useState(false)

  // Langkah 2 (khusus project 🔁 Rutin): pilih template aktivitas
  const [templateProject, setTemplateProject] = useState(null)

  useEffect(() => {
    if (roleName === ROLES.ADMIN) {
      unitService.list({ limit: 100, is_active: true }).then((r) => setUnits(r.items || [])).catch(() => {})
    }
  }, [roleName])

  const loadProjects = useCallback(async () => {
    setLoading(true)
    setError('')
    try {
      const params = { page: filters.page, limit: 12 }
      if (filters.search.trim()) params.search = filters.search.trim()
      if (roleName === ROLES.ADMIN && filters.unit_id) params.unit_id = filters.unit_id
      if (filters.status) params.status = filters.status
      if (filters.project_type) params.project_type = filters.project_type
      const res = await projectService.list(params)
      setProjects(res.items)
      setMeta(res.meta)
    } catch (err) {
      setError(err.userMessage || 'Gagal memuat daftar project')
    } finally {
      setLoading(false)
    }
  }, [filters, roleName])

  useEffect(() => {
    const id = setTimeout(loadProjects, 0)
    return () => clearTimeout(id)
  }, [loadProjects])

  const openCreate = () => {
    setEditing(null)
    setForm({
      ...EMPTY_FORM,
      unit_id: user?.id_unit || units[0]?.id_unit || '',
    })
    setModalOpen(true)
  }

  const openEdit = (p) => {
    setEditing(p)
    setForm({
      unit_id: p.unit_id || '',
      name: p.name || '',
      code: p.code || '',
      description: p.description || '',
      project_type: normalizePattern(p.project_type),
      target: p.target || '',
      start_date: p.start_date ? String(p.start_date).slice(0, 10) : '',
      deadline: p.deadline ? String(p.deadline).slice(0, 10) : '',
      status: p.status || PROJECT_STATUS.ACTIVE,
    })
    setModalOpen(true)
  }

  const handleSubmit = async (e) => {
    e.preventDefault()
    const pattern = normalizePattern(form.project_type)
    setSaving(true)
    try {
      const payload = {
        name: form.name.trim(),
        code: form.code.trim() || null,
        description: form.description.trim() || null,
        project_type: pattern,
        // Project 🔁 Rutin: tanpa deadline & target akhir
        target: pattern === WORK_MODE.ROUTINE ? null : form.target.trim() || null,
        start_date: form.start_date || null,
        deadline: pattern === WORK_MODE.ROUTINE ? null : form.deadline || null,
        status: form.status,
      }
      if (!editing && roleName === ROLES.ADMIN && form.unit_id) {
        payload.unit_id = form.unit_id
      }
      if (editing) {
        await projectService.update(editing.id, payload)
        toast.success('Project berhasil diperbarui')
        setModalOpen(false)
      } else {
        const created = await projectService.create(payload)
        toast.success('Project baru berhasil dibuat')
        setModalOpen(false)
        if (pattern === WORK_MODE.ROUTINE && created?.id) {
          // Lanjut ke Langkah 2: pilih aktivitas rutin dari template
          setTemplateProject({
            id: created.id,
            name: created.name || payload.name,
            unit_id: created.unit_id || payload.unit_id || null,
          })
        }
      }
      loadProjects()
    } catch (err) {
      toast.error(err.userMessage)
    } finally {
      setSaving(false)
    }
  }

  const handleDelete = async () => {
    if (!deleteTarget) return
    setDeleting(true)
    try {
      await projectService.remove(deleteTarget.id)
      toast.success('Project berhasil dihapus')
      setDeleteTarget(null)
      loadProjects()
    } catch (err) {
      toast.error(err.userMessage)
    } finally {
      setDeleting(false)
    }
  }

  return (
    <div className={pageStyles.page}>
      <div className={pageStyles.pageHeader}>
        <div>
          <h1 className={pageStyles.pageTitle}>Projects</h1>
          <p className={pageStyles.pageSubtitle}>
            Kelompok pekerjaan berbasis proyek maupun aktivitas rutin per unit kerja.
          </p>
        </div>
        {canManage && (
          <Button onClick={openCreate}>
            <FolderPlus size={16} /> Tambah Project
          </Button>
        )}
      </div>

      <div className={pageStyles.filterBar}>
        <Input
          label="Cari Project"
          placeholder="Nama atau kode project..."
          leftIcon={<Search size={15} />}
          value={filters.search}
          onChange={(e) => setFilters((f) => ({ ...f, search: e.target.value, page: 1 }))}
        />
        {roleName === ROLES.ADMIN && (
          <Select
            label="Unit"
            value={filters.unit_id}
            onChange={(e) => setFilters((f) => ({ ...f, unit_id: e.target.value, page: 1 }))}
          >
            <option value="">Semua Unit</option>
            {units.map((u) => (
              <option key={u.id_unit} value={u.id_unit}>
                {u.nama_unit}
              </option>
            ))}
          </Select>
        )}
        <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
          <span
            style={{
              fontSize: 'var(--font-size-xs)',
              fontWeight: 600,
              color: 'var(--color-text-secondary)',
            }}
          >
            Pola Kerja
          </span>
          <PatternSegmented
            value={filters.project_type}
            onChange={(v) => setFilters((f) => ({ ...f, project_type: v, page: 1 }))}
          />
        </div>
        <Select
          label="Status"
          value={filters.status}
          onChange={(e) => setFilters((f) => ({ ...f, status: e.target.value, page: 1 }))}
        >
          <option value="">Semua Status</option>
          {Object.entries(PROJECT_STATUS_META).map(([k, v]) => (
            <option key={k} value={k}>
              {v.label}
            </option>
          ))}
        </Select>
      </div>

      {error && <AlertBanner message={error} onRetry={loadProjects} />}

      {loading ? (
        <LoadingSpinner label="Memuat daftar project..." />
      ) : projects.length === 0 ? (
        <EmptyState
          title={
            filters.project_type
              ? `Belum ada project pola ${patternMeta(filters.project_type).shortLabel.toLowerCase()}`
              : 'Belum ada project'
          }
          description={
            isRoutinePattern(filters.project_type)
              ? 'Belum ada kegiatan rutin. Buat project rutin lalu isi dengan aktivitas dari template.'
              : 'Belum ada project yang sesuai filter.'
          }
          action={
            canManage && (
              <Button onClick={openCreate}>
                <FolderPlus size={16} /> Buat Project Pertama
              </Button>
            )
          }
        />
      ) : (
        <>
          <div className={pageStyles.grid3}>
            {projects.map((p) => {
              const meta = patternMeta(p.project_type)
              const isRoutine = isRoutinePattern(p.project_type)
              return (
                <Card key={p.id}>
                  <div className={pageStyles.stack}>
                    <div className={pageStyles.rowBetween}>
                      <StatusBadge status={p.status} type="project" />
                      <Badge tone={isRoutine ? 'info' : 'primary'} soft>
                        {meta.icon} {meta.shortLabel}
                      </Badge>
                    </div>

                    <div>
                      <h3 style={{ fontSize: 'var(--font-size-lg)', fontWeight: 600 }}>
                        {p.name}
                      </h3>
                      <span className={pageStyles.muted}>
                        {p.code ? `${p.code} · ` : ''}
                        {p.unit?.nama_unit || '-'}
                      </span>
                    </div>

                    {p.description && (
                      <p
                        style={{
                          fontSize: 'var(--font-size-sm)',
                          color: 'var(--color-text-secondary)',
                        }}
                      >
                        {p.description}
                      </p>
                    )}

                    <div className={pageStyles.rowBetween}>
                      {isRoutine ? (
                        <>
                          <span className={pageStyles.muted}>
                            <strong>{p.stats?.total_tasks ?? 0}</strong> aktivitas
                            {typeof p.stats?.by_status?.APPROVED === 'number' && (
                              <> · {p.stats.by_status.APPROVED} selesai</>
                            )}
                          </span>
                          <span className={pageStyles.muted}>
                            {PATTERN_META.ROUTINE.icon} Tanpa deadline
                          </span>
                        </>
                      ) : (
                        <>
                          <span className={pageStyles.muted}>
                            Deadline: {formatDate(p.deadline)}
                          </span>
                          <span className={pageStyles.muted}>
                            Task: <strong>{p.stats?.total_tasks ?? 0}</strong>
                            {p.stats?.overdue_tasks > 0 && (
                              <span style={{ color: 'var(--color-error)' }}>
                                {' '}
                                ({p.stats.overdue_tasks} terlambat)
                              </span>
                            )}
                          </span>
                        </>
                      )}
                    </div>

                  <div
                    className={pageStyles.rowBetween}
                    style={{
                      borderTop: '1px solid var(--color-border)',
                      paddingTop: 'var(--space-3)',
                    }}
                  >
                    <Link
                      to={`/projects/${p.id}`}
                      style={{ fontSize: 'var(--font-size-xs)', fontWeight: 600 }}
                    >
                      Buka Space Project &gt;&gt;
                    </Link>
                    {canManage && (
                      <div className={pageStyles.rowGap}>
                        <Button
                          size="sm"
                          variant="ghost"
                          onClick={() => openEdit(p)}
                          aria-label={`Edit ${p.name}`}
                        >
                          <Edit2 size={14} />
                        </Button>
                        <Button
                          size="sm"
                          variant="ghost"
                          onClick={() => setDeleteTarget(p)}
                          aria-label={`Hapus ${p.name}`}
                        >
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
          <Pagination
            meta={meta}
            onPageChange={(page) => setFilters((f) => ({ ...f, page }))}
          />
        </>
      )}

      <Modal
        open={modalOpen}
        onClose={() => setModalOpen(false)}
        title={editing ? 'Perbarui Project' : 'Buat Project Baru'}
        size="md"
        footer={
          <>
            <Button variant="ghost" onClick={() => setModalOpen(false)}>
              Batal
            </Button>
            <Button type="submit" form="project-form" loading={saving}>
              {editing ? 'Perbarui' : 'Simpan Project'}
            </Button>
          </>
        }
      >
        <form id="project-form" onSubmit={handleSubmit} className={pageStyles.formGrid}>
          {!editing && (
            <div className={pageStyles.fullSpan}>
              <span
                style={{
                  display: 'block',
                  marginBottom: 8,
                  fontSize: 'var(--font-size-xs)',
                  fontWeight: 600,
                  color: 'var(--color-text-secondary)',
                }}
              >
                Pola kerja project ini seperti apa? *
              </span>
              <PatternCards
                value={form.project_type}
                onChange={(v) => setForm((f) => ({ ...f, project_type: v }))}
              />
            </div>
          )}
          {editing && (
            <div className={pageStyles.fullSpan}>
              <span
                style={{
                  display: 'block',
                  marginBottom: 6,
                  fontSize: 'var(--font-size-xs)',
                  fontWeight: 600,
                  color: 'var(--color-text-secondary)',
                }}
              >
                Pola Kerja
              </span>
              <Badge tone={isRoutinePattern(form.project_type) ? 'info' : 'primary'} soft>
                {patternMeta(form.project_type).icon} {patternMeta(form.project_type).name}
              </Badge>
              <p className={patternStyles.patternHint} style={{ marginTop: 6 }}>
                Pola kerja tidak dapat diubah setelah project dibuat.
              </p>
            </div>
          )}
          {!editing && roleName === ROLES.ADMIN && (
            <Select
              label="Unit Kerja"
              value={form.unit_id}
              onChange={(e) => setForm((f) => ({ ...f, unit_id: e.target.value }))}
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
            label="Nama Project"
            value={form.name}
            onChange={(e) => setForm((f) => ({ ...f, name: e.target.value }))}
            required
          />
          <Input
            label="Kode Project"
            placeholder="Contoh: PRJ-IT-01"
            value={form.code}
            onChange={(e) => setForm((f) => ({ ...f, code: e.target.value }))}
          />
          <Input
            label={
              isRoutinePattern(form.project_type) ? 'Mulai Berlaku (awal periode)' : 'Tanggal Mulai'
            }
            type="date"
            value={form.start_date}
            onChange={(e) => setForm((f) => ({ ...f, start_date: e.target.value }))}
          />
          {isRoutinePattern(form.project_type) ? (
            <div>
              <span
                style={{
                  display: 'block',
                  marginBottom: 6,
                  fontSize: 'var(--font-size-xs)',
                  fontWeight: 600,
                  color: 'var(--color-text-secondary)',
                }}
              >
                Deadline
              </span>
              <p className={patternStyles.patternHint}>
                🔁 Tanpa deadline — kegiatan rutin berjalan terus-menerus.
              </p>
            </div>
          ) : (
            <Input
              label="Deadline"
              type="date"
              value={form.deadline}
              onChange={(e) => setForm((f) => ({ ...f, deadline: e.target.value }))}
            />
          )}
          <Select
            label="Status"
            value={form.status}
            onChange={(e) => setForm((f) => ({ ...f, status: e.target.value }))}
          >
            {Object.entries(PROJECT_STATUS_META).map(([k, v]) => (
              <option key={k} value={k}>
                {v.label}
              </option>
            ))}
          </Select>
          {!isRoutinePattern(form.project_type) && (
            <div className={pageStyles.fullSpan}>
              <Textarea
                label="Target Project"
                value={form.target}
                onChange={(e) => setForm((f) => ({ ...f, target: e.target.value }))}
              />
            </div>
          )}
          <div className={pageStyles.fullSpan}>
            <Textarea
              label="Deskripsi"
              value={form.description}
              onChange={(e) => setForm((f) => ({ ...f, description: e.target.value }))}
            />
          </div>
        </form>
      </Modal>

      {templateProject && (
        <TemplateStepModal
          project={templateProject}
          unitId={templateProject.unit_id}
          onClose={() => setTemplateProject(null)}
          onCreated={() => loadProjects()}
        />
      )}

      <ConfirmDialog
        open={Boolean(deleteTarget)}
        onClose={() => setDeleteTarget(null)}
        onConfirm={handleDelete}
        loading={deleting}
        title="Hapus Project"
        message={`Apakah Anda yakin ingin menghapus project "${deleteTarget?.name}"?`}
        confirmLabel="Hapus"
      />
    </div>
  )
}
