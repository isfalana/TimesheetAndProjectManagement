import { useCallback, useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { Check, Edit2, RotateCcw, Send, Trash2 } from 'lucide-react'
import { useAuth } from '@/app/providers/authContext'
import { ROLES } from '@/constants/roles'
import { WORKLOG_APPROVAL_STATUS } from '@/constants/statuses'
import { formatDate, formatMinutes, getTodayDateInput } from '@/lib/format'
import { taskService, unitService, userService, worklogService } from '@/services/api'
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

const INITIAL_FORM = {
  task_id: '',
  work_date: getTodayDateInput(),
  duration_minutes: 60,
  progress_percent: 50,
  description: '',
  obstacles: '',
  next_reminder: '',
  mark_submitted: false,
}

export default function WorklogsPage() {
  const { roleName } = useAuth()
  const toast = useToast()
  const canReview = roleName === ROLES.ADMIN || roleName === ROLES.KEPALA_UNIT

  const [worklogs, setWorklogs] = useState([])
  const [meta, setMeta] = useState(null)
  const [tasks, setTasks] = useState([])
  const [units, setUnits] = useState([])
  const [members, setMembers] = useState([])

  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [warnings, setWarnings] = useState([])

  const [filters, setFilters] = useState({
    start_date: '',
    end_date: '',
    unit_id: '',
    user_id: '',
    approval_status: '',
    only_mine: false,
    page: 1,
  })

  const [editingId, setEditingId] = useState(null)
  const [form, setForm] = useState(INITIAL_FORM)
  const [saving, setSaving] = useState(false)

  const [deleteTarget, setDeleteTarget] = useState(null)
  const [deleting, setDeleting] = useState(false)

  const [reviewModal, setReviewModal] = useState({ open: false, worklog: null, status: 'APPROVED' })
  const [reviewNote, setReviewNote] = useState('')
  const [reviewing, setReviewing] = useState(false)

  useEffect(() => {
    const loadDropdowns = async () => {
      try {
        const reqs = [taskService.list({ limit: 100 })]
        if (roleName === ROLES.ADMIN) {
          reqs.push(unitService.list({ limit: 100, is_active: true }))
        }
        if (roleName !== ROLES.STAFF) {
          reqs.push(userService.list({ limit: 100, is_active: true }))
        }
        const res = await Promise.all(reqs)
        const taskList = res[0]?.items || []
        setTasks(taskList)
        if (taskList.length > 0) {
          setForm((f) => ({
            ...f,
            task_id: f.task_id || taskList[0].id,
            progress_percent: taskList[0].progress_percent ?? 0,
          }))
        }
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

  const loadWorklogs = useCallback(async () => {
    setLoading(true)
    setError('')
    try {
      const params = { page: filters.page, limit: 12 }
      if (filters.start_date) params.start_date = filters.start_date
      if (filters.end_date) params.end_date = filters.end_date
      if (roleName === ROLES.ADMIN && filters.unit_id) params.unit_id = filters.unit_id
      if (roleName !== ROLES.STAFF && filters.user_id) params.user_id = filters.user_id
      if (filters.approval_status) params.approval_status = filters.approval_status
      if (filters.only_mine) params.only_mine = true
      const res = await worklogService.list(params)
      setWorklogs(res.items)
      setMeta(res.meta)
    } catch (err) {
      setError(err.userMessage || 'Gagal memuat riwayat worklog')
    } finally {
      setLoading(false)
    }
  }, [filters, roleName])

  useEffect(() => {
    const id = setTimeout(loadWorklogs, 0)
    return () => clearTimeout(id)
  }, [loadWorklogs])

  const resetForm = () => {
    setEditingId(null)
    setForm({
      ...INITIAL_FORM,
      task_id: tasks[0]?.id || '',
      progress_percent: tasks[0]?.progress_percent ?? 0,
    })
  }

  const handleEdit = (w) => {
    setEditingId(w.id)
    setForm({
      task_id: w.task_id,
      work_date: String(w.work_date).slice(0, 10),
      duration_minutes: w.duration_minutes,
      progress_percent: w.progress_percent,
      description: w.description || '',
      obstacles: w.obstacles || '',
      next_reminder: w.next_reminder || '',
      mark_submitted: false,
    })
  }

  const handleSubmit = async (e) => {
    e.preventDefault()
    setSaving(true)
    setWarnings([])
    try {
      if (editingId) {
        const { meta: resMeta } = await worklogService.update(editingId, {
          work_date: form.work_date,
          duration_minutes: Number(form.duration_minutes),
          progress_percent: Number(form.progress_percent),
          description: form.description.trim(),
          obstacles: form.obstacles.trim() || null,
          next_reminder: form.next_reminder.trim() || null,
        })
        if (resMeta?.warnings?.length) {
          setWarnings(resMeta.warnings)
          toast.warning(resMeta.warnings[0])
        } else {
          toast.success('Worklog berhasil diperbarui')
        }
      } else {
        const { meta: resMeta } = await worklogService.create({
          task_id: form.task_id,
          work_date: form.work_date,
          duration_minutes: Number(form.duration_minutes),
          progress_percent: Number(form.progress_percent),
          description: form.description.trim(),
          obstacles: form.obstacles.trim() || null,
          next_reminder: form.next_reminder.trim() || null,
          mark_submitted: form.mark_submitted,
        })
        if (resMeta?.warnings?.length) {
          setWarnings(resMeta.warnings)
          toast.warning(resMeta.warnings[0])
        } else {
          toast.success('Worklog harian berhasil disimpan')
        }
      }
      resetForm()
      loadWorklogs()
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
      await worklogService.remove(deleteTarget.id)
      toast.success('Worklog berhasil dihapus')
      setDeleteTarget(null)
      loadWorklogs()
    } catch (err) {
      toast.error(err.userMessage)
    } finally {
      setDeleting(false)
    }
  }

  const handleReviewSubmit = async (e) => {
    e.preventDefault()
    if (!reviewModal.worklog) return
    setReviewing(true)
    try {
      await worklogService.review(reviewModal.worklog.id, {
        approval_status: reviewModal.status,
        review_note: reviewNote.trim() || null,
      })
      toast.success(`Worklog ditandai ${reviewModal.status}`)
      setReviewModal({ open: false, worklog: null, status: 'APPROVED' })
      setReviewNote('')
      loadWorklogs()
    } catch (err) {
      toast.error(err.userMessage)
    } finally {
      setReviewing(false)
    }
  }

  return (
    <div className={pageStyles.page}>
      <div className={pageStyles.pageHeader}>
        <div>
          <h1 className={pageStyles.pageTitle}>
            {roleName === ROLES.STAFF ? 'Timesheet / Worklog Saya' : 'Timesheet & Worklog Tim'}
          </h1>
          <p className={pageStyles.pageSubtitle}>
            Catat aktivitas harian pada task yang ada dengan validasi jam kerja otomatis.
          </p>
        </div>
      </div>

      {/* Split Layout matching MockUp page 9 & 10 */}
      <div className={pageStyles.splitLayout}>
        {/* Left: Input / Edit Form */}
        <Card
          title={editingId ? 'Perbarui Worklog' : 'Catat Worklog Harian'}
          subtitle="Pilih task yang sedang dikerjakan dan masukkan durasi realisasi"
        >
          {warnings.map((w, idx) => (
            <div key={idx} style={{ marginBottom: 'var(--space-3)' }}>
              <AlertBanner tone="warning" message={w} />
            </div>
          ))}

          <form onSubmit={handleSubmit} className={pageStyles.formGrid}>
            <div className={pageStyles.fullSpan}>
              <Select
                label="Task"
                disabled={Boolean(editingId)}
                value={form.task_id}
                onChange={(e) => {
                  const t = tasks.find((x) => x.id === e.target.value)
                  setForm((f) => ({
                    ...f,
                    task_id: e.target.value,
                    progress_percent: t?.progress_percent ?? f.progress_percent,
                  }))
                }}
                required
              >
                <option value="">Pilih Task</option>
                {tasks.map((t) => (
                  <option key={t.id} value={t.id}>
                    {t.title} — {t.project?.name || '-'}
                  </option>
                ))}
              </Select>
            </div>

            <Input
              label="Tanggal Kerja"
              type="date"
              value={form.work_date}
              onChange={(e) => setForm((f) => ({ ...f, work_date: e.target.value }))}
              required
            />

            <Input
              label="Durasi (menit)"
              type="number"
              min={1}
              max={1440}
              hint={`Setara ${formatMinutes(form.duration_minutes)}`}
              value={form.duration_minutes}
              onChange={(e) => setForm((f) => ({ ...f, duration_minutes: e.target.value }))}
              required
            />

            <Input
              label="Progres Task (%)"
              type="number"
              min={0}
              max={100}
              value={form.progress_percent}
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
                label="Deskripsi Pekerjaan"
                placeholder="Uraikan aktivitas yang dilakukan hari ini..."
                value={form.description}
                onChange={(e) => setForm((f) => ({ ...f, description: e.target.value }))}
                required
              />
            </div>

            <div className={pageStyles.fullSpan}>
              <Textarea
                label="Kendala / Catatan (Opsional)"
                value={form.obstacles}
                onChange={(e) => setForm((f) => ({ ...f, obstacles: e.target.value }))}
              />
            </div>

            {!editingId && (
              <div className={pageStyles.fullSpan}>
                <label style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                  <input
                    type="checkbox"
                    checked={form.mark_submitted}
                    onChange={(e) =>
                      setForm((f) => ({ ...f, mark_submitted: e.target.checked }))
                    }
                  />
                  <span>Tandai task sebagai Submitted setelah simpan</span>
                </label>
              </div>
            )}

            <div className={[pageStyles.fullSpan, pageStyles.rowGap].join(' ')}>
              <Button type="submit" loading={saving} disabled={!form.task_id}>
                <Send size={15} /> {editingId ? 'Perbarui' : 'Kirim Worklog'}
              </Button>
              <Button type="button" variant="neutral" onClick={resetForm}>
                Batal
              </Button>
            </div>
          </form>
        </Card>

        {/* Right: Worklog List + Filter */}
        <div className={pageStyles.stack}>
          <div className={pageStyles.filterBar}>
            <Input
              label="Dari Tanggal"
              type="date"
              value={filters.start_date}
              onChange={(e) =>
                setFilters((f) => ({ ...f, start_date: e.target.value, page: 1 }))
              }
            />
            <Input
              label="Sampai Tanggal"
              type="date"
              value={filters.end_date}
              onChange={(e) =>
                setFilters((f) => ({ ...f, end_date: e.target.value, page: 1 }))
              }
            />
            {roleName === ROLES.ADMIN && (
              <Select
                label="Unit"
                value={filters.unit_id}
                onChange={(e) =>
                  setFilters((f) => ({ ...f, unit_id: e.target.value, page: 1 }))
                }
              >
                <option value="">Semua Unit</option>
                {units.map((u) => (
                  <option key={u.id_unit} value={u.id_unit}>
                    {u.nama_unit}
                  </option>
                ))}
              </Select>
            )}
            {roleName !== ROLES.STAFF && (
              <Select
                label="Anggota"
                value={filters.user_id}
                onChange={(e) =>
                  setFilters((f) => ({ ...f, user_id: e.target.value, page: 1 }))
                }
              >
                <option value="">Semua Anggota</option>
                {members.map((m) => (
                  <option key={m.id_nik} value={m.id_nik}>
                    {m.nama_karyawan}
                  </option>
                ))}
              </Select>
            )}
          </div>

          {error && <AlertBanner message={error} onRetry={loadWorklogs} />}

          {loading ? (
            <LoadingSpinner label="Memuat daftar worklog..." />
          ) : worklogs.length === 0 ? (
            <EmptyState
              title="Belum ada worklog"
              description="Catat worklog harian menggunakan form di sebelah kiri."
            />
          ) : (
            <>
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

                    <Link
                      to={`/tasks/${w.task_id}`}
                      style={{ fontWeight: 600, fontSize: 'var(--font-size-md)' }}
                    >
                      {w.task?.title || '-'}
                    </Link>

                    <p style={{ fontSize: 'var(--font-size-sm)' }}>{w.description}</p>

                    {w.obstacles && (
                      <p style={{ fontSize: 'var(--font-size-xs)', color: 'var(--color-error)' }}>
                        Kendala: {w.obstacles}
                      </p>
                    )}
                    {w.review_note && (
                      <p style={{ fontSize: 'var(--font-size-xs)', color: '#b45309' }}>
                        Catatan Review: {w.review_note}
                      </p>
                    )}

                    <div
                      className={pageStyles.rowBetween}
                      style={{
                        borderTop: '1px solid var(--color-border)',
                        paddingTop: 'var(--space-2)',
                      }}
                    >
                      <span className={pageStyles.muted}>
                        {w.user?.nama_karyawan || w.user_id} · {w.unit?.nama_unit || '-'}
                      </span>
                      <div className={pageStyles.rowGap}>
                        {w.approval_status !== WORKLOG_APPROVAL_STATUS.APPROVED && (
                          <>
                            <Button
                              size="sm"
                              variant="ghost"
                              onClick={() => handleEdit(w)}
                              aria-label="Edit worklog"
                            >
                              <Edit2 size={14} />
                            </Button>
                            <Button
                              size="sm"
                              variant="ghost"
                              onClick={() => setDeleteTarget(w)}
                              aria-label="Hapus worklog"
                            >
                              <Trash2 size={14} style={{ color: 'var(--color-error)' }} />
                            </Button>
                          </>
                        )}
                        {canReview && w.approval_status === WORKLOG_APPROVAL_STATUS.RECORDED && (
                          <>
                            <Button
                              size="sm"
                              variant="secondary"
                              onClick={() =>
                                setReviewModal({ open: true, worklog: w, status: 'APPROVED' })
                              }
                            >
                              <Check size={14} /> Setujui
                            </Button>
                            <Button
                              size="sm"
                              variant="ghost"
                              onClick={() =>
                                setReviewModal({ open: true, worklog: w, status: 'REVISION' })
                              }
                            >
                              <RotateCcw size={14} /> Revisi
                            </Button>
                          </>
                        )}
                      </div>
                    </div>
                  </div>
                ))}
              </div>
              <Pagination
                meta={meta}
                onPageChange={(page) => setFilters((f) => ({ ...f, page }))}
              />
            </>
          )}
        </div>
      </div>

      <ConfirmDialog
        open={Boolean(deleteTarget)}
        onClose={() => setDeleteTarget(null)}
        onConfirm={handleDelete}
        loading={deleting}
        title="Hapus Worklog"
        message="Apakah Anda yakin ingin menghapus catatan worklog ini?"
        confirmLabel="Hapus"
      />

      <Modal
        open={reviewModal.open}
        onClose={() => setReviewModal({ open: false, worklog: null, status: 'APPROVED' })}
        title={
          reviewModal.status === 'APPROVED'
            ? 'Setujui Worklog'
            : 'Minta Revisi Worklog'
        }
        footer={
          <>
            <Button
              variant="ghost"
              onClick={() => setReviewModal({ open: false, worklog: null, status: 'APPROVED' })}
            >
              Batal
            </Button>
            <Button type="submit" form="review-worklog-form" loading={reviewing}>
              Simpan Review
            </Button>
          </>
        }
      >
        <form id="review-worklog-form" onSubmit={handleReviewSubmit} className={pageStyles.stack}>
          <Textarea
            label="Catatan Review"
            placeholder="Opsional untuk persetujuan, disarankan diisi untuk revisi..."
            value={reviewNote}
            onChange={(e) => setReviewNote(e.target.value)}
            required={reviewModal.status === 'REVISION'}
          />
        </form>
      </Modal>
    </div>
  )
}
