/**
 * Katalog hak akses (izin_akses) sesuai constants/permission di backend.
 * Dipakai halaman Master Role untuk checklist permission.
 */
export const PERMISSION_GROUPS = [
  {
    key: 'organisasi',
    label: 'Workspace, Unit & Akun',
    permissions: ['workspace:manage', 'unit:manage', 'unit:view_own', 'role:manage', 'user:manage'],
  },
  {
    key: 'project',
    label: 'Project & Task',
    permissions: [
      'project:manage_all',
      'project:manage_unit',
      'project:view_unit',
      'task:manage_all',
      'task:manage_unit',
      'task:view_own',
      'task:create_own',
      'task:update_own',
      'task:approve',
      'task:approve_unit',
      'subtask:manage_own',
    ],
  },
  {
    key: 'worklog',
    label: 'Worklog / Timesheet',
    permissions: ['worklog:manage_all', 'worklog:view_unit', 'worklog:review_unit', 'worklog:manage_own'],
  },
  {
    key: 'template',
    label: 'Template Aktivitas',
    permissions: ['template:manage_global', 'template:manage_unit'],
  },
  {
    key: 'dashboard',
    label: 'Dashboard & Laporan',
    permissions: ['dashboard:global', 'dashboard:unit', 'dashboard:own', 'report:global_export', 'report:unit_export'],
  },
  {
    key: 'sistem',
    label: 'Pengaturan & Profil',
    permissions: ['settings:manage', 'profile:manage_own'],
  },
]

export const PERMISSION_LABELS = {
  'workspace:manage': 'Kelola workspace',
  'unit:manage': 'Kelola unit kerja',
  'unit:view_own': 'Lihat unit sendiri',
  'role:manage': 'Kelola role & hak akses',
  'user:manage': 'Kelola akun pengguna',
  'project:manage_all': 'Kelola semua project',
  'project:manage_unit': 'Kelola project unit sendiri',
  'project:view_unit': 'Lihat project unit sendiri',
  'task:manage_all': 'Kelola semua task',
  'task:manage_unit': 'Kelola task unit sendiri',
  'task:view_own': 'Lihat task milik sendiri',
  'task:create_own': 'Buat task sendiri',
  'task:update_own': 'Ubah task sendiri',
  'task:approve': 'Approve task (global)',
  'task:approve_unit': 'Approve task unit sendiri',
  'subtask:manage_own': 'Kelola subtask sendiri',
  'worklog:manage_all': 'Kelola semua worklog',
  'worklog:view_unit': 'Lihat worklog unit sendiri',
  'worklog:review_unit': 'Review worklog unit sendiri',
  'worklog:manage_own': 'Kelola worklog sendiri',
  'template:manage_global': 'Kelola template global',
  'template:manage_unit': 'Kelola template unit sendiri',
  'dashboard:global': 'Dashboard global',
  'dashboard:unit': 'Dashboard unit sendiri',
  'dashboard:own': 'Dashboard pribadi',
  'report:global_export': 'Laporan & ekspor global',
  'report:unit_export': 'Laporan & ekspor unit sendiri',
  'settings:manage': 'Kelola pengaturan sistem',
  'profile:manage_own': 'Kelola profil sendiri',
}

export const ALL_PERMISSIONS = PERMISSION_GROUPS.flatMap((group) => group.permissions)

/** Role bawaan yang dipakai frontend (nama_role di-hardcode di menu & guard). */
export const SYSTEM_ROLES = ['ADMIN', 'KEPALA_UNIT', 'STAFF']

export function groupPermissionsByCatalog(selected = []) {
  const known = new Set(ALL_PERMISSIONS)
  const groups = PERMISSION_GROUPS.map((group) => ({
    ...group,
    items: group.permissions.map((permission) => ({
      permission,
      label: PERMISSION_LABELS[permission] || permission,
      checked: selected.includes(permission),
    })),
  }))
  const extras = selected.filter((permission) => !known.has(permission))
  if (extras.length > 0) {
    groups.push({
      key: 'lainnya',
      label: 'Hak Akses Lain',
      items: extras.map((permission) => ({
        permission,
        label: PERMISSION_LABELS[permission] || permission,
        checked: true,
      })),
    })
  }
  return groups
}
