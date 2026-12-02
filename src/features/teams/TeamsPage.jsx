import { useCallback, useEffect, useMemo, useState } from 'react'
import { Users } from 'lucide-react'
import { useAuth } from '@/app/providers/authContext'
import { ROLES } from '@/constants/roles'
import { formatDateTime } from '@/lib/format'
import { unitService } from '@/services/api'
import { AlertBanner, EmptyState, LoadingSpinner } from '@/components/feedback'
import { Avatar, Badge, Card, Select } from '@/components/ui'
import pageStyles from '@/styles/page.module.css'
import styles from './TeamsPage.module.css'

/**
 * Halaman Teams: daftar anggota pada satu unit kerja.
 * Sumber data: GET /units/:id (field `members`).
 */
export default function TeamsPage() {
  const { user, roleName } = useAuth()
  const isAdmin = roleName === ROLES.ADMIN

  const [units, setUnits] = useState([])
  const [unitId, setUnitId] = useState(user?.id_unit || '')
  const [unit, setUnit] = useState(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')

  // Admin tidak terikat unit tertentu — sediakan pilihan unit.
  useEffect(() => {
    if (!isAdmin) return undefined
    let active = true
    unitService
      .list({ limit: 100, is_active: true })
      .then((res) => {
        if (!active) return
        const items = res.items || []
        setUnits(items)
        setUnitId((prev) => prev || items[0]?.id_unit || '')
      })
      .catch(() => {
        // Dropdown unit opsional
      })
    return () => {
      active = false
    }
  }, [isAdmin])

  const loadUnit = useCallback((id) => {
    if (!id) {
      setUnit(null)
      setLoading(false)
      return
    }
    setLoading(true)
    setError('')
    unitService
      .getById(id)
      .then((data) => setUnit(data))
      .catch((err) => setError(err.userMessage || 'Gagal memuat data anggota unit'))
      .finally(() => setLoading(false))
  }, [])

  useEffect(() => {
    const timer = setTimeout(() => loadUnit(unitId), 0)
    return () => clearTimeout(timer)
  }, [unitId, loadUnit])

  const members = useMemo(() => unit?.members || [], [unit])

  const headName = unit?.headUser?.nama_karyawan || null

  return (
    <div className={pageStyles.page}>
      <div className={pageStyles.pageHeader}>
        <div>
          <h1 className={pageStyles.pageTitle}>Teams</h1>
          <p className={pageStyles.pageSubtitle}>
            {unit?.nama_unit
              ? `Anggota unit ${unit.nama_unit}`
              : 'Daftar anggota pada unit kerja Anda.'}
          </p>
        </div>
        {unit && (
          <Badge tone="primary" soft>
            {members.length} Anggota
          </Badge>
        )}
      </div>

      {isAdmin && (
        <div className={pageStyles.filterBar}>
          <Select
            label="Unit Kerja"
            value={unitId}
            onChange={(e) => setUnitId(e.target.value)}
          >
            {units.length === 0 && <option value="">Memuat unit...</option>}
            {units.map((u) => (
              <option key={u.id_unit} value={u.id_unit}>
                {u.nama_unit}
              </option>
            ))}
          </Select>
        </div>
      )}

      {error && <AlertBanner message={error} onRetry={() => loadUnit(unitId)} />}

      {loading ? (
        <LoadingSpinner label="Memuat anggota unit..." />
      ) : !unit ? (
        <EmptyState
          title="Unit belum dipilih"
          description="Pilih unit kerja untuk melihat daftar anggotanya."
        />
      ) : members.length === 0 ? (
        <EmptyState
          title="Belum ada anggota"
          description="Unit ini belum memiliki anggota yang terdaftar."
        />
      ) : (
        <div className={styles.grid}>
          {members.map((m) => {
            const roleLabel = m.role?.nama_role || ''
            const isActive = !m.deleted_at
            return (
              <Card key={m.id_nik} className={styles.memberCard}>
                <div className={styles.memberHead}>
                  <Avatar name={m.nama_karyawan} size={46} />
                  <div className={styles.memberMeta}>
                    <strong className={styles.memberName}>{m.nama_karyawan}</strong>
                    <span className={styles.memberNik}>NIK {m.id_nik}</span>
                  </div>
                </div>

                <div className={styles.memberTags}>
                  <Badge tone="primary" soft>
                    {roleLabel === ROLES.KEPALA_UNIT
                      ? 'Kepala Unit'
                      : roleLabel === ROLES.ADMIN
                        ? 'Administrator'
                        : 'Staff'}
                  </Badge>
                  {headName === m.nama_karyawan && (
                    <Badge tone="info" soft>
                      Kepala Unit
                    </Badge>
                  )}
                  <Badge tone={isActive ? 'success' : 'error'} soft>
                    {isActive ? 'Aktif' : 'Nonaktif'}
                  </Badge>
                </div>

                <div className={styles.memberFoot}>
                  <span className={styles.footLabel}>Login terakhir</span>
                  <span className={styles.footValue}>
                    {m.last_login ? formatDateTime(m.last_login) : 'Belum pernah login'}
                  </span>
                </div>
              </Card>
            )
          })}
        </div>
      )}

      {unit && unit.projects?.length > 0 && (
        <Card title="Project pada unit ini">
          <div className={styles.projectChips}>
            {unit.projects.map((p) => (
              <span key={p.id} className={styles.projectChip}>
                <Users size={13} /> {p.name}
              </span>
            ))}
          </div>
        </Card>
      )}
    </div>
  )
}
