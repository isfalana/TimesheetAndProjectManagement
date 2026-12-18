import { useCallback, useEffect, useState } from 'react'
import { Link, useLocation } from 'react-router-dom'
import { BarChart3, RefreshCw } from 'lucide-react'
import { useAuth } from '@/app/providers/authContext'
import { ROLES } from '@/constants/roles'
import { formatDate, formatMinutes, getTodayDateInput } from '@/lib/format'
import { dashboardService, projectService, unitService, userService } from '@/services/api'
import { AlertBanner, EmptyState, LoadingSpinner } from '@/components/feedback'
import {
  Avatar,
  Button,
  Card,
  Input,
  PriorityBadge,
  Select,
  StatusBadge,
} from '@/components/ui'
import tsStyles from '@/features/timesheet/TimesheetWorkspacePage.module.css'
import pageStyles from '@/styles/page.module.css'
import styles from './DashboardPage.module.css'

export default function DashboardPage() {
  const { roleName } = useAuth()
  const location = useLocation()
  const taskDetailState = {
    from: location.pathname + location.search,
    fromLabel: 'Kembali ke Beranda',
  }
  const [date, setDate] = useState(() => getTodayDateInput())
  const [unitId, setUnitId] = useState('')
  const [projectId, setProjectId] = useState('')
  const [userId, setUserId] = useState('')

  const [units, setUnits] = useState([])
  const [projects, setProjects] = useState([])
  const [members, setMembers] = useState([])

  const [summary, setSummary] = useState(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')

  const scopedMembers = unitId
    ? members.filter((m) => m.id_unit === unitId)
    : members
  const scopedProjects = unitId
    ? projects.filter((p) => p.unit_id === unitId)
    : projects

  useEffect(() => {
    const loadFilters = async () => {
      try {
        const requests = [projectService.list({ limit: 100 })]
        if (roleName === ROLES.ADMIN) {
          requests.push(unitService.list({ limit: 100, is_active: true }))
        }
        if (roleName !== ROLES.STAFF) {
          requests.push(userService.list({ limit: 100, is_active: true }))
        }
        const results = await Promise.all(requests)
        setProjects(results[0]?.items || [])
        let idx = 1
        if (roleName === ROLES.ADMIN) {
          setUnits(results[idx]?.items || [])
          idx += 1
        }
        if (roleName !== ROLES.STAFF) {
          setMembers(results[idx]?.items || [])
        }
      } catch {
        // Opsional
      }
    }
    loadFilters()
  }, [roleName])

  const loadSummary = useCallback(async () => {
    setLoading(true)
    setError('')
    try {
      const params = { date }
      if (roleName === ROLES.ADMIN && unitId) params.unit_id = unitId
      if (projectId) params.project_id = projectId
      if (roleName !== ROLES.STAFF && userId) params.user_id = userId
      const data = await dashboardService.getSummary(params)
      setSummary(data)
    } catch (err) {
      setError(err.userMessage || 'Gagal memuat ringkasan dashboard')
    } finally {
      setLoading(false)
    }
  }, [date, unitId, projectId, userId, roleName])

  useEffect(() => {
    const id = setTimeout(loadSummary, 0)
    return () => clearTimeout(id)
  }, [loadSummary])

  const totals = summary?.totals || {}
  const tasksByStatus = summary?.tasks_by_status || {}
  const worklogMinutes = summary?.worklog_minutes || {}
  const overdueList = summary?.overdue_task_list || []
  const dueSoonList = summary?.due_soon_task_list || []
  const revisionList = summary?.revision_task_list || []
  const missingUsers = summary?.missing_worklog_users || []

  return (
    <div className={pageStyles.page}>
      <div className={tsStyles.breadcrumb}>
        <span>Beranda</span>
      </div>

      <div className={pageStyles.pageHeader}>
        <div className={tsStyles.titleLeft}>
          <div className={tsStyles.titleIcon}>
            <BarChart3 size={19} />
          </div>
          <div>
            <h1 className={pageStyles.pageTitle}>Beranda</h1>
            <p className={pageStyles.pageSubtitle}>
              Ringkasan proyek, progres tugas, dan aktivitas harian unit kerja.
            </p>
          </div>
        </div>

        <div className={pageStyles.headerActions}>
          <Button variant="secondary" size="sm" onClick={loadSummary} loading={loading}>
            <RefreshCw size={14} /> Muat Ulang
          </Button>
        </div>
      </div>

      <div className={pageStyles.filterBar}>
        <Input
          label="Tanggal Acuan"
          type="date"
          value={date}
          onChange={(e) => setDate(e.target.value)}
        />
        {roleName === ROLES.ADMIN && (
          <Select
            label="Unit"
            value={unitId}
            onChange={(e) => {
              const nextUnit = e.target.value
              setUnitId(nextUnit)
              if (userId) {
                const nextMembers = nextUnit ? members.filter((m) => m.id_unit === nextUnit) : members
                if (!nextMembers.some((m) => m.id_nik === userId)) setUserId('')
              }
              if (projectId) {
                const nextProjects = nextUnit ? projects.filter((p) => p.unit_id === nextUnit) : projects
                if (!nextProjects.some((p) => p.id === projectId)) setProjectId('')
              }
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
          value={projectId}
          onChange={(e) => setProjectId(e.target.value)}
        >
          <option value="">{unitId ? 'Semua Proyek Unit' : 'Semua Proyek'}</option>
          {scopedProjects.map((p) => (
            <option key={p.id} value={p.id}>
              {p.name}
            </option>
          ))}
        </Select>
        {roleName !== ROLES.STAFF && (
          <Select
            label="Anggota"
            value={userId}
            onChange={(e) => setUserId(e.target.value)}
          >
            <option value="">{unitId ? 'Semua Anggota Unit' : 'Semua Anggota'}</option>
            {scopedMembers.map((m) => (
              <option key={m.id_nik} value={m.id_nik}>
                {m.nama_karyawan}
              </option>
            ))}
          </Select>
        )}
      </div>

      {error && <AlertBanner message={error} onRetry={loadSummary} />}

      {loading && !summary ? (
        <LoadingSpinner label="Memuat beranda..." />
      ) : (
        <>
          {/* Top 5 Cards Grid matching Page 8 */}
          <div className={styles.topCardsGrid}>
            <div className={styles.tallCard}>
              <div className={styles.tallHeader}>
                <span>Total Proyek</span>
                <Link to="/projects" style={{ fontSize: 'var(--font-size-xs)' }}>
                  Detail &gt;&gt;
                </Link>
              </div>
              <div>
                <div className={styles.tallMetric}>{totals.active_projects ?? 0}</div>
                <span className={pageStyles.muted}>Proyek aktif dalam cakupan</span>
              </div>
              <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
                <div className={pageStyles.rowBetween}>
                  <span className={pageStyles.muted}>Unit Aktif</span>
                  <strong>{totals.active_units ?? 0}</strong>
                </div>
                <div className={pageStyles.rowBetween}>
                  <span className={pageStyles.muted}>Pengguna Aktif</span>
                  <strong>{totals.active_users ?? 0}</strong>
                </div>
              </div>
            </div>

            <div className={styles.tallCard}>
              <div className={styles.tallHeader}>
                <span>Total Tugas</span>
              </div>
              <div>
                <div className={styles.tallMetric}>{totals.total_tasks ?? 0}</div>
                <span className={pageStyles.muted}>
                  Menunggu persetujuan: {totals.pending_approval_tasks ?? 0} ? Terlambat: {totals.overdue_tasks ?? 0}
                </span>
                <div className={pageStyles.muted} style={{ marginTop: 4 }}>
                  Worklog perlu diperiksa: <strong>{totals.pending_review_worklogs ?? 0}</strong>
                </div>
              </div>
              <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
                <div className={pageStyles.rowBetween}>
                  <span className={pageStyles.muted}>Jam Kerja Hari Ini</span>
                  <strong>{formatMinutes(worklogMinutes.today)}</strong>
                </div>
                <div className={pageStyles.rowBetween}>
                  <span className={pageStyles.muted}>Minggu Ini / Bulan Ini</span>
                  <strong>
                    {formatMinutes(worklogMinutes.this_week)} /{' '}
                    {formatMinutes(worklogMinutes.this_month)}
                  </strong>
                </div>
              </div>
            </div>

            <Link to="/tasks?status=REVISION" className={styles.metricTile}>
              <span className={styles.metricTitle}>Perlu Revisi / Ditunda</span>
              <span className={styles.metricNumber} style={{ color: 'var(--color-warning-strong)' }}>
                {tasksByStatus.REVISION ?? 0}
              </span>
              <span className={styles.metricCaption}>Tugas</span>
            </Link>

            <Link to="/tasks?status=IN_PROGRESS" className={styles.metricTile}>
              <span className={styles.metricTitle}>Sedang Dikerjakan</span>
              <span className={styles.metricNumber} style={{ color: 'var(--color-info)' }}>
                {tasksByStatus.IN_PROGRESS ?? 0}
              </span>
              <span className={styles.metricCaption}>Tugas</span>
            </Link>

            <Link to="/tasks?status=APPROVED" className={styles.metricTile}>
              <span className={styles.metricTitle}>Selesai</span>
              <span className={styles.metricNumber} style={{ color: 'var(--color-success)' }}>
                {tasksByStatus.APPROVED ?? 0}
              </span>
              <span className={styles.metricCaption}>Tugas</span>
            </Link>
          </div>

          <div className={styles.bottomGrid}>
            <Card
              title="Tugas Mendesak & Perlu Perhatian"
              subtitle="Perlu revisi, melewati deadline, dan mendekati deadline"
            >
              {revisionList.length === 0 &&
              overdueList.length === 0 &&
              dueSoonList.length === 0 ? (
                <EmptyState
                  title="Tidak ada tugas mendesak"
                  description="Semua pekerjaan berjalan sesuai jadwal."
                />
              ) : (
                <div className={pageStyles.stack}>
                  {[...revisionList, ...overdueList, ...dueSoonList]
                    .slice(0, 6)
                    .map((t) => (
                      <Link
                        key={t.id}
                        to={`/tasks/${t.id}`}
                        state={taskDetailState}
                        className={pageStyles.itemCard}
                        style={{ textDecoration: 'none', color: 'inherit' }}
                      >
                        <div className={pageStyles.rowBetween}>
                          <StatusBadge status={t.status} />
                          <PriorityBadge priority={t.priority} />
                        </div>
                        <strong>{t.title}</strong>
                        <span className={pageStyles.muted}>
                          {t.project?.name || '-'} · Deadline {formatDate(t.deadline)} ·{' '}
                          {t.progress_percent}%
                        </span>
                      </Link>
                    ))}
                </div>
              )}
            </Card>

            {roleName !== ROLES.STAFF ? (
              <Card
                title="Anggota Belum Mengisi Kegiatan Kerja"
                subtitle={`Tanggal ${formatDate(summary?.reference_date)}`}
              >
                {missingUsers.length === 0 ? (
                  <EmptyState
                    title="Lengkap!"
                    description="Seluruh anggota unit sudah mencatat kegiatan kerja pada tanggal acuan."
                  />
                ) : (
                  <div className={styles.missingGrid}>
                    {missingUsers.map((m) => (
                      <div key={m.id_nik} className={styles.missingItem}>
                        <Avatar name={m.nama_karyawan} size={30} />
                        <div className={styles.missingMeta}>
                          <span className={styles.missingName}>{m.nama_karyawan}</span>
                          <span className={styles.missingUnit}>
                            {m.unit?.nama_unit || '-'}
                          </span>
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </Card>
            ) : (
              <Card title="Ringkasan Status Tugas">
                <div className={pageStyles.stack}>
                  {Object.entries(tasksByStatus).map(([st, count]) => (
                    <div key={st} className={pageStyles.rowBetween}>
                      <StatusBadge status={st} />
                      <strong>{count} tugas</strong>
                    </div>
                  ))}
                </div>
              </Card>
            )}
          </div>
        </>
      )}
    </div>
  )
}
