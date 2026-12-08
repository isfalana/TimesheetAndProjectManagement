import { useMemo, useState } from 'react'
import { Search, X } from 'lucide-react'
import { Avatar } from './Avatar'
import styles from './MultiAssigneePicker.module.css'

/**
 * Pemilih multi penanggung jawab (PIC).
 * Setiap penanggung jawab yang dipilih akan menerima 1 tugas terpisah (duplikasi otomatis).
 */
export function MultiAssigneePicker({
  label = 'Penanggung Jawab (PIC)',
  members = [],
  value = [],
  onChange,
  emptyMessage = 'Belum ada anggota aktif pada unit proyek ini.',
}) {
  const [query, setQuery] = useState('')

  const filteredMembers = useMemo(() => {
    const q = query.trim().toLowerCase()
    if (!q) return members
    return members.filter(
      (m) =>
        m.nama_karyawan?.toLowerCase().includes(q) ||
        m.id_nik?.toLowerCase().includes(q),
    )
  }, [members, query])

  const selectedMembers = useMemo(
    () => members.filter((m) => value.includes(m.id_nik)),
    [members, value],
  )

  const toggle = (nik) => {
    if (value.includes(nik)) {
      onChange(value.filter((id) => id !== nik))
    } else {
      onChange([...value, nik])
    }
  }

  const selectAll = () => {
    const allIds = filteredMembers.map((m) => m.id_nik)
    const merged = Array.from(new Set([...value, ...allIds]))
    onChange(merged)
  }

  const clearAll = () => {
    onChange([])
  }

  return (
    <div className={styles.wrapper}>
      <div className={styles.headerRow}>
        <span className={styles.label}>{label}</span>
        <div className={styles.quickActions}>
          <button
            type="button"
            className={styles.quickBtn}
            onClick={selectAll}
            disabled={filteredMembers.length === 0}
          >
            Pilih Semua
          </button>
          <button
            type="button"
            className={styles.quickBtn}
            onClick={clearAll}
            disabled={value.length === 0}
          >
            Kosongkan
          </button>
        </div>
      </div>

      {selectedMembers.length > 0 && (
        <div className={styles.chips}>
          {selectedMembers.map((m) => (
            <span key={m.id_nik} className={styles.chip}>
              {m.nama_karyawan}
              <button
                type="button"
                className={styles.chipRemove}
                onClick={() => toggle(m.id_nik)}
                aria-label={`Hapus ${m.nama_karyawan}`}
              >
                <X size={12} />
              </button>
            </span>
          ))}
        </div>
      )}

      <div className={styles.box}>
        {members.length > 5 && (
          <div className={styles.searchWrap}>
            <Search size={14} className={styles.searchIcon} />
            <input
              type="search"
              className={styles.searchInput}
              placeholder="Cari nama atau NIK anggota..."
              value={query}
              onChange={(e) => setQuery(e.target.value)}
            />
          </div>
        )}

        <div className={styles.list} role="group" aria-label={label}>
          {filteredMembers.length === 0 ? (
            <div className={styles.empty}>
              {members.length === 0 ? emptyMessage : 'Tidak ada anggota yang cocok.'}
            </div>
          ) : (
            filteredMembers.map((m) => {
              const checked = value.includes(m.id_nik)
              return (
                <label
                  key={m.id_nik}
                  className={[styles.item, checked ? styles.itemSelected : '']
                    .filter(Boolean)
                    .join(' ')}
                >
                  <span className={styles.itemLeft}>
                    <input
                      type="checkbox"
                      className={styles.checkbox}
                      checked={checked}
                      onChange={() => toggle(m.id_nik)}
                    />
                    <Avatar name={m.nama_karyawan} size={22} />
                    <span className={styles.itemName}>{m.nama_karyawan}</span>
                  </span>
                  <span className={styles.itemMeta}>{m.id_nik}</span>
                </label>
              )
            })
          )}
        </div>
      </div>

      {value.length > 1 ? (
        <span className={styles.hintMulti}>
          {value.length} penanggung jawab dipilih — tugas akan diduplikasi otomatis menjadi{' '}
          {value.length} tugas terpisah (1 tugas untuk masing-masing orang).
        </span>
      ) : value.length === 1 ? (
        <span className={styles.hint}>
          1 penanggung jawab dipilih — akan dibuat 1 tugas untuk orang tersebut.
        </span>
      ) : (
        <span className={styles.hint}>
          Belum ditugaskan — akan dibuat 1 tugas tanpa penanggung jawab, atau pilih beberapa
          orang untuk menduplikasi tugas ke masing-masing.
        </span>
      )}
    </div>
  )
}
