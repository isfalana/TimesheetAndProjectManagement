import { Fragment, useCallback, useEffect, useMemo, useState } from 'react'
import { Link, useLocation } from 'react-router-dom'
import {
  Calendar,
  CheckCircle2,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  Clock,
  Flag,
  Kanban,
  List,
  Table2,
} from 'lucide-react'
import { useAuth } from '@/app/providers/authContext'
import { ROLES } from '@/constants/roles'
import { ALLOWED_TASK_TRANSITIONS, TASK_STATUS, TASK_STATUS_META } from '@/constants/statuses'
import {
  addDaysToDateStr,
  formatDate,
  formatMediumDate,
  formatMinutes,
  formatShortDate,
  getMondayOfWeek,
  getTodayDateInput,
  getWeekDays,
} from '@/lib/format'
import {
  projectService,
  taskService,
  unitService,
  userService,
  worklogService,
} from '@/services/api'
import { AlertBanner, EmptyState, LoadingSpinner, useToast } from '@/components/feedback'
import {
  Avatar,
  AvatarStack,
  Badge,
  Button,
  Modal,
  PriorityBadge,
  StatusBadge,
} from '@/components/ui'
import styles from './TimesheetWorkspacePage.module.css'
import pageStyles from '@/styles/page.module.css'

const STATUS_GROUP_ORDER = [
  TASK_STATUS.IN_PROGRESS,
  TASK_STATUS.DRAFT,
  TASK_STATUS.REVISION,
  TASK_STATUS.SUBMITTED,
  TASK_STATUS.APPROVED,
]

export default function TimesheetWorkspacePage() {
  const { roleName } = useAuth()
  const location = useLocation()
  const toast = useToast()

  const [view, setView] = useState('grid') // 'grid' | 'list' | 'board'
  const [weekMonday, setWeekMonday] = useState(() => getMondayOfWeek(getTodayDateInput()))
  const todayIso = getTodayDateInput()

  const [tasks, setTasks] = useState([])
  const [worklogs, setWorklogs] = useState([])
  const [projects, setProjects] = useState([])
  const [members, setMembers] = useState([])
  const [units, setUnits] = useState([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')

  const [filterProject, setFilterProject] = useState('')
  const [filterMember, setFilterMember] = useState('')
  const [filterUnit, setFilterUnit] = useState('')

  const scopedMembers = filterUnit
    ? members.filter((m) => m.id_unit === filterUnit)
    : members
  const scopedProjects = filterUnit
    ? projects.filter((p) => p.unit_id === filterUnit)
    : projects
  const [collapsedGroups, setCollapsedGroups] = useState({})

  // Selected Cell Read-Only Detail Modal: { task, dateIso }
  const [selectedCell, setSelectedCell] = useState(null)
  const [boardWarning, setBoardWarning] = useState({ open: false, title: '', message: '' })

  const changeBoardTaskStatus = async (task, nextStatus) => {
    if (!task || task.status === nextStatus) return
    const currentLabel = TASK_STATUS_META[task.status]?.label || task.status
    const nextLabel = TASK_STATUS_META[nextStatus]?.label || nextStatus
    const progress = Number(task.progress_percent ?? 0)
    const isReviewer = roleName === ROLES.ADMIN || roleName === ROLES.KEPALA_UNIT

    if (!isReviewer && [TASK_STATUS.APPROVED, TASK_STATUS.REVISION].includes(nextStatus)) {
      setBoardWarning({
        open: true,
        title: 'Akses Tidak Tersedia',
        message: `Sebagai Staf, Anda tidak memiliki akses untuk memindahkan tugas "${task.title}" ke status ${nextLabel}. Status tersebut hanya dapat ditetapkan oleh Kepala Unit atau Administrator setelah tugas dikirim.`,
      })
      return
    }

    const allowedForRole = (ALLOWED_TASK_TRANSITIONS[task.status] || []).filter((st) =>
      isReviewer ? true : ![TASK_STATUS.APPROVED, TASK_STATUS.REVISION].includes(st),
    )
    if (!allowedForRole.includes(nextStatus)) {
      const allowedLabels = allowedForRole
        .map((st) => TASK_STATUS_META[st]?.label || st)
        .join(', ')
      setBoardWarning({
        open: true,
        title: 'Alur Status Tidak Sesuai',
        message: allowedLabels
          ? `Tugas "${task.title}" saat ini berstatus ${currentLabel} dan tidak dapat dipindahkan langsung ke ${nextLabel}. Status tujuan yang diperbolehkan untuk Anda dari ${currentLabel}: ${allowedLabels}.`
          : `Tugas "${task.title}" saat ini berstatus ${currentLabel}. Tidak ada perpindahan status lanjutan yang dapat Anda lakukan dari status ini.`,
      })
      return
    }

    if ([TASK_STATUS.SUBMITTED, TASK_STATUS.APPROVED].includes(nextStatus) && progress < 100) {
      setBoardWarning({
        open: true,
        title: 'Tugas Belum Selesai',
        message: `Tugas "${task.title}" belum selesai (progres saat ini ${progress}%). Buka detail tugas dan selesaikan semua subtask hingga progres mencapai 100% sebelum memindahkan ke ${nextLabel}.`,
      })
      return
    }

    if (nextStatus === TASK_STATUS.REVISION) {
      setBoardWarning({
        open: true,
        title: 'Perlu Catatan Revisi',
        message: `Untuk mengembalikan tugas "${task.title}" ke status Revisi, silakan buka halaman detail tugas lalu isi catatan perbaikan agar staf mengetahui bagian yang harus diperbaiki.`,
      })
      return
    }

    try {
      await taskService.changeStatus(task.id, {
        status: nextStatus,
        progress_percent: nextStatus === TASK_STATUS.APPROVED ? 100 : task.progress_percent,
      })
      toast.success(`Status diubah ke ${nextLabel}`)
      loadData()
    } catch (err) {
      setBoardWarning({
        open: true,
        title: 'Tidak Dapat Mengubah Status',
        message: err.userMessage || 'Gagal mengubah status task',
      })
    }
  }

  const handleBoardDrop = (e, nextStatus) => {
    e.preventDefault()
    const taskId = e.dataTransfer.getData('text/task-id')
    if (!taskId) return
    changeBoardTaskStatus(tasks.find((item) => item.id === taskId), nextStatus)
  }

  const taskDetailState = {
    from: location.pathname + location.search,
    fromLabel: 'Kembali ke Timesheet',
  }

  const weekDays = useMemo(() => getWeekDays(weekMonday), [weekMonday])
  const weekStart = weekDays[0].iso
  const weekEnd = weekDays[6].iso

  const loadData = useCallback(async () => {
    setLoading(true)
    setError('')
    try {
      const taskParams = { limit: 100 }
      const wlParams = { start_date: weekStart, end_date: weekEnd, limit: 100 }
      if (roleName === ROLES.ADMIN && filterUnit) {
        taskParams.unit_id = filterUnit
        wlParams.unit_id = filterUnit
      }
      if (filterProject) {
        taskParams.project_id = filterProject
        wlParams.project_id = filterProject
      }
      if (roleName !== ROLES.STAFF && filterMember) {
        taskParams.assignee_id = filterMember
        wlParams.user_id = filterMember
      }

      const reqs = [
        taskService.list(taskParams),
        worklogService.list(wlParams),
        projectService.list({ limit: 100 }),
      ]
      if (roleName !== ROLES.STAFF) {
        reqs.push(userService.list({ limit: 100, is_active: true }))
      }
      if (roleName === ROLES.ADMIN) {
        reqs.push(unitService.list({ limit: 100, is_active: true }))
      }

      const res = await Promise.all(reqs)
      setTasks(res[0]?.items || [])
      setWorklogs(res[1]?.items || [])
      setProjects(res[2]?.items || [])
      let idx = 3
      if (roleName !== ROLES.STAFF) {
        setMembers(res[idx]?.items || [])
        idx += 1
      }
      if (roleName === ROLES.ADMIN) {
        setUnits(res[idx]?.items || [])
      }
    } catch (err) {
      setError(err.userMessage || 'Gagal memuat data timesheet')
    } finally {
      setLoading(false)
    }
  }, [weekStart, weekEnd, filterProject, filterMember, filterUnit, roleName])

  useEffect(() => {
    const id = setTimeout(loadData, 0)
    return () => clearTimeout(id)
  }, [loadData])

  useEffect(() => {
    const handleWorklogSaved = () => loadData()
    window.addEventListener('timesheet:worklog-saved', handleWorklogSaved)
    return () => window.removeEventListener('timesheet:worklog-saved', handleWorklogSaved)
  }, [loadData])

  // Aggregate worklogs by [task_id][work_date]
  const cellMap = useMemo(() => {
    const map = {}
    for (const w of worklogs) {
      const d = String(w.work_date).slice(0, 10)
      if (!map[w.task_id]) map[w.task_id] = {}
      if (!map[w.task_id][d]) map[w.task_id][d] = { totalMinutes: 0, entries: [] }
      map[w.task_id][d].totalMinutes += Number(w.duration_minutes || 0)
      map[w.task_id][d].entries.push(w)
    }
    return map
  }, [worklogs])

  const dailyTotals = useMemo(() => {
    const totals = {}
    let weekGrandTotal = 0
    for (const day of weekDays) {
      totals[day.iso] = 0
    }
    for (const w of worklogs) {
      const d = String(w.work_date).slice(0, 10)
      if (totals[d] !== undefined) {
        totals[d] += Number(w.duration_minutes || 0)
      }
      weekGrandTotal += Number(w.duration_minutes || 0)
    }
    return { byDay: totals, weekGrandTotal }
  }, [worklogs, weekDays])

  const taskTotalsMap = useMemo(() => {
    const m = {}
    for (const w of worklogs) {
      m[w.task_id] = (m[w.task_id] || 0) + Number(w.duration_minutes || 0)
    }
    return m
  }, [worklogs])

  const groupedTasks = useMemo(() => {
    return STATUS_GROUP_ORDER.map((st) => {
      const list = tasks.filter((t) => t.status === st)
      const groupMinutes = list.reduce((sum, t) => sum + (taskTotalsMap[t.id] || 0), 0)
      return { status: st, items: list, totalMinutes: groupMinutes }
    }).filter((g) => g.items.length > 0)
  }, [tasks, taskTotalsMap])

  const cellEntries = useMemo(() => {
    if (!selectedCell) return []
    return cellMap[selectedCell.task.id]?.[selectedCell.dateIso]?.entries || []
  }, [selectedCell, cellMap])

  const teamNames = useMemo(
    () => tasks.map((t) => t.assignee?.nama_karyawan).filter(Boolean),
    [tasks],
  )

  const currentWeekMonday = getMondayOfWeek(todayIso)
  const lastWeekMonday = addDaysToDateStr(currentWeekMonday, -7)

  const pendingApprovalCount = tasks.filter((t) => t.status === TASK_STATUS.SUBMITTED).length
  const revisionCount = tasks.filter((t) => t.status === TASK_STATUS.REVISION).length

  return (
    <div className={pageStyles.page}>
      <div className={styles.breadcrumb}>
        <Link to="/spaces">Unit</Link>
        <span>/</span>
        <span>Timesheet</span>
      </div>

      {/* Header */}
      <div className={pageStyles.pageHeader}>
        <div className={styles.titleLeft}>
          <div className={styles.titleIcon}>
            <Clock size={19} />
          </div>
          <div>
            <h1 className={pageStyles.pageTitle}>Timesheet</h1>
            <p className={pageStyles.pageSubtitle}>
              Ringkasan dan pemantauan waktu kerja tim berdasarkan catatan kegiatan harian.
            </p>
          </div>
        </div>

        <div className={pageStyles.headerActions}>
          <AvatarStack names={teamNames} max={4} size={28} />
        </div>
      </div>

      {/* View Switcher Tabs (Grid | List | Board) + Filters */}
      <div className={styles.viewTabsRow}>
        <div className={styles.viewTabs}>
          <button
            type="button"
            className={[styles.viewTab, view === 'grid' ? styles.viewTabActive : ''].join(' ')}
            onClick={() => setView('grid')}
          >
            <Table2 size={15} /> Tabel
          </button>
          <button
            type="button"
            className={[styles.viewTab, view === 'list' ? styles.viewTabActive : ''].join(' ')}
            onClick={() => setView('list')}
          >
            <List size={15} /> Daftar
          </button>
          <button
            type="button"
            className={[styles.viewTab, view === 'board' ? styles.viewTabActive : ''].join(' ')}
            onClick={() => setView('board')}
          >
            <Kanban size={15} /> Papan Status
          </button>
        </div>

        <div className={styles.filterGroup}>
          {roleName === ROLES.ADMIN && (
            <select
              value={filterUnit}
              onChange={(e) => {
                const nextUnit = e.target.value
                setFilterUnit(nextUnit)
                if (filterMember) {
                  const nextMembers = nextUnit ? members.filter((m) => m.id_unit === nextUnit) : members
                  if (!nextMembers.some((m) => m.id_nik === filterMember)) setFilterMember('')
                }
                if (filterProject) {
                  const nextProjects = nextUnit ? projects.filter((p) => p.unit_id === nextUnit) : projects
                  if (!nextProjects.some((p) => p.id === filterProject)) setFilterProject('')
                }
              }}
              className={styles.filterSelect}
            >
              <option value="">Semua Unit</option>
              {units.map((u) => (
                <option key={u.id_unit} value={u.id_unit}>
                  {u.nama_unit}
                </option>
              ))}
            </select>
          )}

          <select
            value={filterProject}
            onChange={(e) => setFilterProject(e.target.value)}
            className={styles.filterSelect}
          >
            <option value="">{filterUnit ? 'Semua Proyek Unit' : 'Semua Proyek'}</option>
            {scopedProjects.map((p) => (
              <option key={p.id} value={p.id}>
                {p.name}
              </option>
            ))}
          </select>

          {roleName !== ROLES.STAFF && (
            <select
              value={filterMember}
              onChange={(e) => setFilterMember(e.target.value)}
              className={styles.filterSelect}
            >
              <option value="">{filterUnit ? 'Semua Anggota Unit' : 'Semua Anggota'}</option>
              {scopedMembers.map((m) => (
                <option key={m.id_nik} value={m.id_nik}>
                  {m.nama_karyawan}
                </option>
              ))}
            </select>
          )}
        </div>
      </div>

      {/* Week Navigation Bar */}
      <div className={styles.weekBar}>
        <div className={styles.weekNav}>
          <Button
            size="sm"
            variant="secondary"
            onClick={() => setWeekMonday((m) => addDaysToDateStr(m, -7))}
            aria-label="Minggu sebelumnya"
          >
            <ChevronLeft size={15} />
          </Button>
          <span className={styles.weekLabel}>
            {formatShortDate(weekStart)} – {formatMediumDate(weekEnd)}
          </span>
          <Button
            size="sm"
            variant="secondary"
            onClick={() => setWeekMonday((m) => addDaysToDateStr(m, 7))}
            aria-label="Minggu berikutnya"
          >
            <ChevronRight size={15} />
          </Button>
          <Button
            size="sm"
            variant="ghost"
            onClick={() => setWeekMonday(currentWeekMonday)}
          >
            Today
          </Button>
        </div>

        <div className={styles.weekQuickGroup}>
          <button
            type="button"
            className={[
              styles.weekQuickBtn,
              weekMonday === currentWeekMonday ? styles.weekQuickBtnActive : '',
            ]
              .filter(Boolean)
              .join(' ')}
            onClick={() => setWeekMonday(currentWeekMonday)}
          >
            Minggu Ini
          </button>
          <button
            type="button"
            className={[
              styles.weekQuickBtn,
              weekMonday === lastWeekMonday ? styles.weekQuickBtnActive : '',
            ]
              .filter(Boolean)
              .join(' ')}
            onClick={() => setWeekMonday(lastWeekMonday)}
          >
            Minggu Lalu
          </button>
        </div>
      </div>

      {error && <AlertBanner message={error} onRetry={loadData} />}

      {loading ? (
        <LoadingSpinner label="Memuat data jam kerja..." />
      ) : view === 'grid' ? (
        /* ================= GRID VIEW (Pages 9 & 11) ================= */
        <div className={styles.gridCard}>
          <div className={styles.gridScroll}>
            <table className={styles.gridTable}>
              <thead>
                <tr>
                  <th>Nama Tugas</th>
                  <th style={{ width: 90 }}>Penanggung Jawab</th>
                  {weekDays.map((d) => (
                    <th key={d.iso} className={d.iso === todayIso ? styles.thToday : ''}>
                      <div>{d.dayName}</div>
                      <div style={{ fontSize: 'var(--font-size-sm)', fontWeight: 'var(--font-weight-bold)' }}>{d.dayNum}</div>
                    </th>
                  ))}
                  <th style={{ width: 82 }}>Total</th>
                </tr>
              </thead>
              <tbody>
                {groupedTasks.length === 0 ? (
                  <tr>
                    <td colSpan={10} style={{ padding: 36, textAlign: 'center', color: 'var(--color-text-secondary)' }}>
                      Belum ada task pada filter ini. Buat task baru atau ubah filter.
                    </td>
                  </tr>
                ) : (
                  groupedTasks.map((group) => {
                    const isCollapsed = Boolean(collapsedGroups[group.status])
                    return (
                      <Fragment key={group.status}>
                        <tr className={styles.groupRow}>
                          <td colSpan={9}>
                            <button
                              type="button"
                              onClick={() =>
                                setCollapsedGroups((prev) => ({
                                  ...prev,
                                  [group.status]: !prev[group.status],
                                }))
                              }
                              style={{
                                display: 'inline-flex',
                                alignItems: 'center',
                                gap: 8,
                                fontWeight: 'var(--font-weight-bold)',
                              }}
                            >
                              {isCollapsed ? <ChevronRight size={14} /> : <ChevronDown size={14} />}
                              <StatusBadge status={group.status} />
                              <span style={{ color: 'var(--color-text-secondary)', fontSize: 'var(--font-size-xs)' }}>
                                {group.items.length}
                              </span>
                            </button>
                          </td>
                          <td style={{ textAlign: 'center', color: 'var(--color-text-secondary)' }}>
                            {formatMinutes(group.totalMinutes)}
                          </td>
                        </tr>

                        {!isCollapsed &&
                          group.items.map((task) => {
                            const rowTotal = taskTotalsMap[task.id] || 0
                            return (
                              <tr key={task.id} className={styles.taskRow}>
                                <td>
                                  <div style={{ minWidth: 0 }}>
                                    <Link
                                      to={`/tasks/${task.id}`}
                                      state={taskDetailState}
                                      style={{ fontWeight: 'var(--font-weight-semibold)', color: 'var(--color-text)', fontSize: 'var(--font-size-sm)' }}
                                    >
                                      {task.title}
                                    </Link>
                                    <div style={{ fontSize: 'var(--font-size-2xs)', color: 'var(--color-text-secondary)' }}>
                                      {task.project?.name || '-'}
                                    </div>
                                  </div>
                                </td>
                                <td style={{ textAlign: 'center' }}>
                                  <Avatar name={task.assignee?.nama_karyawan} size={26} />
                                </td>
                                {weekDays.map((d) => {
                                  const cell = cellMap[task.id]?.[d.iso]
                                  const mins = cell?.totalMinutes || 0
                                  const isSelected =
                                    selectedCell?.task.id === task.id &&
                                    selectedCell?.dateIso === d.iso
                                  return (
                                    <td key={d.iso} style={{ textAlign: 'center' }}>
                                      <button
                                        type="button"
                                        onClick={() => setSelectedCell({ task, dateIso: d.iso })}
                                        className={[
                                          styles.timeCell,
                                          mins > 0 ? styles.timeCellFilled : styles.timeCellEmpty,
                                          isSelected ? styles.timeCellSelected : '',
                                        ]
                                          .filter(Boolean)
                                          .join(' ')}
                                        title={`Lihat worklog ${task.title} (${formatDate(d.iso)})`}
                                      >
                                        {mins > 0 ? formatMinutes(mins) : '—'}
                                      </button>
                                    </td>
                                  )
                                })}
                                <td style={{ textAlign: 'center', fontWeight: 'var(--font-weight-bold)', fontSize: 'var(--font-size-sm)' }}>
                                  {rowTotal > 0 ? formatMinutes(rowTotal) : '—'}
                                </td>
                              </tr>
                            )
                          })}
                      </Fragment>
                    )
                  })
                )}

                {/* Daily Total Footer Row matching Pages 9 & 11 */}
                <tr className={styles.totalRow}>
                  <td colSpan={2}>Total Harian</td>
                  {weekDays.map((d) => (
                    <td key={d.iso}>
                      {dailyTotals.byDay[d.iso] > 0
                        ? formatMinutes(dailyTotals.byDay[d.iso])
                        : '—'}
                    </td>
                  ))}
                  <td>{formatMinutes(dailyTotals.weekGrandTotal)}</td>
                </tr>
              </tbody>
            </table>
          </div>

          <div className={styles.gridFooter}>
            <span style={{ display: 'inline-flex', alignItems: 'center', gap: 6, color: 'var(--color-success)' }}>
              <CheckCircle2 size={14} /> Semua perubahan tersimpan
            </span>
            <span>
              {tasks.length} tugas · {new Set(teamNames).size} anggota tim ·{' '}
              <strong style={{ color: 'var(--color-primary)' }}>
                {formatMinutes(dailyTotals.weekGrandTotal)} minggu ini
              </strong>
            </span>
          </div>
        </div>
      ) : view === 'list' ? (
        /* ================= LIST VIEW ================= */
        worklogs.length === 0 ? (
          <EmptyState
            title="Belum ada worklog minggu ini"
            description="Buka detail tugas di menu Tugas untuk menjalankan timer atau mencatat kegiatan harian."
          />
        ) : (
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
                <Link to={`/tasks/${w.task_id}`} state={taskDetailState} style={{ fontWeight: 'var(--font-weight-semibold)' }}>
                  {w.task?.title || '-'}
                </Link>
                <p style={{ fontSize: 'var(--font-size-sm)', overflowWrap: 'anywhere', wordBreak: 'break-word' }}>
                  {w.description}
                </p>
                {w.obstacles && (
                  <p
                    style={{
                      fontSize: 'var(--font-size-xs)',
                      color: 'var(--color-error)',
                      overflowWrap: 'anywhere',
                      wordBreak: 'break-word',
                    }}
                  >
                    Kendala: {w.obstacles}
                  </p>
                )}
                <div className={pageStyles.rowBetween}>
                  <span className={pageStyles.muted}>
                    {w.user?.nama_karyawan || w.user_id} · {w.unit?.nama_unit || '-'}
                  </span>
                </div>
              </div>
            ))}
          </div>
        )
      ) : (
        /* ================= BOARD (KANBAN) VIEW (Page 5) ================= */
        <div className={pageStyles.stack}>
          <div className={styles.kpiStrip}>
            <div className={styles.kpiCard}>
              <span className={pageStyles.muted}>Total jam tercatat (minggu ini)</span>
              <span className={styles.kpiValue}>
                {formatMinutes(dailyTotals.weekGrandTotal)}
              </span>
              <span className={pageStyles.muted}>{worklogs.length} worklog</span>
            </div>
            <div className={styles.kpiCard}>
              <span className={pageStyles.muted}>Total tugas</span>
              <span className={styles.kpiValue} style={{ color: 'var(--color-text)' }}>
                {tasks.length}
              </span>
              <span className={pageStyles.muted}>
                {tasks.filter((t) => t.status === TASK_STATUS.IN_PROGRESS).length} sedang berjalan
              </span>
            </div>
            <div className={styles.kpiCard}>
              <span className={pageStyles.muted}>Perlu Revisi</span>
              <span className={styles.kpiValue} style={{ color: 'var(--color-warning-strong)' }}>
                {revisionCount}
              </span>
              <span className={pageStyles.muted}>Tindak lanjut segera</span>
            </div>
            <div className={styles.kpiCard}>
              <span className={pageStyles.muted}>Menunggu persetujuan</span>
              <span className={styles.kpiValue} style={{ color: 'var(--color-info)' }}>
                {pendingApprovalCount}
              </span>
              <span className={pageStyles.muted}>Sudah dikirim untuk direview</span>
            </div>
          </div>

          <div className={styles.boardGrid}>
            {STATUS_GROUP_ORDER.map((colStatus) => {
              const colTasks = tasks.filter((t) => t.status === colStatus)
              return (
                <div
                  key={colStatus}
                  className={styles.boardCol}
                  onDragOver={(e) => {
                    e.preventDefault()
                    e.dataTransfer.dropEffect = 'move'
                    e.currentTarget.style.backgroundColor = 'rgba(108,63,153,0.08)'
                  }}
                  onDragLeave={(e) => {
                    if (!e.currentTarget.contains(e.relatedTarget)) {
                      e.currentTarget.style.backgroundColor = ''
                    }
                  }}
                  onDrop={(e) => {
                    e.currentTarget.style.backgroundColor = ''
                    handleBoardDrop(e, colStatus)
                  }}
                >
                  <div className={styles.boardColHeader}>
                    <StatusBadge status={colStatus} />
                    <span style={{ color: 'var(--color-text-secondary)' }}>
                      {colTasks.length}
                    </span>
                  </div>

                  {colTasks.map((t) => {
                    const mins = t.actual_minutes ?? t.actual_duration_minutes ?? 0
                    return (
                      <div
                        key={t.id}
                        className={styles.boardCard}
                        draggable
                        onDragStart={(e) => {
                          e.dataTransfer.setData('text/task-id', t.id)
                          e.dataTransfer.effectAllowed = 'move'
                        }}
                      >
                        <div className={pageStyles.rowBetween}>
                          <PriorityBadge priority={t.priority} />
                          <span style={{ fontSize: 'var(--font-size-2xs)', color: 'var(--color-text-secondary)' }}>
                            {t.progress_percent ?? 0}%
                          </span>
                        </div>

                        <Link
                          to={`/tasks/${t.id}`}
                          state={taskDetailState}
                          style={{ fontWeight: 'var(--font-weight-semibold)', fontSize: 'var(--font-size-sm)', color: 'var(--color-text)' }}
                        >
                          {t.title}
                        </Link>

                        <div className={pageStyles.rowBetween}>
                          <Avatar name={t.assignee?.nama_karyawan} size={24} />
                          {t.deadline && (
                            <span style={{ fontSize: 'var(--font-size-2xs)', color: 'var(--color-text-secondary)', display: 'inline-flex', alignItems: 'center', gap: 4 }}>
                              <Calendar size={11} /> {formatShortDate(t.deadline)}
                            </span>
                          )}
                        </div>

                        <div className={pageStyles.rowBetween}>
                          <span className={styles.loggedPill}>
                            <Clock size={11} /> {formatMinutes(mins)} logged
                          </span>
                          <Flag size={12} style={{ color: 'var(--color-text-secondary)' }} />
                        </div>

                        <select
                          className={styles.mobileStatusSelect}
                          aria-label={`Ubah status ${t.title}`}
                          value={t.status}
                          onChange={(e) => changeBoardTaskStatus(t, e.target.value)}
                        >
                          {Object.entries(TASK_STATUS_META).map(([key, item]) => (
                            <option key={key} value={key}>
                              {item.label}
                            </option>
                          ))}
                        </select>
                      </div>
                    )
                  })}
                </div>
              )
            })}
          </div>
        </div>
      )}

      {/* Modal Detail Worklog (Read-Only) */}
      <Modal
        open={Boolean(selectedCell)}
        onClose={() => setSelectedCell(null)}
        title={
          selectedCell
            ? `Worklog · ${formatDate(selectedCell.dateIso)}`
            : 'Detail Worklog'
        }
        size="md"
        footer={
          <>
            <Button variant="ghost" onClick={() => setSelectedCell(null)}>
              Tutup
            </Button>
            {selectedCell?.task && (
              <Link
                to={`/tasks/${selectedCell.task.id}`}
                state={taskDetailState}
                style={{
                  display: 'inline-flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  height: 36,
                  padding: '0 14px',
                  borderRadius: 'var(--radius-md)',
                  backgroundColor: 'var(--color-primary)',
                  color: 'var(--color-text-inverse)',
                  fontSize: 'var(--font-size-sm)',
                  fontWeight: 'var(--font-weight-semibold)',
                }}
              >
                Buka Detail Tugas
              </Link>
            )}
          </>
        }
      >
        {selectedCell?.task && (
          <div style={{ marginBottom: 14 }}>
            <div style={{ fontSize: 'var(--font-size-md)', fontWeight: 'var(--font-weight-bold)', color: 'var(--color-text)' }}>
              {selectedCell.task.title}
            </div>
            <div style={{ fontSize: 'var(--font-size-xs)', color: 'var(--color-text-secondary)', marginTop: 2 }}>
              {selectedCell.task.project?.name || '-'} · Penanggung jawab:{' '}
              {selectedCell.task.assignee?.nama_karyawan || '-'}
            </div>
          </div>
        )}

        {cellEntries.length === 0 ? (
          <EmptyState
            title="Belum ada worklog pada tanggal ini"
            description="Catatan kegiatan harian dapat ditambahkan langsung dari halaman Detail Tugas."
          />
        ) : (
          <div className={pageStyles.stack}>
            {cellEntries.map((entry) => (
              <div
                key={entry.id}
                style={{
                  padding: '12px 14px',
                  borderRadius: 10,
                  backgroundColor: 'var(--color-background)',
                  border: '1px solid var(--color-border)',
                  display: 'flex',
                  flexDirection: 'column',
                  gap: 6,
                }}
              >
                <div className={pageStyles.rowBetween}>
                  <div className={pageStyles.rowGap}>
                    <Badge tone="primary" soft>
                      {formatMinutes(entry.duration_minutes)}
                    </Badge>
                    <Badge tone="info" soft>
                      {entry.progress_percent}%
                    </Badge>
                  </div>
                  <StatusBadge status={entry.approval_status} type="worklog" />
                </div>

                <p
                  style={{
                    fontSize: 'var(--font-size-sm)',
                    margin: 0,
                    overflowWrap: 'anywhere',
                    wordBreak: 'break-word',
                    whiteSpace: 'pre-wrap',
                  }}
                >
                  {entry.description}
                </p>

                {entry.obstacles && (
                  <p
                    style={{
                      fontSize: 'var(--font-size-xs)',
                      margin: 0,
                      color: 'var(--color-error)',
                      overflowWrap: 'anywhere',
                      wordBreak: 'break-word',
                    }}
                  >
                    Kendala: {entry.obstacles}
                  </p>
                )}

                {entry.review_note && (
                  <p
                    style={{
                      fontSize: 'var(--font-size-xs)',
                      margin: 0,
                      color: 'var(--color-text-secondary)',
                      overflowWrap: 'anywhere',
                      wordBreak: 'break-word',
                    }}
                  >
                    Catatan reviewer: {entry.review_note}
                  </p>
                )}

                <div style={{ fontSize: 'var(--font-size-2xs)', color: 'var(--color-text-secondary)' }}>
                  Dicatat oleh {entry.user?.nama_karyawan || entry.user_id}
                </div>
              </div>
            ))}
          </div>
        )}
      </Modal>

      <Modal
        open={boardWarning.open}
        onClose={() => setBoardWarning({ open: false, title: '', message: '' })}
        title={boardWarning.title || 'Peringatan Status'}
        size="sm"
        footer={
          <Button onClick={() => setBoardWarning({ open: false, title: '', message: '' })}>
            Mengerti
          </Button>
        }
      >
        <p style={{ margin: 0, lineHeight: 1.6 }}>{boardWarning.message}</p>
      </Modal>
    </div>
  )
}
