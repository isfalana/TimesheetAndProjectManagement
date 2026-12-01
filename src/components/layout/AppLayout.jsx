import { useCallback, useEffect, useMemo, useState } from 'react'
import { Link, NavLink, Outlet, useLocation, useNavigate } from 'react-router-dom'
import {
  BarChart3,
  Bell,
  Building2,
  CheckSquare,
  ChevronDown,
  ChevronRight,
  ClipboardCheck,
  Clock,
  Eye,
  Flag,
  Folder,
  FolderKanban,
  Home,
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
  Plus,
  Search,
  Settings,
  User,
  Users,
} from 'lucide-react'
import { useAuth } from '@/app/providers/authContext'
import { useTimer } from '@/app/providers/timerContext'
import { ROLE_LABELS, ROLES } from '@/constants/roles'
import { formatDateTime, formatShortDate, formatTimerHMS } from '@/lib/format'
import {
  dashboardService,
  notificationService,
  projectService,
  taskService,
  unitService,
} from '@/services/api'
import { Avatar, Button } from '@/components/ui'
import styles from './AppLayout.module.css'

const UNIT_COLORS = ['#6C3F99', '#2563EB', '#D97706', '#059669', '#DB2777']

export default function AppLayout() {
  const { user, roleName, logout } = useAuth()
  const { timer, elapsedSeconds } = useTimer()
  const navigate = useNavigate()
  const location = useLocation()

  const [spacesOpen, setSpacesOpen] = useState(true)
  const [rightOpen, setRightOpen] = useState(true)
  const [mobileSpacesOpen, setMobileSpacesOpen] = useState(false)
  const [moreOpen, setMoreOpen] = useState(false)
  const [notifOpen, setNotifOpen] = useState(false)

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

  const loadWorkspaceTree = useCallback(async () => {
    try {
      const [uRes, pRes, tRes, dashRes] = await Promise.all([
        unitService.list({ limit: 50, is_active: true }),
        projectService.list({ limit: 100 }),
        taskService.list({ limit: 100 }),
        dashboardService.getSummary(),
      ])
      const uList = uRes.items || []
      const pList = pRes.items || []
      setUnits(uList)
      setProjects(pList)
      setTasks(tRes.items || [])
      setSummary(dashRes)

      setExpandedUnits((prev) => {
        if (Object.keys(prev).length > 0) return prev
        const initial = {}
        const firstUnit = uList.find((u) => u.id_unit === user?.id_unit) || uList[0]
        if (firstUnit) initial[firstUnit.id_unit] = true
        return initial
      })
    } catch {
      // Tree tetap aman jika salah satu request gagal
    }
  }, [user?.id_unit])

  const loadNotifications = useCallback(async () => {
    try {
      const res = await notificationService.list({ limit: 10 })
      const items = res.items || []
      setNotifications(items)
      setUnreadCount(res.meta?.unread_count ?? items.filter((n) => !n.is_read).length)
    } catch {
      // Abaikan
    }
  }, [])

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
      .map((p) => ({ id: p.id, label: p.name, sub: p.unit?.nama_unit || 'Project', to: `/projects/${p.id}` }))
    const matchedTasks = tasks
      .filter((t) => t.title.toLowerCase().includes(q))
      .slice(0, 6)
      .map((t) => ({ id: t.id, label: t.title, sub: t.project?.name || 'Task', to: `/tasks/${t.id}` }))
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

  const handleNotificationClick = async (notif) => {
    try {
      if (!notif.is_read) {
        await notificationService.markRead(notif.id)
        loadNotifications()
      }
      setNotifOpen(false)
      if (notif.entity_type === 'task' && notif.entity_id) {
        navigate(`/tasks/${notif.entity_id}`)
      }
    } catch {
      setNotifOpen(false)
    }
  }

  const handleLogout = async () => {
    await logout()
    navigate('/login', { replace: true })
  }

  const hideRightPanel =
    location.pathname.startsWith('/dashboard') ||
    location.pathname.startsWith('/reports') ||
    location.pathname.startsWith('/units') ||
    location.pathname.startsWith('/users') ||
    location.pathname.startsWith('/settings')

  const showRight = rightOpen && !hideRightPanel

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
        <Link to="/timesheet" className={styles.railLogo} title="Timesheet APP">
          T.
        </Link>

        <nav className={styles.railNav}>
          <NavLink
            to="/spaces"
            className={({ isActive }) =>
              [styles.railItem, isActive ? styles.railItemActive : ''].filter(Boolean).join(' ')
            }
          >
            <Home size={18} />
            <span>Home</span>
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
            to="/dashboard"
            className={({ isActive }) =>
              [styles.railItem, isActive ? styles.railItemActive : ''].filter(Boolean).join(' ')
            }
          >
            <LayoutGrid size={18} />
            <span>Dashboard</span>
          </NavLink>

          <NavLink
            to="/projects"
            className={({ isActive }) =>
              [styles.railItem, isActive ? styles.railItemActive : ''].filter(Boolean).join(' ')
            }
          >
            <FolderKanban size={18} />
            <span>Projects</span>
          </NavLink>

          <NavLink
            to="/reports"
            className={({ isActive }) =>
              [styles.railItem, isActive ? styles.railItemActive : ''].filter(Boolean).join(' ')
            }
          >
            <BarChart3 size={18} />
            <span>Reports</span>
          </NavLink>

          <button
            type="button"
            className={styles.railItem}
            onClick={() => setMoreOpen((o) => !o)}
          >
            <MoreHorizontal size={18} />
            <span>More</span>
          </button>
        </nav>

        <div className={styles.railBottom}>
          <Link to="/profile" title={user?.nama_karyawan || 'Profil'}>
            <Avatar name={user?.nama_karyawan} size={32} />
          </Link>
          <button
            type="button"
            className={styles.railItem}
            onClick={handleLogout}
            title="Keluar"
          >
            <LogOut size={16} />
            <span>Keluar</span>
          </button>
        </div>
      </aside>

      {moreOpen && (
        <div className={styles.moreMenu} onMouseLeave={() => setMoreOpen(false)}>
          <Link to="/tasks" className={styles.moreItem} onClick={() => setMoreOpen(false)}>
            <CheckSquare size={15} /> Semua Task
          </Link>
          <Link to="/templates" className={styles.moreItem} onClick={() => setMoreOpen(false)}>
            <LayoutTemplate size={15} /> Template Aktivitas
          </Link>
          {(roleName === ROLES.ADMIN || roleName === ROLES.KEPALA_UNIT) && (
            <>
              <Link to="/approvals" className={styles.moreItem} onClick={() => setMoreOpen(false)}>
                <ClipboardCheck size={15} /> Approval & Review
              </Link>
              <Link to="/users" className={styles.moreItem} onClick={() => setMoreOpen(false)}>
                <Users size={15} /> {roleName === ROLES.ADMIN ? 'Manajemen User' : 'Anggota Unit'}
              </Link>
            </>
          )}
          {roleName === ROLES.ADMIN && (
            <>
              <Link to="/units" className={styles.moreItem} onClick={() => setMoreOpen(false)}>
                <Building2 size={15} /> Manajemen Unit
              </Link>
              <Link to="/settings" className={styles.moreItem} onClick={() => setMoreOpen(false)}>
                <Settings size={15} /> Pengaturan Sistem
              </Link>
            </>
          )}
          <Link to="/profile" className={styles.moreItem} onClick={() => setMoreOpen(false)}>
            <User size={15} /> Profil Saya
          </Link>
        </div>
      )}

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
          <div className={styles.spacesHeader}>
            <span className={styles.spacesTitle}>Home</span>
            <Link to="/tasks?create=1">
              <Button size="sm">
                <Plus size={14} /> Create
              </Button>
            </Link>
          </div>

          <div className={styles.spacesBody}>
            <div className={styles.quickLinks}>
              <NavLink
                to="/timesheet"
                onClick={() => setMobileSpacesOpen(false)}
                className={({ isActive }) =>
                  [styles.quickLink, isActive ? styles.quickLinkActive : ''].filter(Boolean).join(' ')
                }
              >
                <span className={styles.quickLinkLeft}>
                  <Clock size={15} /> Timesheet
                </span>
              </NavLink>

              <NavLink
                to="/tasks"
                onClick={() => setMobileSpacesOpen(false)}
                className={({ isActive }) =>
                  [styles.quickLink, isActive ? styles.quickLinkActive : ''].filter(Boolean).join(' ')
                }
              >
                <span className={styles.quickLinkLeft}>
                  <CheckSquare size={15} /> My Tasks
                </span>
                {summary?.totals?.revision_tasks > 0 && (
                  <span
                    style={{
                      fontSize: 10,
                      fontWeight: 700,
                      padding: '1px 6px',
                      borderRadius: 999,
                      backgroundColor: 'var(--color-warning-light)',
                      color: '#b45309',
                    }}
                  >
                    {summary.totals.revision_tasks} Revisi
                  </span>
                )}
              </NavLink>

              {(roleName === ROLES.ADMIN || roleName === ROLES.KEPALA_UNIT) && (
                <NavLink
                  to="/approvals"
                  onClick={() => setMobileSpacesOpen(false)}
                  className={({ isActive }) =>
                    [styles.quickLink, isActive ? styles.quickLinkActive : ''].filter(Boolean).join(' ')
                  }
                >
                  <span className={styles.quickLinkLeft}>
                    <ClipboardCheck size={15} /> Approval
                  </span>
                  {summary?.totals?.pending_approval_tasks > 0 && (
                    <span
                      style={{
                        fontSize: 10,
                        fontWeight: 700,
                        padding: '1px 6px',
                        borderRadius: 999,
                        backgroundColor: 'var(--color-primary-tint)',
                        color: 'var(--color-primary)',
                      }}
                    >
                      {summary.totals.pending_approval_tasks}
                    </span>
                  )}
                </NavLink>
              )}

              <NavLink
                to="/reports"
                onClick={() => setMobileSpacesOpen(false)}
                className={({ isActive }) =>
                  [styles.quickLink, isActive ? styles.quickLinkActive : ''].filter(Boolean).join(' ')
                }
              >
                <span className={styles.quickLinkLeft}>
                  <BarChart3 size={15} /> Reports
                </span>
              </NavLink>
            </div>

            {/* Spaces Tree: Unit -> Project -> Task */}
            <div>
              <div className={styles.sectionHeader}>
                <span>Spaces</span>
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

                      {isExpanded &&
                        unitProjects.map((proj) => {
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

                              {projExpanded &&
                                projTasks.map((t) => (
                                  <Link
                                    key={t.id}
                                    to={`/tasks/${t.id}`}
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
                          )
                        })}
                    </div>
                  )
                })}
              </div>
            </div>
          </div>

          <div className={styles.spacesFooter}>
            <Link to="/templates" style={{ color: 'inherit', display: 'flex', alignItems: 'center', gap: 6 }}>
              <LayoutTemplate size={14} /> Template Aktivitas
            </Link>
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
              aria-label="Menu Spaces"
            >
              <Menu size={18} />
            </button>
            <button
              type="button"
              className={styles.iconBtn}
              onClick={() => setSpacesOpen((o) => !o)}
              title={spacesOpen ? 'Sembunyikan Spaces' : 'Tampilkan Spaces'}
            >
              {spacesOpen ? <PanelLeftClose size={17} /> : <PanelLeftOpen size={17} />}
            </button>
            <span className={styles.workspaceName}>RSP Cirebon Workspace</span>
          </div>

          <div className={styles.searchWrap}>
            <Search size={15} className={styles.searchIcon} />
            <input
              type="search"
              className={styles.searchInput}
              placeholder="Search anything..."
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
                  <div style={{ padding: 10, fontSize: 12, color: 'var(--color-text-secondary)' }}>
                    Tidak ditemukan hasil untuk &ldquo;{searchQuery}&rdquo;.
                  </div>
                ) : (
                  searchResults.map((item) => (
                    <Link
                      key={item.id}
                      to={item.to}
                      className={styles.searchItem}
                      onClick={() => {
                        setSearchQuery('')
                        setSearchOpen(false)
                      }}
                    >
                      <span style={{ fontWeight: 500 }}>{item.label}</span>
                      <span style={{ fontSize: 11, color: 'var(--color-text-secondary)' }}>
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
              <Link to="/timesheet" className={styles.timerChip} title={timer.taskTitle}>
                <Clock size={13} />
                <span>{formatTimerHMS(elapsedSeconds)}</span>
              </Link>
            )}

            <button
              type="button"
              className={styles.iconBtn}
              onClick={() => setNotifOpen((o) => !o)}
              aria-label="Notifikasi"
            >
              <Bell size={17} />
              {unreadCount > 0 && (
                <span className={styles.notifBadge}>
                  {unreadCount > 9 ? '9+' : unreadCount}
                </span>
              )}
            </button>

            {!hideRightPanel && (
              <button
                type="button"
                className={styles.iconBtn}
                onClick={() => setRightOpen((o) => !o)}
                title={rightOpen ? 'Tutup panel kanan' : 'Buka panel kanan'}
              >
                {rightOpen ? <PanelRightClose size={17} /> : <PanelRightOpen size={17} />}
              </button>
            )}

            <Link to="/profile" title={user?.nama_karyawan}>
              <Avatar name={user?.nama_karyawan} size={32} />
            </Link>

            {notifOpen && (
              <div className={styles.notifPopover}>
                <div
                  style={{
                    padding: '10px 14px',
                    borderBottom: '1px solid var(--color-border)',
                    display: 'flex',
                    justifyContent: 'space-between',
                    alignItems: 'center',
                    fontWeight: 600,
                    fontSize: 13,
                  }}
                >
                  <span>Notifikasi</span>
                  {unreadCount > 0 && (
                    <button
                      type="button"
                      onClick={async () => {
                        await notificationService.markAllRead()
                        loadNotifications()
                      }}
                      style={{ fontSize: 11, color: 'var(--color-primary)' }}
                    >
                      Tandai dibaca
                    </button>
                  )}
                </div>
                <div style={{ maxHeight: 300, overflowY: 'auto' }}>
                  {notifications.length === 0 ? (
                    <div
                      style={{
                        padding: 20,
                        textAlign: 'center',
                        fontSize: 12,
                        color: 'var(--color-text-secondary)',
                      }}
                    >
                      Belum ada notifikasi.
                    </div>
                  ) : (
                    notifications.map((n) => (
                      <button
                        key={n.id}
                        type="button"
                        onClick={() => handleNotificationClick(n)}
                        style={{
                          width: '100%',
                          textAlign: 'left',
                          padding: '10px 14px',
                          borderBottom: '1px solid var(--color-border)',
                          backgroundColor: n.is_read ? '#fff' : 'var(--color-primary-tint)',
                          display: 'flex',
                          flexDirection: 'column',
                          gap: 2,
                        }}
                      >
                        <strong style={{ fontSize: 12 }}>{n.title}</strong>
                        <span style={{ fontSize: 12, color: 'var(--color-text-secondary)' }}>
                          {n.message}
                        </span>
                        <span style={{ fontSize: 11, color: 'var(--color-text-secondary)' }}>
                          {formatDateTime(n.created_at)}
                        </span>
                      </button>
                    ))
                  )}
                </div>
              </div>
            )}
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
                    <span className={styles.onlineDot}>Online</span>
                  </div>
                  <div style={{ fontSize: 12, color: 'var(--color-text-secondary)' }}>
                    {ROLE_LABELS[roleName] || roleName} · {user?.unit?.nama_unit || 'Global'}
                  </div>
                </div>
              </div>

              <div style={{ display: 'flex', gap: 8 }}>
                <Link to="/profile" style={{ flex: 1 }}>
                  <Button variant="secondary" size="sm" fullWidth>
                    <Eye size={14} /> Profil
                  </Button>
                </Link>
                <Link to="/timesheet" style={{ flex: 1 }}>
                  <Button size="sm" fullWidth>
                    <Clock size={14} /> Timesheet
                  </Button>
                </Link>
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
                  Info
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
                  Tasks ({myOpenTasks.length})
                </button>
              </div>

              {rightTab === 'activity' ? (
                <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
                  <div className={styles.infoTile}>
                    <div className={styles.infoIcon}>
                      <User size={14} />
                    </div>
                    <div>
                      <div style={{ fontSize: 11, color: 'var(--color-text-secondary)' }}>
                        NIK Karyawan
                      </div>
                      <strong style={{ fontSize: 13 }}>{user?.id_nik || '-'}</strong>
                    </div>
                  </div>
                  <div className={styles.infoTile}>
                    <div className={styles.infoIcon}>
                      <Clock size={14} />
                    </div>
                    <div>
                      <div style={{ fontSize: 11, color: 'var(--color-text-secondary)' }}>
                        Waktu Lokal
                      </div>
                      <strong style={{ fontSize: 13 }}>Jakarta · Asia/Jakarta</strong>
                    </div>
                  </div>
                  <div className={styles.infoTile}>
                    <div className={styles.infoIcon}>
                      <MapPin size={14} />
                    </div>
                    <div>
                      <div style={{ fontSize: 11, color: 'var(--color-text-secondary)' }}>
                        Departemen / Unit
                      </div>
                      <strong style={{ fontSize: 13 }}>{user?.unit?.nama_unit || 'RSPC'}</strong>
                    </div>
                  </div>
                </div>
              ) : (
                <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
                  {myOpenTasks.length === 0 ? (
                    <span style={{ fontSize: 12, color: 'var(--color-text-secondary)' }}>
                      Tidak ada task aktif.
                    </span>
                  ) : (
                    myOpenTasks.map((t) => (
                      <Link key={t.id} to={`/tasks/${t.id}`} className={styles.priorityRow}>
                        <div style={{ minWidth: 0 }}>
                          <div
                            style={{
                              fontSize: 13,
                              fontWeight: 600,
                              overflow: 'hidden',
                              textOverflow: 'ellipsis',
                              whiteSpace: 'nowrap',
                            }}
                          >
                            {t.title}
                          </div>
                          <div style={{ fontSize: 11, color: 'var(--color-text-secondary)' }}>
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
                <strong style={{ fontSize: 13 }}>Priorities</strong>
                {priorityItems.length === 0 ? (
                  <span style={{ fontSize: 12, color: 'var(--color-text-secondary)' }}>
                    Belum ada task prioritas mendesak.
                  </span>
                ) : (
                  priorityItems.map((item, idx) => (
                    <Link
                      key={item.id}
                      to={`/tasks/${item.id}`}
                      className={styles.priorityRow}
                    >
                      <div style={{ display: 'flex', alignItems: 'center', gap: 10, minWidth: 0 }}>
                        <span className={styles.priorityIndex}>{idx + 1}</span>
                        <div style={{ minWidth: 0 }}>
                          <div
                            style={{
                              fontSize: 13,
                              fontWeight: 600,
                              overflow: 'hidden',
                              textOverflow: 'ellipsis',
                              whiteSpace: 'nowrap',
                            }}
                          >
                            {item.title}
                          </div>
                          <div style={{ fontSize: 11, color: 'var(--color-error)' }}>
                            Due {item.deadline ? formatShortDate(item.deadline) : '-'}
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
    </div>
  )
}
