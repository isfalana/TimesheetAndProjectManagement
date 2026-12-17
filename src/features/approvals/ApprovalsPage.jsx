import { useCallback, useEffect, useState } from 'react'
import { Link, useLocation } from 'react-router-dom'
import { Check, RotateCcw } from 'lucide-react'
import { useAuth } from '@/app/providers/authContext'
import { ROLES } from '@/constants/roles'
import { TASK_STATUS } from '@/constants/statuses'
import { formatDate, formatMinutes } from '@/lib/format'
import { projectService, taskService, unitService, userService, worklogService } from '@/services/api'
import { AlertBanner, EmptyState, LoadingSpinner, useToast } from '@/components/feedback'
import {
  Badge,
  Button,
  Input,
  Modal,
  PriorityBadge,
  Select,
  StatusBadge,
  Textarea,
} from '@/components/ui'
import pageStyles from '@/styles/page.module.css'

export default function ApprovalsPage() {
  const { roleName } = useAuth()
  const toast = useToast()
  const location = useLocation()
  const taskDetailState = {
    from: location.pathname + location.search,
    fromLabel: 'Kembali ke Persetujuan',
  }
  const [tab, setTab] = useState('submitted')
  const [tasks, setTasks] = useState([])
  const [worklogs, setWorklogs] = useState([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')

  const [units, setUnits] = useState([])
  const [projects, setProjects] = useState([])
  const [members, setMembers] = useState([])
  const [filters, setFilters] = useState({ search: '', unit_id: '', project_id: '', user_id: '' })

  const effectiveUnitId = roleName === ROLES.ADMIN ? filters.unit_id : ''
  const scopedMembers = effectiveUnitId
    ? members.filter((m) => m.id_unit === effectiveUnitId)
    : members
  const scopedProjects = effectiveUnitId
    ? projects.filter((p) => p.unit_id === effectiveUnitId)
    : projects

  const [reviewDialog, setReviewDialog] = useState({
    open: false,
    kind: 'task',
    item: null,
    targetStatus: 'APPROVED',
  })
  const [note, setNote] = useState('')
  const [saving, setSaving] = useState(false)

  useEffect(() => {
    const loadDropdowns = async () => {
      try {
        const reqs = [projectService.list({ limit: 100 })]
        if (roleName === ROLES.ADMIN) reqs.push(unitService.list({ limit: 100, is_active: true }))
        reqs.push(userService.list({ limit: 100, is_active: true }))
        const res = await Promise.all(reqs)
        setProjects(res[0]?.items || [])
        let idx = 1
        if (roleName === ROLES.ADMIN) {
          setUnits(res[idx]?.items || [])
          idx += 1
        }
        setMembers(res[idx]?.items || [])
      } catch {
        // Opsional
      }
    }
    loadDropdowns()
  }, [roleName])

  const loadData = useCallback(async () => {
    setLoading(true)
    setError('')
    try {
      if (tab === 'worklogs') {
        const params = { approval_status: 'RECORDED', limit: 30 }
        if (roleName === ROLES.ADMIN && filters.unit_id) params.unit_id = filters.unit_id
        if (filters.project_id) params.project_id = filters.project_id
        if (filters.user_id) params.user_id = filters.user_id
        const res = await worklogService.list(params)
        let items = res.items || []
        if (filters.search.trim()) {
          const q = filters.search.trim().toLowerCase()
          items = items.filter((w) =>
            [w.description, w.task?.title, w.user?.nama_karyawan].some((v) => String(v || '').toLowerCase().includes(q)),
          )
        }
        setWorklogs(items)
      } else {
        const status =
          tab === 'approved' ? TASK_STATUS.APPROVED : TASK_STATUS.SUBMITTED
        const params = { status, limit: 30 }
        if (roleName === ROLES.ADMIN && filters.unit_id) params.unit_id = filters.unit_id
        if (filters.project_id) params.project_id = filters.project_id
        if (filters.user_id) params.assignee_id = filters.user_id
        if (filters.search.trim()) params.search = filters.search.trim()
        const res = await taskService.list(params)
        setTasks(res.items || [])
      }
    } catch (err) {
      setError(err.userMessage || 'Gagal memuat antrean approval')
    } finally {
      setLoading(false)
    }
  }, [tab, roleName, filters])

  useEffect(() => {
    const id = setTimeout(loadData, 0)
    return () => clearTimeout(id)
  }, [loadData])

  const openReview = (kind, item, targetStatus) => {
    setNote('')
    setReviewDialog({ open: true, kind, item, targetStatus })
  }

  const handleConfirm = async (e) => {
    e.preventDefault()
    const { kind, item, targetStatus } = reviewDialog
    if (!item) return
    if (kind === 'task' && targetStatus === TASK_STATUS.REVISION && !note.trim()) {
      toast.error('Catatan revisi wajib diisi')
      return
    }
    setSaving(true)
    try {
      if (kind === 'task') {
        await taskService.changeStatus(item.id, {
          status: targetStatus,
          progress_percent:
            targetStatus === TASK_STATUS.APPROVED ? 100 : item.progress_percent,
          note: note.trim() || null,
        })
      } else {
        await worklogService.review(item.id, {
          approval_status: targetStatus,
          review_note: note.trim() || null,
        })
      }
      toast.success('Review berhasil disimpan')
      setReviewDialog({ open: false, kind: 'task', item: null, targetStatus: 'APPROVED' })
      loadData()
    } catch (err) {
      toast.error(err.userMessage)
    } finally {
      setSaving(false)
    }
  }

  return (
    <div className={pageStyles.page}>
      <div className={pageStyles.pageHeader}>
        <div>
          <h1 className={pageStyles.pageTitle}>Persetujuan Tugas</h1>
          <p className={pageStyles.pageSubtitle}>
            Setujui pekerjaan yang sudah dikirim, atau kembalikan menjadi Revisi bila perlu perbaikan.
          </p>
        </div>
      </div>

      <div className={pageStyles.tabBar}>
        <button
          type="button"
          className={[pageStyles.tabBtn, tab === 'submitted' ? pageStyles.tabBtnActive : ''].join(' ')}
          onClick={() => setTab('submitted')}
        >
          Tugas Menunggu Persetujuan
        </button>
        <button
          type="button"
          className={[pageStyles.tabBtn, tab === 'approved' ? pageStyles.tabBtnActive : ''].join(' ')}
          onClick={() => setTab('approved')}
        >
          Tugas Disetujui (Buka Revisi)
        </button>
        <button
          type="button"
          className={[pageStyles.tabBtn, tab === 'worklogs' ? pageStyles.tabBtnActive : ''].join(' ')}
          onClick={() => setTab('worklogs')}
        >
          Worklog Menunggu Review
        </button>
      </div>

      <div className={pageStyles.filterBar}>
        <Input
          label="Cari"
          placeholder={tab === 'worklogs' ? 'Cari worklog / pegawai...' : 'Cari judul tugas...'}
          value={filters.search}
          onChange={(e) => setFilters((f) => ({ ...f, search: e.target.value }))}
        />
        {roleName === ROLES.ADMIN && (
          <Select
            label="Unit"
            value={filters.unit_id}
            onChange={(e) => {
              const nextUnit = e.target.value
              setFilters((f) => {
                const next = { ...f, unit_id: nextUnit }
                if (next.user_id) {
                  const nextMembers = nextUnit ? members.filter((m) => m.id_unit === nextUnit) : members
                  if (!nextMembers.some((m) => m.id_nik === next.user_id)) next.user_id = ''
                }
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
          onChange={(e) => setFilters((f) => ({ ...f, project_id: e.target.value }))}
        >
          <option value="">{filters.unit_id ? 'Semua Proyek Unit' : 'Semua Proyek'}</option>
          {scopedProjects.map((p) => (
            <option key={p.id} value={p.id}>
              {p.name}
            </option>
          ))}
        </Select>
        <Select
          label={tab === 'worklogs' ? 'Pegawai' : 'PIC'}
          value={filters.user_id}
          onChange={(e) => setFilters((f) => ({ ...f, user_id: e.target.value }))}
        >
          <option value="">{filters.unit_id ? 'Semua Anggota Unit' : 'Semua Anggota'}</option>
          {scopedMembers.map((m) => (
            <option key={m.id_nik} value={m.id_nik}>
              {m.nama_karyawan}
            </option>
          ))}
        </Select>
      </div>

      {error && <AlertBanner message={error} onRetry={loadData} />}

      {loading ? (
        <LoadingSpinner label="Memuat data review..." />
      ) : tab === 'worklogs' ? (
        worklogs.length === 0 ? (
          <EmptyState
            title="Tidak ada worklog yang menunggu review"
            description="Semua worklog sudah direview."
          />
        ) : (
          <div className={pageStyles.grid2}>
            {worklogs.map((w) => (
              <div key={w.id} className={pageStyles.itemCard}>
                <div className={pageStyles.rowBetween}>
                  <strong>
                    {formatDate(w.work_date)} · {formatMinutes(w.duration_minutes)}
                  </strong>
                  <StatusBadge status={w.approval_status} type="worklog" />
                </div>
                <Link
                  to={`/tasks/${w.task_id}`}
                  state={taskDetailState}
                  style={{ fontWeight: 'var(--font-weight-semibold)' }}
                >
                  {w.task?.title || '-'}
                </Link>
                <p style={{ fontSize: 'var(--font-size-sm)' }}>{w.description}</p>
                <div className={pageStyles.rowBetween}>
                  <span className={pageStyles.muted}>
                    {w.user?.nama_karyawan || w.user_id} · Progress {w.progress_percent}%
                  </span>
                  <div className={pageStyles.rowGap}>
                    <Button
                      size="sm"
                      onClick={() => openReview('worklog', w, 'APPROVED')}
                    >
                      <Check size={14} /> Setujui
                    </Button>
                    <Button
                      size="sm"
                      variant="secondary"
                      onClick={() => openReview('worklog', w, 'REVISION')}
                    >
                      <RotateCcw size={14} /> Revisi
                    </Button>
                  </div>
                </div>
              </div>
            ))}
          </div>
        )
      ) : tasks.length === 0 ? (
        <EmptyState
          title="Antrean kosong"
          description={
            tab === 'submitted'
              ? 'Belum ada tugas yang dikirim dan menunggu persetujuan.'
              : 'Belum ada tugas yang sudah disetujui.'
          }
        />
      ) : (
        <div className={pageStyles.grid2}>
          {tasks.map((t) => (
            <div key={t.id} className={pageStyles.itemCard}>
              <div className={pageStyles.rowBetween}>
                <div className={pageStyles.rowGap}>
                  <StatusBadge status={t.status} />
                  <PriorityBadge priority={t.priority} />
                </div>
                <Badge tone="primary" soft>
                  {t.progress_percent}%
                </Badge>
              </div>
              <Link
                to={`/tasks/${t.id}`}
                state={taskDetailState}
                style={{ fontWeight: 'var(--font-weight-semibold)', fontSize: 'var(--font-size-lg)' }}
              >
                {t.title}
              </Link>
              <span className={pageStyles.muted}>
                {t.project?.name || '-'} · PIC: {t.assignee?.nama_karyawan || '-'} · Deadline:{' '}
                {formatDate(t.deadline)}
              </span>
              <div
                className={pageStyles.rowBetween}
                style={{ borderTop: '1px solid var(--color-border)', paddingTop: 'var(--space-3)' }}
              >
                <Link
                  to={`/tasks/${t.id}`}
                  state={taskDetailState}
                  style={{ fontSize: 'var(--font-size-xs)', fontWeight: 'var(--font-weight-semibold)' }}
                >
                  Lihat Detail &gt;&gt;
                </Link>
                <div className={pageStyles.rowGap}>
                  {t.status === TASK_STATUS.SUBMITTED && (
                    <Button
                      size="sm"
                      onClick={() => openReview('task', t, TASK_STATUS.APPROVED)}
                    >
                      <Check size={14} /> Setujui
                    </Button>
                  )}
                  <Button
                    size="sm"
                    variant="danger"
                    onClick={() => openReview('task', t, TASK_STATUS.REVISION)}
                  >
                    <RotateCcw size={14} /> Revisi
                  </Button>
                </div>
              </div>
            </div>
          ))}
        </div>
      )}

      <Modal
        open={reviewDialog.open}
        onClose={() => setReviewDialog({ open: false, kind: 'task', item: null, targetStatus: 'APPROVED' })}
        title={
          reviewDialog.targetStatus === 'APPROVED'
            ? 'Konfirmasi Persetujuan'
            : 'Kembalikan untuk Revisi'
        }
        footer={
          <>
            <Button
              variant="ghost"
              onClick={() => setReviewDialog({ open: false, kind: 'task', item: null, targetStatus: 'APPROVED' })}
            >
              Batal
            </Button>
            <Button
              type="submit"
              form="approval-note-form"
              variant={reviewDialog.targetStatus === 'REVISION' ? 'danger' : 'primary'}
              loading={saving}
            >
              Simpan Keputusan
            </Button>
          </>
        }
      >
        <form id="approval-note-form" onSubmit={handleConfirm} className={pageStyles.stack}>
          <Textarea
            label={
              reviewDialog.targetStatus === 'REVISION'
                ? 'Catatan Revisi (Wajib)'
                : 'Catatan Persetujuan (Opsional)'
            }
            required={reviewDialog.targetStatus === 'REVISION'}
            placeholder="Tuliskan arahan atau catatan review..."
            value={note}
            onChange={(e) => setNote(e.target.value)}
          />
        </form>
      </Modal>
    </div>
  )
}
