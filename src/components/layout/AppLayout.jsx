import { useCallback, useEffect, useState } from 'react'
import { NavLink, Outlet, useNavigate } from 'react-router-dom'
import {
  Bell,
  Building2,
  CheckSquare,
  ChevronLeft,
  ChevronRight,
  ClipboardCheck,
  Clock,
  FileBarChart2,
  FolderKanban,
  Home,
  LayoutTemplate,
  LogOut,
  Menu,
  Settings,
  Users,
} from 'lucide-react'
import { useAuth } from '@/app/providers/authContext'
import { ROLE_LABELS, ROLES } from '@/constants/roles'
import { formatDateTime } from '@/lib/format'
import { notificationService } from '@/services/api'
import styles from './AppLayout.module.css'

const NAV_ITEMS = [
  {
    section: 'Utama',
    items: [
      { to: '/dashboard', label: 'Dashboard', icon: Home, roles: [ROLES.ADMIN, ROLES.KEPALA_UNIT, ROLES.STAFF] },
      { to: '/projects', label: 'Projects', icon: FolderKanban, roles: [ROLES.ADMIN, ROLES.KEPALA_UNIT, ROLES.STAFF] },
      { to: '/tasks', label: 'Tasks', icon: CheckSquare, roles: [ROLES.ADMIN, ROLES.KEPALA_UNIT, ROLES.STAFF] },
      { to: '/worklogs', label: 'Timesheet / Worklog', icon: Clock, roles: [ROLES.ADMIN, ROLES.KEPALA_UNIT, ROLES.STAFF] },
      { to: '/approvals', label: 'Approval & Review', icon: ClipboardCheck, roles: [ROLES.ADMIN, ROLES.KEPALA_UNIT] },
      { to: '/templates', label: 'Template Aktivitas', icon: LayoutTemplate, roles: [ROLES.ADMIN, ROLES.KEPALA_UNIT, ROLES.STAFF] },
      { to: '/reports', label: 'Laporan & Ekspor', icon: FileBarChart2, roles: [ROLES.ADMIN, ROLES.KEPALA_UNIT, ROLES.STAFF] },
    ],
  },
  {
    section: 'Master & Sistem',
    items: [
      { to: '/units', label: 'Manajemen Unit', icon: Building2, roles: [ROLES.ADMIN] },
      { to: '/users', label: 'Manajemen User', icon: Users, roles: [ROLES.ADMIN, ROLES.KEPALA_UNIT] },
      { to: '/settings', label: 'Pengaturan Sistem', icon: Settings, roles: [ROLES.ADMIN] },
    ],
  },
]

export default function AppLayout() {
  const { user, roleName, logout } = useAuth()
  const navigate = useNavigate()
  const [collapsed, setCollapsed] = useState(false)
  const [mobileOpen, setMobileOpen] = useState(false)
  const [notifOpen, setNotifOpen] = useState(false)
  const [notifications, setNotifications] = useState([])
  const [unreadCount, setUnreadCount] = useState(0)

  const loadNotifications = useCallback(async () => {
    try {
      const res = await notificationService.list({ limit: 10 })
      const items = res.items || []
      setNotifications(items)
      setUnreadCount(
        res.meta?.unread_count ?? items.filter((n) => !n.is_read).length,
      )
    } catch {
      // Abaikan kegagalan polling notifikasi latar belakang
    }
  }, [])

  useEffect(() => {
    const initial = setTimeout(loadNotifications, 0)
    const timer = setInterval(loadNotifications, 60000)
    return () => {
      clearTimeout(initial)
      clearInterval(timer)
    }
  }, [loadNotifications])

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

  const handleMarkAllRead = async () => {
    try {
      await notificationService.markAllRead()
      loadNotifications()
    } catch {
      // Abaikan
    }
  }

  const handleLogout = async () => {
    await logout()
    navigate('/login', { replace: true })
  }

  const initials = (user?.nama_karyawan || 'U')
    .split(' ')
    .slice(0, 2)
    .map((p) => p[0])
    .join('')
    .toUpperCase()

  return (
    <div className={styles.shell}>
      {mobileOpen && (
        <div
          className={styles.mobileBackdrop}
          onClick={() => setMobileOpen(false)}
          aria-hidden="true"
        />
      )}

      <aside
        className={[
          styles.sidebar,
          collapsed ? styles.sidebarCollapsed : '',
          mobileOpen ? styles.sidebarMobileOpen : '',
        ]
          .filter(Boolean)
          .join(' ')}
      >
        <div className={styles.brandRow}>
          <div className={styles.brandMark}>
            <div className={styles.brandLogo}>TS</div>
            {!collapsed && (
              <div className={styles.brandText}>
                <span className={styles.brandTitle}>Timesheet RSPC</span>
                <span className={styles.brandSub}>RS Permata Cirebon</span>
              </div>
            )}
          </div>
          <button
            type="button"
            className={styles.collapseBtn}
            onClick={() => setCollapsed((c) => !c)}
            aria-label={collapsed ? 'Perluas sidebar' : 'Ciutkan sidebar'}
          >
            {collapsed ? <ChevronRight size={16} /> : <ChevronLeft size={16} />}
          </button>
        </div>

        <nav className={styles.nav} aria-label="Navigasi utama">
          {NAV_ITEMS.map((group) => {
            const visibleItems = group.items.filter((item) =>
              item.roles.includes(roleName),
            )
            if (visibleItems.length === 0) return null
            return (
              <div key={group.section}>
                {!collapsed && (
                  <div className={styles.navSectionLabel}>{group.section}</div>
                )}
                {visibleItems.map((item) => {
                  const Icon = item.icon
                  return (
                    <NavLink
                      key={item.to}
                      to={item.to}
                      onClick={() => setMobileOpen(false)}
                      title={collapsed ? item.label : undefined}
                      className={({ isActive }) =>
                        [
                          styles.navItem,
                          isActive ? styles.navItemActive : '',
                        ]
                          .filter(Boolean)
                          .join(' ')
                      }
                    >
                      <span className={styles.navIcon}>
                        <Icon size={18} />
                      </span>
                      {!collapsed && (
                        <span className={styles.navLabel}>{item.label}</span>
                      )}
                    </NavLink>
                  )
                })}
              </div>
            )
          })}
        </nav>

        <div className={styles.sidebarFooter}>
          <NavLink
            to="/profile"
            onClick={() => setMobileOpen(false)}
            className={styles.userCard}
            title={collapsed ? user?.nama_karyawan : undefined}
          >
            <div className={styles.avatar}>{initials}</div>
            {!collapsed && (
              <div className={styles.userMeta}>
                <span className={styles.userName}>{user?.nama_karyawan}</span>
                <span className={styles.userRole}>
                  {ROLE_LABELS[roleName] || roleName}
                </span>
              </div>
            )}
          </NavLink>

          <button
            type="button"
            className={styles.logoutBtn}
            onClick={handleLogout}
            title={collapsed ? 'Keluar' : undefined}
          >
            <LogOut size={17} />
            {!collapsed && <span>Keluar</span>}
          </button>
        </div>
      </aside>

      <div
        className={[
          styles.mainWrap,
          collapsed ? styles.mainWrapCollapsed : '',
        ]
          .filter(Boolean)
          .join(' ')}
      >
        <header className={styles.topbar}>
          <div className={styles.topbarLeft}>
            <button
              type="button"
              className={styles.mobileMenuBtn}
              onClick={() => setMobileOpen(true)}
              aria-label="Buka menu"
            >
              <Menu size={20} />
            </button>
            <span className={styles.unitTag}>
              {user?.unit?.nama_unit || 'Semua Unit'}
            </span>
          </div>

          <div className={styles.topbarRight}>
            <button
              type="button"
              className={styles.notifBtn}
              onClick={() => setNotifOpen((o) => !o)}
              aria-label="Notifikasi"
            >
              <Bell size={18} />
              {unreadCount > 0 && (
                <span className={styles.notifBadge}>
                  {unreadCount > 9 ? '9+' : unreadCount}
                </span>
              )}
            </button>

            {notifOpen && (
              <div className={styles.notifPopover}>
                <div className={styles.notifHeader}>
                  <span>Notifikasi</span>
                  {unreadCount > 0 && (
                    <button
                      type="button"
                      onClick={handleMarkAllRead}
                      style={{
                        fontSize: 'var(--font-size-xs)',
                        color: 'var(--color-primary)',
                      }}
                    >
                      Tandai semua dibaca
                    </button>
                  )}
                </div>
                <div className={styles.notifList}>
                  {notifications.length === 0 ? (
                    <div
                      style={{
                        padding: 'var(--space-6)',
                        textAlign: 'center',
                        color: 'var(--color-text-secondary)',
                        fontSize: 'var(--font-size-xs)',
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
                        className={[
                          styles.notifItem,
                          !n.is_read ? styles.notifUnread : '',
                        ]
                          .filter(Boolean)
                          .join(' ')}
                      >
                        <span className={styles.notifTitle}>{n.title}</span>
                        <span className={styles.notifBody}>{n.message}</span>
                        <span className={styles.notifBody}>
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

        <main className={styles.content}>
          <Outlet />
        </main>
      </div>
    </div>
  )
}
