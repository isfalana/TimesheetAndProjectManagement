import { useCallback, useEffect, useState } from 'react'
import { getTodayDateInput } from '@/lib/format'
import { useAuth } from './authContext'
import { TimerContext } from './timerContext'

const TIMER_KEY = 'timesheet_active_timer'

function readSavedTimer() {
  try {
    const raw = localStorage.getItem(TIMER_KEY)
    return raw ? JSON.parse(raw) : null
  } catch {
    return null
  }
}

function saveTimer(val) {
  if (val) {
    localStorage.setItem(TIMER_KEY, JSON.stringify(val))
  } else {
    localStorage.removeItem(TIMER_KEY)
  }
}

/**
 * Timer dipisah per sesi user (key = id_nik). Saat logout/login, komponen
 * di-remount sehingga timer milik akun sebelumnya tidak terbawa.
 */
export function TimerProvider({ children }) {
  const { user } = useAuth()
  const ownerId = user?.id_nik || null
  return (
    <TimerSessionProvider key={ownerId || 'guest'} ownerId={ownerId}>
      {children}
    </TimerSessionProvider>
  )
}

function TimerSessionProvider({ ownerId, children }) {
  const [timer, setTimer] = useState(() => {
    const saved = readSavedTimer()
    if (!saved) return null
    if (ownerId && saved.ownerId === ownerId) return saved
    saveTimer(null)
    return null
  })
  const [viewMode, setViewMode] = useState('compact') // 'minimized' | 'compact' | 'fullscreen'
  const [nowMs, setNowMs] = useState(() => Date.now())

  const activeTimer =
    timer && ownerId && timer.ownerId === ownerId ? timer : null

  useEffect(() => {
    if (timer && !activeTimer) {
      saveTimer(null)
    }
  }, [timer, activeTimer])

  useEffect(() => {
    if (!activeTimer || activeTimer.paused) return undefined
    const id = setInterval(() => {
      setNowMs(Date.now())
    }, 1000)
    return () => clearInterval(id)
  }, [activeTimer])

  const elapsedSeconds = activeTimer
    ? activeTimer.accumulatedSeconds +
      (activeTimer.paused || !activeTimer.startedAt
        ? 0
        : Math.max(0, Math.floor((nowMs - activeTimer.startedAt) / 1000)))
    : 0

  const startTimer = useCallback((task) => {
    if (!ownerId) return
    const now = Date.now()
    const next = {
      ownerId,
      taskId: task.id,
      taskTitle: task.title,
      projectName: task.project?.name || '',
      // Tanggal kerja lokal (WIB) saat timer dimulai. Dipakai untuk guard "satu hari kerja".
      startedDate: getTodayDateInput(),
      startedAt: now,
      accumulatedSeconds: 0,
      paused: false,
    }
    saveTimer(next)
    setNowMs(now)
    setTimer(next)
    setViewMode('compact')
  }, [ownerId])

  const togglePause = useCallback(() => {
    setTimer((prev) => {
      if (!prev) return null
      const now = Date.now()
      let next
      if (prev.paused) {
        next = { ...prev, paused: false, startedAt: now }
      } else {
        const delta = prev.startedAt
          ? Math.max(0, Math.floor((now - prev.startedAt) / 1000))
          : 0
        next = {
          ...prev,
          paused: true,
          startedAt: null,
          accumulatedSeconds: prev.accumulatedSeconds + delta,
        }
      }
      saveTimer(next)
      setNowMs(now)
      return next
    })
  }, [])

  const stopTimer = useCallback(() => {
    const minutes = Math.max(1, Math.round(elapsedSeconds / 60))
    const snapshot = activeTimer
      ? { ...activeTimer, durationMinutes: minutes }
      : null
    saveTimer(null)
    setTimer(null)
    setViewMode('compact')
    return snapshot
  }, [elapsedSeconds, activeTimer])

  const discardTimer = useCallback(() => {
    saveTimer(null)
    setTimer(null)
    setViewMode('compact')
  }, [])

  const minimizeTimer = useCallback(() => setViewMode('minimized'), [])
  const expandTimer = useCallback(() => setViewMode('fullscreen'), [])
  const restoreTimer = useCallback(() => setViewMode('compact'), [])

  return (
    <TimerContext.Provider
      value={{
        timer: activeTimer,
        elapsedSeconds,
        viewMode,
        setViewMode,
        minimizeTimer,
        expandTimer,
        restoreTimer,
        startTimer,
        togglePause,
        stopTimer,
        discardTimer,
      }}
    >
      {children}
    </TimerContext.Provider>
  )
}
