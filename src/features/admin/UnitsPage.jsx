import { useCallback, useEffect, useState } from 'react'
import { Link, useOutletContext } from 'react-router-dom'
import { ArrowLeft, Building2, Edit2, Plus } from 'lucide-react'
import { unitService, userService, workspaceService } from '@/services/api'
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

export default function UnitsPage() {
  const toast = useToast()
  const { reloadTree } = useOutletContext() || {}
  const [units, setUnits] = useState([])
  const [meta, setMeta] = useState(null)
  const [users, setUsers] = useState([])
  const [workspaces, setWorkspaces] = useState([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [search, setSearch] = useState('')
  const [includeDeleted, setIncludeDeleted] = useState(false)
  const [page, setPage] = useState(1)

  const [modalOpen, setModalOpen] = useState(false)
  const [editing, setEditing] = useState(null)
  const [form, setForm] = useState({
    workspace_id: '',
    nama_unit: '',
    code_prefix: '',
    nik_karyawan: '',
    is_active: true,
  })
  const [saving, setSaving] = useState(false)

  useEffect(() => {
    Promise.all([
      userService.list({ limit: 100 }),
      workspaceService.list(),
    ])
      .then(([uRes, wsRes]) => {
        setUsers(uRes.items || [])
        setWorkspaces(wsRes || [])
      })
      .catch(() => {})
  }, [])

  const loadUnits = useCallback(async () => {
    setLoading(true)
    setError('')
    try {
      const params = { page, limit: 15 }
      if (search.trim()) params.search = search.trim()
      if (includeDeleted) params.include_deleted = true
      const res = await unitService.list(params)
      setUnits(res.items || [])
      setMeta(res.meta)
    } catch (err) {
      setError(err.userMessage || 'Gagal memuat daftar unit')
    } finally {
      setLoading(false)
    }
  }, [page, search, includeDeleted])

  useEffect(() => {
    const id = setTimeout(loadUnits, 0)
    return () => clearTimeout(id)
  }, [loadUnits])

  const openCreate = () => {
    setEditing(null)
    setForm({
      workspace_id: workspaces[0]?.id || '',
      nama_unit: '',
      code_prefix: '',
      nik_karyawan: '',
      is_active: true,
    })
    setModalOpen(true)
  }

  const openEdit = (u) => {
    setEditing(u)
    setForm({
      workspace_id: u.workspace_id || '',
      nama_unit: u.nama_unit || '',
      code_prefix: u.code_prefix || '',
      nik_karyawan: u.nik_karyawan || '',
      is_active: !u.deleted_at,
    })
    setModalOpen(true)
  }

  const handleSave = async (e) => {
    e.preventDefault()
    setSaving(true)
    try {
      if (editing) {
        await unitService.update(editing.id_unit, {
          nama_unit: form.nama_unit.trim(),
          code_prefix: form.code_prefix.trim().toUpperCase(),
          nik_karyawan: form.nik_karyawan || null,
          is_active: Boolean(form.is_active),
        })
        toast.success('Data unit berhasil diperbarui')
      } else {
        await unitService.create({
          workspace_id: form.workspace_id || undefined,
          nama_unit: form.nama_unit.trim(),
          code_prefix: form.code_prefix.trim().toUpperCase(),
          nik_karyawan: form.nik_karyawan || null,
        })
        toast.success('Unit baru berhasil ditambahkan')
      }
      setModalOpen(false)
      loadUnits()
      // Segarkan tree Spaces di sidebar agar unit baru langsung tampil.
      reloadTree?.()
    } catch (err) {
      toast.error(err.userMessage)
    } finally {
      setSaving(false)
    }
  }

  const columns = [
    { key: 'id_unit', header: 'ID Unit' },
    { key: 'nama_unit', header: 'Nama Unit', render: (r) => <strong>{r.nama_unit}</strong> },
    {
      key: 'code_prefix',
      header: 'Prefix Kode',
      render: (r) => r.code_prefix ? <Badge tone="neutral" soft>{r.code_prefix}</Badge> : <span style={{ color: 'var(--text-muted)' }}>Belum diatur</span>,
    },
    {
      key: 'head',
      header: 'Kepala Unit',
      render: (r) => r.headUser ? `${r.headUser.nama_karyawan} (${r.headUser.id_nik})` : '-',
    },
    {
      key: 'stats',
      header: 'Anggota / Proyek / Tugas',
      render: (r) =>
        `${r.stats?.active_members ?? 0} / ${r.stats?.projects ?? 0} / ${r.stats?.tasks ?? 0}`,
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
        <Button size="sm" variant="ghost" onClick={() => openEdit(r)}>
          <Edit2 size={14} /> Ubah
        </Button>
      ),
    },
  ]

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
          <h1 className={pageStyles.pageTitle}>Daftar Unit</h1>
          <p className={pageStyles.pageSubtitle}>
            Kelola unit/divisi rumah sakit, status aktif, dan penunjukan Kepala Unit.
          </p>
        </div>
        <Button onClick={openCreate}>
          <Plus size={16} /> Tambah Unit
        </Button>
      </div>

      <div className={pageStyles.filterBar}>
        <Input
          label="Cari Unit"
          placeholder="Nama atau ID unit..."
          value={search}
          onChange={(e) => {
            setSearch(e.target.value)
            setPage(1)
          }}
        />
        <label style={{ display: 'flex', alignItems: 'center', gap: 8, paddingBottom: 10 }}>
          <input
            type="checkbox"
            checked={includeDeleted}
            onChange={(e) => {
              setIncludeDeleted(e.target.checked)
              setPage(1)
            }}
          />
          <span>Tampilkan unit nonaktif</span>
        </label>
      </div>

      {error && <AlertBanner message={error} onRetry={loadUnits} />}

      {loading ? (
        <LoadingSpinner label="Memuat data unit..." />
      ) : units.length === 0 ? (
        <EmptyState
          title="Belum ada unit kerja"
          description="Tambahkan unit kerja untuk mulai mengelompokkan pengguna dan proyek."
          icon={<Building2 size={22} />}
        />
      ) : (
        <>
          <Table columns={columns} data={units} rowKey="id_unit" />
          <Pagination meta={meta} onPageChange={setPage} />
        </>
      )}

      <Modal
        open={modalOpen}
        onClose={() => setModalOpen(false)}
        title={editing ? `Ubah Unit ${editing.nama_unit}` : 'Tambah Unit Kerja'}
        footer={
          <>
            <Button variant="ghost" onClick={() => setModalOpen(false)}>
              Batal
            </Button>
            <Button type="submit" form="unit-form" loading={saving}>
              Simpan
            </Button>
          </>
        }
      >
        <form id="unit-form" onSubmit={handleSave} className={pageStyles.stack}>
          {!editing && workspaces.length > 0 && (
            <Select
              label="Workspace"
              value={form.workspace_id}
              onChange={(e) => setForm((f) => ({ ...f, workspace_id: e.target.value }))}
            >
              {workspaces.map((ws) => (
                <option key={ws.id} value={ws.id}>
                  {ws.name}
                </option>
              ))}
            </Select>
          )}
          <Input
            label="Nama Unit"
            value={form.nama_unit}
            onChange={(e) => setForm((f) => ({ ...f, nama_unit: e.target.value }))}
            required
          />
          <Input
            label="Prefix Kode Project"
            placeholder="Contoh: IT, FAR, RM"
            value={form.code_prefix}
            onChange={(e) => setForm((f) => ({ ...f, code_prefix: e.target.value.toUpperCase() }))}
            hint="Wajib. Huruf/angka, 2-10 karakter. Dipakai untuk kode project (mis. PRJ-IT-1). Ubah nama unit tidak mengubah prefix."
            required
          />
          <Select
            label="Kepala Unit"
            value={form.nik_karyawan}
            onChange={(e) => setForm((f) => ({ ...f, nik_karyawan: e.target.value }))}
          >
            <option value="">Belum ditetapkan</option>
            {users.map((u) => (
              <option key={u.id_nik} value={u.id_nik}>
                {u.nama_karyawan} ({u.id_nik})
              </option>
            ))}
          </Select>
          {editing && (
            <label style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
              <input
                type="checkbox"
                checked={form.is_active}
                onChange={(e) => setForm((f) => ({ ...f, is_active: e.target.checked }))}
              />
              <span>Unit Aktif</span>
            </label>
          )}
        </form>
      </Modal>
    </div>
  )
}
