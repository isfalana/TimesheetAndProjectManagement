import { useCallback, useEffect, useMemo, useState } from 'react'
import { Link } from 'react-router-dom'
import { ArrowLeft, Edit2, Info, Plus, Search } from 'lucide-react'
import { workspaceService } from '@/services/api'
import { AlertBanner, EmptyState, LoadingSpinner, useToast } from '@/components/feedback'
import { Badge, Button, Input, Modal, Table, Textarea } from '@/components/ui'
import pageStyles from '@/styles/page.module.css'
import styles from './WorkspacesPage.module.css'

const EMPTY_FORM = {
  name: '',
  code: '',
  description: '',
  is_active: true,
}

export default function WorkspacesPage() {
  const toast = useToast()

  const [workspaces, setWorkspaces] = useState([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')

  const [search, setSearch] = useState('')

  const [modalOpen, setModalOpen] = useState(false)
  const [editing, setEditing] = useState(null)
  const [form, setForm] = useState(EMPTY_FORM)
  const [saving, setSaving] = useState(false)

  const loadWorkspaces = useCallback(async () => {
    setLoading(true)
    setError('')
    try {
      const items = await workspaceService.list()
      setWorkspaces(Array.isArray(items) ? items : [])
    } catch (err) {
      setError(err.userMessage || 'Gagal memuat daftar workspace')
    } finally {
      setLoading(false)
    }
  }, [])

  useEffect(() => {
    const id = setTimeout(loadWorkspaces, 0)
    return () => clearTimeout(id)
  }, [loadWorkspaces])

  const openCreate = () => {
    setEditing(null)
    setForm({ ...EMPTY_FORM })
    setModalOpen(true)
  }

  const openEdit = (ws) => {
    setEditing(ws)
    setForm({
      name: ws.name || '',
      code: ws.code || '',
      description: ws.description || '',
      is_active: ws.is_active !== false,
    })
    setModalOpen(true)
  }

  const handleSave = async (e) => {
    e.preventDefault()
    setSaving(true)
    try {
      const payload = {
        name: form.name.trim(),
        code: form.code.trim().toUpperCase(),
        description: form.description.trim() || null,
        is_active: Boolean(form.is_active),
      }
      if (editing) {
        await workspaceService.update(editing.id, payload)
        toast.success('Workspace berhasil diperbarui')
      } else {
        await workspaceService.create(payload)
        toast.success('Workspace baru berhasil dibuat')
      }
      setModalOpen(false)
      loadWorkspaces()
    } catch (err) {
      toast.error(err.userMessage)
    } finally {
      setSaving(false)
    }
  }

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase()
    if (!q) return workspaces
    return workspaces.filter(
      (ws) =>
        ws.name?.toLowerCase().includes(q) ||
        ws.code?.toLowerCase().includes(q) ||
        ws.description?.toLowerCase().includes(q),
    )
  }, [workspaces, search])

  const unitCount = Array.isArray(editing?.units) ? editing.units.length : 0
  const showDeactivateWarning = Boolean(editing) && !form.is_active && unitCount > 0

  const columns = [
    {
      key: 'name',
      header: 'Workspace',
      render: (ws) => (
        <div style={{ display: 'flex', flexDirection: 'column', gap: 2 }}>
          <strong>{ws.name}</strong>
          <span className={pageStyles.muted}>{ws.code}</span>
        </div>
      ),
    },
    {
      key: 'description',
      header: 'Deskripsi',
      render: (ws) =>
        ws.description ? (
          <span className={styles.descClamp} title={ws.description}>
            {ws.description}
          </span>
        ) : (
          <span className={pageStyles.muted}>—</span>
        ),
    },
    {
      key: 'units',
      header: 'Unit Terkait',
      render: (ws) => {
        const units = Array.isArray(ws.units) ? ws.units : []
        if (units.length === 0) return <span className={pageStyles.muted}>Belum ada unit</span>
        return (
          <div className={styles.chips}>
            {units.slice(0, 3).map((u) => (
              <Badge key={u.id_unit} tone="neutral" soft>
                {u.nama_unit}
              </Badge>
            ))}
            {units.length > 3 && (
              <Badge tone="neutral" soft>
                +{units.length - 3} lainnya
              </Badge>
            )}
          </div>
        )
      },
    },
    {
      key: 'status',
      header: 'Status',
      render: (ws) =>
        ws.is_active === false ? (
          <Badge tone="error" soft>Nonaktif</Badge>
        ) : (
          <Badge tone="success" soft>Aktif</Badge>
        ),
    },
    {
      key: 'actions',
      header: 'Aksi',
      render: (ws) => (
        <Button size="sm" variant="ghost" onClick={() => openEdit(ws)} title="Ubah workspace">
          <Edit2 size={14} />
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
          <h1 className={pageStyles.pageTitle}>Daftar Workspace</h1>
          <p className={pageStyles.pageSubtitle}>
            Kelola workspace organisasi sebagai wadah induk bagi unit kerja di rumah sakit.
          </p>
        </div>
        <Button onClick={openCreate}>
          <Plus size={16} /> Tambah Workspace
        </Button>
      </div>

      <div className={styles.infoBanner}>
        <Info size={16} style={{ flexShrink: 0, marginTop: 1 }} />
        <span>
          Workspace tidak dapat dihapus — cukup <strong>nonaktifkan</strong> jika sudah tidak
          dipakai. Kode workspace harus unik dan otomatis disimpan dalam huruf kapital.
        </span>
      </div>

      <div className={pageStyles.filterBar}>
        <Input
          label="Cari Workspace"
          placeholder="Nama, kode, atau deskripsi..."
          leftIcon={<Search size={15} />}
          value={search}
          onChange={(e) => setSearch(e.target.value)}
        />
      </div>

      {error && <AlertBanner message={error} onRetry={loadWorkspaces} />}

      {loading ? (
        <LoadingSpinner label="Memuat daftar workspace..." />
      ) : filtered.length === 0 ? (
        <EmptyState
          title={workspaces.length === 0 ? 'Belum ada workspace' : 'Workspace tidak ditemukan'}
          description={
            workspaces.length === 0
              ? 'Tambahkan workspace terlebih dahulu, karena setiap unit kerja harus berada di dalam satu workspace.'
              : 'Coba ubah kata kunci pencarian Anda.'
          }
        />
      ) : (
        <Table columns={columns} data={filtered} rowKey="id" />
      )}

      <Modal
        open={modalOpen}
        onClose={() => setModalOpen(false)}
        title={editing ? `Ubah Workspace ${editing.name}` : 'Tambah Workspace Baru'}
        size="md"
        footer={
          <>
            <Button variant="ghost" onClick={() => setModalOpen(false)}>
              Batal
            </Button>
            <Button type="submit" form="workspace-form" loading={saving}>
              Simpan Workspace
            </Button>
          </>
        }
      >
        <form id="workspace-form" onSubmit={handleSave} className={pageStyles.stack}>
          <div className={pageStyles.grid2}>
            <Input
              label="Nama Workspace"
              placeholder="Contoh: RS Permata Cirebon"
              hint="2–150 karakter"
              value={form.name}
              onChange={(e) => setForm((f) => ({ ...f, name: e.target.value }))}
              minLength={2}
              maxLength={150}
              required
            />
            <Input
              label="Kode Workspace"
              placeholder="Contoh: RPC"
              hint="2–50 karakter, unik, otomatis kapital"
              value={form.code}
              onChange={(e) => setForm((f) => ({ ...f, code: e.target.value.toUpperCase() }))}
              minLength={2}
              maxLength={50}
              required
            />
          </div>

          <Textarea
            label="Deskripsi"
            placeholder="Cakupan atau tujuan workspace ini..."
            hint="Opsional, maksimal 2000 karakter"
            rows={3}
            value={form.description}
            onChange={(e) => setForm((f) => ({ ...f, description: e.target.value }))}
            maxLength={2000}
          />

          <label
            style={{
              display: 'flex',
              alignItems: 'center',
              gap: 8,
              fontSize: 'var(--font-size-sm)',
              color: 'var(--color-text)',
            }}
          >
            <input
              type="checkbox"
              checked={form.is_active}
              onChange={(e) => setForm((f) => ({ ...f, is_active: e.target.checked }))}
            />
            <span>Workspace aktif</span>
          </label>

          {showDeactivateWarning && (
            <div className={styles.warningBanner}>
              <Info size={16} style={{ flexShrink: 0, marginTop: 1 }} />
              <span>
                Workspace ini masih memiliki <strong>{unitCount} unit</strong>. Menonaktifkan
                workspace <strong>tidak</strong> otomatis menonaktifkan unit di dalamnya — unit
                tetap aktif sampai Anda mengubahnya di Master Unit.
              </span>
            </div>
          )}
        </form>
      </Modal>
    </div>
  )
}
