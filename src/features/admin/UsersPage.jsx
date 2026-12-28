import { useCallback, useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { ArrowLeft, Edit2, KeyRound, Plus, Search } from 'lucide-react'
import { useAuth } from '@/app/providers/authContext'
import { ROLE_LABELS, ROLES } from '@/constants/roles'
import { formatDateTime } from '@/lib/format'
import { PASSWORD_REQUIREMENT_TEXT, validatePassword } from '@/lib/password'
import { roleService, unitService, userService } from '@/services/api'
import { AlertBanner, EmptyState, LoadingSpinner, useToast } from '@/components/feedback'
import {
  Badge,
  Button,
  Input,
  Modal,
  Pagination,
  Select,
  Table,
} from '@/components/ui'
import pageStyles from '@/styles/page.module.css'

const EMPTY_FORM = {
  id_nik: '',
  nama_karyawan: '',
  id_unit: '',
  id_role: '',
  password: '',
  is_active: true,
  set_as_unit_head: false,
}

export default function UsersPage() {
  const { roleName } = useAuth()
  const toast = useToast()
  const isAdmin = roleName === ROLES.ADMIN

  const [users, setUsers] = useState([])
  const [meta, setMeta] = useState(null)
  const [units, setUnits] = useState([])
  const [roles, setRoles] = useState([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')

  const [filters, setFilters] = useState({
    search: '',
    unit_id: '',
    role: '',
    include_deleted: false,
    page: 1,
  })

  const [modalOpen, setModalOpen] = useState(false)
  const [editing, setEditing] = useState(null)
  const [form, setForm] = useState(EMPTY_FORM)
  const [saving, setSaving] = useState(false)

  const [resetModal, setResetModal] = useState({ open: false, user: null })
  const [newPassword, setNewPassword] = useState('')
  const [resetting, setResetting] = useState(false)

  useEffect(() => {
    Promise.all([
      unitService.list({ limit: 100 }),
      roleService.list({ limit: 50 }),
    ])
      .then(([uRes, rRes]) => {
        setUnits(uRes.items || [])
        setRoles(rRes.items || [])
      })
      .catch(() => {})
  }, [])

  const loadUsers = useCallback(async () => {
    setLoading(true)
    setError('')
    try {
      const params = { page: filters.page, limit: 15 }
      if (filters.search.trim()) params.search = filters.search.trim()
      if (isAdmin && filters.unit_id) params.unit_id = filters.unit_id
      if (filters.role) params.role = filters.role
      if (isAdmin && filters.include_deleted) params.include_deleted = true
      const res = await userService.list(params)
      setUsers(res.items || [])
      setMeta(res.meta)
    } catch (err) {
      setError(err.userMessage || 'Gagal memuat daftar pengguna')
    } finally {
      setLoading(false)
    }
  }, [filters, isAdmin])

  useEffect(() => {
    const id = setTimeout(loadUsers, 0)
    return () => clearTimeout(id)
  }, [loadUsers])

  const openCreate = () => {
    setEditing(null)
    setForm({
      ...EMPTY_FORM,
      id_unit: units[0]?.id_unit || '',
      id_role: roles.find((r) => r.nama_role === ROLES.STAFF)?.id_role || roles[0]?.id_role || '',
    })
    setModalOpen(true)
  }

  const openEdit = (u) => {
    setEditing(u)
    setForm({
      id_nik: u.id_nik,
      nama_karyawan: u.nama_karyawan || '',
      id_unit: u.id_unit || '',
      id_role: u.id_role || '',
      password: '',
      is_active: !u.deleted_at,
      set_as_unit_head: u.unit?.nik_karyawan === u.id_nik,
    })
    setModalOpen(true)
  }

  const handleSave = async (e) => {
    e.preventDefault()
    if (!editing) {
      const validation = validatePassword(form.password)
      if (!validation.valid) {
        toast.error(validation.message)
        return
      }
    }
    setSaving(true)
    try {
      if (editing) {
        await userService.update(editing.id_nik, {
          nama_karyawan: form.nama_karyawan.trim(),
          id_unit: form.id_unit,
          id_role: form.id_role,
          is_active: Boolean(form.is_active),
          set_as_unit_head: Boolean(form.set_as_unit_head),
        })
        toast.success('Akun pengguna berhasil diperbarui')
      } else {
        const trimmedNik = form.id_nik.trim()
        if (trimmedNik.length > 8) {
          toast.error('NIK maksimal 8 karakter')
          setSaving(false)
          return
        }
        await userService.create({
          id_nik: trimmedNik,
          nama_karyawan: form.nama_karyawan.trim(),
          id_unit: form.id_unit,
          id_role: form.id_role,
          password: form.password,
          set_as_unit_head: Boolean(form.set_as_unit_head),
        })
        toast.success('Pengguna baru berhasil ditambahkan')
      }
      setModalOpen(false)
      loadUsers()
    } catch (err) {
      toast.error(err.userMessage)
    } finally {
      setSaving(false)
    }
  }

  const handleResetPassword = async (e) => {
    e.preventDefault()
    if (!resetModal.user) return
    const validation = validatePassword(newPassword)
    if (!validation.valid) {
      toast.error(validation.message)
      return
    }
    setResetting(true)
    try {
      await userService.resetPassword(resetModal.user.id_nik, newPassword)
      toast.success(`Kata sandi ${resetModal.user.nama_karyawan} berhasil direset`)
      setResetModal({ open: false, user: null })
      setNewPassword('')
    } catch (err) {
      toast.error(err.userMessage)
    } finally {
      setResetting(false)
    }
  }

  const columns = [
    { key: 'id_nik', header: 'NIK' },
    { key: 'nama_karyawan', header: 'Nama Karyawan', render: (r) => <strong>{r.nama_karyawan}</strong> },
    {
      key: 'role',
      header: 'Role',
      render: (r) => (
        <Badge tone="primary" soft>
          {ROLE_LABELS[r.role?.nama_role] || r.role?.nama_role || '-'}
        </Badge>
      ),
    },
    { key: 'unit', header: 'Unit Kerja', render: (r) => r.unit?.nama_unit || '-' },
    {
      key: 'last_login',
      header: 'Login Terakhir',
      render: (r) => formatDateTime(r.last_login),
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
    ...(isAdmin
      ? [
          {
            key: 'actions',
            header: 'Aksi',
            render: (r) => (
              <div className={pageStyles.rowGap}>
                <Button size="sm" variant="ghost" onClick={() => openEdit(r)}>
                  <Edit2 size={14} />
                </Button>
                <Button
                  size="sm"
                  variant="ghost"
                  onClick={() => {
                    setNewPassword('')
                    setResetModal({ open: true, user: r })
                  }}
                  title="Reset kata sandi"
                >
                  <KeyRound size={14} />
                </Button>
              </div>
            ),
          },
        ]
      : []),
  ]

  return (
    <div className={pageStyles.page}>
      {isAdmin && (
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
      )}
      <div className={pageStyles.pageHeader}>
        <div>
          <h1 className={pageStyles.pageTitle}>
            {isAdmin ? 'Daftar Pengguna' : 'Daftar Anggota Unit'}
          </h1>
          <p className={pageStyles.pageSubtitle}>
            {isAdmin
              ? 'Buat dan kelola akun pengguna: penempatan unit, role, status aktif, serta reset kata sandi.'
              : 'Daftar anggota yang berada dalam unit kerja Anda.'}
          </p>
        </div>
        {isAdmin && (
          <Button onClick={openCreate}>
            <Plus size={16} /> Tambah Pengguna
          </Button>
        )}
      </div>

      <div className={pageStyles.filterBar}>
        <Input
          label="Cari Pengguna"
          placeholder="NIK atau nama..."
          leftIcon={<Search size={15} />}
          value={filters.search}
          onChange={(e) => setFilters((f) => ({ ...f, search: e.target.value, page: 1 }))}
        />
        {isAdmin && (
          <Select
            label="Unit"
            value={filters.unit_id}
            onChange={(e) => setFilters((f) => ({ ...f, unit_id: e.target.value, page: 1 }))}
          >
            <option value="">Semua Unit</option>
            {units.map((u) => (
              <option key={u.id_unit} value={u.id_unit}>
                {u.nama_unit}
              </option>
            ))}
          </Select>
        )}
        <Select
          label="Role"
          value={filters.role}
          onChange={(e) => setFilters((f) => ({ ...f, role: e.target.value, page: 1 }))}
        >
          <option value="">Semua Role</option>
          {Object.entries(ROLE_LABELS).map(([k, v]) => (
            <option key={k} value={k}>
              {v}
            </option>
          ))}
        </Select>
        {isAdmin && (
          <label style={{ display: 'flex', alignItems: 'center', gap: 8, paddingBottom: 10 }}>
            <input
              type="checkbox"
              checked={filters.include_deleted}
              onChange={(e) =>
                setFilters((f) => ({ ...f, include_deleted: e.target.checked, page: 1 }))
              }
            />
            <span>Tampilkan akun nonaktif</span>
          </label>
        )}
      </div>

      {error && <AlertBanner message={error} onRetry={loadUsers} />}

      {loading ? (
        <LoadingSpinner label="Memuat data pengguna..." />
      ) : users.length === 0 ? (
        <EmptyState title="Pengguna tidak ditemukan" description="Coba ubah filter pencarian." />
      ) : (
        <>
          <Table columns={columns} data={users} rowKey="id_nik" />
          <Pagination
            meta={meta}
            onPageChange={(page) => setFilters((f) => ({ ...f, page }))}
          />
        </>
      )}

      <Modal
        open={modalOpen}
        onClose={() => setModalOpen(false)}
        title={editing ? `Ubah Pengguna (${editing.id_nik})` : 'Tambah Pengguna Baru'}
        footer={
          <>
            <Button variant="ghost" onClick={() => setModalOpen(false)}>
              Batal
            </Button>
            <Button type="submit" form="user-form" loading={saving}>
              Simpan
            </Button>
          </>
        }
      >
        <form id="user-form" onSubmit={handleSave} className={pageStyles.stack}>
          {!editing && (
            <Input
              label="NIK"
              placeholder="Contoh: 100010"
              hint="Maksimal 8 karakter"
              maxLength={8}
              value={form.id_nik}
              onChange={(e) => setForm((f) => ({ ...f, id_nik: e.target.value.slice(0, 8) }))}
              required
            />
          )}
          <Input
            label="Nama Karyawan"
            value={form.nama_karyawan}
            onChange={(e) => setForm((f) => ({ ...f, nama_karyawan: e.target.value }))}
            required
          />
          <Select
            label="Unit Kerja"
            value={form.id_unit}
            onChange={(e) => setForm((f) => ({ ...f, id_unit: e.target.value }))}
            required
          >
            <option value="">Pilih Unit</option>
            {units.map((u) => (
              <option key={u.id_unit} value={u.id_unit}>
                {u.nama_unit}
              </option>
            ))}
          </Select>
          <Select
            label="Role"
            value={form.id_role}
            onChange={(e) => setForm((f) => ({ ...f, id_role: e.target.value }))}
            required
          >
            <option value="">Pilih Role</option>
            {roles.map((r) => (
              <option key={r.id_role} value={r.id_role}>
                {ROLE_LABELS[r.nama_role] || r.nama_role}
              </option>
            ))}
          </Select>
          {!editing && (
            <Input
              label="Kata Sandi Awal"
              type="password"
              hint={PASSWORD_REQUIREMENT_TEXT}
              value={form.password}
              onChange={(e) => setForm((f) => ({ ...f, password: e.target.value }))}
              required
            />
          )}
          <label style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
            <input
              type="checkbox"
              checked={form.set_as_unit_head}
              onChange={(e) =>
                setForm((f) => ({ ...f, set_as_unit_head: e.target.checked }))
              }
            />
            <span>Tetapkan sebagai Kepala Unit</span>
          </label>
          {editing && (
            <label style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
              <input
                type="checkbox"
                checked={form.is_active}
                onChange={(e) => setForm((f) => ({ ...f, is_active: e.target.checked }))}
              />
              <span>Akun Aktif</span>
            </label>
          )}
        </form>
      </Modal>

      <Modal
        open={resetModal.open}
        onClose={() => setResetModal({ open: false, user: null })}
        title={`Reset Kata Sandi: ${resetModal.user?.nama_karyawan || ''}`}
        size="sm"
        footer={
          <>
            <Button variant="ghost" onClick={() => setResetModal({ open: false, user: null })}>
              Batal
            </Button>
            <Button type="submit" form="reset-pw-form" loading={resetting}>
              Reset Kata Sandi
            </Button>
          </>
        }
      >
        <form id="reset-pw-form" onSubmit={handleResetPassword} className={pageStyles.stack}>
          <Input
            label="Kata Sandi Baru"
            type="password"
            hint={PASSWORD_REQUIREMENT_TEXT}
            value={newPassword}
            onChange={(e) => setNewPassword(e.target.value)}
            required
          />
        </form>
      </Modal>
    </div>
  )
}
