import axios from 'axios'

const baseURL = import.meta.env.VITE_API_BASE_URL || '/api/v1'

const ACCESS_TOKEN_KEY = 'timesheet_access_token'
const REFRESH_TOKEN_KEY = 'timesheet_refresh_token'
const USER_STORAGE_KEY = 'timesheet_user'

export function getAccessToken() {
  return localStorage.getItem(ACCESS_TOKEN_KEY)
}

export function getRefreshToken() {
  return localStorage.getItem(REFRESH_TOKEN_KEY)
}

export function setAuthTokens({ accessToken, refreshToken }) {
  if (accessToken) {
    localStorage.setItem(ACCESS_TOKEN_KEY, accessToken)
  } else {
    localStorage.removeItem(ACCESS_TOKEN_KEY)
  }

  if (refreshToken !== undefined) {
    if (refreshToken) {
      localStorage.setItem(REFRESH_TOKEN_KEY, refreshToken)
    } else {
      localStorage.removeItem(REFRESH_TOKEN_KEY)
    }
  }
}

export function clearAuthStorage() {
  localStorage.removeItem(ACCESS_TOKEN_KEY)
  localStorage.removeItem(REFRESH_TOKEN_KEY)
  localStorage.removeItem(USER_STORAGE_KEY)
}

export function getStoredUser() {
  try {
    const raw = localStorage.getItem(USER_STORAGE_KEY)
    return raw ? JSON.parse(raw) : null
  } catch {
    return null
  }
}

export function setStoredUser(user) {
  if (user) {
    localStorage.setItem(USER_STORAGE_KEY, JSON.stringify(user))
  } else {
    localStorage.removeItem(USER_STORAGE_KEY)
  }
}

const http = axios.create({
  baseURL,
  timeout: 20000,
  headers: {
    'Content-Type': 'application/json',
  },
})

let isRefreshing = false
let failedQueue = []
let onUnauthorizedCallback = null

export function registerUnauthorizedHandler(cb) {
  onUnauthorizedCallback = cb
}

function processQueue(error, token = null) {
  failedQueue.forEach((prom) => {
    if (error) {
      prom.reject(error)
    } else {
      prom.resolve(token)
    }
  })
  failedQueue = []
}

export function extractErrorMessage(error) {
  const data = error?.response?.data
  if (data?.error?.details && Array.isArray(data.error.details) && data.error.details.length > 0) {
    const first = data.error.details[0]
    if (first?.message) return first.message
  }
  return (
    data?.error?.message ||
    data?.message ||
    error?.message ||
    'Terjadi kesalahan jaringan'
  )
}

http.interceptors.request.use(
  (config) => {
    const token = getAccessToken()
    if (token) {
      config.headers.Authorization = `Bearer ${token}`
    }
    return config
  },
  (error) => Promise.reject(error),
)

http.interceptors.response.use(
  (response) => response,
  async (error) => {
    const originalRequest = error.config
    const status = error.response?.status
    const requestUrl = originalRequest?.url || ''

    const isAuthEndpoint =
      requestUrl.includes('/auth/login') ||
      requestUrl.includes('/auth/refresh') ||
      requestUrl.includes('/auth/logout')

    if (status === 401 && !originalRequest?._retry && !isAuthEndpoint) {
      const refreshToken = getRefreshToken()
      if (!refreshToken) {
        clearAuthStorage()
        if (onUnauthorizedCallback) onUnauthorizedCallback()
        return Promise.reject({
          ...error,
          userMessage: extractErrorMessage(error),
          errorCode: error.response?.data?.error?.code,
        })
      }

      if (isRefreshing) {
        return new Promise((resolve, reject) => {
          failedQueue.push({ resolve, reject })
        })
          .then((newToken) => {
            originalRequest.headers.Authorization = `Bearer ${newToken}`
            return http(originalRequest)
          })
          .catch((err) => Promise.reject(err))
      }

      originalRequest._retry = true
      isRefreshing = true

      try {
        const res = await axios.post(`${baseURL}/auth/refresh`, {
          refresh_token: refreshToken,
        })
        const payload = res.data?.data
        setAuthTokens({
          accessToken: payload.access_token,
          refreshToken: payload.refresh_token,
        })
        if (payload.user) {
          setStoredUser(payload.user)
        }
        processQueue(null, payload.access_token)
        originalRequest.headers.Authorization = `Bearer ${payload.access_token}`
        return http(originalRequest)
      } catch (refreshError) {
        processQueue(refreshError, null)
        clearAuthStorage()
        if (onUnauthorizedCallback) onUnauthorizedCallback()
        return Promise.reject({
          ...refreshError,
          userMessage: extractErrorMessage(refreshError),
          errorCode: refreshError.response?.data?.error?.code,
        })
      } finally {
        isRefreshing = false
      }
    }

    return Promise.reject({
      ...error,
      userMessage: extractErrorMessage(error),
      errorCode: error.response?.data?.error?.code,
      errorDetails: error.response?.data?.error?.details,
    })
  },
)

export default http
