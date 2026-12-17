import { useCallback, useEffect, useState } from 'react'
import { Link, useLocation } from 'react-router-dom'
import { Edit2, FolderPlus, Search, Trash2 } from 'lucide-react'
import { useAuth } from '@/app/providers/authContext'
import { ROLES } from '@/constants/roles'
import {
  PROJECT_STATUS,
  PROJECT_STATUS_META,
  WORK_MODE,
} from '@/constants/statuses'
import { formatDate } from '@/lib/format'
import { projectService, unitService, userService } from '@/services/api'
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
import { isRoutinePattern, normalizePattern, patternMeta } from './patternMeta'
import patternStyles from './ProjectPattern.module.css'

const EMPTY_FORM = {
  unit_id: '',
  name: '',
  code: '',
  description: '',
  project_type: WORK_MODE.PROJECT,
  start_date: '',
  end_date: '',
  target_completion_percent: 100,
  current_progress_percent: 0,
  status: PROJECT_STATUS.ACTIVE,
}

function parsePercent(value) {
  const number = Number(value)
  if (!Number.isInteger(number) || number < 0 || number > 100) return null
  return number
}

export default function ProjectsPage() {
  const { user, roleName } = useAuth()
  const location = useLocation()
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

  // Kelola anggota project
  const [membersProject, setMembersProject] = useState(null)
  const [projectMembers, setProjectMembers] = useState([])
  const [memberForm, setMemberForm] = useState({ user_id: '', membership_role: 'CONTRIBUTOR' })
  const [memberLoading, setMemberLoading] = useState(false)
  const [memberSaving, setMemberSaving] = useState(false)
  const [memberUsers, setMemberUsers] = useState([])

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
    setModalOpen(true)
  }

  // Saat membuat project baru, kode diisi otomatis dari backend sesuai unit kerja.
  useEffect(() => {
    if (!modalOpen || editing) return
    if (roleName === ROLES.ADMIN && !form.unit_id) return

    let active = true
    projectService
      .nextCode(form.unit_id || undefined)
      .then((preview) => {
        if (active) setForm((f) => ({ ...f, code: preview?.code || '' }))
      })
      .catch(() => {
        if (active) setForm((f) => ({ ...f, code: '' }))
      })

    return () => {
      active = false
    }
  }, [modalOpen, editing, roleName, form.unit_id])

  const openMembers = async (project) => {
    setMembersProject(project)
    setMemberForm({ user_id: '', membership_role: 'CONTRIBUTOR' })
    setMemberLoading(true)
    try {
      const [members, usersRes] = await Promise.all([
        projectService.listMembers(project.id),
        userService.list({ limit: 100, is_active: true, id_unit: project.unit_id }),
      ])
      setProjectMembers(Array.isArray(members) ? members : [])
      setMemberUsers(usersRes?.items || [])
    } catch (err) {
      toast.error(err.userMessage || 'Gagal memuat anggota project')
      setProjectMembers([])
      setMemberUsers([])
    } finally {
      setMemberLoading(false)
    }
  }

  const refreshMembers = async () => {
    if (!membersProject) return
    try {
      const members = await projectService.listMembers(membersProject.id)
      setProjectMembers(Array.isArray(members) ? members : [])
    } catch (err) {
      toast.error(err.userMessage || 'Gagal memuat anggota project')
    }
  }

  const handleAddMember = async (e) => {
    e.preventDefault()
    if (!membersProject || !memberForm.user_id) return
    setMemberSaving(true)
    try {
      await projectService.addMember(membersProject.id, {
        user_id: memberForm.user_id,
        membership_role: memberForm.membership_role,
      })
      toast.success('Anggota project berhasil ditambahkan')
      setMemberForm({ user_id: '', membership_role: 'CONTRIBUTOR' })
      refreshMembers()
    } catch (err) {
      toast.error(err.userMessage || 'Gagal menambah anggota project')
    } finally {
      setMemberSaving(false)
    }
  }

  const handleChangeMemberRole = async (userId, membershipRole) => {
    if (!membersProject) return
    try {
      await projectService.updateMember(membersProject.id, userId, { membership_role: membershipRole })
      toast.success('Role anggota diperbarui')
      refreshMembers()
    } catch (err) {
      toast.error(err.userMessage || 'Gagal memperbarui role anggota')
    }
  }

  const handleRemoveMember = async (userId) => {
    if (!membersProject) return
    try {
      await projectService.removeMember(membersProject.id, userId)
      toast.success('Anggota project dihapus')
      refreshMembers()
    } catch (err) {
      toast.error(err.userMessage || 'Gagal menghapus anggota project')
    }
  }

  const handleSubmit = async (e) => {
    e.preventDefault()
    const pattern = normalizePattern(form.project_type)
    const targetPercent = parsePercent(form.target_completion_percent)
    const progressPercent = parsePercent(form.current_progress_percent)
    if (targetPercent === null) {
      toast.error('Target penyelesaian harus bilangan bulat 0–100')
      return
    }
    if (progressPercent === null) {
      toast.error('Progres saat ini harus bilangan bulat 0–100')
      return
    }
    setSaving(true)
    try {
      const payload = {
        name: form.name.trim(),
        description: form.description.trim() || null,
        project_type: pattern,
        start_date: form.start_date || null,
        // Project Rutin boleh tanpa tanggal selesai.
        end_date: form.end_date || null,
        target_completion_percent: targetPercent,
        current_progress_percent: progressPercent,
        status: form.status,
      }
      if (editing) {
        payload.code = form.code.trim() || null
      }
      if (!editing && roleName === ROLES.ADMIN && form.unit_id) {
        payload.unit_id = form.unit_id
      }
      if (editing) {
        await projectService.update(editing.id, payload)
        toast.success('Proyek berhasil diperbarui')
        setModalOpen(false)
      } else {
        const created = await projectService.create(payload)
        toast.success('Proyek baru berhasil dibuat')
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
      toast.success('Proyek berhasil dihapus')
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
          <h1 className={pageStyles.pageTitle}>Proyek</h1>
          <p className={pageStyles.pageSubtitle}>
            Kelompok pekerjaan berbasis proyek maupun aktivitas rutin per unit kerja.
          </p>
        </div>
        {canManage && (
          <Button onClick={openCreate}>
            <FolderPlus size={16} /> Tambah Proyek
          </Button>
        )}
      </div>

      <div className={pageStyles.filterBar}>
        <Input
          label="Cari Proyek"
          placeholder="Nama atau kode proyek..."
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
              fontWeight: 'var(--font-weight-semibold)',
              color: 'var(--color-text-secondary)',
            }}
          >
            Jenis Pekerjaan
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
        <LoadingSpinner label="Memuat daftar proyek..." />
      ) : projects.length === 0 ? (
        <EmptyState
          title={
            filters.project_type
              ? `Belum ada proyek jenis ${patternMeta(filters.project_type).shortLabel.toLowerCase()}`
              : 'Belum ada proyek'
          }
          description={
            isRoutinePattern(filters.project_type)
              ? 'Belum ada kegiatan rutin. Buat proyek rutin lalu isi dengan aktivitas dari template.'
              : 'Belum ada proyek yang sesuai filter.'
          }
          action={
            canManage && (
              <Button onClick={openCreate}>
                <FolderPlus size={16} /> Buat Proyek Pertama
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
                        {meta.shortLabel}
                      </Badge>
                    </div>

                    <div>
                      <h3 style={{ fontSize: 'var(--font-size-lg)', fontWeight: 'var(--font-weight-semibold)' }}>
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
                            Progres: <strong>{p.current_progress_percent ?? 0}%</strong>
                          </span>
                        </>
                      ) : (
                        <>
                          <span className={pageStyles.muted}>
                            Progres: <strong>{p.current_progress_percent ?? 0}%</strong> / target{' '}
                            {p.target_completion_percent ?? 100}%
                            {' · '}
                            <strong>{p.stats?.total_tasks ?? 0}</strong> tugas
                            {p.stats?.overdue_tasks > 0 && (
                              <span style={{ color: 'var(--color-error)' }}>
                                {' '}
                                ({p.stats.overdue_tasks} terlambat)
                              </span>
                            )}
                          </span>
                          <span className={pageStyles.muted}>
                            Selesai: {formatDate(p.end_date)}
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
                      state={{
                        from: location.pathname + location.search,
                        fromLabel: 'Kembali ke Daftar Proyek',
                      }}
                      style={{ fontSize: 'var(--font-size-xs)', fontWeight: 'var(--font-weight-semibold)' }}
                    >
                      Buka Ruang Proyek &gt;&gt;
                    </Link>
                    {canManage && (
                      <div className={pageStyles.rowGap}>
                        <Button
                          size="sm"
                          variant="ghost"
                          onClick={() => openMembers(p)}
                          aria-label={`Kelola anggota ${p.name}`}
                        >
                          Anggota
                        </Button>
                        <Button
                          size="sm"
                          variant="ghost"
                          onClick={() => openEdit(p)}
                          aria-label={`Ubah ${p.name}`}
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
        title={editing ? 'Perbarui Proyek' : 'Buat Proyek Baru'}
        size="md"
        footer={
          <>
            <Button variant="ghost" onClick={() => setModalOpen(false)}>
              Batal
            </Button>
            <Button type="submit" form="project-form" loading={saving}>
              {editing ? 'Perbarui' : 'Simpan Proyek'}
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
                  fontWeight: 'var(--font-weight-semibold)',
                  color: 'var(--color-text-secondary)',
                }}
              >
                Pekerjaan ini jenisnya apa? *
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
                  fontWeight: 'var(--font-weight-semibold)',
                  color: 'var(--color-text-secondary)',
                }}
              >
                Jenis Pekerjaan
              </span>
              <Badge tone={isRoutinePattern(form.project_type) ? 'info' : 'primary'} soft>
                {patternMeta(form.project_type).name}
              </Badge>
              <p className={patternStyles.patternHint} style={{ marginTop: 6 }}>
                Jenis pekerjaan tidak dapat diubah setelah proyek dibuat.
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
            label="Nama Proyek"
            value={form.name}
            onChange={(e) => setForm((f) => ({ ...f, name: e.target.value }))}
            required
          />
          <Input
            label="Kode Proyek"
            placeholder={editing ? 'Contoh: PRJ-IT-01' : 'Dibuat otomatis dari unit kerja'}
            value={form.code}
            onChange={(e) => setForm((f) => ({ ...f, code: e.target.value }))}
            readOnly={!editing}
            hint={
              !editing
                ? 'Kode dibuat otomatis berdasarkan unit kerja yang dipilih.'
                : undefined
            }
          />
          <Input
            label={
              isRoutinePattern(form.project_type) ? 'Mulai Berlaku (awal periode)' : 'Tanggal Mulai'
            }
            type="date"
            value={form.start_date}
            onChange={(e) => setForm((f) => ({ ...f, start_date: e.target.value }))}
          />
          <Input
            label={
              isRoutinePattern(form.project_type) ? 'Tanggal Selesai (opsional)' : 'Tanggal Selesai'
            }
            type="date"
            value={form.end_date}
            onChange={(e) => setForm((f) => ({ ...f, end_date: e.target.value }))}
          />
          <Input
            label="Target Penyelesaian (%)"
            type="number"
            min="0"
            max="100"
            step="1"
            value={form.target_completion_percent}
            onChange={(e) =>
              setForm((f) => ({ ...f, target_completion_percent: e.target.value }))
            }
            required
          />
          <Input
            label="Progres Saat Ini (%)"
            type="number"
            min="0"
            max="100"
            step="1"
            value={form.current_progress_percent}
            onChange={(e) =>
              setForm((f) => ({ ...f, current_progress_percent: e.target.value }))
            }
          />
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

      <Modal
        open={Boolean(membersProject)}
        onClose={() => setMembersProject(null)}
        title={membersProject ? `Kelola Anggota Project: ${membersProject.name}` : 'Kelola Anggota Project'}
        size="md"
        footer={
          <Button variant="ghost" onClick={() => setMembersProject(null)}>
            Tutup
          </Button>
        }
      >
        <div className={pageStyles.stack}>
          <p className={pageStyles.muted} style={{ margin: 0 }}>
            Hanya Staff di unit project yang bisa ditambahkan. Contributor dapat melihat dan membuat/mengisi task. Viewer hanya dapat melihat.
          </p>

          <form onSubmit={handleAddMember} className={pageStyles.formGrid}>
            <Select
              label="Staff"
              value={memberForm.user_id}
              onChange={(e) => setMemberForm((f) => ({ ...f, user_id: e.target.value }))}
              required
            >
              <option value="">Pilih Staff</option>
              {memberUsers
                .filter((m) => (m.role?.nama_role || m.role) === ROLES.STAFF)
                .filter((m) => !projectMembers.some((pm) => pm.user_id === m.id_nik))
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
              <option value="CONTRIBUTOR">Contributor</option>
              <option value="VIEWER">Viewer</option>
            </Select>
            <div className={pageStyles.fullSpan}>
              <Button type="submit" loading={memberSaving} disabled={!memberForm.user_id}>
                Tambah Anggota
              </Button>
            </div>
          </form>

          <div style={{ borderTop: '1px solid var(--color-border)', paddingTop: 'var(--space-3)' }}>
            <strong style={{ fontSize: 'var(--font-size-sm)' }}>Anggota saat ini</strong>
            {memberLoading ? (
              <p className={pageStyles.muted} style={{ marginTop: 8 }}>Memuat anggota...</p>
            ) : projectMembers.length === 0 ? (
              <p className={pageStyles.muted} style={{ marginTop: 8 }}>Belum ada anggota project.</p>
            ) : (
              <div className={pageStyles.stack} style={{ marginTop: 10 }}>
                {projectMembers.map((pm) => (
                  <div key={pm.id} className={pageStyles.rowBetween} style={{ gap: 8, flexWrap: 'wrap' }}>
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
                        aria-label={`Role ${pm.user?.nama_karyawan || pm.user_id}`}
                        style={{ height: 30, borderRadius: 8, border: '1px solid var(--color-divider)', padding: '0 8px', fontSize: 'var(--font-size-xs)' }}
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

      <ConfirmDialog
        open={Boolean(deleteTarget)}
        onClose={() => setDeleteTarget(null)}
        onConfirm={handleDelete}
        loading={deleting}
        title="Hapus Proyek"
        message={`Apakah Anda yakin ingin menghapus proyek "${deleteTarget?.name}"?`}
        confirmLabel="Hapus"
      />
    </div>
  )
}
