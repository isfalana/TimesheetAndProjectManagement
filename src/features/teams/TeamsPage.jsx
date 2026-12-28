import { useCallback, useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { useAuth } from '@/app/providers/authContext'
import { ROLES } from '@/constants/roles'
import { TASK_STATUS } from '@/constants/statuses'
import { formatDateTime } from '@/lib/format'
import { taskService, unitService, userService } from '@/services/api'
import { AlertBanner, EmptyState, LoadingSpinner } from '@/components/feedback'
import { Avatar, Badge, Button, Card, Modal, Select, StatusBadge } from '@/components/ui'
import pageStyles from '@/styles/page.module.css'
import detailStyles from '@/styles/detailModal.module.css'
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
  const [selectedMember, setSelectedMember] = useState(null)
  const [memberDetailLoading, setMemberDetailLoading] = useState(false)
  const [memberDetailError, setMemberDetailError] = useState('')
  const [memberTasks, setMemberTasks] = useState([])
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

  const openMemberDetail = async (member) => {
    setSelectedMember(member)
    setMemberDetailError('')
    setMemberDetailLoading(true)
    setMemberTasks([])
    try {
      const res = await taskService.list({
        assignee_id: member.id_nik,
        ...(activeUnitId ? { unit_id: activeUnitId } : {}),
        limit: 100,
      })
      setMemberTasks(res.items || [])
    } catch (err) {
      setMemberDetailError(err.userMessage || 'Gagal memuat detail anggota')
    } finally {
      setMemberDetailLoading(false)
    }
  }

  const memberProjects = (() => {
    const map = new Map()
    for (const t of memberTasks) {
      const key = t.project_id || t.project?.id
      if (!key) continue
      if (!map.has(key)) {
        map.set(key, {
          id: key,
          name: t.project?.name || 'Proyek',
          tasks: [],
        })
      }
      map.get(key).tasks.push(t)
    }
    return Array.from(map.values())
  })()

  const memberStats = (() => {
    const total = memberTasks.length
    const approved = memberTasks.filter((t) => t.status === TASK_STATUS.APPROVED).length
    const inProgress = memberTasks.filter((t) => t.status === TASK_STATUS.IN_PROGRESS).length
    const submitted = memberTasks.filter((t) => t.status === TASK_STATUS.SUBMITTED).length
    const revision = memberTasks.filter((t) => t.status === TASK_STATUS.REVISION).length
    const draft = memberTasks.filter((t) => t.status === TASK_STATUS.DRAFT).length
    const avgProgress = total
      ? Math.round(memberTasks.reduce((sum, t) => sum + Number(t.progress_percent || 0), 0) / total)
      : 0
    return { total, approved, inProgress, submitted, revision, draft, avgProgress }
  })()

  const headName = unit?.headUser?.nama_karyawan || null
  const unitName =
    unit?.nama_unit || members[0]?.unit?.nama_unit || ''

  return (
    <div className={pageStyles.page}>
      <div className={pageStyles.pageHeader}>
        <div>
          <h1 className={pageStyles.pageTitle}>Tim</h1>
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
              <div
                key={m.id_nik}
                role="button"
                tabIndex={0}
                onClick={() => openMemberDetail(m)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' || e.key === ' ') {
                    e.preventDefault()
                    openMemberDetail(m)
                  }
                }}
                style={{ cursor: 'pointer' }}
                title="Klik untuk lihat detail performa anggota"
              >
                <Card className={styles.memberCard}>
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
                    <span className={styles.footLabel}>Terakhir masuk</span>
                    <span className={styles.footValue}>
                      {m.last_login ? formatDateTime(m.last_login) : 'Belum pernah login'}
                    </span>
                  </div>
                </Card>
              </div>
            )
          })}
        </div>
      )}

      <Modal
        open={Boolean(selectedMember)}
        onClose={() => setSelectedMember(null)}
        title={selectedMember ? `Detail Anggota: ${selectedMember.nama_karyawan}` : 'Detail Anggota'}
        size="lg"
        footer={
          <Button variant="secondary" onClick={() => setSelectedMember(null)}>
            Tutup
          </Button>
        }
      >
        {selectedMember && (
          <div className={detailStyles.detailStack}>
            <section className={detailStyles.section}>
              <h4 className={detailStyles.sectionTitle}>Informasi Anggota</h4>
              <div className={detailStyles.metaGrid}>
                <div className={detailStyles.metaItem}>
                  <span className={detailStyles.metaLabel}>Nama</span>
                  <span className={detailStyles.metaValue}>{selectedMember.nama_karyawan}</span>
                </div>
                <div className={detailStyles.metaItem}>
                  <span className={detailStyles.metaLabel}>NIK</span>
                  <span className={detailStyles.metaValue}>{selectedMember.id_nik}</span>
                </div>
                <div className={detailStyles.metaItem}>
                  <span className={detailStyles.metaLabel}>Role</span>
                  <span className={detailStyles.metaValue}>{selectedMember.role?.nama_role || '-'}</span>
                </div>
                <div className={detailStyles.metaItem}>
                  <span className={detailStyles.metaLabel}>Status</span>
                  <span className={detailStyles.metaValue}>{selectedMember.deleted_at ? 'Nonaktif' : 'Aktif'}</span>
                </div>
              </div>
            </section>

            {memberDetailLoading ? (
              <LoadingSpinner label="Memuat performa dan tugas anggota..." />
            ) : memberDetailError ? (
              <AlertBanner message={memberDetailError} onRetry={() => openMemberDetail(selectedMember)} />
            ) : (
              <>
                <section className={detailStyles.section}>
                  <h4 className={detailStyles.sectionTitle}>Performa</h4>
                  <div className={detailStyles.statGrid}>
                    <div className={detailStyles.statBox}>
                      <span className={detailStyles.statLabel}>Total Task</span>
                      <span className={detailStyles.statValue}>{memberStats.total}</span>
                    </div>
                    <div className={detailStyles.statBox}>
                      <span className={detailStyles.statLabel}>Rata-rata Progress</span>
                      <span className={detailStyles.statValue}>{memberStats.avgProgress}%</span>
                    </div>
                  </div>

                  <div className={detailStyles.chart}>
                    {[
                      { label: 'Approved', value: memberStats.approved, color: 'var(--color-success)' },
                      { label: 'Submitted', value: memberStats.submitted, color: 'var(--color-info)' },
                      { label: 'In Progress', value: memberStats.inProgress, color: 'var(--color-warning)' },
                      { label: 'Revisi', value: memberStats.revision, color: 'var(--color-error)' },
                      { label: 'Draft', value: memberStats.draft, color: 'var(--color-neutral)' },
                    ].map((row) => {
                      const pct = memberStats.total ? Math.round((row.value / memberStats.total) * 100) : 0
                      return (
                        <div key={row.label} className={detailStyles.chartRow}>
                          <span className={detailStyles.chartLabel}>{row.label}</span>
                          <div className={detailStyles.chartTrack}>
                            <div
                              className={detailStyles.chartFill}
                              style={{ width: `${pct}%`, background: row.color }}
                            />
                          </div>
                          <span className={detailStyles.chartValue}>{row.value}</span>
                        </div>
                      )
                    })}
                  </div>
                </section>

                <section className={detailStyles.section}>
                  <h4 className={detailStyles.sectionTitle}>Project &amp; Task</h4>
                  {memberProjects.length === 0 ? (
                    <p className={detailStyles.emptyText}>Belum ada project/task pada unit ini.</p>
                  ) : (
                    <div className={detailStyles.projectList}>
                      {memberProjects.map((project) => (
                        <div key={project.id} className={detailStyles.projectCard}>
                          <div className={detailStyles.projectHead}>
                            <Link
                              to={`/projects/${project.id}`}
                              className={detailStyles.projectLink}
                              onClick={() => setSelectedMember(null)}
                            >
                              {project.name}
                            </Link>
                            <span className={detailStyles.projectCount}>{project.tasks.length} task</span>
                          </div>
                          <div className={detailStyles.taskList}>
                            {project.tasks.slice(0, 8).map((task) => (
                              <div key={task.id} className={detailStyles.taskRow}>
                                <Link
                                  to={`/tasks/${task.id}`}
                                  className={detailStyles.taskLink}
                                  onClick={() => setSelectedMember(null)}
                                >
                                  {task.title}
                                </Link>
                                <span className={detailStyles.taskStatus}>
                                  <StatusBadge status={task.status} />
                                </span>
                              </div>
                            ))}
                            {project.tasks.length > 8 && (
                              <span className={detailStyles.emptyText}>
                                +{project.tasks.length - 8} task lainnya
                              </span>
                            )}
                          </div>
                        </div>
                      ))}
                    </div>
                  )}
                </section>
              </>
            )}
          </div>
        )}
      </Modal>
    </div>
  )
}
