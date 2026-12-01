import { useId } from 'react'
import styles from './Field.module.css'

export function Input({
  label,
  error,
  hint,
  required = false,
  leftIcon = null,
  rightAction = null,
  className = '',
  id,
  ...props
}) {
  const generatedId = useId()
  const fieldId = id || generatedId

  const controlClasses = [
    styles.control,
    error ? styles.controlError : '',
    leftIcon ? styles.hasLeftIcon : '',
    rightAction ? styles.hasRightAction : '',
    className,
  ]
    .filter(Boolean)
    .join(' ')

  return (
    <div className={styles.field}>
      {label && (
        <label htmlFor={fieldId} className={styles.label}>
          {label}
          {required && <span className={styles.required}>*</span>}
        </label>
      )}
      <div className={styles.controlWrap}>
        {leftIcon && <span className={styles.leftIcon}>{leftIcon}</span>}
        <input id={fieldId} className={controlClasses} {...props} />
        {rightAction && <span className={styles.rightAction}>{rightAction}</span>}
      </div>
      {error ? (
        <span className={styles.errorText}>{error}</span>
      ) : (
        hint && <span className={styles.hint}>{hint}</span>
      )}
    </div>
  )
}

export function Select({
  label,
  error,
  hint,
  required = false,
  className = '',
  children,
  id,
  ...props
}) {
  const generatedId = useId()
  const fieldId = id || generatedId

  return (
    <div className={styles.field}>
      {label && (
        <label htmlFor={fieldId} className={styles.label}>
          {label}
          {required && <span className={styles.required}>*</span>}
        </label>
      )}
      <select
        id={fieldId}
        className={[styles.control, error ? styles.controlError : '', className]
          .filter(Boolean)
          .join(' ')}
        {...props}
      >
        {children}
      </select>
      {error ? (
        <span className={styles.errorText}>{error}</span>
      ) : (
        hint && <span className={styles.hint}>{hint}</span>
      )}
    </div>
  )
}

export function Textarea({
  label,
  error,
  hint,
  required = false,
  className = '',
  id,
  ...props
}) {
  const generatedId = useId()
  const fieldId = id || generatedId

  return (
    <div className={styles.field}>
      {label && (
        <label htmlFor={fieldId} className={styles.label}>
          {label}
          {required && <span className={styles.required}>*</span>}
        </label>
      )}
      <textarea
        id={fieldId}
        className={[
          styles.control,
          styles.textarea,
          error ? styles.controlError : '',
          className,
        ]
          .filter(Boolean)
          .join(' ')}
        {...props}
      />
      {error ? (
        <span className={styles.errorText}>{error}</span>
      ) : (
        hint && <span className={styles.hint}>{hint}</span>
      )}
    </div>
  )
}
