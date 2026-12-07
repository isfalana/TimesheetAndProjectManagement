import { useCallback, useEffect, useState } from 'react'
import { useAuth } from '@/app/providers/authContext'
import { ROLES } from '@/constants/roles'
import { formatDateTime } from '@/lib/format'
import { unitService, userService } from '@/services/api'
import { AlertBanner, EmptyState, LoadingSpinner } from '@/components/feedback'
import { Avatar, Badge, Card, Select } from '@/components/ui'
import pageStyles from '@/styles/page.module.css'
import styles from './TeamsPage.module.css'

/**
 * Halaman Teams: daftar anggota pada satu unit kerja.
 * Sumber data anggota: GET /users?unit_id=... (aman untuk Admin & Kepala Unit).
 * Info unit diambil dari GET /units agar tidak bergantung pada GET /units/:id.
 */
export default function TeamsPage() {
  const { user, roleName } = useAuth()
  const isAdmin = roleName === ROLES.ADMIN

  const [units, setUnits] = useState([])
  const [unitId, setUnitId] = useState(user?.id_unit || user?.unit?.id_unit || '')
  const [unit, setUnit] = useState(null)
  const [members, setMembers] = useState([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const activeUnitId = isAdmin
    ? unitId
    : user?.id_unit || user?.unit?.id_unit || unitId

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
        setUnitId((prev) =>
          items.some((item) => item.id_unit === prev) ? prev : items[0]?.id_unit || '',
        )
      })
      .catch(() => {
        // Dropdown unit opsional
      })
    return () => {
      active = false
    }
  }, [isAdmin])

  const loadData = useCallback(async (id) => {
    if (!id) {
      setUnit(null)
      setMembers([])
      setLoading(false)
      return
    }
    setLoading(true)
    setError('')
    try {
      // Info unit (nama & kepala unit) diambil dari daftar unit. Endpoint ini
      // tidak menyertakan project sehingga aman dari error kolom `deadline`.
      let unitInfo = null
      try {
        const unitRes = await unitService.list({ limit: 200, is_active: true })
        unitInfo = (unitRes.items || []).find((item) => item.id_unit === id) || null
      } catch {
        // Info unit opsional — daftar anggota tetap bisa ditampilkan.
      }

      // Anggota unit: Admin dapat menyertakan akun nonaktif, Kepala Unit hanya
      // anggota aktif di unitnya sendiri.
      const memberRes = await userService.list({
        unit_id: id,
        limit: 100,
        include_deleted: isAdmin,
      })
      const memberItems = memberRes.items || []

      setUnit(unitInfo || memberItems[0]?.unit || null)
      setMembers(memberItems)
    } catch (err) {
      setError(err.userMessage || 'Gagal memuat data anggota unit')
    } finally {
      setLoading(false)
    }
  }, [isAdmin])

  useEffect(() => {
    const timer = setTimeout(() => loadData(activeUnitId), 0)
    return () => clearTimeout(timer)
  }, [activeUnitId, loadData])

  const headName = unit?.headUser?.nama_karyawan || null
  const unitName =
    unit?.nama_unit || members[0]?.unit?.nama_unit || ''

  return (
    <div className={pageStyles.page}>
      <div className={pageStyles.pageHeader}>
        <div>
          <h1 className={pageStyles.pageTitle}>Teams</h1>
          <p className={pageStyles.pageSubtitle}>
            {unitName
              ? `Anggota unit ${unitName}`
              : 'Daftar anggota pada unit kerja Anda.'}
          </p>
        </div>
        {activeUnitId && (
          <Badge tone="primary" soft>
            {members.length} Anggota
          </Badge>
        )}
      </div>

      {isAdmin && (
        <div className={pageStyles.filterBar}>
          <Select
            label="Unit Kerja"
            value={activeUnitId}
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

      {error && <AlertBanner message={error} onRetry={() => loadData(activeUnitId)} />}

      {loading ? (
        <LoadingSpinner label="Memuat anggota unit..." />
      ) : !activeUnitId ? (
        <EmptyState
          title={isAdmin ? 'Unit belum dipilih' : 'Unit belum tersedia'}
          description={
            isAdmin
              ? 'Pilih unit kerja untuk melihat daftar anggotanya.'
              : 'Akun Anda belum ditempatkan pada unit kerja. Hubungi Administrator.'
          }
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

    </div>
  )
}
