import { useCallback, useEffect, useState } from 'react'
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

export function TimerProvider({ children }) {
  const [timer, setTimer] = useState(() => readSavedTimer())
  const [nowMs, setNowMs] = useState(() => Date.now())

  useEffect(() => {
    if (!timer || timer.paused) return undefined
    const id = setInterval(() => {
      setNowMs(Date.now())
    }, 1000)
    return () => clearInterval(id)
  }, [timer])

  const elapsedSeconds = timer
    ? timer.accumulatedSeconds +
      (timer.paused || !timer.startedAt
        ? 0
        : Math.max(0, Math.floor((nowMs - timer.startedAt) / 1000)))
    : 0

  const startTimer = useCallback((task) => {
    const now = Date.now()
    const next = {
      taskId: task.id,
      taskTitle: task.title,
      projectName: task.project?.name || '',
      startedAt: now,
      accumulatedSeconds: 0,
      paused: false,
    }
    saveTimer(next)
    setNowMs(now)
    setTimer(next)
  }, [])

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
    const snapshot = timer ? { ...timer, durationMinutes: minutes } : null
    saveTimer(null)
    setTimer(null)
    return snapshot
  }, [elapsedSeconds, timer])

  const discardTimer = useCallback(() => {
    saveTimer(null)
    setTimer(null)
  }, [])

  return (
    <TimerContext.Provider
      value={{
        timer,
        elapsedSeconds,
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
