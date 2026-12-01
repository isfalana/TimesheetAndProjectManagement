import { Link } from 'react-router-dom'
import styles from './Card.module.css'

export function Card({ title, subtitle, actions, children, className = '' }) {
  return (
    <section className={[styles.card, className].filter(Boolean).join(' ')}>
      {(title || actions) && (
        <div className={styles.cardHeader}>
          <div>
            {title && <h3 className={styles.cardTitle}>{title}</h3>}
            {subtitle && <p className={styles.cardSubtitle}>{subtitle}</p>}
          </div>
          {actions && <div>{actions}</div>}
        </div>
      )}
      {children}
    </section>
  )
}

export function StatCard({
  label,
  value,
  subtext,
  icon = null,
  tone = 'primary',
  to,
  linkLabel = 'Lihat Detail >>',
}) {
  return (
    <div className={styles.statCard}>
      <div className={styles.statTop}>
        <span className={styles.statLabel}>{label}</span>
        {icon && (
          <span className={[styles.statIcon, styles[`icon_${tone}`]].join(' ')}>
            {icon}
          </span>
        )}
      </div>
      <div>
        <div className={styles.statValue}>{value}</div>
        {subtext && <div className={styles.statSub}>{subtext}</div>}
      </div>
      {to && (
        <Link to={to} className={styles.statLink}>
          {linkLabel}
        </Link>
      )}
    </div>
  )
}
