import { getInitials } from '@/lib/format'

const PALETTE = [
  { bg: '#FDE8E8', fg: '#B91C1C' },
  { bg: '#E0F2FE', fg: '#0369A1' },
  { bg: '#DCFCE7', fg: '#15803D' },
  { bg: '#FEF3C7', fg: '#B45309' },
  { bg: '#F3E8FF', fg: '#6C3F99' },
]

function hashColor(str = '') {
  let sum = 0
  for (let i = 0; i < str.length; i += 1) {
    sum += str.charCodeAt(i)
  }
  return PALETTE[sum % PALETTE.length]
}

export function Avatar({ name, size = 28, title }) {
  const colors = hashColor(name || '')
  return (
    <span
      title={title || name || 'Belum ditugaskan'}
      style={{
        width: size,
        height: size,
        borderRadius: '999px',
        backgroundColor: colors.bg,
        color: colors.fg,
        display: 'inline-flex',
        alignItems: 'center',
        justifyContent: 'center',
        fontSize: Math.max(10, Math.round(size * 0.38)),
        fontWeight: 'var(--font-weight-bold)',
        border: '2px solid var(--color-surface)',
        flexShrink: 0,
        letterSpacing: '0.02em',
      }}
    >
      {name ? getInitials(name) : '—'}
    </span>
  )
}

export function AvatarStack({ names = [], max = 3, size = 26 }) {
  const unique = [...new Set(names.filter(Boolean))]
  if (unique.length === 0) return <span style={{ color: 'var(--color-text-secondary)', fontSize: 'var(--font-size-xs)' }}>—</span>
  const shown = unique.slice(0, max)
  const extra = unique.length - shown.length

  return (
    <span style={{ display: 'inline-flex', alignItems: 'center' }}>
      {shown.map((name, idx) => (
        <span key={name} style={{ marginLeft: idx === 0 ? 0 : -7 }}>
          <Avatar name={name} size={size} />
        </span>
      ))}
      {extra > 0 && (
        <span
          style={{
            marginLeft: -6,
            width: size,
            height: size,
            borderRadius: '999px',
            backgroundColor: 'var(--color-neutral-light)',
            color: 'var(--color-text-secondary)',
            fontSize: 'var(--font-size-3xs)',
            fontWeight: 'var(--font-weight-semibold)',
            display: 'inline-flex',
            alignItems: 'center',
            justifyContent: 'center',
            border: '2px solid var(--color-surface)',
          }}
        >
          +{extra}
        </span>
      )}
    </span>
  )
}
