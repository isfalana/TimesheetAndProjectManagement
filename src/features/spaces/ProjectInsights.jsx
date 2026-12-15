import { useMemo } from 'react'
import { CheckCircle2, Clock, Users } from 'lucide-react'
import { TASK_STATUS, TASK_STATUS_META } from '@/constants/statuses'
import { formatMinutes, getTodayDateInput } from '@/lib/format'
import { Avatar } from '@/components/ui'
import styles from './ProjectInsights.module.css'

const STATUS_ORDER = [
  TASK_STATUS.DRAFT,
  TASK_STATUS.IN_PROGRESS,
  TASK_STATUS.SUBMITTED,
  TASK_STATUS.APPROVED,
  TASK_STATUS.REVISION,
]

const STATUS_COLORS = {
  [TASK_STATUS.DRAFT]: 'var(--color-text-tertiary)',
  [TASK_STATUS.IN_PROGRESS]: 'var(--color-info)',
  [TASK_STATUS.SUBMITTED]: 'var(--color-secondary)',
  [TASK_STATUS.APPROVED]: 'var(--color-success)',
  [TASK_STATUS.REVISION]: 'var(--color-warning)',
}

const toMinutes = (task) =>
  Number(task.actual_minutes ?? task.actual_duration_minutes ?? 0)

/**
 * Ringkasan visual (read-only) pengerjaan sebuah project.
 * Hanya menampilkan informasi; tidak ada aksi ubah data di panel ini.
 */
export default function ProjectInsights({ tasks }) {
  const today = getTodayDateInput()

  const stats = useMemo(() => {
    const total = tasks.length
    const progressSum = tasks.reduce((sum, t) => sum + Number(t.progress_percent || 0), 0)
    const avgProgress = total ? Math.round(progressSum / total) : 0
    const approved = tasks.filter((t) => t.status === TASK_STATUS.APPROVED).length
    const estimated = tasks.reduce((sum, t) => sum + Number(t.estimated_minutes || 0), 0)
    const actual = tasks.reduce((sum, t) => sum + toMinutes(t), 0)
    const overdue = tasks.filter(
      (t) =>
        t.deadline &&
        String(t.deadline).slice(0, 10) < today &&
        t.status !== TASK_STATUS.APPROVED,
    ).length
    const members = new Set(
      tasks.map((t) => t.assignee?.nama_karyawan).filter(Boolean),
    ).size

    return { total, avgProgress, approved, estimated, actual, overdue, members }
  }, [tasks, today])

  const statusCounts = useMemo(() => {
    const counts = {}
    for (const status of STATUS_ORDER) counts[status] = 0
    for (const task of tasks) {
      if (counts[task.status] !== undefined) counts[task.status] += 1
    }
    return counts
  }, [tasks])

  const donutStyle = useMemo(() => {
    if (stats.total === 0) return undefined
    const segments = STATUS_ORDER.map((status) => ({
      status,
      count: statusCounts[status] || 0,
    })).filter((segment) => segment.count > 0)

    let cursor = 0
    const stops = segments.map((segment) => {
      const start = cursor
      cursor += (segment.count / stats.total) * 100
      return `${STATUS_COLORS[segment.status]} ${start}% ${cursor}%`
    })

    return { background: `conic-gradient(${stops.join(', ')})` }
  }, [stats.total, statusCounts])

  const progressRows = useMemo(
    () =>
      [...tasks]
        .sort((a, b) => Number(a.progress_percent || 0) - Number(b.progress_percent || 0))
        .slice(0, 6),
    [tasks],
  )

  const timeRows = useMemo(() => {
    const rows = tasks.map((t) => ({
      id: t.id,
      title: t.title,
      estimated: Number(t.estimated_minutes || 0),
      actual: toMinutes(t),
    }))
    const items = rows
      .sort((a, b) => b.actual - a.actual || b.estimated - a.estimated)
      .slice(0, 6)
    const max = Math.max(
      ...items.map((row) => Math.max(row.estimated, row.actual)),
      0,
    )
    return { max, items, total: rows.length }
  }, [tasks])

  const contributions = useMemo(() => {
    const map = new Map()
    for (const task of tasks) {
      const key = task.assignee?.id_nik || 'unassigned'
      const entry = map.get(key) || {
        key,
        name: task.assignee?.nama_karyawan || 'Belum ditugaskan',
        tasks: 0,
        approved: 0,
        progressSum: 0,
        minutes: 0,
      }
      entry.tasks += 1
      entry.progressSum += Number(task.progress_percent || 0)
      entry.minutes += toMinutes(task)
      if (task.status === TASK_STATUS.APPROVED) entry.approved += 1
      map.set(key, entry)
    }
    return [...map.values()]
      .map((entry) => ({
        ...entry,
        avgProgress: entry.tasks ? Math.round(entry.progressSum / entry.tasks) : 0,
      }))
      .sort((a, b) => b.minutes - a.minutes || b.tasks - a.tasks)
  }, [tasks])

  if (stats.total === 0) return null

  return (
    <section className={styles.section} aria-label="Informasi pengerjaan proyek">
      <div className={styles.header}>
        <div className={styles.heading}>
          <span className={styles.headingIcon}>
            <Users size={17} />
          </span>
          <div>
            <h2 className={styles.title}>Informasi Pengerjaan</h2>
            <p className={styles.subtitle}>
              Ringkasan pada proyek ini.
            </p>
          </div>
        </div>
        <span className={styles.readOnly}></span>
      </div>

      <div className={styles.statGrid}>
        <div className={styles.stat}>
          <span className={styles.statLabel}>Progress Rata-rata</span>
          <span className={styles.statValue}>{stats.avgProgress}%</span>
          <span className={styles.statHint}>Dari {stats.total} tugas proyek</span>
        </div>
        <div className={styles.stat}>
          <span className={styles.statLabel}>Tugas Selesai</span>
          <span className={styles.statValue}>
            {stats.approved}
            <span className={styles.statValueMuted}>/{stats.total}</span>
          </span>
          <span className={styles.statHint}>Sudah disetujui</span>
        </div>
        <div className={styles.stat}>
          <span className={styles.statLabel}>Waktu Tercatat</span>
          <span className={styles.statValue}>{formatMinutes(stats.actual)}</span>
          <span className={styles.statHint}>
            Estimasi {formatMinutes(stats.estimated)}
          </span>
        </div>
        <div className={styles.stat}>
          <span className={styles.statLabel}>Terlambat</span>
          <span
            className={[styles.statValue, stats.overdue > 0 ? styles.statValueDanger : ''].join(
              ' ',
            )}
          >
            {stats.overdue}
          </span>
          <span className={styles.statHint}>
            {stats.overdue > 0 ? 'Tugas melewati deadline' : 'Tidak ada keterlambatan'}
          </span>
        </div>
      </div>

      <div className={styles.chartsGrid}>
        <div className={styles.panel}>
          <div className={styles.panelHead}>
            <h3 className={styles.panelTitle}>Distribusi Status</h3>
            <span className={styles.panelHint}>{stats.members} anggota terlibat</span>
          </div>

          <div className={styles.donutWrap}>
            <div
              className={styles.donut}
              style={donutStyle}
              role="img"
              aria-label={`Distribusi status dari ${stats.total} tugas`}
            >
              <div className={styles.donutCenter}>
                <span className={styles.donutValue}>{stats.total}</span>
                <span className={styles.donutLabel}>tugas</span>
              </div>
            </div>

            <ul className={styles.legend}>
              {STATUS_ORDER.map((status) => (
                <li className={styles.legendRow} key={status}>
                  <span
                    className={styles.legendDot}
                    style={{ backgroundColor: STATUS_COLORS[status] }}
                  />
                  <span className={styles.legendLabel}>
                    {TASK_STATUS_META[status]?.label || status}
                  </span>
                  <span className={styles.legendCount}>{statusCounts[status] || 0}</span>
                </li>
              ))}
            </ul>
          </div>
        </div>

        <div className={styles.panel}>
          <div className={styles.panelHead}>
            <h3 className={styles.panelTitle}>Progress per Tugas</h3>
            <span className={styles.panelHint}>Tugas dengan progress paling rendah</span>
          </div>

          <div className={styles.progressList}>
            {progressRows.map((task) => {
              const progress = Number(task.progress_percent || 0)
              const fillClass =
                progress >= 100
                  ? styles.fillDone
                  : task.status === TASK_STATUS.REVISION
                    ? styles.fillWarn
                    : ''
              return (
                <div className={styles.progressRow} key={task.id}>
                  <div className={styles.progressTop}>
                    <span className={styles.progressName} title={task.title}>
                      {task.title}
                    </span>
                    <span className={styles.progressValue}>{progress}%</span>
                  </div>
                  <div className={styles.track}>
                    <div
                      className={[styles.fill, fillClass].join(' ')}
                      style={{ width: `${progress}%` }}
                    />
                  </div>
                </div>
              )
            })}
          </div>
        </div>
      </div>

      <div className={styles.chartsGrid}>
        <div className={styles.panel}>
          <div className={styles.panelHead}>
            <h3 className={styles.panelTitle}>Realisasi vs Estimasi</h3>
            <span className={styles.panelHint}>Waktu pengerjaan per tugas</span>
          </div>

          {timeRows.max === 0 ? (
            <p className={styles.emptyText}>Belum ada worklog pada proyek ini.</p>
          ) : (
            <div className={styles.timeList}>
              {timeRows.items.map((row) => (
                <div className={styles.timeRow} key={row.id}>
                  <span className={styles.timeName} title={row.title}>
                    {row.title}
                  </span>
                  <div className={styles.timeBars}>
                    <div className={styles.timeBarLine}>
                      <span className={styles.timeBarLabel}>Est</span>
                      <span className={styles.track}>
                        <span
                          className={[styles.fill, styles.fillEstimate].join(' ')}
                          style={{ width: `${(row.estimated / timeRows.max) * 100}%` }}
                        />
                      </span>
                      <span className={styles.timeValue}>{formatMinutes(row.estimated)}</span>
                    </div>
                    <div className={styles.timeBarLine}>
                      <span className={styles.timeBarLabel}>Real</span>
                      <span className={styles.track}>
                        <span
                          className={styles.fill}
                          style={{ width: `${(row.actual / timeRows.max) * 100}%` }}
                        />
                      </span>
                      <span className={styles.timeValue}>{formatMinutes(row.actual)}</span>
                    </div>
                  </div>
                </div>
              ))}
              {timeRows.total > timeRows.items.length && (
                <span className={styles.moreHint}>
                  Menampilkan {timeRows.items.length} dari {timeRows.total} task.
                </span>
              )}
            </div>
          )}
        </div>

        <div className={styles.panel}>
          <div className={styles.panelHead}>
            <h3 className={styles.panelTitle}>Kontribusi Anggota</h3>
            <span className={styles.panelHint}>Progress dan waktu tercatat</span>
          </div>

          <div className={styles.memberList}>
            {contributions.map((member) => (
              <div className={styles.memberRow} key={member.key}>
                <Avatar name={member.name} size={30} />
                <div className={styles.memberIdentity}>
                  <span className={styles.memberName}>{member.name}</span>
                  <span className={styles.memberMeta}>
                    {member.tasks} task · {member.approved} selesai
                  </span>
                </div>
                <div className={styles.memberProgress}>
                  <span className={styles.track}>
                    <span
                      className={styles.fill}
                      style={{ width: `${member.avgProgress}%` }}
                    />
                  </span>
                  <span className={styles.memberProgressValue}>{member.avgProgress}%</span>
                </div>
                <span className={styles.memberTime}>
                  <Clock size={12} /> {formatMinutes(member.minutes)}
                </span>
              </div>
            ))}
          </div>
        </div>
      </div>

      <div className={styles.footNote}>
        <CheckCircle2 size={14} />
        <span>
          Informasi ini dihitung otomatis dan tidak dapat diubah dari panel ini. Untuk
          memperbarui angka, lakukan perubahan pada task atau worklog terkait.
        </span>
      </div>
    </section>
  )
}
