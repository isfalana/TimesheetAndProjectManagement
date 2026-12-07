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
  const [user, setUser] = useState(() => getStoredUser())
  const [initializing, setInitializing] = useState(() => Boolean(getAccessToken()))

  const forceClearSession = useCallback(() => {
    clearAuthStorage()
    localStorage.removeItem('timesheet_active_timer')
    setUser(null)
  }, [])

  useEffect(() => {
    registerUnauthorizedHandler(forceClearSession)
  }, [forceClearSession])

  const refreshProfile = useCallback(async () => {
    const token = getAccessToken()
    if (!token) {
      setUser(null)
      setInitializing(false)
      return null
    }
    try {
      const me = await authService.getMe()
      setUser(me)
      setStoredUser(me)
      return me
    } catch {
      clearAuthStorage()
      setUser(null)
      return null
    } finally {
      setInitializing(false)
    }
  }, [])

  useEffect(() => {
    if (!getAccessToken()) return undefined
    let active = true
    authService
      .getMe()
      .then((me) => {
        if (!active) return
        setUser(me)
        setStoredUser(me)
      })
      .catch(() => {
        if (!active) return
        clearAuthStorage()
        setUser(null)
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
        isAuthenticated: Boolean(user && getAccessToken()),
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
