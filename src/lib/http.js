import axios from 'axios'

/**
 * Singleton HTTP client untuk seluruh komunikasi REST API.
 *
 * Base URL diambil dari environment variable VITE_API_BASE_URL
 * (lihat file .env). Saat development, request ber-proxy ke
 * VITE_PROXY_TARGET agar bebas CORS.
 *
 * CATATAN: Interceptor JWT (Authorization: Bearer) akan diaktifkan
 * setelah kontrak endpoint login dari developer backend disepakati.
 */

const baseURL =
  import.meta.env.VITE_API_BASE_URL || '/api'

const http = axios.create({
  baseURL,
  timeout: 15000,
  headers: {
    'Content-Type': 'application/json',
  },
})

/** Ambil token JWT dari storage. Penyimpanan final (key & format) menunggu kontrak auth backend. */
export function getAccessToken() {
  return localStorage.getItem('access_token')
}

export function setAccessToken(token) {
  if (token) {
    localStorage.setItem('access_token', token)
  } else {
    localStorage.removeItem('access_token')
  }
}

// Request interceptor: sematkan Bearer token jika ada.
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

// Response interceptor: normalisasi error & handle sesi berakhir (401).
http.interceptors.response.use(
  (response) => response,
  (error) => {
    const status = error.response?.status

    if (status === 401) {
      // Sesi tidak valid / token kedaluwarsa.
      // Redirect ke login akan disambungkan pada Fase Auth.
      setAccessToken(null)
    }

    // Pesan error siap tampil (format detail backend menunggu kontrak API).
    const message =
      error.response?.data?.message ||
      error.message ||
      'Terjadi kesalahan jaringan'

    return Promise.reject({ ...error, userMessage: message })
  },
)

export default http
