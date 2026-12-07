import { useCallback, useEffect, useMemo, useState } from 'react'
import { Download } from 'lucide-react'
import { useAuth } from '@/app/providers/authContext'
import { ROLES } from '@/constants/roles'
import { TASK_STATUS_META, WORK_MODE_LABELS } from '@/constants/statuses'
import { formatDate, formatMinutes } from '@/lib/format'
import { projectService, reportService, unitService, userService } from '@/services/api'
import { AlertBanner, EmptyState, LoadingSpinner, useToast } from '@/components/feedback'
import {
  Badge,
  Button,
  Card,
  Input,
  PriorityBadge,
  Select,
  StatusBadge,
  Table,
} from '@/components/ui'
import pageStyles from '@/styles/page.module.css'

export default function ReportsPage() {
  const { roleName } = useAuth()
  const toast = useToast()

  const [tab, setTab] = useState('tasks')
  const [exportFormat, setExportFormat] = useState('pdf')
  const [filters, setFilters] = useState({
    unit_id: '',
    project_id: '',
    user_id: '',
    status: '',
    work_mode: '',
    period: 'monthly',
    start_date: '',
    end_date: '',
  })

  const [units, setUnits] = useState([])
  const [projects, setProjects] = useState([])
  const [members, setMembers] = useState([])

  const [data, setData] = useState(null)
  const [loading, setLoading] = useState(true)
  const [exporting, setExporting] = useState(false)
  const [error, setError] = useState('')

  const scopedMembers = filters.unit_id
    ? members.filter((m) => m.id_unit === filters.unit_id)
    : members
  const scopedProjects = filters.unit_id
    ? projects.filter((p) => p.unit_id === filters.unit_id)
    : projects

  useEffect(() => {
    const loadDropdowns = async () => {
      try {
        const reqs = [projectService.list({ limit: 100 })]
        if (roleName === ROLES.ADMIN) reqs.push(unitService.list({ limit: 100, is_active: true }))
        if (roleName !== ROLES.STAFF) reqs.push(userService.list({ limit: 100, is_active: true }))
        const res = await Promise.all(reqs)
        setProjects(res[0]?.items || [])
        let idx = 1
        if (roleName === ROLES.ADMIN) {
          setUnits(res[idx]?.items || [])
          idx += 1
        }
        if (roleName !== ROLES.STAFF) {
          setMembers(res[idx]?.items || [])
        }
      } catch {
        // Opsional
      }
    }
    loadDropdowns()
  }, [roleName])

  const buildParams = useCallback(() => {
    const params = {}
    if (roleName === ROLES.ADMIN && filters.unit_id) params.unit_id = filters.unit_id
    if (filters.project_id) params.project_id = filters.project_id
    if (roleName !== ROLES.STAFF && filters.user_id) params.user_id = filters.user_id
    if (tab === 'tasks') {
      if (filters.status) params.status = filters.status
      if (filters.work_mode) params.work_mode = filters.work_mode
    }
    if (filters.period) params.period = filters.period
    if (filters.start_date) params.start_date = filters.start_date
    if (filters.end_date) params.end_date = filters.end_date
    return params
  }, [filters, roleName, tab])

  const loadReport = useCallback(async () => {
    setLoading(true)
    setError('')
    try {
      const params = buildParams()
      const res =
        tab === 'worklogs'
          ? await reportService.getWorklogsReport(params)
          : tab === 'completeness'
            ? await reportService.getWorklogCompleteness(params)
            : await reportService.getTasksReport(params)
      setData(res)
    } catch (err) {
      setError(err.userMessage || 'Gagal memuat laporan')
    } finally {
      setLoading(false)
    }
  }, [buildParams, tab])

  useEffect(() => {
    const id = setTimeout(loadReport, 0)
    return () => clearTimeout(id)
  }, [loadReport])

  const items = useMemo(() => data?.items || [], [data])
  const tableItems = useMemo(() => {
    if (tab !== 'tasks') return items
    return [...items].sort((a, b) => {
      const pa = a.project?.name || ''
      const pb = b.project?.name || ''
      if (pa === pb) return 0
      return pa.localeCompare(pb)
    })
  }, [items, tab])

  const exportMeta = useMemo(() => {
    const unitName = units.find((u) => u.id_unit === filters.unit_id)?.nama_unit
    const projectName = projects.find((p) => p.id === filters.project_id)?.name
    const userName = members.find((m) => m.id_nik === filters.user_id)?.nama_karyawan
    const periodLabel = { daily: 'Harian', weekly: 'Mingguan', monthly: 'Bulanan', custom: 'Kustom' }[filters.period] || filters.period
    const title = tab === 'worklogs' ? 'Rekap Worklog' : tab === 'completeness' ? 'Kelengkapan Worklog' : 'Rekap Task'
    return { unitName, projectName, userName, periodLabel, title }
  }, [filters, members, projects, tab, units])

  const buildExportRows = useCallback(() => {
    const rows = tab === 'tasks' ? tableItems : items
    if (tab === 'worklogs') {
      return {
        headers: ['Tanggal', 'Pegawai', 'Unit', 'Task', 'Durasi', 'Progres', 'Review'],
        rows: rows.map((r) => [
          formatDate(r.work_date),
          r.user?.nama_karyawan || '-',
          r.unit?.nama_unit || '-',
          r.task?.title || '-',
          formatMinutes(r.duration_minutes),
          `${r.progress_percent}%`,
          r.approval_status || '-',
        ]),
      }
    }
    if (tab === 'completeness') {
      return {
        headers: ['NIK', 'Pegawai', 'Unit', 'Hari Terisi', 'Hari Kosong', 'Kelengkapan', 'Total Durasi'],
        rows: rows.map((r) => [
          r.id_nik || '-',
          r.nama_karyawan || '-',
          r.unit?.nama_unit || '-',
          `${r.logged_days} / ${r.total_days_in_range}`,
          String(r.missing_days_count ?? 0),
          `${r.completeness_percent}%`,
          formatMinutes(r.total_minutes),
        ]),
      }
    }
    return {
      headers: ['Project', 'Judul Task', 'Unit', 'PIC', 'Prioritas', 'Status', 'Progres', 'Est./Realisasi', 'Deadline'],
      rows: rows.map((r) => [
        r.project?.name || '-',
        r.title || '-',
        r.unit?.nama_unit || '-',
        r.assignee?.nama_karyawan || '-',
        r.priority || '-',
        (TASK_STATUS_META[r.status]?.label || r.status || '-'),
        `${r.progress_percent ?? 0}%`,
        `${formatMinutes(r.estimated_minutes)} / ${formatMinutes(r.actual_minutes)}`,
        formatDate(r.deadline),
      ]),
    }
  }, [items, tab, tableItems])

  const handleExport = async () => {
    setExporting(true)
    try {
      if (exportFormat === 'csv') {
        await reportService.exportCsv({ ...buildParams(), type: tab })
        toast.success('Laporan CSV berhasil diunduh')
        return
      }

      const { headers, rows } = buildExportRows()
      const periodText = [
        exportMeta.periodLabel,
        filters.start_date ? `dari ${formatDate(filters.start_date)}` : null,
        filters.end_date ? `sampai ${formatDate(filters.end_date)}` : null,
      ].filter(Boolean).join(' ')
      const filterText = [
        exportMeta.unitName ? `Unit: ${exportMeta.unitName}` : 'Unit: Semua',
        exportMeta.projectName ? `Project: ${exportMeta.projectName}` : null,
        exportMeta.userName ? `Pegawai: ${exportMeta.userName}` : null,
      ].filter(Boolean).join(' | ')

      const summaryHtml = tab === 'tasks' && data?.summary
        ? `<div class="summary"><div class="card"><div class="label">Total Task</div><div class="value">${data.summary.total_tasks}</div></div><div class="card"><div class="label">Estimasi / Realisasi</div><div class="value">${formatMinutes(data.summary.total_estimated_minutes)} / ${formatMinutes(data.summary.total_actual_minutes)}</div></div><div class="card"><div class="label">Melewati Tenggat</div><div class="value danger">${data.summary.overdue_count}</div></div></div>`
        : tab === 'worklogs' && data?.summary
          ? `<div class="summary"><div class="card"><div class="label">Total Worklog</div><div class="value">${data.summary.total_worklogs}</div></div><div class="card"><div class="label">Total Jam Kerja</div><div class="value">${formatMinutes(data.summary.total_minutes)}</div></div><div class="card"><div class="label">Pegawai Aktif</div><div class="value">${data.summary.unique_users}</div></div></div>`
          : ''

      const tableHtml = `<table><thead><tr>${headers.map((h) => `<th>${h}</th>`).join('')}</tr></thead><tbody>${rows.length ? rows.map((r, i) => `<tr class="${i % 2 ? 'alt' : ''}">${r.map((c) => `<td>${String(c ?? '-')}</td>`).join('')}</tr>`).join('') : `<tr><td colspan="${headers.length}" class="empty">Tidak ada data</td></tr>`}</tbody></table>`
      const html = `<!doctype html><html><head><meta charset="utf-8"/><title>${exportMeta.title}</title><style>
        body{font-family:Arial,Helvetica,sans-serif;color:#1e1e2f;margin:24px;}
        h1{margin:0 0 4px;font-size:22px;color:#6C3F99;} .sub{color:#666;margin:0 0 4px;font-size:12px;}
        .meta{margin:10px 0 16px;font-size:12px;color:#444;}
        .summary{display:flex;gap:12px;margin:0 0 16px;}.card{border:1px solid #e5e7eb;border-radius:10px;padding:10px 14px;min-width:160px;background:#faf8fc;}
        .label{font-size:11px;color:#666;margin-bottom:4px}.value{font-size:20px;font-weight:700;color:#1e1e2f}.danger{color:#dc2626}
        table{width:100%;border-collapse:collapse;font-size:11px;} th{background:#6C3F99;color:#fff;padding:8px 6px;text-align:left;border:1px solid #6C3F99;}
        td{padding:7px 6px;border:1px solid #e5e7eb;vertical-align:top;} .alt td{background:#f8f5fb;} .empty{text-align:center;color:#888;padding:18px;}
        .footer{margin-top:14px;font-size:10px;color:#888;}
        @media print{body{margin:10mm;}}
      </style></head><body>
        <h1>${exportMeta.title}</h1>
        <p class="sub">Timesheet Management System - RS Permata Cirebon</p>
        <div class="meta">${periodText ? `Periode: ${periodText}<br/>` : ''}${filterText}<br/>Dicetak: ${formatDate(new Date().toISOString())}</div>
        ${summaryHtml}
        ${tableHtml}
        <div class="footer">Dokumen ini dihasilkan dari sistem timesheet.</div>
      </body></html>`

      if (exportFormat === 'pdf') {
        const win = window.open('', '_blank')
        if (!win) {
          toast.error('Popup diblokir browser. Izinkan popup untuk ekspor PDF.')
          return
        }
        win.document.write(html)
        win.document.close()
        win.focus()
        setTimeout(() => { win.print() }, 400)
        toast.success('Laporan PDF siap dicetak/disimpan')
      } else {
        const blob = new Blob([html], { type: 'application/vnd.ms-excel;charset=utf-8;' })
        const url = window.URL.createObjectURL(blob)
        const link = document.createElement('a')
        link.href = url
        link.setAttribute('download', `timesheet-${tab}-${new Date().toISOString().slice(0, 10)}.xls`)
        document.body.appendChild(link)
        link.click()
        link.remove()
        window.URL.revokeObjectURL(url)
        toast.success('Laporan Excel berhasil diunduh')
      }
    } catch (err) {
      toast.error(err.userMessage || 'Gagal mengekspor laporan')
    } finally {
      setExporting(false)
    }
  }

  const taskColumns = [
    {
      key: 'project',
      header: 'Project',
      // Satu baris Project membawahi semua task di dalamnya (rowspan)
      groupStart: (row, idx, data) => {
        const key = row.project?.id ?? row.project?.name ?? null
        const prev = idx > 0 ? data[idx - 1] : null
        const prevKey = prev ? (prev.project?.id ?? prev.project?.name ?? null) : undefined
        if (key === prevKey) return { isStart: false }
        let span = 1
        for (let i = idx + 1; i < data.length; i += 1) {
          const nextKey = data[i].project?.id ?? data[i].project?.name ?? null
          if (nextKey !== key) break
          span += 1
        }
        return { isStart: true, rowSpan: span }
      },
      render: (r) => <strong>{r.project?.name || '-'}</strong>,
    },
    { key: 'title', header: 'Judul Task', render: (r) => r.title },
    { key: 'unit', header: 'Unit', render: (r) => r.unit?.nama_unit || '-' },
    { key: 'assignee', header: 'PIC', render: (r) => r.assignee?.nama_karyawan || '-' },
    { key: 'priority', header: 'Prioritas', render: (r) => <PriorityBadge priority={r.priority} /> },
    { key: 'status', header: 'Status', render: (r) => <StatusBadge status={r.status} /> },
    { key: 'progress_percent', header: 'Progres', render: (r) => `${r.progress_percent}%` },
    {
      key: 'duration',
      header: 'Est. / Realisasi',
      render: (r) =>
        `${formatMinutes(r.estimated_minutes)} / ${formatMinutes(r.actual_minutes)}`,
    },
    {
      key: 'deadline',
      header: 'Deadline',
      render: (r) => (
        <span style={r.is_overdue ? { color: 'var(--color-error)', fontWeight: 600 } : undefined}>
          {formatDate(r.deadline)}
        </span>
      ),
    },
  ]

  const worklogColumns = [
    { key: 'work_date', header: 'Tanggal', render: (r) => formatDate(r.work_date) },
    { key: 'user', header: 'Pegawai', render: (r) => r.user?.nama_karyawan || '-' },
    { key: 'unit', header: 'Unit', render: (r) => r.unit?.nama_unit || '-' },
    { key: 'task', header: 'Task', render: (r) => r.task?.title || '-' },
    { key: 'duration_minutes', header: 'Durasi', render: (r) => formatMinutes(r.duration_minutes) },
    { key: 'progress_percent', header: 'Progres', render: (r) => `${r.progress_percent}%` },
    {
      key: 'approval_status',
      header: 'Review',
      render: (r) => <StatusBadge status={r.approval_status} type="worklog" />,
    },
  ]

  const completenessColumns = [
    { key: 'id_nik', header: 'NIK' },
    { key: 'nama_karyawan', header: 'Pegawai', render: (r) => <strong>{r.nama_karyawan}</strong> },
    { key: 'unit', header: 'Unit', render: (r) => r.unit?.nama_unit || '-' },
    { key: 'logged_days', header: 'Hari Terisi', render: (r) => `${r.logged_days} / ${r.total_days_in_range}` },
    { key: 'missing_days_count', header: 'Hari Kosong' },
    {
      key: 'completeness_percent',
      header: 'Kelengkapan',
      render: (r) => (
        <Badge tone={r.completeness_percent >= 80 ? 'success' : 'warning'} soft>
          {r.completeness_percent}%
        </Badge>
      ),
    },
    {
      key: 'total_minutes',
      header: 'Total Durasi',
      render: (r) => formatMinutes(r.total_minutes),
    },
  ]



  return (
    <div className={pageStyles.page}>
      <div className={pageStyles.pageHeader}>
        <div>
          <h1 className={pageStyles.pageTitle}>Laporan & Ekspor</h1>
          <p className={pageStyles.pageSubtitle}>
            Rekapitulasi task, realisasi worklog, dan kedisiplinan pengisian harian.
          </p>
        </div>
        <div className={pageStyles.rowGap} style={{ alignItems: 'flex-end' }}>
          <Select
            label="Format Ekspor"
            value={exportFormat}
            onChange={(e) => setExportFormat(e.target.value)}
          >
            <option value="pdf">PDF</option>
            <option value="excel">Excel (.xls)</option>
            <option value="csv">CSV</option>
          </Select>
          <Button onClick={handleExport} loading={exporting}>
            <Download size={16} /> Ekspor
          </Button>
        </div>
      </div>

      <div className={pageStyles.tabBar}>
        <button
          type="button"
          className={[pageStyles.tabBtn, tab === 'tasks' ? pageStyles.tabBtnActive : ''].join(' ')}
          onClick={() => setTab('tasks')}
        >
          Rekap Task
        </button>
        <button
          type="button"
          className={[pageStyles.tabBtn, tab === 'worklogs' ? pageStyles.tabBtnActive : ''].join(' ')}
          onClick={() => setTab('worklogs')}
        >
          Rekap Worklog
        </button>
        <button
          type="button"
          className={[pageStyles.tabBtn, tab === 'completeness' ? pageStyles.tabBtnActive : ''].join(' ')}
          onClick={() => setTab('completeness')}
        >
          Kelengkapan Worklog
        </button>
      </div>

      <div className={pageStyles.filterBar}>
        <Select
          label="Periode"
          value={filters.period}
          onChange={(e) => setFilters((f) => ({ ...f, period: e.target.value }))}
        >
          <option value="daily">Harian</option>
          <option value="weekly">Mingguan</option>
          <option value="monthly">Bulanan</option>
          <option value="custom">Kustom</option>
        </Select>
        <Input
          label="Tanggal Mulai"
          type="date"
          value={filters.start_date}
          onChange={(e) => setFilters((f) => ({ ...f, start_date: e.target.value }))}
        />
        <Input
          label="Tanggal Selesai"
          type="date"
          value={filters.end_date}
          onChange={(e) => setFilters((f) => ({ ...f, end_date: e.target.value }))}
        />
        {roleName === ROLES.ADMIN && (
          <Select
            label="Unit"
            value={filters.unit_id}
            onChange={(e) => {
              const nextUnit = e.target.value
              setFilters((f) => {
                const next = { ...f, unit_id: nextUnit }
                if (next.user_id) {
                  const nextMembers = nextUnit ? members.filter((m) => m.id_unit === nextUnit) : members
                  if (!nextMembers.some((m) => m.id_nik === next.user_id)) next.user_id = ''
                }
                if (next.project_id) {
                  const nextProjects = nextUnit ? projects.filter((p) => p.unit_id === nextUnit) : projects
                  if (!nextProjects.some((p) => p.id === next.project_id)) next.project_id = ''
                }
                return next
              })
            }}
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
          label="Project"
          value={filters.project_id}
          onChange={(e) => setFilters((f) => ({ ...f, project_id: e.target.value }))}
        >
          <option value="">{filters.unit_id ? 'Semua Project Unit' : 'Semua Project'}</option>
          {scopedProjects.map((p) => (
            <option key={p.id} value={p.id}>
              {p.name}
            </option>
          ))}
        </Select>
        {roleName !== ROLES.STAFF && (
          <Select
            label="Pegawai"
            value={filters.user_id}
            onChange={(e) => setFilters((f) => ({ ...f, user_id: e.target.value }))}
          >
            <option value="">{filters.unit_id ? 'Semua Pegawai Unit' : 'Semua Pegawai'}</option>
            {scopedMembers.map((m) => (
              <option key={m.id_nik} value={m.id_nik}>
                {m.nama_karyawan}
              </option>
            ))}
          </Select>
        )}
        {tab === 'tasks' && (
          <>
            <Select
              label="Status Task"
              value={filters.status}
              onChange={(e) => setFilters((f) => ({ ...f, status: e.target.value }))}
            >
              <option value="">Semua Status</option>
              {Object.entries(TASK_STATUS_META).map(([k, v]) => (
                <option key={k} value={k}>
                  {v.label}
                </option>
              ))}
            </Select>
            <Select
              label="Pola Kerja"
              value={filters.work_mode}
              onChange={(e) => setFilters((f) => ({ ...f, work_mode: e.target.value }))}
            >
              <option value="">Semua Pola</option>
              {Object.entries(WORK_MODE_LABELS).map(([k, v]) => (
                <option key={k} value={k}>
                  {v}
                </option>
              ))}
            </Select>
          </>
        )}
      </div>

      {error && <AlertBanner message={error} onRetry={loadReport} />}

      {loading ? (
        <LoadingSpinner label="Memuat data laporan..." />
      ) : (
        <>
          {tab === 'tasks' && data?.summary && (
            <div className={pageStyles.grid3}>
              <Card title="Total Task">
                <strong style={{ fontSize: 'var(--font-size-3xl)' }}>
                  {data.summary.total_tasks}
                </strong>
              </Card>
              <Card title="Estimasi vs Realisasi">
                <strong>
                  {formatMinutes(data.summary.total_estimated_minutes)} /{' '}
                  {formatMinutes(data.summary.total_actual_minutes)}
                </strong>
              </Card>
              <Card title="Melewati Tenggat">
                <strong style={{ fontSize: 'var(--font-size-3xl)', color: 'var(--color-error)' }}>
                  {data.summary.overdue_count}
                </strong>
              </Card>
            </div>
          )}

          {tab === 'worklogs' && data?.summary && (
            <div className={pageStyles.grid3}>
              <Card title="Total Catatan Worklog">
                <strong style={{ fontSize: 'var(--font-size-3xl)' }}>
                  {data.summary.total_worklogs}
                </strong>
              </Card>
              <Card title="Total Jam Kerja">
                <strong style={{ fontSize: 'var(--font-size-3xl)' }}>
                  {formatMinutes(data.summary.total_minutes)}
                </strong>
              </Card>
              <Card title="Pegawai Aktif Mengisi">
                <strong style={{ fontSize: 'var(--font-size-3xl)' }}>
                  {data.summary.unique_users}
                </strong>
              </Card>
            </div>
          )}

          {items.length === 0 ? (
            <EmptyState
              title="Data laporan kosong"
              description="Belum ada data yang sesuai dengan filter periode saat ini."
            />
          ) : (
            <Table
              columns={
                tab === 'worklogs'
                  ? worklogColumns
                  : tab === 'completeness'
                    ? completenessColumns
                    : taskColumns
              }
              data={tableItems}
              rowKey={(r) => r.id || r.id_nik}
            />
          )}
        </>
      )}
    </div>
  )
}
