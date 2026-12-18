import { useCallback, useEffect, useMemo, useState } from 'react'
import { Link } from 'react-router-dom'
import { AlertTriangle, ArrowLeft, Edit2, Info, Plus, Search, ShieldCheck, Trash2 } from 'lucide-react'
import {
  groupPermissionsByCatalog,
  PERMISSION_LABELS,
  SYSTEM_ROLES,
} from '@/constants/permissions'
import { roleService } from '@/services/api'
import { AlertBanner, EmptyState, LoadingSpinner, useToast } from '@/components/feedback'
import {
  Badge,
  Button,
  Card,
  ConfirmDialog,
  Input,
  Modal,
  Pagination,
  Table,
} from '@/components/ui'
import pageStyles from '@/styles/page.module.css'
import styles from './RolesPage.module.css'

const EMPTY_FORM = {
  nama_role: '',
  izin_akses: [],
  is_active: true,
}

export default function RolesPage() {
  const toast = useToast()

  const [roles, setRoles] = useState([])
  const [meta, setMeta] = useState(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')

  const [filters, setFilters] = useState({ search: '', page: 1 })

  const [modalOpen, setModalOpen] = useState(false)
  const [editing, setEditing] = useState(null)
  const [form, setForm] = useState(EMPTY_FORM)
  const [saving, setSaving] = useState(false)

  const [deleteTarget, setDeleteTarget] = useState(null)
  const [deleting, setDeleting] = useState(false)

  const loadRoles = useCallback(async () => {
    setLoading(true)
    setError('')
    try {
      const params = { page: filters.page, limit: 20 }
      if (filters.search.trim()) params.search = filters.search.trim()
      const res = await roleService.list(params)
      setRoles(res.items || [])
      setMeta(res.meta)
    } catch (err) {
      setError(err.userMessage || 'Gagal memuat daftar role')
    } finally {
      setLoading(false)
    }
  }, [filters])

  useEffect(() => {
    const id = setTimeout(loadRoles, 0)
    return () => clearTimeout(id)
  }, [loadRoles])

  const isSystemRole = (role) => SYSTEM_ROLES.includes(role?.nama_role)
  const isAdminRole = (role) => role?.nama_role === 'ADMIN'

  const openCreate = () => {
    setEditing(null)
    setForm({ ...EMPTY_FORM })
    setModalOpen(true)
  }

  const openEdit = (role) => {
    setEditing(role)
    setForm({
      nama_role: role.nama_role || '',
      izin_akses: Array.isArray(role.izin_akses) ? [...role.izin_akses] : [],
      is_active: !role.deleted_at,
    })
    setModalOpen(true)
  }

  const permissionGroups = useMemo(
    () => groupPermissionsByCatalog(form.izin_akses),
    [form.izin_akses],
  )

  const togglePermission = (permission) => {
    setForm((f) => ({
      ...f,
      izin_akses: f.izin_akses.includes(permission)
        ? f.izin_akses.filter((x) => x !== permission)
        : [...f.izin_akses, permission],
    }))
  }

  const toggleGroup = (items) => {
    const permissions = items.map((item) => item.permission)
    const allChecked = permissions.every((p) => form.izin_akses.includes(p))
    setForm((f) => ({
      ...f,
      izin_akses: allChecked
        ? f.izin_akses.filter((p) => !permissions.includes(p))
        : [...new Set([...f.izin_akses, ...permissions])],
    }))
  }

  const handleSave = async (e) => {
    e.preventDefault()
    setSaving(true)
    try {
      const payload = {
        nama_role: form.nama_role.trim().toUpperCase(),
        izin_akses: form.izin_akses,
      }
      if (editing) {
        if (!isSystemRole(editing)) payload.is_active = Boolean(form.is_active)
        await roleService.update(editing.id_role, payload)
        toast.success('Role berhasil diperbarui')
      } else {
        await roleService.create(payload)
        toast.success('Role baru berhasil dibuat')
      }
      setModalOpen(false)
      loadRoles()
    } catch (err) {
      toast.error(err.userMessage)
    } finally {
      setSaving(false)
    }
  }

  const handleDelete = async () => {
    if (!deleteTarget) return
    setDeleting(true)
    try {
      await roleService.remove(deleteTarget.id_role)
      toast.success('Role berhasil dihapus')
      setDeleteTarget(null)
      loadRoles()
    } catch (err) {
      toast.error(err.userMessage)
    } finally {
      setDeleting(false)
    }
  }

  const columns = [
    {
      key: 'nama_role',
      header: 'Role',
      render: (r) => (
        <div style={{ display: 'flex', flexDirection: 'column', gap: 2 }}>
          <strong>{r.nama_role}</strong>
          <span className={pageStyles.muted}>{r.id_role}</span>
        </div>
      ),
    },
    {
      key: 'izin_akses',
      header: 'Hak Akses',
      render: (r) => {
        const permissions = Array.isArray(r.izin_akses) ? r.izin_akses : []
        return (
          <div className={styles.permChips}>
            <Badge tone="primary" soft>
              <ShieldCheck size={11} style={{ marginRight: 3, verticalAlign: -1 }} />
              {permissions.length} izin
            </Badge>
            {permissions.slice(0, 2).map((p) => (
              <Badge key={p} tone="neutral" soft>
                {PERMISSION_LABELS[p] || p.replace(/[:_]/g, ' ')}
              </Badge>
            ))}
            {permissions.length > 2 && (
              <Badge tone="neutral" soft>
                +{permissions.length - 2} lainnya
              </Badge>
            )}
          </div>
        )
      },
    },
    {
      key: 'status',
      header: 'Status',
      render: (r) =>
        r.deleted_at ? (
          <Badge tone="error" soft>Nonaktif</Badge>
        ) : (
          <Badge tone="success" soft>Aktif</Badge>
        ),
    },
    {
      key: 'actions',
      header: 'Aksi',
      render: (r) => (
        <div className={pageStyles.rowGap}>
          <Button size="sm" variant="ghost" onClick={() => openEdit(r)} title="Ubah role">
            <Edit2 size={14} />
          </Button>
          {!isSystemRole(r) && (
            <Button
              size="sm"
              variant="ghost"
              onClick={() => setDeleteTarget(r)}
              title="Hapus role"
            >
              <Trash2 size={14} style={{ color: 'var(--color-error)' }} />
            </Button>
          )}
        </div>
      ),
    },
  ]

  const editingAdminRole = isAdminRole(editing)
  const editingSystemRole = isSystemRole(editing)
  const lockedPermissions =
    editingAdminRole || form.nama_role.trim().toUpperCase() === 'ADMIN'

  return (
    <div className={pageStyles.page}>
      <Link
        to="/master"
        style={{
          display: 'inline-flex',
          alignItems: 'center',
          gap: 6,
          fontSize: 'var(--font-size-sm)',
          marginBottom: 8,
          width: 'fit-content',
        }}
      >
        <ArrowLeft size={15} /> Kembali ke Master Data
      </Link>
      <div className={pageStyles.pageHeader}>
        <div>
          <h1 className={pageStyles.pageTitle}>Daftar Role</h1>
          <p className={pageStyles.pageSubtitle}>
            Kelola role dan hak akses yang dipakai sistem untuk membatasi data &amp; tindakan.
          </p>
        </div>
        <Button onClick={openCreate}>
          <Plus size={16} /> Tambah Role
        </Button>
      </div>

      <div className={styles.infoBanner}>
        <Info size={16} style={{ flexShrink: 0, marginTop: 1 }} />
        <span>
          Nama role bawaan <strong>ADMIN</strong>, <strong>KEPALA_UNIT</strong>, dan{' '}
          <strong>STAFF</strong> tidak dapat diubah karena menu &amp; pengaman aplikasi membaca nama
          role tersebut. Role dengan akun aktif juga tidak dapat dihapus atau dinonaktifkan.
        </span>
      </div>

      <div className={pageStyles.filterBar}>
        <Input
          label="Cari Role"
          placeholder="Nama atau ID role..."
          leftIcon={<Search size={15} />}
          value={filters.search}
          onChange={(e) => setFilters((f) => ({ ...f, search: e.target.value, page: 1 }))}
        />
      </div>

      {error && <AlertBanner message={error} onRetry={loadRoles} />}

      {loading ? (
        <LoadingSpinner label="Memuat daftar role..." />
      ) : roles.length === 0 ? (
        <EmptyState
          title="Belum ada role"
          description="Tambahkan role baru beserta hak aksesnya."
        />
      ) : (
        <>
          <Table columns={columns} data={roles} rowKey="id_role" />
          <Pagination meta={meta} onPageChange={(page) => setFilters((f) => ({ ...f, page }))} />

          <Card title="Matriks Hak Akses Role" subtitle="Ringkasan hak akses tiap role">
            <div className={pageStyles.stack}>
              {roles.map((r) => {
                const perms = Array.isArray(r.izin_akses) ? r.izin_akses : []
                return (
                  <div key={r.id_role}>
                    <strong style={{ display: 'block', marginBottom: 6 }}>{r.nama_role}</strong>
                    <div className={pageStyles.rowGap} style={{ flexWrap: 'wrap' }}>
                      {perms.map((perm) => (
                        <Badge key={perm} tone="neutral" soft>
                          {PERMISSION_LABELS[perm] || perm.replace(/[:_]/g, ' ')}
                        </Badge>
                      ))}
                      {perms.length === 0 && <span className={pageStyles.muted}>Belum ada hak akses.</span>}
                    </div>
                  </div>
                )
              })}
            </div>
          </Card>
        </>
      )}

      <Modal
        open={modalOpen}
        onClose={() => setModalOpen(false)}
        title={editing ? `Ubah Role ${editing.nama_role}` : 'Tambah Role Baru'}
        size="lg"
        footer={
          <>
            <Button variant="ghost" onClick={() => setModalOpen(false)}>
              Batal
            </Button>
            <Button type="submit" form="role-form" loading={saving}>
              Simpan Role
            </Button>
          </>
        }
      >
        <form id="role-form" onSubmit={handleSave} className={pageStyles.stack}>
          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 'var(--space-3)' }}>
            <Input
              label="Nama Role"
              placeholder="Contoh: SUPERVISOR"
              hint={
                editingSystemRole
                  ? 'Nama role bawaan tidak dapat diubah'
                  : 'Otomatis disimpan dalam huruf kapital'
              }
              value={form.nama_role}
              onChange={(e) => setForm((f) => ({ ...f, nama_role: e.target.value }))}
              disabled={editingSystemRole}
              required
            />
            {editing && !editingSystemRole && (
              <label
                style={{
                  display: 'flex',
                  alignItems: 'center',
                  gap: 8,
                  alignSelf: 'end',
                  paddingBottom: 10,
                  fontSize: 'var(--font-size-sm)',
                }}
              >
                <input
                  type="checkbox"
                  checked={form.is_active}
                  onChange={(e) => setForm((f) => ({ ...f, is_active: e.target.checked }))}
                />
                <span>Role aktif</span>
              </label>
            )}
          </div>

          {lockedPermissions && (
            <div className={styles.warningBanner}>
              <AlertTriangle
                size={16}
                style={{ flexShrink: 0, marginTop: 1, color: 'var(--color-warning)' }}
              />
              <span>
                Hak akses role <strong>ADMIN</strong> dikunci di halaman ini agar Anda tidak
                kehilangan akses ke sistem. Perubahan izin ADMIN hanya lewat seed/migrasi backend.
              </span>
            </div>
          )}

          <div>
            <span
              style={{
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'space-between',
                marginBottom: 8,
                fontSize: 'var(--font-size-xs)',
                fontWeight: 'var(--font-weight-semibold)',
                color: 'var(--color-text-secondary)',
              }}
            >
              <span>Hak Akses ({form.izin_akses.length} dipilih)</span>
            </span>

            <div className={styles.permGrid}>
              {permissionGroups.map((group) => {
                const allChecked = group.items.every((item) =>
                  form.izin_akses.includes(item.permission),
                )
                return (
                  <div key={group.key} className={styles.permGroup}>
                    <div className={styles.permGroupHeader}>
                      <strong>{group.label}</strong>
                      {!lockedPermissions && (
                        <button
                          type="button"
                          className={styles.permGroupToggle}
                          onClick={() => toggleGroup(group.items)}
                        >
                          {allChecked ? 'Batal semua' : 'Pilih semua'}
                        </button>
                      )}
                    </div>
                    <div className={styles.permList}>
                      {group.items.map((item) => (
                        <label key={item.permission} className={styles.permItem}>
                          <input
                            type="checkbox"
                            checked={form.izin_akses.includes(item.permission)}
                            onChange={() => togglePermission(item.permission)}
                            disabled={lockedPermissions}
                          />
                          <span>
                            {item.label}
                            <code className={styles.permCode}>{item.permission}</code>
                          </span>
                        </label>
                      ))}
                    </div>
                  </div>
                )
              })}
            </div>
          </div>
        </form>
      </Modal>

      <ConfirmDialog
        open={Boolean(deleteTarget)}
        onClose={() => setDeleteTarget(null)}
        onConfirm={handleDelete}
        loading={deleting}
        title="Hapus Role"
        message={`Apakah Anda yakin ingin menghapus role "${deleteTarget?.nama_role}"? Role yang masih dipakai akun aktif akan ditolak oleh sistem.`}
        confirmLabel="Hapus"
      />
    </div>
  )
}
