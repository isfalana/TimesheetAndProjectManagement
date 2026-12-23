import { useCallback, useEffect, useMemo, useState } from 'react'
import { Link } from 'react-router-dom'
import { AlertTriangle, CheckCircle2, Info, Loader2, Search, XCircle } from 'lucide-react'
import { useAuth } from '@/app/providers/authContext'
import { ROLES } from '@/constants/roles'
import { TEMPLATE_FREQUENCY_LABELS } from '@/constants/statuses'
import { formatMinutes } from '@/lib/format'
import { templateService, userService } from '@/services/api'
import { AlertBanner, useToast } from '@/components/feedback'
import { Badge, Button, Input, Modal, MultiAssigneePicker } from '@/components/ui'
import { createTasksPerAssignee } from '@/features/tasks/createTasksPerAssignee'
import styles from './ProjectPattern.module.css'

/**
 * Langkah 2 (khusus project 🔁 Rutin): pilih template aktivitas lalu buat task
 * satu per satu lewat POST /templates/:id/create-task.
 * Komponen ini dirender secara kondisional oleh parent saat project baru dibuat.
 */
export default function TemplateStepModal({ project, unitId, onClose, onCreated }) {
  const { roleName } = useAuth()
  const toast = useToast()
  const isStaff = roleName === ROLES.STAFF

  const [templates, setTemplates] = useState([])
  const [members, setMembers] = useState([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [query, setQuery] = useState('')
  const [selected, setSelected] = useState([])
  const [assigneeIds, setAssigneeIds] = useState([])
  const [phase, setPhase] = useState('select') // 'select' | 'running' | 'done'
  const [progress, setProgress] = useState({ done: 0, total: 0 })
  const [createdCount, setCreatedCount] = useState(0)
  const [failures, setFailures] = useState([])

  const loadTemplates = useCallback(async () => {
    setLoading(true)
    setError('')
    try {
      const reqs = [
        templateService.list({ include_global: true, limit: 100, ...(unitId ? { unit_id: unitId } : {}) }),
      ]
      if (!isStaff) {
        reqs.push(userService.list({ limit: 100, is_active: true, ...(unitId ? { unit_id: unitId } : {}) }))
      }
      const res = await Promise.all(reqs)
      setTemplates(res[0]?.items || [])
      if (!isStaff) setMembers(res[1]?.items || [])
    } catch (err) {
      setError(err.userMessage || 'Gagal memuat template aktivitas')
    } finally {
      setLoading(false)
    }
  }, [unitId, isStaff])

  useEffect(() => {
    const id = setTimeout(loadTemplates, 0)
    return () => clearTimeout(id)
  }, [loadTemplates])

  const visibleTemplates = useMemo(() => {
    const q = query.trim().toLowerCase()
    if (!q) return templates
    return templates.filter(
      (t) =>
        t.name?.toLowerCase().includes(q) ||
        t.description?.toLowerCase().includes(q),
    )
  }, [templates, query])

  const toggle = (id) => {
    setSelected((prev) => (prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]))
  }

  const pairLabel = (pair) => {
    const tpl = templates.find((t) => t.id === pair.id)
    const member = members.find((m) => m.id_nik === pair.assigneeId)
    return member ? `${tpl?.name || 'Aktivitas'} (${member.nama_karyawan})` : tpl?.name || 'Aktivitas'
  }

  const runCreate = async (pairs) => {
    if (!pairs.length) return
    setPhase('running')
    setFailures([])
    setProgress({ done: 0, total: pairs.length })

    const failed = []
    let ok = 0
    let done = 0

    // Poin 8: satu request bulk per template untuk N PIC, dengan partial success.
    const grouped = new Map()
    for (const pair of pairs) {
      const list = grouped.get(pair.id) || []
      list.push(pair)
      grouped.set(pair.id, list)
    }

    for (const [templateId, templatePairs] of grouped.entries()) {
      const assigneeIds = !isStaff ? templatePairs.map((p) => p.assigneeId).filter(Boolean) : []
      try {
        const res = await createTasksPerAssignee({
          assigneeIds,
          members,
          createBulk: ({ assignee_ids, client_request_id }) =>
            templateService.createTasksBulk(templateId, {
              project_id: project.id,
              assignee_ids,
              client_request_id,
            }),
          createOne: (assigneeId) =>
            templateService.createTask(templateId, {
              project_id: project.id,
              ...(assigneeId ? { assignee_id: assigneeId } : {}),
            }),
        })
        ok += res.createdCount
        for (const detail of res.failedDetails || []) {
          const pair =
            templatePairs.find((p) => (p.assigneeId || null) === detail.id_nik) || templatePairs[0]
          failed.push({
            id: pair.id,
            assigneeId: pair.assigneeId,
            name: pairLabel(pair),
            message: detail.message || 'Gagal membuat task dari template',
          })
        }
      } catch (err) {
        const details = err?.bulkResult?.failedDetails || []
        for (const pair of templatePairs) {
          const match = details.find((d) => d.id_nik === (pair.assigneeId || null))
          failed.push({
            id: pair.id,
            assigneeId: pair.assigneeId,
            name: pairLabel(pair),
            message: match?.message || err?.userMessage || 'Gagal membuat task dari template',
          })
        }
      }
      done += templatePairs.length
      setProgress({ done, total: pairs.length })
    }

    setCreatedCount((c) => c + ok)
    setFailures(failed)
    setPhase('done')
    if (ok > 0) {
      toast.success(`${ok} aktivitas rutin berhasil dibuat`)
      onCreated?.()
    }
  }

  const buildPairsFromSelection = () => {
    const targets = !isStaff && assigneeIds.length > 0 ? assigneeIds : [null]
    return selected.flatMap((id) => targets.map((assigneeId) => ({ id, assigneeId })))
  }

  const totalToCreate = selected.length * (!isStaff && assigneeIds.length > 0 ? assigneeIds.length : 1)


  const footer = (() => {
    if (phase === 'running') {
      return (
        <span style={{ fontSize: 'var(--font-size-xs)', color: 'var(--color-text-secondary)' }}>
          <Loader2 size={13} className={styles.spin} style={{ verticalAlign: -2 }} />{' '}
          Membuat {progress.done}/{progress.total}...
        </span>
      )
    }
    if (phase === 'done') {
      return (
        <>
          {failures.length > 0 && (
            <Button variant="ghost" onClick={() => runCreate(failures)}>
              <AlertTriangle size={14} /> Coba lagi yang gagal
            </Button>
          )}
          <Button onClick={onClose}>Selesai</Button>
        </>
      )
    }
    return (
      <>
        <Button variant="ghost" onClick={onClose}>
          Lewati, nanti saja
        </Button>
        <Button
          type="button"
          disabled={selected.length === 0}
          onClick={() => runCreate(buildPairsFromSelection())}
        >
          Buat {totalToCreate} Aktivitas
        </Button>
      </>
    )
  })()

  return (
    <Modal
      open
      onClose={phase === 'running' ? () => {} : onClose}
      title={`Tambah Proyek — Langkah 2 dari 2`}
      size="md"
      footer={footer}
    >
      <div style={{ marginBottom: 'var(--space-3)' }}>
        <p className={styles.patternHint} style={{ marginBottom: 6 }}>
          Proyek rutin <strong>{project?.name}</strong> sudah dibuat. Centang aktivitas rutin yang
          ingin dijadikan task tetap (dibuat sekali, bukan diulang otomatis tiap hari):
        </p>
      </div>

      {error && <AlertBanner message={error} onRetry={loadTemplates} />}

      {phase === 'select' && (
        <>
          <div className={styles.tplToolbar}>
            <Input
              label="Cari aktivitas"
              placeholder="Nama template..."
              leftIcon={<Search size={15} />}
              value={query}
              onChange={(e) => setQuery(e.target.value)}
            />
          </div>

          {loading ? (
            <p className={styles.patternHint}>Memuat daftar template...</p>
          ) : templates.length === 0 ? (
            <div className={styles.tplNote}>
              <Info size={15} style={{ flexShrink: 0, marginTop: 1 }} />
              <span>
                Belum ada template aktivitas untuk unit ini. Anda tetap bisa melanjutkan tanpa
                aktivitas, lalu menambahkannya lewat menu{' '}
                {!isStaff && <Link to="/templates">Template Aktivitas</Link>}.
              </span>
            </div>
          ) : (
            <div className={styles.tplList}>
              {visibleTemplates.map((t) => {
                const active = selected.includes(t.id)
                return (
                  <label
                    key={t.id}
                    className={[styles.tplItem, active ? styles.tplItemActive : '']
                      .filter(Boolean)
                      .join(' ')}
                  >
                    <input
                      type="checkbox"
                      className={styles.tplCheckbox}
                      checked={active}
                      onChange={() => toggle(t.id)}
                    />
                    <span className={styles.tplInfo}>
                      <span className={styles.tplTitleRow}>
                        <strong>{t.name}</strong>
                        <Badge tone="info" soft>
                          {TEMPLATE_FREQUENCY_LABELS[t.frequency] || t.frequency || '-'}
                        </Badge>
                      </span>
                      <span className={styles.tplMeta}>
                        {t.unit_id ? 'Unit' : 'Semua Unit'} ·{' '}
                        {t.default_duration_minutes
                          ? `±${formatMinutes(t.default_duration_minutes)}/hari`
                          : 'tanpa estimasi'}
                      </span>
                      {t.default_target && <span className={styles.tplTarget}>"{t.default_target}"</span>}
                    </span>
                  </label>
                )
              })}
              {visibleTemplates.length === 0 && (
                <p className={styles.patternHint}>Tidak ada template yang cocok dengan pencarian.</p>
              )}
            </div>
          )}

          {!isStaff && (
            <div style={{ marginTop: 'var(--space-3)' }}>
              <MultiAssigneePicker
                label="PIC untuk aktivitas di atas"
                members={members}
                value={assigneeIds}
                onChange={setAssigneeIds}
              />
            </div>
          )}

          <div className={styles.tplNote}>
            <Info size={15} style={{ flexShrink: 0, marginTop: 1 }} />
            <span>
              Satu tugas rutin dibuat per aktivitas (status Draf, jenis Rutin, target & estimasi
              mengikuti template). Tugas ini bersifat tetap — pencatatan harian dilakukan lewat
              worklog, bukan membuat tugas baru setiap hari. Anda bisa melewati langkah ini dan
              menambahkan aktivitas nanti.
            </span>
          </div>
        </>
      )}

      {phase === 'running' && (
        <div className={styles.stepProgress}>
          <Loader2
            size={26}
            className={styles.spin}
            style={{ color: 'var(--color-primary)' }}
          />
          <strong style={{ fontSize: 'var(--font-size-sm)' }}>
            Membuat {progress.done}/{progress.total} aktivitas...
          </strong>
          <div className={styles.stepProgressBar}>
            <div
              className={styles.stepProgressFill}
              style={{
                width: `${progress.total ? Math.round((progress.done / progress.total) * 100) : 0}%`,
              }}
            />
          </div>
        </div>
      )}

      {phase === 'done' && (
        <div className={styles.stepSummary}>
          <div className={styles.stepSummaryItem}>
            <CheckCircle2 size={16} style={{ color: 'var(--color-success)', flexShrink: 0 }} />
            <span>
              {createdCount > 0
                ? `${createdCount} aktivitas rutin berhasil dibuat di project ${project?.name}.`
                : 'Tidak ada aktivitas yang berhasil dibuat.'}
            </span>
          </div>
          {failures.length > 0 && (
            <>
              <div className={styles.stepSummaryItem}>
                <AlertTriangle size={16} style={{ color: 'var(--color-warning)', flexShrink: 0 }} />
                <span>{failures.length} aktivitas gagal dibuat:</span>
              </div>
              <div className={styles.failList}>
                {failures.map((f) => (
                  <div key={`${f.id}-${f.assigneeId || 'none'}`} className={styles.failItem}>
                    <XCircle size={14} style={{ color: 'var(--color-error)', flexShrink: 0, marginTop: 1 }} />
                    <span>
                      <strong>{f.name}</strong> — {f.message}
                    </span>
                  </div>
                ))}
              </div>
            </>
          )}
        </div>
      )}
    </Modal>
  )
}
