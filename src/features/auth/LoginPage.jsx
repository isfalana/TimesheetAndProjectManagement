import { useState } from 'react'
import { Navigate, useNavigate } from 'react-router-dom'
import { Eye, EyeOff } from 'lucide-react'
import bgPermata from '@/assets/bg-Permata.png'
import { useAuth } from '@/app/providers/authContext'
import { AlertBanner, useToast } from '@/components/feedback'
import { Button, Input, Modal } from '@/components/ui'
import styles from './LoginPage.module.css'

export default function LoginPage() {
  const { isAuthenticated, login } = useAuth()
  const navigate = useNavigate()
  const toast = useToast()

  const [idNik, setIdNik] = useState('')
  const [password, setPassword] = useState('')
  const [showPassword, setShowPassword] = useState(false)
  const [submitting, setSubmitting] = useState(false)
  const [error, setError] = useState('')
  const [forgotOpen, setForgotOpen] = useState(false)

  // Selalu arahkan ke Beranda setelah login.
  const from = '/dashboard'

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
      setError(err.userMessage || 'Gagal masuk. Periksa kembali akun dan kata sandi.')
    } finally {
      setSubmitting(false)
    }
  }

  return (
    <div
      className={styles.page}
      style={{ backgroundImage: `url(${bgPermata})` }}
    >
      <div className={styles.card}>
        <div className={styles.header}>
          <h1 className={styles.title}>Aplikasi Timesheet</h1>
          <p className={styles.subtitle}>
            Silakan masuk dengan NIK dan kata sandi Anda untuk melanjutkan.
          </p>
        </div>

        {error && <AlertBanner tone="error" message={error} />}

        <form className={styles.form} onSubmit={handleSubmit}>
          <Input
            label="NIK"
            placeholder="Masukkan NIK"
            value={idNik}
            maxLength={8}
            onChange={(e) => setIdNik(e.target.value.slice(0, 8))}
            className={styles.inputOverride}
            autoComplete="username"
            required
          />

          <Input
            label="Kata Sandi"
            type={showPassword ? 'text' : 'password'}
            placeholder="Masukkan kata sandi"
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            className={styles.inputOverride}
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

          <div className={styles.forgotRow}>
            <button
              type="button"
              className={styles.forgotBtn}
              onClick={() => setForgotOpen(true)}
            >
              Lupa Kata Sandi?
            </button>
          </div>

          <div className={styles.actions}>
            <Button type="submit" fullWidth size="lg" loading={submitting}>
              Masuk
            </Button>
          </div>
        </form>
      </div>

      <Modal
        open={forgotOpen}
        onClose={() => setForgotOpen(false)}
        title="Lupa Kata Sandi?"
        size="sm"
        footer={
          <Button onClick={() => setForgotOpen(false)}>Mengerti</Button>
        }
      >
        <p style={{ fontSize: 'var(--font-size-md)', color: 'var(--color-text)' }}>
          Untuk alasan keamanan, pengaturan ulang kata sandi dikelola oleh{' '}
          <strong>Admin Sistem</strong>. Silakan hubungi Admin IT / unit Anda
          dengan menyertakan NIK karyawan Anda.
        </p>
      </Modal>
    </div>
  )
}
