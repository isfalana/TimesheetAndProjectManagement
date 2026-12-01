import { useCallback, useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import {
  AlertTriangle,
  Building2,
  CheckCircle2,
  Clock,
  FolderKanban,
  ListTodo,
  RefreshCw,
  Users,
} from 'lucide-react'
import { useAuth } from '@/app/providers/authContext'
import { ROLES } from '@/constants/roles'
import { TASK_STATUS } from '@/constants/statuses'
import { formatDate, formatMinutes, getTodayDateInput } from '@/lib/format'
import { dashboardService, projectService, unitService, userService } from '@/services/api'
import { AlertBanner, EmptyState, LoadingSpinner } from '@/components/feedback'
import {
  Button,
  Card,
  Input,
  PriorityBadge,
  Select,
  StatCard,
  StatusBadge,
} from '@/components/ui'
import pageStyles from '@/styles/page.module.css'
import styles from './DashboardPage.module.css'

export default function DashboardPage() {
  const { user, roleName } = useAuth()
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
        // Filter dropdown opsional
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
      <div className={pageStyles.pageHeader}>
        <div>
          <h1 className={pageStyles.pageTitle}>Dashboard</h1>
          <p className={pageStyles.pageSubtitle}>
            Selamat datang, {user?.nama_karyawan} — ringkasan aktivitas dan progres kerja.
          </p>
        </div>
        <div className={pageStyles.headerActions}>
          <Button variant="secondary" size="sm" onClick={loadSummary} loading={loading}>
            <RefreshCw size={15} /> Muat Ulang
          </Button>
          <Link to="/worklogs">
            <Button size="sm">Catat Worklog</Button>
          </Link>
        </div>
      </div>

      <div className={pageStyles.filterBar}>
        <Input
          label="Tanggal Referensi"
          type="date"
          value={date}
          onChange={(e) => setDate(e.target.value)}
        />
        {roleName === ROLES.ADMIN && (
          <Select
            label="Filter Unit"
            value={unitId}
            onChange={(e) => setUnitId(e.target.value)}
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
          label="Filter Project"
          value={projectId}
          onChange={(e) => setProjectId(e.target.value)}
        >
          <option value="">Semua Project</option>
          {projects.map((p) => (
            <option key={p.id} value={p.id}>
              {p.name}
            </option>
          ))}
        </Select>
        {roleName !== ROLES.STAFF && (
          <Select
            label="Filter Anggota"
            value={userId}
            onChange={(e) => setUserId(e.target.value)}
          >
            <option value="">Semua Anggota</option>
            {members.map((m) => (
              <option key={m.id_nik} value={m.id_nik}>
                {m.nama_karyawan} ({m.id_nik})
              </option>
            ))}
          </Select>
        )}
      </div>

      {error && <AlertBanner message={error} onRetry={loadSummary} />}

      {loading && !summary ? (
        <LoadingSpinner label="Memuat dashboard..." />
      ) : (
        <div className={styles.dashboardGrid}>
          <div className={pageStyles.stack}>
            <div className={styles.statsGrid}>
              <StatCard
                label="Total Task"
                value={totals.total_tasks ?? 0}
                subtext={`${totals.active_projects ?? 0} project aktif`}
                icon={<ListTodo size={18} />}
                tone="primary"
                to="/tasks"
              />
              <StatCard
                label="Menunggu Approval"
                value={totals.pending_approval_tasks ?? 0}
                subtext="Status Submitted"
                icon={<CheckCircle2 size={18} />}
                tone="info"
                to={roleName === ROLES.STAFF ? '/tasks?status=SUBMITTED' : '/approvals'}
              />
              <StatCard
                label="Perlu Revisi"
                value={totals.revision_tasks ?? 0}
                subtext="Segera ditindaklanjuti"
                icon={<AlertTriangle size={18} />}
                tone="warning"
                to="/tasks?status=REVISION"
              />
              <StatCard
                label="Melewati Tenggat"
                value={totals.overdue_tasks ?? 0}
                subtext={`${totals.due_soon_tasks ?? 0} mendekati deadline`}
                icon={<AlertTriangle size={18} />}
                tone="error"
                to="/tasks?overdue=true"
              />
              <StatCard
                label="Jam Kerja Hari Ini"
                value={formatMinutes(worklogMinutes.today)}
                subtext={`Minggu ini: ${formatMinutes(worklogMinutes.this_week)} · Bulan ini: ${formatMinutes(worklogMinutes.this_month)}`}
                icon={<Clock size={18} />}
                tone="success"
                to="/worklogs"
              />
              {roleName === ROLES.ADMIN ? (
                <StatCard
                  label="Unit & Pengguna Aktif"
                  value={`${totals.active_units ?? 0} / ${totals.active_users ?? 0}`}
                  subtext="Unit / Pengguna terdaftar"
                  icon={<Building2 size={18} />}
                  tone="primary"
                  to="/units"
                />
              ) : (
                <StatCard
                  label="Project Aktif"
                  value={totals.active_projects ?? 0}
                  subtext={
                    roleName === ROLES.KEPALA_UNIT
                      ? `${totals.active_users ?? 0} anggota unit`
                      : 'Project & aktivitas rutin'
                  }
                  icon={<FolderKanban size={18} />}
                  tone="primary"
                  to="/projects"
                />
              )}
            </div>

            <Card
              title="Distribusi Status Task"
              subtitle={`Referensi tanggal ${formatDate(summary?.reference_date)}`}
            >
              <div className={styles.statusDist}>
                {Object.values(TASK_STATUS).map((st) => (
                  <Link
                    key={st}
                    to={`/tasks?status=${st}`}
                    className={styles.statusBox}
                    style={{ textDecoration: 'none', color: 'inherit' }}
                  >
                    <StatusBadge status={st} />
                    <span className={styles.statusCount}>{tasksByStatus[st] ?? 0}</span>
                  </Link>
                ))}
              </div>
            </Card>

            {roleName !== ROLES.STAFF && (
              <Card
                title="Anggota Belum Mengisi Worklog"
                subtitle={`Tanggal ${formatDate(summary?.reference_date)}`}
                actions={
                  <span className={pageStyles.muted}>
                    <Users size={14} style={{ display: 'inline', verticalAlign: 'middle' }} />{' '}
                    {missingUsers.length} orang
                  </span>
                }
              >
                {missingUsers.length === 0 ? (
                  <EmptyState
                    title="Semua anggota sudah mengisi worklog"
                    description="Tidak ada anggota yang tercatat belum mengisi worklog pada tanggal referensi."
                  />
                ) : (
                  <div className={pageStyles.rowGap}>
                    {missingUsers.map((m) => (
                      <div
                        key={m.id_nik}
                        style={{
                          padding: '8px 12px',
                          borderRadius: 'var(--radius-md)',
                          backgroundColor: 'var(--color-warning-light)',
                          fontSize: 'var(--font-size-xs)',
                          fontWeight: 500,
                        }}
                      >
                        {m.nama_karyawan} ({m.id_nik}) · {m.unit?.nama_unit || '-'}
                      </div>
                    ))}
                  </div>
                )}
              </Card>
            )}
          </div>

          {/* Right Panel: List Prioritas & Perhatian (matching MockUp page 8) */}
          <Card
            title="List Prioritas & Perhatian"
            subtitle="Task revisi, melewati tenggat, dan mendekati tenggat"
            actions={
              <Link to="/tasks" style={{ fontSize: 'var(--font-size-xs)' }}>
                Lihat Detail &gt;&gt;
              </Link>
            }
          >
            <div className={styles.priorityPanel}>
              {revisionList.length === 0 &&
              overdueList.length === 0 &&
              dueSoonList.length === 0 ? (
                <EmptyState
                  title="Tidak ada item mendesak"
                  description="Belum ada task revisi, terlambat, atau mendekati tenggat."
                />
              ) : (
                <>
                  {revisionList.map((task) => (
                    <Link key={`rev-${task.id}`} to={`/tasks/${task.id}`} className={styles.priorityItem}>
                      <div className={pageStyles.rowBetween}>
                        <StatusBadge status={task.status} />
                        <PriorityBadge priority={task.priority} />
                      </div>
                      <span className={styles.priorityTitle}>{task.title}</span>
                      <span className={pageStyles.muted}>
                        {task.project?.name || '-'} · {task.assignee?.nama_karyawan || 'Belum ditugaskan'}
                      </span>
                    </Link>
                  ))}

                  {overdueList.map((task) => (
                    <Link key={`ovd-${task.id}`} to={`/tasks/${task.id}`} className={styles.priorityItem}>
                      <div className={pageStyles.rowBetween}>
                        <StatusBadge status={task.status} />
                        <span style={{ fontSize: 'var(--font-size-xs)', color: 'var(--color-error)', fontWeight: 600 }}>
                          Terlambat ({formatDate(task.deadline)})
                        </span>
                      </div>
                      <span className={styles.priorityTitle}>{task.title}</span>
                      <span className={pageStyles.muted}>
                        {task.project?.name || '-'} · Progres {task.progress_percent}%
                      </span>
                    </Link>
                  ))}

                  {dueSoonList.map((task) => (
                    <Link key={`due-${task.id}`} to={`/tasks/${task.id}`} className={styles.priorityItem}>
                      <div className={pageStyles.rowBetween}>
                        <StatusBadge status={task.status} />
                        <span style={{ fontSize: 'var(--font-size-xs)', color: '#b45309', fontWeight: 600 }}>
                          Deadline {formatDate(task.deadline)}
                        </span>
                      </div>
                      <span className={styles.priorityTitle}>{task.title}</span>
                      <span className={pageStyles.muted}>
                        {task.project?.name || '-'} · Progres {task.progress_percent}%
                      </span>
                    </Link>
                  ))}
                </>
              )}
            </div>
          </Card>
        </div>
      )}
    </div>
  )
}
