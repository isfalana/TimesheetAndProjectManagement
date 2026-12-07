import { useEffect, useState } from 'react'
import { useLocation, useNavigate } from 'react-router-dom'
import { KeyRound, LogOut, ShieldCheck, UserCheck } from 'lucide-react'
import { useAuth } from '@/app/providers/authContext'
import { ROLE_LABELS } from '@/constants/roles'
import { formatDateTime } from '@/lib/format'
import { PASSWORD_REQUIREMENT_TEXT, validatePassword } from '@/lib/password'
import { authService } from '@/services/api'
import { useToast } from '@/components/feedback'
import { Button, Card, ConfirmDialog, Input } from '@/components/ui'
import pageStyles from '@/styles/page.module.css'

export default function ProfilePage() {
  const { user, roleName, updateUserLocal, logout } = useAuth()
  const toast = useToast()
  const navigate = useNavigate()
  const location = useLocation()

  useEffect(() => {
    if (location.hash !== '#ubah-kata-sandi') return
    const target = document.getElementById('ubah-kata-sandi')
    target?.scrollIntoView({ behavior: 'smooth', block: 'start' })
  }, [location.hash])

  const [nama, setNama] = useState(user?.nama_karyawan || '')
  const [savingName, setSavingName] = useState(false)

  const [currentPassword, setCurrentPassword] = useState('')
  const [newPassword, setNewPassword] = useState('')
  const [confirmPassword, setConfirmPassword] = useState('')
  const [savingPass, setSavingPass] = useState(false)
  const [loggingOutAll, setLoggingOutAll] = useState(false)
  const [logoutAllConfirmOpen, setLogoutAllConfirmOpen] = useState(false)

  const handleUpdateProfile = async (e) => {
    e.preventDefault()
    if (!nama.trim()) return
    setSavingName(true)
    try {
      const updated = await authService.updateMe({ nama_karyawan: nama.trim() })
      updateUserLocal(updated)
      toast.success('Profil berhasil diperbarui')
    } catch (err) {
      toast.error(err.userMessage)
    } finally {
      setSavingName(false)
    }
  }

  const newPasswordValidation = validatePassword(newPassword)
  const confirmPasswordError =
    confirmPassword && newPassword !== confirmPassword
      ? 'Konfirmasi kata sandi tidak cocok'
      : ''

  const handleChangePassword = async (e) => {
    e.preventDefault()
    if (!newPasswordValidation.valid) {
      toast.error(newPasswordValidation.message)
      return
    }
    if (newPassword !== confirmPassword) {
      toast.error('Konfirmasi kata sandi tidak cocok')
      return
    }
    setSavingPass(true)
    try {
      await authService.changePassword({
        current_password: currentPassword,
        new_password: newPassword,
      })
      toast.success('Kata sandi berhasil diubah')
      setCurrentPassword('')
      setNewPassword('')
      setConfirmPassword('')
    } catch (err) {
      toast.error(err.userMessage)
    } finally {
      setSavingPass(false)
    }
  }

  const handleLogoutAll = async () => {
    setLoggingOutAll(true)
    try {
      await authService.logoutAll()
      await logout()
      setLogoutAllConfirmOpen(false)
      toast.info('Semua sesi telah diakhiri')
      navigate('/login', { replace: true })
    } catch (err) {
      toast.error(err.userMessage)
    } finally {
      setLoggingOutAll(false)
    }
  }

  return (
    <div className={pageStyles.page}>
      <div className={pageStyles.pageHeader}>
        <div>
          <h1 className={pageStyles.pageTitle}>Profil & Pengaturan Akun</h1>
          <p className={pageStyles.pageSubtitle}>
            Informasi identitas akun, unit kerja, serta keamanan kata sandi.
          </p>
        </div>
      </div>

      <div className={pageStyles.grid2}>
        <Card title="Informasi Akun" subtitle="Data profil yang terhubung ke unit kerja">
          <form onSubmit={handleUpdateProfile} className={pageStyles.stack}>
            <Input label="NIK" value={user?.id_nik || ''} disabled />
            <Input
              label="Nama Karyawan"
              value={nama}
              onChange={(e) => setNama(e.target.value)}
              required
            />
            <Input
              label="Role"
              value={ROLE_LABELS[roleName] || roleName}
              disabled
            />
            <Input
              label="Unit Kerja"
              value={user?.unit?.nama_unit || '-'}
              disabled
            />
            <div className={pageStyles.muted}>
              Login terakhir: {formatDateTime(user?.last_login)}
            </div>
            <div className={pageStyles.rowGap}>
              <Button type="submit" loading={savingName}>
                <UserCheck size={16} /> Simpan Profil
              </Button>
            </div>
          </form>
        </Card>

        <div className={pageStyles.stack}>
          <div id="ubah-kata-sandi">
            <Card title="Ubah Kata Sandi" subtitle={PASSWORD_REQUIREMENT_TEXT}>
              <form onSubmit={handleChangePassword} className={pageStyles.stack}>
                <Input
                  label="Kata Sandi Saat Ini"
                  type="password"
                  value={currentPassword}
                  onChange={(e) => setCurrentPassword(e.target.value)}
                  required
                />
                <Input
                  label="Kata Sandi Baru"
                  type="password"
                  hint={PASSWORD_REQUIREMENT_TEXT}
                  error={newPassword ? newPasswordValidation.message : ''}
                  value={newPassword}
                  onChange={(e) => setNewPassword(e.target.value)}
                  required
                />
                <Input
                  label="Konfirmasi Kata Sandi Baru"
                  type="password"
                  error={confirmPasswordError}
                  value={confirmPassword}
                  onChange={(e) => setConfirmPassword(e.target.value)}
                  required
                />
                <div>
                  <Button type="submit" loading={savingPass}>
                    <KeyRound size={16} /> Perbarui Kata Sandi
                  </Button>
                </div>
              </form>
            </Card>
          </div>

          <Card
            title="Keamanan Sesi"
            subtitle="Akhiri semua sesi aktif pada perangkat lain"
          >
            <div className={pageStyles.rowBetween}>
              <div className={pageStyles.rowGap}>
                <ShieldCheck size={18} style={{ color: 'var(--color-primary)' }} />
                <span className={pageStyles.muted}>
                  Cabut seluruh refresh token aktif Anda.
                </span>
              </div>
              <Button
                variant="danger"
                size="sm"
                loading={loggingOutAll}
                onClick={() => setLogoutAllConfirmOpen(true)}
              >
                <LogOut size={15} /> Keluar Semua Sesi
              </Button>
            </div>
          </Card>
        </div>
      </div>

      <ConfirmDialog
        open={logoutAllConfirmOpen}
        onClose={() => setLogoutAllConfirmOpen(false)}
        onConfirm={handleLogoutAll}
        loading={loggingOutAll}
        title="Keluar dari Semua Sesi"
        message="Semua sesi aktif di perangkat lain akan diakhiri dan Anda perlu masuk kembali. Lanjutkan?"
        confirmLabel="Ya, Akhiri Semua Sesi"
      />
    </div>
  )
}
