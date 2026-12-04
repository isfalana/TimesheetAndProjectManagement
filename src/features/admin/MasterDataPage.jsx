import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import {
  ArrowRight,
  Building2,
  Info,
  LayoutTemplate,
  Layers,
  ShieldCheck,
  Users,
} from 'lucide-react'
import { roleService, templateService, unitService, userService, workspaceService } from '@/services/api'
import pageStyles from '@/styles/page.module.css'
import styles from './MasterDataPage.module.css'

const ENTRIES = [
  {
    key: 'workspaces',
    to: '/workspaces',
    title: 'Master Workspace',
    description:
      'Wadah induk organisasi. Setiap unit kerja harus berada di dalam satu workspace.',
    icon: Layers,
    tone: 'primary',
    countLabel: (total) => `${total} workspace`,
  },
  {
    key: 'units',
    to: '/units',
    title: 'Master Unit',
    description:
      'Kelola unit/divisi rumah sakit, status aktif, dan penunjukan Kepala Unit.',
    icon: Building2,
    tone: 'info',
    countLabel: (total) => `${total} unit`,
  },
  {
    key: 'users',
    to: '/users',
    title: 'Master User',
    description:
      'Buat akun baru, atur penempatan unit & role, nonaktifkan akun, dan reset kata sandi.',
    icon: Users,
    tone: 'success',
    countLabel: (total) => `${total} akun`,
  },
  {
    key: 'roles',
    to: '/roles',
    title: 'Master Role',
    description:
      'Atur role dan hak akses (izin_akses) yang dipakai backend untuk membatasi data & aksi.',
    icon: ShieldCheck,
    tone: 'warning',
    countLabel: (total) => `${total} role`,
  },
  {
    key: 'templates',
    to: '/templates',
    title: 'Master Template',
    description:
      'Kelola template aktivitas rutin (global & per unit). Template dipakai untuk membuat task aktivitas sekali; pencatatan harian lewat worklog.',
    icon: LayoutTemplate,
    tone: 'neutral',
    countLabel: (total) => `${total} template`,
  },
]

export default function MasterDataPage() {
  const [counts, setCounts] = useState({
    workspaces: null,
    units: null,
    users: null,
    roles: null,
    templates: null,
  })

  useEffect(() => {
    Promise.allSettled([
      workspaceService.list(),
      unitService.list({ page: 1, limit: 1 }),
      userService.list({ page: 1, limit: 1 }),
      roleService.list({ page: 1, limit: 1 }),
      templateService.list({ page: 1, limit: 1, include_global: true }),
    ]).then(([workspaces, units, users, roles, templates]) => {
      const paginatedTotal = (result) =>
        result.status === 'fulfilled'
          ? result.value?.meta?.pagination?.total ?? result.value?.items?.length ?? null
          : null
      const listTotal = (result) =>
        result.status === 'fulfilled' && Array.isArray(result.value)
          ? result.value.length
          : null

      setCounts({
        workspaces: listTotal(workspaces),
        units: paginatedTotal(units),
        users: paginatedTotal(users),
        roles: paginatedTotal(roles),
        templates: paginatedTotal(templates),
      })
    })
  }, [])

  return (
    <div className={pageStyles.page}>
      <div className={pageStyles.pageHeader}>
        <div>
          <h1 className={pageStyles.pageTitle}>Master Data</h1>
          <p className={pageStyles.pageSubtitle}>
            Pusat pengelolaan data inti sistem: workspace, unit kerja, akun pengguna, role beserta
            hak aksesnya, serta template aktivitas.
          </p>
        </div>
      </div>

      <div className={styles.infoBanner}>
        <Info size={16} style={{ flexShrink: 0, marginTop: 1 }} />
        <span>
          Bagian ini khusus <strong>Administrator</strong>. Nama role bawaan{' '}
          <strong>ADMIN</strong>, <strong>KEPALA_UNIT</strong>, dan <strong>STAFF</strong> tidak
          dapat diubah karena menu &amp; guard aplikasi membacanya.
        </span>
      </div>

      <div className={styles.grid}>
        {ENTRIES.map((entry) => {
          const Icon = entry.icon
          const total = counts[entry.key]
          return (
            <Link key={entry.key} to={entry.to} className={styles.card}>
              <div className={styles.cardTop}>
                <span className={[styles.iconWrap, styles[`tone_${entry.tone}`]].join(' ')}>
                  <Icon size={22} />
                </span>
                <span className={styles.count}>
                  {total === null ? '—' : entry.countLabel(total)}
                </span>
              </div>
              <div className={styles.cardBody}>
                <h3 className={styles.cardTitle}>{entry.title}</h3>
                <p className={styles.cardDescription}>{entry.description}</p>
              </div>
              <span className={styles.cardLink}>
                Kelola {entry.title.replace('Master ', '')}
                <ArrowRight size={14} />
              </span>
            </Link>
          )
        })}
      </div>

      <div className={styles.flow}>
        <h2 className={styles.flowTitle}>Urutan penyiapan yang disarankan</h2>
        <ol className={styles.flowList}>
          <li>
            <strong>Master Workspace</strong> — pastikan workspace organisasi sudah ada, karena
            semua unit menempel di sini.
          </li>
          <li>
            <strong>Master Unit</strong> — buat unit kerja agar akun &amp; project punya
            penempatan.
          </li>
          <li>
            <strong>Master Role</strong> — sesuaikan hak akses bila perlu role tambahan di luar
            role bawaan.
          </li>
          <li>
            <strong>Master User</strong> — buat akun, pilih unit dan role-nya, lalu bagikan kata
            sandi awal.
          </li>
          <li>
            <strong>Master Template</strong> — siapkan template aktivitas rutin untuk membuat task
            aktivitas. Task dibuat sekali, lalu dicatat lewat worklog harian.
          </li>
        </ol>
      </div>
    </div>
  )
}
