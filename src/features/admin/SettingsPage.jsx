import { useCallback, useEffect, useState } from 'react'
import { Save } from 'lucide-react'
import { settingService, workspaceService } from '@/services/api'
import { PERMISSION_LABELS } from '@/constants/permissions'
import { ROLE_LABELS } from '@/constants/roles'
import { AlertBanner, LoadingSpinner, useToast } from '@/components/feedback'
import { Badge, Button, Card, Input } from '@/components/ui'
import pageStyles from '@/styles/page.module.css'

export default function SettingsPage() {
  const toast = useToast()
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [savingPolicy, setSavingPolicy] = useState(false)

  const [workspaces, setWorkspaces] = useState([])
  const [policy, setPolicy] = useState({
    standard_daily_minutes: 480,
    max_daily_minutes: 1440,
    warn_over_minutes: 480,
    allow_future_worklog_days: 0,
  })
  const [rolePerms, setRolePerms] = useState({})

  const loadSettings = useCallback(async () => {
    setLoading(true)
    setError('')
    try {
      const [settingsMap, wsList] = await Promise.all([
        settingService.getAll(),
        workspaceService.list(),
      ])
      setWorkspaces(wsList || [])
      if (settingsMap?.work_hours_policy?.value) {
        setPolicy(settingsMap.work_hours_policy.value)
      }
      if (settingsMap?.role_permissions?.value) {
        setRolePerms(settingsMap.role_permissions.value)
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
    setSavingPolicy(true)
    try {
      await settingService.updateWorkHoursPolicy({
        standard_daily_minutes: Number(policy.standard_daily_minutes),
        max_daily_minutes: Number(policy.max_daily_minutes),
        warn_over_minutes: Number(policy.warn_over_minutes),
        allow_future_worklog_days: Number(policy.allow_future_worklog_days),
      })
      toast.success('Kebijakan jam kerja berhasil diperbarui')
    } catch (err) {
      toast.error(err.userMessage)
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
            Konfigurasi validasi jam kerja harian, workspace organisasi, dan matriks hak akses.
          </p>
        </div>
      </div>

      <div className={pageStyles.grid2}>
        <Card
          title="Kebijakan Jam Kerja Harian"
          subtitle="Batas peringatan dan maksimal pengisian worklog per hari"
        >
          <form onSubmit={handleSavePolicy} className={pageStyles.stack}>
            <Input
              label="Standar Harian (menit)"
              type="number"
              min={60}
              max={1440}
              value={policy.standard_daily_minutes}
              onChange={(e) =>
                setPolicy((p) => ({ ...p, standard_daily_minutes: e.target.value }))
              }
              required
            />
            <Input
              label="Batas Peringatan Lembur (menit)"
              type="number"
              min={60}
              max={1440}
              value={policy.warn_over_minutes}
              onChange={(e) =>
                setPolicy((p) => ({ ...p, warn_over_minutes: e.target.value }))
              }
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
              required
            />
            <Input
              label="Toleransi Hari Masa Depan (hari)"
              type="number"
              min={0}
              max={30}
              value={policy.allow_future_worklog_days}
              onChange={(e) =>
                setPolicy((p) => ({ ...p, allow_future_worklog_days: e.target.value }))
              }
              required
            />
            <div>
              <Button type="submit" loading={savingPolicy}>
                <Save size={15} /> Simpan Kebijakan
              </Button>
            </div>
          </form>
        </Card>

        <div className={pageStyles.stack}>
          <Card title="Workspace Organisasi">
            <div className={pageStyles.stack}>
              {workspaces.map((ws) => (
                <div
                  key={ws.id}
                  style={{
                    padding: 'var(--space-3)',
                    borderRadius: 'var(--radius-md)',
                    backgroundColor: 'var(--color-background)',
                  }}
                >
                  <div className={pageStyles.rowBetween}>
                    <strong>{ws.name}</strong>
                    <Badge tone="primary" soft>{ws.code}</Badge>
                  </div>
                  <p className={pageStyles.muted}>{ws.description}</p>
                </div>
              ))}
            </div>
          </Card>

          <Card title="Matriks Hak Akses Role" subtitle="Ringkasan hak akses tiap role">
            <div className={pageStyles.stack}>
              {Object.entries(rolePerms).map(([roleKey, perms]) => (
                <div key={roleKey}>
                  <strong style={{ display: 'block', marginBottom: 6 }}>
                    {ROLE_LABELS[roleKey] || roleKey.replaceAll('_', ' ')}
                  </strong>
                  <div className={pageStyles.rowGap} style={{ flexWrap: 'wrap' }}>
                    {(Array.isArray(perms) ? perms : []).map((perm) => (
                      <Badge key={perm} tone="neutral" soft>
                        {PERMISSION_LABELS[perm] || perm.replace(/[:_]/g, ' ')}
                      </Badge>
                    ))}
                  </div>
                </div>
              ))}
            </div>
          </Card>
        </div>
      </div>
    </div>
  )
}
