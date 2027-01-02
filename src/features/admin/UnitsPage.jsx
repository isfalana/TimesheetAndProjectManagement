import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { Link, useOutletContext } from 'react-router-dom'
import { ArrowLeft, Building2, Edit2, Plus } from 'lucide-react'
import { ROLES } from '@/constants/roles'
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

function HeadUnitPicker({ label, hint, value, options, onChange, placeholder = 'Belum ditetapkan' }) {
  const [open, setOpen] = useState(false)
  const wrapRef = useRef(null)

  useEffect(() => {
    if (!open) return
    const onDocDown = (e) => {
      if (!wrapRef.current?.contains(e.target)) setOpen(false)
    }
    const onKey = (e) => {
      if (e.key === 'Escape') {
        e.stopPropagation()
        setOpen(false)
      }
    }
    document.addEventListener('mousedown', onDocDown)
    document.addEventListener('keydown', onKey, true)
    return () => {
      document.removeEventListener('mousedown', onDocDown)
      document.removeEventListener('keydown', onKey, true)
    }
  }, [open])

  const selected = options.find((o) => o.id_nik === value)
  const display = selected ? `${selected.nama_karyawan} (${selected.id_nik})` : placeholder

  return (
    <div ref={wrapRef} style={{ display: 'flex', flexDirection: 'column', gap: 6, width: '100%', position: 'relative' }}>
      {label && <span style={{ fontSize: 'var(--font-size-sm)', fontWeight: 600, color: 'var(--color-text)' }}>{label}</span>}
      <button
        type="button"
        aria-haspopup="listbox"
        aria-expanded={open}
        onClick={() => setOpen((v) => !v)}
        style={{
          width: '100%',
          minHeight: 40,
          padding: '8px 36px 8px 12px',
          fontSize: 'var(--font-size-md)',
          color: selected ? 'var(--color-text)' : 'var(--color-text-secondary)',
          backgroundColor: 'var(--color-surface)',
          border: `1px solid ${open ? 'var(--color-primary)' : 'var(--color-divider)'}`,
          borderRadius: 'var(--radius-md)',
          textAlign: 'left',
          cursor: 'pointer',
          transition: 'border-color 180ms ease, box-shadow 180ms ease, background-color 180ms ease',
          boxShadow: open ? '0 0 0 3px var(--color-primary-light)' : 'none',
          position: 'relative',
        }}
      >
        <span style={{ display: 'block', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{display}</span>
        <span
          aria-hidden="true"
          style={{
            position: 'absolute',
            right: 12,
            top: '50%',
            width: 8,
            height: 8,
            borderRight: '2px solid var(--color-text-secondary)',
            borderBottom: '2px solid var(--color-text-secondary)',
            transform: open ? 'translateY(-25%) rotate(-135deg)' : 'translateY(-60%) rotate(45deg)',
            transition: 'transform 180ms ease',
          }}
        />
      </button>

      <div
        role="listbox"
        style={{
          marginTop: 2,
          backgroundColor: 'var(--color-surface)',
          border: open ? '1px solid var(--color-divider)' : '1px solid transparent',
          borderRadius: 'var(--radius-md)',
          boxShadow: open ? '0 8px 18px rgba(0,0,0,0.08)' : 'none',
          maxHeight: open ? 220 : 0,
          opacity: open ? 1 : 0,
          transform: open ? 'translateY(0)' : 'translateY(-4px)',
          overflowY: open ? 'auto' : 'hidden',
          pointerEvents: open ? 'auto' : 'none',
          transition: 'max-height 200ms ease, opacity 160ms ease, transform 180ms ease, border-color 160ms ease',
        }}
      >
        <button
          type="button"
          role="option"
          aria-selected={value === ''}
          onClick={() => { onChange(''); setOpen(false) }}
          style={{
            width: '100%',
            padding: '10px 12px',
            textAlign: 'left',
            background: value === '' ? 'var(--color-primary-light, #f0f6ff)' : 'transparent',
            border: 'none',
            color: 'var(--color-text-secondary)',
            cursor: 'pointer',
            fontSize: 'var(--font-size-md)',
          }}
        >
          {placeholder}
        </button>
        {options.map((u) => {
          const active = u.id_nik === value
          return (
            <button
              key={u.id_nik}
              type="button"
              role="option"
              aria-selected={active}
              onClick={() => { onChange(u.id_nik); setOpen(false) }}
              style={{
                width: '100%',
                padding: '10px 12px',
                textAlign: 'left',
                background: active ? 'var(--color-primary-light, #f0f6ff)' : 'transparent',
                border: 'none',
                color: 'var(--color-text)',
                cursor: 'pointer',
                fontSize: 'var(--font-size-md)',
                transition: 'background-color 120ms ease',
              }}
              onMouseEnter={(e) => { if (!active) e.currentTarget.style.backgroundColor = 'var(--color-background, #f7f8fa)' }}
              onMouseLeave={(e) => { if (!active) e.currentTarget.style.backgroundColor = 'transparent' }}
            >
              {u.nama_karyawan} <span style={{ color: 'var(--color-text-secondary)' }}>({u.id_nik})</span>
            </button>
          )
        })}
        {options.length === 0 && (
          <div style={{ padding: '10px 12px', fontSize: 'var(--font-size-sm)', color: 'var(--color-text-secondary)' }}>
            Tidak ada kandidat kepala unit yang tersedia.
          </div>
        )}
      </div>
      {hint && <span style={{ fontSize: 'var(--font-size-xs)', color: 'var(--color-text-secondary)' }}>{hint}</span>}
    </div>
  )
}

export default function UnitsPage() {
  const toast = useToast()
  const { reloadTree } = useOutletContext() || {}
  const [units, setUnits] = useState([])
  const [meta, setMeta] = useState(null)
  const [users, setUsers] = useState([])
  const [workspaces, setWorkspaces] = useState([])
  const [allUnits, setAllUnits] = useState([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [search, setSearch] = useState('')
  const [includeDeleted, setIncludeDeleted] = useState(true)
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

  const loadHeadOptions = useCallback(async () => {
    try {
      const res = await unitService.list({ limit: 100, include_deleted: true })
      setAllUnits(res.items || [])
    } catch {
      // fallback: gunakan data halaman saat ini
    }
  }, [])

  useEffect(() => {
    Promise.all([
      userService.list({ limit: 100, include_deleted: true }),
      workspaceService.list(),
      unitService.list({ limit: 100, include_deleted: true }),
    ])
      .then(([uRes, wsRes, unitRes]) => {
        setUsers(uRes.items || [])
        setWorkspaces(wsRes || [])
        setAllUnits(unitRes.items || [])
      })
      .catch(() => {})
  }, [])

  const assignedHeadIds = useMemo(() => {
    const ids = new Set()
    ;(allUnits.length ? allUnits : units).forEach((u) => {
      if (u.nik_karyawan && u.id_unit !== editing?.id_unit) ids.add(u.nik_karyawan)
    })
    return ids
  }, [allUnits, units, editing?.id_unit])

  const headUserOptions = useMemo(() => {
    const current = form.nik_karyawan
    const targetUnitId = editing?.id_unit || null
    return users.filter((u) => {
      if (u.id_nik === current) return true // keep current selection visible
      if (!targetUnitId) return false // saat tambah unit: simpan unit dulu, lalu tetapkan kepala unit saat edit
      if (u.id_unit !== targetUnitId) return false
      if (u.deleted_at) return false
      if (u.role?.nama_role === ROLES.ADMIN) return false
      if (assignedHeadIds.has(u.id_nik)) return false
      return true
    })
  }, [users, assignedHeadIds, form.nik_karyawan, editing?.id_unit])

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
      loadHeadOptions()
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
          <Badge tone="warning" soft>Nonaktif</Badge>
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
          {editing ? (
            <HeadUnitPicker
              label="Kepala Unit"
              value={form.nik_karyawan}
              options={headUserOptions}
              onChange={(nik) => setForm((f) => ({ ...f, nik_karyawan: nik }))}
              hint="Hanya menampilkan pengguna aktif dari unit ini (bukan Admin dan belum menjadi Kepala Unit di unit lain)."
            />
          ) : (
            <div style={{ fontSize: 'var(--font-size-xs)', color: 'var(--color-text-secondary)' }}>
              Kepala Unit ditetapkan setelah unit disimpan dan pengguna unit dibuat (lewat tombol Ubah).
            </div>
          )}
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
