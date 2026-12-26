import { useCallback, useEffect, useState } from 'react'
import { Save } from 'lucide-react'
import { settingService } from '@/services/api'
import { AlertBanner, LoadingSpinner, useToast } from '@/components/feedback'
import { Button, Card, Input } from '@/components/ui'
import pageStyles from '@/styles/page.module.css'

const DEFAULT_POLICY = {
  standard_daily_minutes: 480,
  max_daily_minutes: 1440,
  allow_future_worklog_days: 0,
}

export default function SettingsPage() {
  const toast = useToast()
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [savingPolicy, setSavingPolicy] = useState(false)

  const [policy, setPolicy] = useState(DEFAULT_POLICY)

  const loadSettings = useCallback(async () => {
    setLoading(true)
    setError('')
    try {
      const settingsMap = await settingService.getAll()
      const value = settingsMap?.work_hours_policy?.value
      if (value) {
        setPolicy({
          standard_daily_minutes: value.standard_daily_minutes ?? DEFAULT_POLICY.standard_daily_minutes,
          max_daily_minutes: value.max_daily_minutes ?? DEFAULT_POLICY.max_daily_minutes,
          allow_future_worklog_days:
            value.allow_future_worklog_days ?? DEFAULT_POLICY.allow_future_worklog_days,
        })
      }
    } catch (err) {
      setError(err.userMessage || 'Gagal memuat pengaturan sistem')
    } finally {
      setLoading(false)
    }
  }, [])

  useEffect(() => {
    const id = setTimeout(loadSettings, 0)
    return () => clearTimeout(id)
  }, [loadSettings])

  const handleSavePolicy = async (e) => {
    e.preventDefault()

    const normalMinutes = Number(policy.standard_daily_minutes)
    const maxMinutes = Number(policy.max_daily_minutes)
    const futureDays = Number(policy.allow_future_worklog_days)

    if (normalMinutes > maxMinutes) {
      toast.error('Jam kerja normal tidak boleh lebih besar dari batas maksimal harian.')
      return
    }

    setSavingPolicy(true)
    try {
      await settingService.updateWorkHoursPolicy({
        standard_daily_minutes: normalMinutes,
        max_daily_minutes: maxMinutes,
        // Kompatibilitas transisi: backend lama masih menerima field ini.
        // Nilai disamakan dengan jam normal (ambang peringatan).
        warn_over_minutes: normalMinutes,
        allow_future_worklog_days: futureDays,
      })
      toast.success('Kebijakan jam kerja berhasil diperbarui')
      await loadSettings()
    } catch (err) {
      toast.error(err.userMessage || 'Gagal menyimpan kebijakan jam kerja')
    } finally {
      setSavingPolicy(false)
    }
  }

  if (loading) return <LoadingSpinner label="Memuat pengaturan sistem..." />
  if (error) return <AlertBanner message={error} onRetry={loadSettings} />

  return (
    <div className={pageStyles.page}>
      <div className={pageStyles.pageHeader}>
        <div>
          <h1 className={pageStyles.pageTitle}>Pengaturan Sistem</h1>
          <p className={pageStyles.pageSubtitle}>
            Atur batas jam kerja harian untuk pencatatan worklog.
          </p>
        </div>
      </div>

      <div className={pageStyles.grid2}>
        <Card
          title="Kebijakan Jam Kerja Harian"
          subtitle="Pengaturan ini berlaku untuk worklog manual dan timer."
        >
          <form onSubmit={handleSavePolicy} className={pageStyles.stack}>
            <Input
              label="Jam Kerja Normal per Hari (menit)"
              type="number"
              min={60}
              max={1440}
              value={policy.standard_daily_minutes}
              onChange={(e) =>
                setPolicy((p) => ({ ...p, standard_daily_minutes: e.target.value }))
              }
              hint="Contoh: 480 menit (8 jam). Jika total worklog harian melewatinya, sistem memberi peringatan."
              required
            />
            <Input
              label="Batas Maksimal Harian (menit)"
              type="number"
              min={60}
              max={1440}
              value={policy.max_daily_minutes}
              onChange={(e) =>
                setPolicy((p) => ({ ...p, max_daily_minutes: e.target.value }))
              }
              hint="Worklog ditolak jika total harian melewatinya. Contoh: 1440 menit."
              required
            />
            <Input
              label="Izinkan Worklog Sampai (Hari ke Depan)"
              type="number"
              min={0}
              max={30}
              value={policy.allow_future_worklog_days}
              onChange={(e) =>
                setPolicy((p) => ({ ...p, allow_future_worklog_days: e.target.value }))
              }
              hint="0 berarti hanya tanggal hari ini. 1 berarti sampai besok."
              required
            />
            <div>
              <Button type="submit" loading={savingPolicy}>
                <Save size={15} /> Simpan Kebijakan
              </Button>
            </div>
          </form>
        </Card>
      </div>
    </div>
  )
}
