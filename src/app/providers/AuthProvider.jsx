import { useCallback, useEffect, useState } from 'react'
import {
  clearAuthStorage,
  getAccessToken,
  getRefreshToken,
  getStoredUser,
  registerUnauthorizedHandler,
  setAuthTokens,
  setStoredUser,
} from '@/lib/http'
import { authService } from '@/services/api'
import { AuthContext } from './authContext'

export function AuthProvider({ children }) {
  // Tanpa token akses, jangan pernah memakai data user lama dari localStorage.
  const hasToken = Boolean(getAccessToken())
  const [user, setUser] = useState(() => (hasToken ? getStoredUser() : null))
  const [initializing, setInitializing] = useState(hasToken)
  // Sesi baru dianggap sah setelah /auth/me berhasil. Jangan pernah membuka
  // halaman terproteksi hanya karena ada data user/token lama di localStorage.
  const [sessionVerified, setSessionVerified] = useState(false)

  const forceClearSession = useCallback(() => {
    clearAuthStorage()
    localStorage.removeItem('timesheet_active_timer')
    setUser(null)
    setSessionVerified(false)
  }, [])

  useEffect(() => {
    registerUnauthorizedHandler(forceClearSession)
  }, [forceClearSession])

  const refreshProfile = useCallback(async () => {
    const token = getAccessToken()
    if (!token) {
      setUser(null)
      setSessionVerified(false)
      setInitializing(false)
      return null
    }
    try {
      const me = await authService.getMe()
      setUser(me)
      setStoredUser(me)
      setSessionVerified(true)
      return me
    } catch {
      clearAuthStorage()
      setUser(null)
      setSessionVerified(false)
      return null
    } finally {
      setInitializing(false)
    }
  }, [])

  useEffect(() => {
    let active = true

    // Tanpa token akses, tidak ada sesi yang boleh dianggap valid.
    if (!getAccessToken()) {
      // Bersihkan sisa data sesi lama; state awal sudah diset null di atas.
      clearAuthStorage()
      return () => {
        active = false
      }
    }

    authService
      .getMe()
      .then((me) => {
        if (!active) return
        setUser(me)
        setStoredUser(me)
        setSessionVerified(true)
      })
      .catch(() => {
        if (!active) return
        clearAuthStorage()
        setUser(null)
        setSessionVerified(false)
      })
      .finally(() => {
        if (active) setInitializing(false)
      })
    return () => {
      active = false
    }
  }, [])

  const login = useCallback(async ({ id_nik, password }) => {
    const result = await authService.login({ id_nik, password })
    setAuthTokens({
      accessToken: result.access_token,
      refreshToken: result.refresh_token,
    })
    setStoredUser(result.user)
    setUser(result.user)
    setSessionVerified(true)
    return result.user
  }, [])

  const logout = useCallback(async () => {
    const rt = getRefreshToken()
    try {
      await authService.logout(rt)
    } catch {
      // Abaikan error network saat logout
    } finally {
      clearAuthStorage()
      localStorage.removeItem('timesheet_active_timer')
      setUser(null)
      setSessionVerified(false)
    }
  }, [])

  const updateUserLocal = useCallback((nextUser) => {
    setUser(nextUser)
    setStoredUser(nextUser)
  }, [])

  const roleName = user?.role?.nama_role || ''

  return (
    <AuthContext.Provider
      value={{
        user,
        roleName,
        isAuthenticated: Boolean(sessionVerified && user && getAccessToken()),
        initializing,
        login,
        logout,
        refreshProfile,
        updateUserLocal,
      }}
    >
      {children}
    </AuthContext.Provider>
  )
}
