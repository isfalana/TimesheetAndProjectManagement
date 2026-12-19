import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { Link, NavLink, Outlet, useLocation, useNavigate } from 'react-router-dom'
import {
  BarChart3,
  Bell,
  ChevronDown,
  ChevronRight,
  ClipboardCheck,
  Clock,
  Database,
  Flag,
  Folder,
  FolderKanban,
  Home,
  KeyRound,
  LayoutGrid,
  LayoutTemplate,
  ListTodo,
  LogOut,
  MapPin,
  Menu,
  MoreHorizontal,
  PanelLeftClose,
  PanelLeftOpen,
  PanelRightClose,
  PanelRightOpen,
  Search,
  Settings,
  User,
  Users,
} from 'lucide-react'
import { useAuth } from '@/app/providers/authContext'
import { useTimer } from '@/app/providers/timerContext'
import { ROLE_LABELS, ROLES } from '@/constants/roles'
import { TASK_STATUS } from '@/constants/statuses'
import {
  buildAssignmentNotifications,
  buildSubmittedNotifications,
  buildWorklogReviewNotifications,
  loadReadDerivedIds,
  saveReadDerivedIds,
} from '@/lib/derivedNotifications'
import { formatDateTime, formatShortDate, formatTimerHMS } from '@/lib/format'
import {
  dashboardService,
  notificationService,
  projectService,
  taskService,
  unitService,
  worklogService,
} from '@/services/api'
import { Avatar, ConfirmDialog } from '@/components/ui'
import FloatingTimerWidget from './FloatingTimerWidget'
import styles from './AppLayout.module.css'

const UNIT_COLORS = ['#6C3F99', '#2563EB', '#D97706', '#059669', '#DB2777']

const NOTIFICATION_META = {
  TASK_ASSIGNED: { label: 'Penugasan', color: '#2563EB', bg: '#EFF6FF' },
  TASK_SUBMITTED: { label: 'Perlu Review', color: '#D97706', bg: '#FFFBEB' },
  TASK_APPROVED: { label: 'Disetujui', color: '#059669', bg: '#ECFDF5' },
  TASK_REVISION: { label: 'Revisi', color: '#DC2626', bg: '#FEF2F2' },
  TASK_UPDATED: { label: 'Diperbarui', color: '#6C3F99', bg: '#F5F0FA' },
  TASK_DELETED: { label: 'Dihapus', color: '#6B7280', bg: '#F3F4F6' },
  TASK_COMPLETED: { label: 'Selesai', color: '#059669', bg: '#ECFDF5' },
  WORKLOG_APPROVED: { label: 'Worklog Disetujui', color: '#059669', bg: '#ECFDF5' },
  WORKLOG_REVISION: { label: 'Worklog Revisi', color: '#DC2626', bg: '#FEF2F2' },
  INFO: { label: 'Info', color: '#6C3F99', bg: '#F5F0FA' },
}

function getNotificationMeta(type) {
  return NOTIFICATION_META[type] || { label: 'Info', color: '#6C3F99', bg: '#F5F0FA' }
}

export default function AppLayout() {
  const { user, roleName, logout } = useAuth()
  const { timer, elapsedSeconds, viewMode, setViewMode } = useTimer()
  const navigate = useNavigate()
  const location = useLocation()
  const taskDetailState = {
    from: location.pathname + location.search,
    fromLabel: 'Kembali',
  }
  const projectDetailState = {
    from: location.pathname + location.search,
    fromLabel: 'Kembali',
  }

  const [spacesOpen, setSpacesOpen] = useState(true)
  const [rightOpen, setRightOpen] = useState(false)
  const [mobileSpacesOpen, setMobileSpacesOpen] = useState(false)
  const [moreOpen, setMoreOpen] = useState(false)
  const moreButtonRef = useRef(null)
  const moreMenuRef = useRef(null)
  const [notifOpen, setNotifOpen] = useState(false)
  const notifRef = useRef(null)
  const [accountOpen, setAccountOpen] = useState(false)
  const [logoutConfirmOpen, setLogoutConfirmOpen] = useState(false)
  const [loggingOut, setLoggingOut] = useState(false)
  const accountRef = useRef(null)

  // Spaces tree state (Units -> Projects -> Tasks)
  const [units, setUnits] = useState([])
  const [projects, setProjects] = useState([])
  const [tasks, setTasks] = useState([])
  const [expandedUnits, setExpandedUnits] = useState({})
  const [expandedProjects, setExpandedProjects] = useState({})

  // Global search
  const [searchQuery, setSearchQuery] = useState('')
  const [searchOpen, setSearchOpen] = useState(false)

  // Right context panel & notifications
  const [rightTab, setRightTab] = useState('activity')
  const [summary, setSummary] = useState(null)
  const [notifications, setNotifications] = useState([])
  const [unreadCount, setUnreadCount] = useState(0)
  const [submittedTasks, setSubmittedTasks] = useState([])
  const [worklogs, setWorklogs] = useState([])
  const [readDerivedIds, setReadDerivedIds] = useState(() =>
    loadReadDerivedIds(user?.id_nik),
  )

  const loadWorkspaceTree = useCallback(async () => {
    // Muat secara terpisah agar satu endpoint yang gagal/lambat tidak
    // mengosongkan seluruh sidebar.
    const unitReq = unitService
      .list({ limit: 50, is_active: true })
      .then((res) => {
        const uList = res.items || []
        setUnits(uList)
        setExpandedUnits((prev) => {
          if (Object.keys(prev).length > 0) return prev
          const initial = {}
          const firstUnit = uList.find((u) => u.id_unit === user?.id_unit) || uList[0]
          if (firstUnit) initial[firstUnit.id_unit] = true
          return initial
        })
      })
      .catch(() => {})

    const projectReq = projectService
      .list({ limit: 100 })
      .then((res) => setProjects(res.items || []))
      .catch(() => {})

    const taskReq = taskService
      .list({ limit: 100 })
      .then((res) => setTasks(res.items || []))
      .catch(() => {})

    const summaryReq = dashboardService
      .getSummary()
      .then((res) => setSummary(res))
      .catch(() => {})

    await Promise.allSettled([unitReq, projectReq, taskReq, summaryReq])
  }, [user?.id_unit])

  const loadNotifications = useCallback(async () => {
    // Task & worklog ikut dimuat agar notifikasi turunan (penugasan,
    // pengajuan review, hasil review worklog) tetap muncul walau backend
    // belum mengirim notifikasinya.
    const isHead = roleName === ROLES.KEPALA_UNIT
    const isStaff = roleName === ROLES.STAFF
    const [notifResult, taskResult, submittedResult, worklogResult] =
      await Promise.allSettled([
        notificationService.list({ limit: 30 }),
        taskService.list({ limit: 100 }),
        isHead
          ? taskService.list({ limit: 100, status: TASK_STATUS.SUBMITTED })
          : Promise.resolve(null),
        isStaff ? worklogService.list({ limit: 100 }) : Promise.resolve(null),
      ])

    if (notifResult.status === 'fulfilled') {
      const items = notifResult.value.items || []
      setNotifications(items)
      setUnreadCount(
        notifResult.value.meta?.unread_count ?? items.filter((n) => !n.is_read).length,
      )
    }
    if (taskResult.status === 'fulfilled') {
      setTasks(taskResult.value.items || [])
    }
    if (submittedResult.status === 'fulfilled' && submittedResult.value) {
      setSubmittedTasks(submittedResult.value.items || [])
    }
    if (worklogResult.status === 'fulfilled' && worklogResult.value) {
      setWorklogs(worklogResult.value.items || [])
    }
  }, [roleName])

  useEffect(() => {
    const t1 = setTimeout(loadWorkspaceTree, 0)
    const t2 = setTimeout(loadNotifications, 0)
    const interval = setInterval(loadNotifications, 60000)
    return () => {
      clearTimeout(t1)
      clearTimeout(t2)
      clearInterval(interval)
    }
  }, [loadWorkspaceTree, loadNotifications])

  useEffect(() => {
    if (!accountOpen) return undefined
    const handlePointerDown = (event) => {
      if (accountRef.current && !accountRef.current.contains(event.target)) {
        setAccountOpen(false)
      }
    }
    document.addEventListener('mousedown', handlePointerDown)
    return () => document.removeEventListener('mousedown', handlePointerDown)
  }, [accountOpen])

  useEffect(() => {
    if (!moreOpen && !notifOpen) return undefined
    const handlePointerDown = (event) => {
      if (
        moreOpen &&
        moreMenuRef.current &&
        !moreMenuRef.current.contains(event.target) &&
        !moreButtonRef.current?.contains(event.target)
      ) {
        setMoreOpen(false)
      }
      if (notifOpen && notifRef.current && !notifRef.current.contains(event.target)) {
        setNotifOpen(false)
      }
    }
    document.addEventListener('mousedown', handlePointerDown)
    return () => document.removeEventListener('mousedown', handlePointerDown)
  }, [moreOpen, notifOpen])

  const visibleUnits = useMemo(() => {
    if (roleName === ROLES.ADMIN) return units
    return units.filter((u) => u.id_unit === user?.id_unit)
  }, [units, roleName, user?.id_unit])

  const searchResults = useMemo(() => {
    const q = searchQuery.trim().toLowerCase()
    if (!q) return []
    const matchedProjects = projects
      .filter((p) => p.name.toLowerCase().includes(q) || (p.code || '').toLowerCase().includes(q))
      .slice(0, 4)
      .map((p) => ({ id: p.id, label: p.name, sub: p.unit?.nama_unit || 'Proyek', to: `/projects/${p.id}` }))
    const matchedTasks = tasks
      .filter((t) => t.title.toLowerCase().includes(q))
      .slice(0, 6)
      .map((t) => ({ id: t.id, label: t.title, sub: t.project?.name || 'Tugas', to: `/tasks/${t.id}` }))
    return [...matchedProjects, ...matchedTasks]
  }, [searchQuery, projects, tasks])

  const priorityItems = useMemo(() => {
    const combined = [
      ...(summary?.revision_task_list || []),
      ...(summary?.overdue_task_list || []),
      ...(summary?.due_soon_task_list || []),
    ]
    const seen = new Set()
    return combined
      .filter((t) => {
        if (seen.has(t.id)) return false
        seen.add(t.id)
        return true
      })
      .slice(0, 5)
  }, [summary])

  const myOpenTasks = useMemo(
    () => tasks.filter((t) => t.status !== 'APPROVED').slice(0, 5),
    [tasks],
  )

  // Notifikasi turunan: penugasan, pengajuan review, dan hasil review worklog.
  // Diperlukan karena backend belum mengirim notifikasi untuk kejadian ini.
  const assignmentNotifications = useMemo(
    () =>
      buildAssignmentNotifications(tasks, {
        userId: user?.id_nik,
        readIds: readDerivedIds,
      }),
    [tasks, user?.id_nik, readDerivedIds],
  )

  const submittedNotifications = useMemo(
    () =>
      buildSubmittedNotifications(submittedTasks, {
        userId: user?.id_nik,
        userUnitId: user?.id_unit || user?.unit?.id_unit || null,
        isKepalaUnit: roleName === ROLES.KEPALA_UNIT,
        units,
        readIds: readDerivedIds,
      }),
    [
      submittedTasks,
      user?.id_nik,
      user?.id_unit,
      user?.unit?.id_unit,
      roleName,
      units,
      readDerivedIds,
    ],
  )

  const worklogReviewNotifications = useMemo(
    () =>
      buildWorklogReviewNotifications(worklogs, {
        userId: user?.id_nik,
        readIds: readDerivedIds,
      }),
    [worklogs, user?.id_nik, readDerivedIds],
  )

  const derivedNotifications = useMemo(
    () => [
      ...assignmentNotifications,
      ...submittedNotifications,
      ...worklogReviewNotifications,
    ],
    [assignmentNotifications, submittedNotifications, worklogReviewNotifications],
  )

  const displayNotifications = useMemo(() => {
    // Sembunyikan notifikasi turunan bila backend sudah mengirim notifikasi
    // dengan tipe & task yang sama pada waktu yang sama atau lebih baru.
    const isCoveredByBackend = (derived) =>
      notifications.some(
        (real) =>
          real.id_task &&
          real.id_task === derived.id_task &&
          real.type === derived.type &&
          new Date(real.created_at).getTime() >= new Date(derived.created_at).getTime(),
      )
    const derived = derivedNotifications.filter((n) => !isCoveredByBackend(n))
    return [...derived, ...notifications]
      .sort((a, b) => new Date(b.created_at) - new Date(a.created_at))
      .slice(0, 30)
  }, [notifications, derivedNotifications])

  const displayUnreadCount = useMemo(() => {
    const derivedUnread = displayNotifications.filter(
      (n) => n.__derived && !n.is_read,
    ).length
    return unreadCount + derivedUnread
  }, [displayNotifications, unreadCount])

  const markDerivedNotificationsRead = () => {
    const keys = derivedNotifications.map((n) => n.__derivedKey).filter(Boolean)
    if (keys.length === 0) return
    const next = Array.from(new Set([...readDerivedIds, ...keys]))
    setReadDerivedIds(next)
    saveReadDerivedIds(user?.id_nik, next)
  }

  const handleNotificationClick = async (notif) => {
    try {
      if (notif.__derived) {
        if (!notif.is_read && notif.__derivedKey) {
          const next = Array.from(new Set([...readDerivedIds, notif.__derivedKey]))
          setReadDerivedIds(next)
          saveReadDerivedIds(user?.id_nik, next)
        }
      } else if (!notif.is_read) {
        await notificationService.markRead(notif.id_notification)
        loadNotifications()
      }
      setNotifOpen(false)
      if (notif.id_task) {
        navigate(`/tasks/${notif.id_task}`, { state: taskDetailState })
      }
    } catch {
      setNotifOpen(false)
    }
  }

  const requestLogout = () => {
    setAccountOpen(false)
    setLogoutConfirmOpen(true)
  }

  const handleLogout = async () => {
    setLoggingOut(true)
    try {
      await logout()
      setLogoutConfirmOpen(false)
      navigate('/login', { replace: true })
    } finally {
      setLoggingOut(false)
    }
  }

  const showRight = rightOpen

  return (
    <div className={styles.shell}>
      {mobileSpacesOpen && (
        <div
          className={styles.mobileBackdrop}
          onClick={() => setMobileSpacesOpen(false)}
          aria-hidden="true"
        />
      )}

      {/* 1. Left Dark Icon Rail (#1E1E2F) */}
      <aside className={styles.rail} aria-label="Navigasi utama">
        <Link to="/timesheet" className={styles.railLogo} title="Aplikasi Timesheet Permata">
          <span className={styles.railLogoMark} aria-hidden="true">
            <svg width="20" height="20" viewBox="0 0 20 20" fill="none" xmlns="http://www.w3.org/2000/svg">
              <rect x="2.5" y="2.5" width="6" height="6" rx="1.5" fill="currentColor" />
              <rect x="11.5" y="2.5" width="6" height="6" rx="1.5" fill="currentColor" fillOpacity="0.45" />
              <rect x="2.5" y="11.5" width="6" height="6" rx="1.5" fill="currentColor" fillOpacity="0.45" />
              <rect x="11.5" y="11.5" width="6" height="6" rx="1.5" fill="currentColor" />
            </svg>
          </span>
        </Link>

        <nav className={styles.railNav}>
          <NavLink
            to="/dashboard"
            className={({ isActive }) =>
              [styles.railItem, isActive ? styles.railItemActive : ''].filter(Boolean).join(' ')
            }
          >
            <Home size={18} />
            <span>Beranda</span>
          </NavLink>

          <NavLink
            to="/timesheet"
            className={({ isActive }) =>
              [styles.railItem, isActive ? styles.railItemActive : ''].filter(Boolean).join(' ')
            }
          >
            <Clock size={18} />
            <span>Timesheet</span>
          </NavLink>

          <NavLink
            to="/projects"
            className={({ isActive }) =>
              [styles.railItem, isActive ? styles.railItemActive : ''].filter(Boolean).join(' ')
            }
          >
            <FolderKanban size={18} />
            <span>Proyek</span>
          </NavLink>

          {roleName !== ROLES.STAFF && (
            <NavLink
              to="/teams"
              className={({ isActive }) =>
                [styles.railItem, isActive ? styles.railItemActive : ''].filter(Boolean).join(' ')
              }
            >
              <Users size={18} />
              <span>Tim</span>
            </NavLink>
          )}

          <NavLink
            to="/reports"
            className={({ isActive }) =>
              [styles.railItem, isActive ? styles.railItemActive : ''].filter(Boolean).join(' ')
            }
          >
            <BarChart3 size={18} />
            <span>Laporan</span>
          </NavLink>

          {(roleName === ROLES.ADMIN || roleName === ROLES.KEPALA_UNIT) && (
            <NavLink
              to="/approvals"
              className={({ isActive }) =>
                [styles.railItem, isActive ? styles.railItemActive : ''].filter(Boolean).join(' ')
              }
            >
              <ClipboardCheck size={18} />
              <span>Persetujuan</span>
            </NavLink>
          )}

          <div className={styles.moreWrap}>
            <div
              id="sidebar-more-menu"
              ref={moreMenuRef}
              className={[
                styles.moreMenu,
                moreOpen ? styles.moreMenuOpen : '',
              ]
                .filter(Boolean)
                .join(' ')}
              aria-hidden={!moreOpen}
            >
              <Link
                to="/templates"
                className={[
                  styles.railItem,
                  styles.moreItem,
                  location.pathname === '/templates' ? styles.railItemActive : '',
                ]
                  .filter(Boolean)
                  .join(' ')}
                onClick={() => setMoreOpen(false)}
                tabIndex={moreOpen ? 0 : -1}
              >
                <LayoutTemplate size={18} />
                <span>Template Aktivitas</span>
              </Link>
              {roleName === ROLES.ADMIN && (
                <>
                  <Link
                    to="/master"
                    className={[
                      styles.railItem,
                      styles.moreItem,
                      location.pathname.startsWith('/master') ||
                      ['/users', '/units', '/roles', '/workspaces'].some(
                        (p) => location.pathname === p || location.pathname.startsWith(p + '/'),
                      )
                        ? styles.railItemActive
                        : '',
                    ]
                      .filter(Boolean)
                      .join(' ')}
                    onClick={() => setMoreOpen(false)}
                    tabIndex={moreOpen ? 0 : -1}
                  >
                    <Database size={18} />
                    <span>Master Data</span>
                  </Link>
                  <Link
                    to="/settings"
                    className={[
                      styles.railItem,
                      styles.moreItem,
                      location.pathname === '/settings' ? styles.railItemActive : '',
                    ]
                      .filter(Boolean)
                      .join(' ')}
                    onClick={() => setMoreOpen(false)}
                    tabIndex={moreOpen ? 0 : -1}
                  >
                    <Settings size={18} />
                    <span>Pengaturan Sistem</span>
                  </Link>
                </>
              )}
            </div>
            <button
              ref={moreButtonRef}
              type="button"
              className={[
                styles.railItem,
                moreOpen || ['/templates', '/master', '/users', '/units', '/roles', '/workspaces', '/settings'].some(
                  (p) => location.pathname === p || location.pathname.startsWith(p + '/'),
                )
                  ? styles.railItemActive
                  : '',
              ]
                .filter(Boolean)
                .join(' ')}
              aria-expanded={moreOpen}
              aria-controls="sidebar-more-menu"
              onClick={() => setMoreOpen((o) => !o)}
            >
              <MoreHorizontal size={18} />
              <span>Lainnya</span>
            </button>
          </div>
        </nav>

        <div className={styles.railBottom}>
          <button
            type="button"
            className={styles.railItem}
            onClick={requestLogout}
            title="Keluar"
          >
            <LogOut size={16} />
            <span>Keluar</span>
          </button>
        </div>
      </aside>

      {/* 2. Secondary Light Spaces & Hierarchy Sidebar */}
      {(spacesOpen || mobileSpacesOpen) && (
        <aside
          className={[
            styles.spacesSidebar,
            mobileSpacesOpen ? styles.spacesSidebarOpen : '',
          ]
            .filter(Boolean)
            .join(' ')}
        >
          <div className={styles.spacesBody}>
            {/* Spaces Tree: Unit -> Project -> Task */}
            <div>
              <div className={styles.sectionHeader}>
                <span>Unit</span>
                <Link to="/spaces" title="Lihat semua unit" style={{ color: 'inherit' }}>
                  <LayoutGrid size={13} />
                </Link>
              </div>

              <div className={styles.treeList} style={{ marginTop: 6 }}>
                {visibleUnits.map((unit, idx) => {
                  const isExpanded = Boolean(expandedUnits[unit.id_unit])
                  const unitProjects = projects.filter((p) => p.unit_id === unit.id_unit)
                  const badgeColor = UNIT_COLORS[idx % UNIT_COLORS.length]
                  const unitCode = unit.nama_unit
                    .split(' ')
                    .map((w) => w[0])
                    .join('')
                    .slice(0, 2)
                    .toUpperCase()

                  return (
                    <div key={unit.id_unit}>
                      <div
                        className={[
                          styles.unitRow,
                          location.pathname === `/spaces/${unit.id_unit}` ? styles.unitRowActive : '',
                        ]
                          .filter(Boolean)
                          .join(' ')}
                      >
                        <button
                          type="button"
                          onClick={() =>
                            setExpandedUnits((prev) => ({
                              ...prev,
                              [unit.id_unit]: !prev[unit.id_unit],
                            }))
                          }
                          aria-label={`Toggle ${unit.nama_unit}`}
                          style={{ color: 'var(--color-text-secondary)', display: 'flex' }}
                        >
                          {isExpanded ? <ChevronDown size={14} /> : <ChevronRight size={14} />}
                        </button>
                        <Link
                          to={`/spaces/${unit.id_unit}`}
                          onClick={() => setMobileSpacesOpen(false)}
                          style={{
                            display: 'flex',
                            alignItems: 'center',
                            gap: 8,
                            color: 'inherit',
                            textDecoration: 'none',
                            flex: 1,
                            minWidth: 0,
                          }}
                        >
                          <span className={styles.unitBadge} style={{ backgroundColor: badgeColor }}>
                            {unitCode}
                          </span>
                          <span
                            style={{
                              overflow: 'hidden',
                              textOverflow: 'ellipsis',
                              whiteSpace: 'nowrap',
                            }}
                          >
                            {unit.nama_unit}
                          </span>
                        </Link>
                      </div>

                      {isExpanded && (
                        <div className={styles.treeGroup}>
                          {unitProjects.map((proj) => {
                          const projExpanded = Boolean(expandedProjects[proj.id])
                          const projTasks = tasks.filter((t) => t.project_id === proj.id).slice(0, 6)
                          return (
                            <div key={proj.id}>
                              <div
                                className={[
                                  styles.projectRow,
                                  location.pathname === `/projects/${proj.id}`
                                    ? styles.projectRowActive
                                    : '',
                                ]
                                  .filter(Boolean)
                                  .join(' ')}
                              >
                                <button
                                  type="button"
                                  onClick={() =>
                                    setExpandedProjects((prev) => ({
                                      ...prev,
                                      [proj.id]: !prev[proj.id],
                                    }))
                                  }
                                  style={{ color: 'var(--color-text-secondary)', display: 'flex' }}
                                >
                                  {projExpanded ? (
                                    <ChevronDown size={12} />
                                  ) : (
                                    <ChevronRight size={12} />
                                  )}
                                </button>
                                <Link
                                  to={`/projects/${proj.id}`}
                                  state={projectDetailState}
                                  onClick={() => setMobileSpacesOpen(false)}
                                  style={{
                                    display: 'flex',
                                    alignItems: 'center',
                                    gap: 6,
                                    color: 'inherit',
                                    textDecoration: 'none',
                                    flex: 1,
                                    minWidth: 0,
                                  }}
                                >
                                  <Folder size={13} style={{ flexShrink: 0 }} />
                                  <span
                                    style={{
                                      overflow: 'hidden',
                                      textOverflow: 'ellipsis',
                                      whiteSpace: 'nowrap',
                                    }}
                                  >
                                    {proj.name}
                                  </span>
                                </Link>
                              </div>

                              {projExpanded && (
                                <div className={styles.treeGroup}>
                                  {projTasks.map((t) => (
                                    <Link
                                      key={t.id}
                                      to={`/tasks/${t.id}`}
                                      state={taskDetailState}
                                      onClick={() => setMobileSpacesOpen(false)}
                                      className={styles.taskTreeRow}
                                    >
                                      <ListTodo size={12} style={{ flexShrink: 0 }} />
                                      <span
                                        style={{
                                          overflow: 'hidden',
                                          textOverflow: 'ellipsis',
                                          whiteSpace: 'nowrap',
                                        }}
                                      >
                                        {t.title}
                                      </span>
                                    </Link>
                                  ))}
                                </div>
                              )}
                            </div>
                          )
                          })}
                        </div>
                      )}
                    </div>
                  )
                })}
              </div>
            </div>
          </div>

        </aside>
      )}

      {/* 3. Workspace Column */}
      <div
        className={[
          styles.workspace,
          !spacesOpen ? styles.workspaceNoSpaces : '',
        ]
          .filter(Boolean)
          .join(' ')}
      >
        <header className={styles.topbar}>
          <div className={styles.topbarLeft}>
            <button
              type="button"
              className={[styles.iconBtn, styles.mobileMenuBtn].join(' ')}
              onClick={() => setMobileSpacesOpen((o) => !o)}
              aria-label="Menu Unit"
            >
              <Menu size={18} />
            </button>
            <button
              type="button"
              className={styles.iconBtn}
              onClick={() => setSpacesOpen((o) => !o)}
              title={spacesOpen ? 'Sembunyikan Unit' : 'Tampilkan Unit'}
            >
              {spacesOpen ? <PanelLeftClose size={17} /> : <PanelLeftOpen size={17} />}
            </button>
            <span className={styles.workspaceName}>Workspace RSP Cirebon</span>
          </div>

          <div className={styles.searchWrap}>
            <Search size={15} className={styles.searchIcon} />
            <input
              type="search"
              className={styles.searchInput}
              placeholder="Cari tugas atau proyek..."
              value={searchQuery}
              onFocus={() => setSearchOpen(true)}
              onBlur={() => setTimeout(() => setSearchOpen(false), 180)}
              onChange={(e) => {
                setSearchQuery(e.target.value)
                setSearchOpen(true)
              }}
            />
            {searchOpen && searchQuery.trim() && (
              <div className={styles.searchDropdown}>
                {searchResults.length === 0 ? (
                  <div style={{ padding: 10, fontSize: 'var(--font-size-xs)', color: 'var(--color-text-secondary)' }}>
                    Tidak ditemukan hasil untuk &ldquo;{searchQuery}&rdquo;.
                  </div>
                ) : (
                  searchResults.map((item) => (
                    <Link
                      key={item.id}
                      to={item.to}
                      state={
                        item.to.startsWith('/tasks/')
                          ? taskDetailState
                          : item.to.startsWith('/projects/')
                            ? projectDetailState
                            : undefined
                      }
                      className={styles.searchItem}
                      onClick={() => {
                        setSearchQuery('')
                        setSearchOpen(false)
                      }}
                    >
                      <span style={{ fontWeight: 'var(--font-weight-medium)' }}>{item.label}</span>
                      <span style={{ fontSize: 'var(--font-size-2xs)', color: 'var(--color-text-secondary)' }}>
                        {item.sub}
                      </span>
                    </Link>
                  ))
                )}
              </div>
            )}
          </div>

          <div className={styles.topbarRight}>
            {timer && (
              <button
                type="button"
                className={styles.timerChip}
                title={`Stopwatch aktif: ${timer.taskTitle}`}
                onClick={() =>
                  setViewMode(viewMode === 'minimized' ? 'compact' : 'fullscreen')
                }
              >
                <Clock size={13} />
                <span>{formatTimerHMS(elapsedSeconds)}</span>
              </button>
            )}

            <div ref={notifRef} style={{ position: 'relative' }}>
              <button
                type="button"
                className={styles.iconBtn}
                onClick={() => setNotifOpen((o) => !o)}
                aria-label="Notifikasi"
              >
                <Bell size={17} />
                {displayUnreadCount > 0 && (
                  <span className={styles.notifBadge}>
                    {displayUnreadCount > 9 ? '9+' : displayUnreadCount}
                  </span>
                )}
              </button>

              {notifOpen && (
                <div className={styles.notifPopover}>
                  <div
                    style={{
                      padding: '10px 14px',
                      borderBottom: '1px solid var(--color-border)',
                      display: 'flex',
                      justifyContent: 'space-between',
                      alignItems: 'center',
                      fontWeight: 'var(--font-weight-semibold)',
                      fontSize: 'var(--font-size-sm)',
                    }}
                  >
                    <span>Notifikasi</span>
                    {displayUnreadCount > 0 && (
                      <button
                        type="button"
                        onClick={async () => {
                          markDerivedNotificationsRead()
                          await notificationService.markAllRead()
                          loadNotifications()
                        }}
                        style={{ fontSize: 'var(--font-size-2xs)', color: 'var(--color-primary)' }}
                      >
                        Tandai sudah dibaca
                      </button>
                    )}
                  </div>
                  <div style={{ maxHeight: 300, overflowY: 'auto' }}>
                    {displayNotifications.length === 0 ? (
                      <div
                        style={{
                          padding: 20,
                          textAlign: 'center',
                          fontSize: 'var(--font-size-xs)',
                          color: 'var(--color-text-secondary)',
                        }}
                      >
                        Belum ada notifikasi.
                      </div>
                    ) : (
                      displayNotifications.map((n) => {
                        const meta = getNotificationMeta(n.type)
                        return (
                          <button
                            key={n.id_notification}
                            type="button"
                            onClick={() => handleNotificationClick(n)}
                            style={{
                              width: '100%',
                              textAlign: 'left',
                              padding: '10px 14px',
                              borderBottom: '1px solid var(--color-border)',
                              backgroundColor: n.is_read ? 'var(--color-surface)' : meta.bg,
                              display: 'flex',
                              gap: 10,
                              alignItems: 'flex-start',
                            }}
                          >
                            <span
                              aria-hidden="true"
                              style={{
                                width: 8,
                                height: 8,
                                borderRadius: 999,
                                backgroundColor: meta.color,
                                flexShrink: 0,
                                marginTop: 5,
                              }}
                            />
                            <span style={{ display: 'flex', flexDirection: 'column', gap: 2, minWidth: 0 }}>
                              <span style={{ display: 'flex', alignItems: 'center', gap: 6, flexWrap: 'wrap' }}>
                                <strong style={{ fontSize: 'var(--font-size-xs)' }}>{n.title}</strong>
                                <span
                                  style={{
                                    fontSize: 'var(--font-size-3xs)',
                                    fontWeight: 'var(--font-weight-semibold)',
                                    color: meta.color,
                                    backgroundColor: meta.bg,
                                    border: `1px solid ${meta.color}22`,
                                    padding: '1px 6px',
                                    borderRadius: 999,
                                    lineHeight: 1.4,
                                  }}
                                >
                                  {meta.label}
                                </span>
                              </span>
                              <span style={{ fontSize: 'var(--font-size-xs)', color: 'var(--color-text-secondary)' }}>
                                {n.body || n.message || 'Tidak ada keterangan.'}
                              </span>
                              <span style={{ fontSize: 'var(--font-size-2xs)', color: 'var(--color-text-secondary)' }}>
                                {formatDateTime(n.created_at)}
                              </span>
                            </span>
                          </button>
                        )
                      })
                    )}
                  </div>
                </div>
              )}
            </div>

            <button
              type="button"
              className={styles.iconBtn}
              onClick={() => setRightOpen((o) => !o)}
              title={rightOpen ? 'Tutup panel kanan' : 'Buka panel kanan'}
            >
              {rightOpen ? <PanelRightClose size={17} /> : <PanelRightOpen size={17} />}
            </button>

            <div className={styles.accountWrap} ref={accountRef}>
              <button
                type="button"
                className={styles.avatarButton}
                onClick={() => setAccountOpen((open) => !open)}
                aria-label="Menu akun"
                aria-expanded={accountOpen}
              >
                <Avatar name={user?.nama_karyawan} size={32} />
              </button>

              {accountOpen && (
                <div className={styles.accountPopover}>
                  <div className={styles.accountHeader}>
                    <strong>{user?.nama_karyawan}</strong>
                    <span>
                      {ROLE_LABELS[roleName] || roleName}
                      {user?.unit?.nama_unit ? ` · ${user.unit.nama_unit}` : ''}
                    </span>
                  </div>
                  <Link
                    to="/profile"
                    className={styles.accountItem}
                    onClick={() => setAccountOpen(false)}
                  >
                    <User size={15} /> Profil Saya
                  </Link>
                  <Link
                    to="/profile#ubah-kata-sandi"
                    className={styles.accountItem}
                    onClick={() => setAccountOpen(false)}
                  >
                    <KeyRound size={15} /> Ubah Kata Sandi
                  </Link>
                  <button
                    type="button"
                    className={styles.accountItem}
                    onClick={requestLogout}
                  >
                    <LogOut size={15} /> Keluar
                  </button>
                </div>
              )}
            </div>


          </div>
        </header>

        <div className={styles.bodySplit}>
          <main className={styles.canvas}>
            <Outlet context={{ reloadTree: loadWorkspaceTree }} />
          </main>

          {/* 4. Right Context Panel (Matching Pages 3, 4, 7, 9, 11) */}
          {showRight && (
            <aside className={styles.rightPanel}>
              <div className={styles.profileHeader}>
                <Avatar name={user?.nama_karyawan} size={48} />
                <div style={{ minWidth: 0 }}>
                  <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                    <strong style={{ fontSize: 15 }}>{user?.nama_karyawan}</strong>
                    <span className={styles.onlineDot}>Aktif</span>
                  </div>
                  <div style={{ fontSize: 'var(--font-size-xs)', color: 'var(--color-text-secondary)' }}>
                    {ROLE_LABELS[roleName] || roleName} · {user?.unit?.nama_unit || 'Semua Unit'}
                  </div>
                </div>
              </div>

              <div className={styles.contextTabs}>
                <button
                  type="button"
                  className={[
                    styles.contextTab,
                    rightTab === 'activity' ? styles.contextTabActive : '',
                  ]
                    .filter(Boolean)
                    .join(' ')}
                  onClick={() => setRightTab('activity')}
                >
                  Informasi
                </button>
                <button
                  type="button"
                  className={[
                    styles.contextTab,
                    rightTab === 'tasks' ? styles.contextTabActive : '',
                  ]
                    .filter(Boolean)
                    .join(' ')}
                  onClick={() => setRightTab('tasks')}
                >
                  Tugas ({myOpenTasks.length})
                </button>
              </div>

              {rightTab === 'activity' ? (
                <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
                  <div className={styles.infoTile}>
                    <div className={styles.infoIcon}>
                      <User size={14} />
                    </div>
                    <div>
                      <div style={{ fontSize: 'var(--font-size-2xs)', color: 'var(--color-text-secondary)' }}>
                        NIK Karyawan
                      </div>
                      <strong style={{ fontSize: 'var(--font-size-sm)' }}>{user?.id_nik || '-'}</strong>
                    </div>
                  </div>
                  <div className={styles.infoTile}>
                    <div className={styles.infoIcon}>
                      <Clock size={14} />
                    </div>
                    <div>
                      <div style={{ fontSize: 'var(--font-size-2xs)', color: 'var(--color-text-secondary)' }}>
                        Waktu Lokal
                      </div>
                      <strong style={{ fontSize: 'var(--font-size-sm)' }}>WIB (Jakarta)</strong>
                    </div>
                  </div>
                  <div className={styles.infoTile}>
                    <div className={styles.infoIcon}>
                      <MapPin size={14} />
                    </div>
                    <div>
                      <div style={{ fontSize: 'var(--font-size-2xs)', color: 'var(--color-text-secondary)' }}>
                        Unit Kerja
                      </div>
                      <strong style={{ fontSize: 'var(--font-size-sm)' }}>{user?.unit?.nama_unit || 'RSPC'}</strong>
                    </div>
                  </div>
                </div>
              ) : (
                <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
                  {myOpenTasks.length === 0 ? (
                    <span style={{ fontSize: 'var(--font-size-xs)', color: 'var(--color-text-secondary)' }}>
                      Tidak ada tugas aktif.
                    </span>
                  ) : (
                    myOpenTasks.map((t) => (
                      <Link
                        key={t.id}
                        to={`/tasks/${t.id}`}
                        state={taskDetailState}
                        className={styles.priorityRow}
                      >
                        <div style={{ minWidth: 0 }}>
                          <div
                            style={{
                              fontSize: 'var(--font-size-sm)',
                              fontWeight: 'var(--font-weight-semibold)',
                              overflow: 'hidden',
                              textOverflow: 'ellipsis',
                              whiteSpace: 'nowrap',
                            }}
                          >
                            {t.title}
                          </div>
                          <div style={{ fontSize: 'var(--font-size-2xs)', color: 'var(--color-text-secondary)' }}>
                            {t.progress_percent}% · {t.project?.name || '-'}
                          </div>
                        </div>
                      </Link>
                    ))
                  )}
                </div>
              )}

              {/* Priorities Card matching Pages 3, 4, 7, 9, 11 */}
              <div style={{ display: 'flex', flexDirection: 'column', gap: 8, marginTop: 4 }}>
                <strong style={{ fontSize: 'var(--font-size-sm)' }}>Perlu Diperhatikan</strong>
                {priorityItems.length === 0 ? (
                  <span style={{ fontSize: 'var(--font-size-xs)', color: 'var(--color-text-secondary)' }}>
                    Belum ada tugas yang perlu segera dikerjakan.
                  </span>
                ) : (
                  priorityItems.map((item, idx) => (
                    <Link
                      key={item.id}
                      to={`/tasks/${item.id}`}
                      state={taskDetailState}
                      className={styles.priorityRow}
                    >
                      <div style={{ display: 'flex', alignItems: 'center', gap: 10, minWidth: 0 }}>
                        <span className={styles.priorityIndex}>{idx + 1}</span>
                        <div style={{ minWidth: 0 }}>
                          <div
                            style={{
                              fontSize: 'var(--font-size-sm)',
                              fontWeight: 'var(--font-weight-semibold)',
                              overflow: 'hidden',
                              textOverflow: 'ellipsis',
                              whiteSpace: 'nowrap',
                            }}
                          >
                            {item.title}
                          </div>
                          <div style={{ fontSize: 'var(--font-size-2xs)', color: 'var(--color-error)' }}>
                            Deadline {item.deadline ? formatShortDate(item.deadline) : '-'}
                          </div>
                        </div>
                      </div>
                      <Flag size={14} style={{ color: 'var(--color-error)', flexShrink: 0 }} />
                    </Link>
                  ))
                )}
              </div>
            </aside>
          )}
        </div>
      </div>

      <ConfirmDialog
        open={logoutConfirmOpen}
        onClose={() => setLogoutConfirmOpen(false)}
        onConfirm={handleLogout}
        loading={loggingOut}
        title="Keluar dari Aplikasi"
        message="Apakah Anda yakin ingin keluar? Anda perlu masuk kembali untuk melanjutkan pekerjaan."
        confirmLabel="Ya, Keluar"
      />

      <FloatingTimerWidget />
    </div>
  )
}
