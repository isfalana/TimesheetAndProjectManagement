import { WORK_MODE } from '@/constants/statuses'
import { PATTERN_META, normalizePattern } from './patternMeta'
import styles from './ProjectPattern.module.css'

export function PatternCards({ value, onChange }) {
  return (
    <div className={styles.patternGrid} role="radiogroup" aria-label="Pola kerja project">
      {Object.entries(PATTERN_META).map(([key, meta]) => {
        const active = normalizePattern(value) === key
        return (
          <button
            key={key}
            type="button"
            role="radio"
            aria-checked={active}
            className={[styles.patternCard, active ? styles.patternCardActive : '']
              .filter(Boolean)
              .join(' ')}
            onClick={() => onChange(key)}
          >
            <span className={styles.patternIcon}>{meta.icon}</span>
            <span className={styles.patternBody}>
              <strong>{meta.name}</strong>
              <span>{meta.description}</span>
              <em>{meta.example}</em>
            </span>
            <span className={styles.patternCheck} aria-hidden="true">
              {active ? '✓' : ''}
            </span>
          </button>
        )
      })}
    </div>
  )
}

export function PatternSegmented({ value, onChange }) {
  const options = [
    { key: '', label: 'Semua' },
    { key: WORK_MODE.PROJECT, label: `${PATTERN_META[WORK_MODE.PROJECT].icon} Proyek` },
    { key: WORK_MODE.ROUTINE, label: `${PATTERN_META[WORK_MODE.ROUTINE].icon} Rutin` },
  ]
  return (
    <div className={styles.segmented} role="group" aria-label="Filter pola kerja">
      {options.map((opt) => (
        <button
          key={opt.key || 'all'}
          type="button"
          aria-pressed={value === opt.key}
          className={[styles.segBtn, value === opt.key ? styles.segActive : '']
            .filter(Boolean)
            .join(' ')}
          onClick={() => onChange(opt.key)}
        >
          {opt.label}
        </button>
      ))}
    </div>
  )
}
