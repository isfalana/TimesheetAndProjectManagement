import { useState } from 'react'
import { Navigate, useLocation, useNavigate } from 'react-router-dom'
import { Eye, EyeOff, Lock, User } from 'lucide-react'
import { useAuth } from '@/app/providers/authContext'
import { AlertBanner, useToast } from '@/components/feedback'
import { Button, Input } from '@/components/ui'
import styles from './LoginPage.module.css'

export default function LoginPage() {
  const { isAuthenticated, login } = useAuth()
  const navigate = useNavigate()
  const location = useLocation()
  const toast = useToast()

  const [idNik, setIdNik] = useState('')
  const [password, setPassword] = useState('')
  const [showPassword, setShowPassword] = useState(false)
  const [submitting, setSubmitting] = useState(false)
  const [error, setError] = useState('')

  const from = location.state?.from?.pathname || '/dashboard'

  if (isAuthenticated) {
    return <Navigate to={from} replace />
  }

  const handleSubmit = async (e) => {
    e.preventDefault()
    setError('')

    if (!idNik.trim() || !password) {
      setError('NIK dan kata sandi wajib diisi.')
      return
    }

    setSubmitting(true)
    try {
      const user = await login({ id_nik: idNik.trim(), password })
      toast.success(`Selamat datang, ${user.nama_karyawan}`)
      navigate(from, { replace: true })
    } catch (err) {
      setError(err.userMessage || 'Gagal masuk. Periksa kembali NIK dan kata sandi.')
    } finally {
      setSubmitting(false)
    }
  }

  return (
    <div className={styles.page}>
      <div className={styles.card}>
        <div className={styles.header}>
          <span className={styles.brandBadge}>RS Permata Cirebon</span>
          <h1 className={styles.title}>
            Selamat datang di Aplikasi Timesheet Permata
          </h1>
          <p className={styles.subtitle}>
            Masukkan akun Anda untuk masuk ke dalam aplikasi.
          </p>
        </div>

        {error && <AlertBanner tone="error" message={error} />}

        <form className={styles.form} onSubmit={handleSubmit}>
          <Input
            label="NIK / Username"
            placeholder="Contoh: 100001"
            value={idNik}
            onChange={(e) => setIdNik(e.target.value)}
            leftIcon={<User size={16} />}
            autoComplete="username"
            required
          />

          <Input
            label="Kata Sandi"
            type={showPassword ? 'text' : 'password'}
            placeholder="Masukkan kata sandi"
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            leftIcon={<Lock size={16} />}
            rightAction={
              <button
                type="button"
                className={styles.eyeBtn}
                onClick={() => setShowPassword((s) => !s)}
                aria-label={showPassword ? 'Sembunyikan kata sandi' : 'Lihat kata sandi'}
              >
                {showPassword ? <EyeOff size={16} /> : <Eye size={16} />}
              </button>
            }
            autoComplete="current-password"
            required
          />

          <div className={styles.actions}>
            <Button type="submit" fullWidth size="lg" loading={submitting}>
              Masuk
            </Button>
          </div>
        </form>

        <div className={styles.helperBox}>
          <span>Lupa kata sandi? Hubungi Admin unit untuk reset kata sandi.</span>
        </div>
      </div>
    </div>
  )
}
