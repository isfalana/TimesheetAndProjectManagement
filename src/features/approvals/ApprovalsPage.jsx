import { useCallback, useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { Check, RotateCcw } from 'lucide-react'
import { TASK_STATUS } from '@/constants/statuses'
import { formatDate, formatMinutes } from '@/lib/format'
import { taskService, worklogService } from '@/services/api'
import { AlertBanner, EmptyState, LoadingSpinner, useToast } from '@/components/feedback'
import {
  Badge,
  Button,
  Modal,
  PriorityBadge,
  StatusBadge,
  Textarea,
} from '@/components/ui'
import pageStyles from '@/styles/page.module.css'

export default function ApprovalsPage() {
  const toast = useToast()
  const [tab, setTab] = useState('submitted')
  const [tasks, setTasks] = useState([])
  const [worklogs, setWorklogs] = useState([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')

  const [reviewDialog, setReviewDialog] = useState({
    open: false,
    kind: 'task',
    item: null,
    targetStatus: 'APPROVED',
  })
  const [note, setNote] = useState('')
  const [saving, setSaving] = useState(false)

  const loadData = useCallback(async () => {
    setLoading(true)
    setError('')
    try {
      if (tab === 'worklogs') {
        const res = await worklogService.list({ approval_status: 'RECORDED', limit: 30 })
        setWorklogs(res.items || [])
      } else {
        const status =
          tab === 'approved' ? TASK_STATUS.APPROVED : TASK_STATUS.SUBMITTED
        const res = await taskService.list({ status, limit: 30 })
        setTasks(res.items || [])
      }
    } catch (err) {
      setError(err.userMessage || 'Gagal memuat antrean approval')
    } finally {
      setLoading(false)
    }
  }, [tab])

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
          <h1 className={pageStyles.pageTitle}>Approval & Review</h1>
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
          Task Menunggu Approval
        </button>
        <button
          type="button"
          className={[pageStyles.tabBtn, tab === 'approved' ? pageStyles.tabBtnActive : ''].join(' ')}
          onClick={() => setTab('approved')}
        >
          Task Approved (Buka Revisi)
        </button>
        <button
          type="button"
          className={[pageStyles.tabBtn, tab === 'worklogs' ? pageStyles.tabBtnActive : ''].join(' ')}
          onClick={() => setTab('worklogs')}
        >
          Worklog Perlu Review
        </button>
      </div>

      {error && <AlertBanner message={error} onRetry={loadData} />}

      {loading ? (
        <LoadingSpinner label="Memuat data review..." />
      ) : tab === 'worklogs' ? (
        worklogs.length === 0 ? (
          <EmptyState
            title="Tidak ada worklog menunggu review"
            description="Semua worklog yang tercatat sudah ditinjau."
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
                <Link to={`/tasks/${w.task_id}`} style={{ fontWeight: 600 }}>
                  {w.task?.title || '-'}
                </Link>
                <p style={{ fontSize: 'var(--font-size-sm)' }}>{w.description}</p>
                <div className={pageStyles.rowBetween}>
                  <span className={pageStyles.muted}>
                    {w.user?.nama_karyawan || w.user_id} · Progres {w.progress_percent}%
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
              ? 'Belum ada task berstatus Submitted yang menunggu persetujuan.'
              : 'Belum ada task berstatus Approved.'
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
              <Link to={`/tasks/${t.id}`} style={{ fontWeight: 600, fontSize: 'var(--font-size-lg)' }}>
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
                <Link to={`/tasks/${t.id}`} style={{ fontSize: 'var(--font-size-xs)', fontWeight: 600 }}>
                  Lihat Detail &gt;&gt;
                </Link>
                <div className={pageStyles.rowGap}>
                  {t.status === TASK_STATUS.SUBMITTED && (
                    <Button
                      size="sm"
                      onClick={() => openReview('task', t, TASK_STATUS.APPROVED)}
                    >
                      <Check size={14} /> Approve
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
