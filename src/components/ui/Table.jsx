import Button from './Button'
import styles from './Table.module.css'

export function Table({ columns, data, rowKey = 'id', onRowClick }) {
  return (
    <div className={styles.tableWrap}>
      <table className={styles.table}>
        <thead>
          <tr>
            {columns.map((col) => (
              <th key={col.key} style={col.width ? { width: col.width } : undefined}>
                {col.header}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {data.map((row, idx) => {
            const key = typeof rowKey === 'function' ? rowKey(row) : row[rowKey] ?? idx
            return (
              <tr
                key={key}
                onClick={onRowClick ? () => onRowClick(row) : undefined}
                style={onRowClick ? { cursor: 'pointer' } : undefined}
              >
                {columns.map((col) => {
                  // Dukungan sel bergabung (rowspan) untuk pengelompokan, mis. Project.
                  if (col.groupStart) {
                    const info = col.groupStart(row, idx, data)
                    if (!info.isStart) return null
                    return (
                      <td key={col.key} rowSpan={info.rowSpan}>
                        {col.render ? col.render(row) : row[col.key] ?? '-'}
                      </td>
                    )
                  }
                  return (
                    <td key={col.key}>
                      {col.render ? col.render(row) : row[col.key] ?? '-'}
                    </td>
                  )
                })}
              </tr>
            )
          })}
        </tbody>
      </table>
    </div>
  )
}

export function Pagination({ meta, onPageChange }) {
  const pagination = meta?.pagination || meta
  if (!pagination) return null

  const total = Number(pagination.total)
  const limit = Number(pagination.limit)
  const total_pages = Number(
    pagination.total_pages ?? (limit > 0 ? Math.ceil(total / limit) : 1),
  )
  if (!Number.isFinite(total_pages) || total_pages <= 1) return null

  const page = Number(pagination.page) || 1

  return (
    <div className={styles.pagination}>
      <span className={styles.pageInfo}>
        Halaman {page} dari {total_pages} (Total {total} data)
      </span>
      <div className={styles.pageControls}>
        <Button
          size="sm"
          variant="secondary"
          disabled={page <= 1}
          onClick={() => onPageChange(page - 1)}
        >
          Sebelumnya
        </Button>
        <Button
          size="sm"
          variant="secondary"
          disabled={page >= total_pages}
          onClick={() => onPageChange(page + 1)}
        >
          Berikutnya
        </Button>
      </div>
    </div>
  )
}
