import { useState } from 'react'
import {
  User,
  Bell,
  AlertTriangle,
  Download,
  ChevronRight,
  Info,
  Check,
  Eye,
  EyeOff,
  Save,
} from 'lucide-react'
import { useAuth } from '../context/AuthContext'

const API = '/api/v1/auth'

type Tab = 'profile' | 'notifications' | 'thresholds' | 'export'

interface NotifPrefs {
  critical_alerts: boolean
  warning_alerts: boolean
  daily_summary: boolean
  weekly_report: boolean
  recommended_actions: boolean
}

interface Thresholds {
  soil_moisture_min: number
  temperature_max: number
  humidity_min: number
  humidity_max: number
  light_min: number
}

function Toggle({ checked, onChange }: { checked: boolean; onChange: () => void }) {
  return (
    <button
      type="button"
      onClick={onChange}
      className={`relative inline-flex h-6 w-11 items-center rounded-full transition-colors focus:outline-none ${
        checked ? 'bg-green-600' : 'bg-gray-200'
      }`}
    >
      <span
        className={`inline-block h-4 w-4 transform rounded-full bg-white shadow transition-transform ${
          checked ? 'translate-x-6' : 'translate-x-1'
        }`}
      />
    </button>
  )
}

function InfoIcon({ title }: { title: string }) {
  return (
    <div className="relative group cursor-help">
      <Info className="w-4 h-4 text-gray-400" />
      <div className="absolute right-0 bottom-6 w-48 bg-gray-800 text-white text-xs rounded-lg px-3 py-2 opacity-0 group-hover:opacity-100 pointer-events-none transition-opacity z-10">
        {title}
      </div>
    </div>
  )
}

export default function Settings() {
  const { user, token, updateUser } = useAuth()
  const [activeTab, setActiveTab] = useState<Tab>('profile')
  const [saved, setSaved] = useState(false)
  const [error, setError] = useState('')

  const [name, setName] = useState(user?.name ?? '')
  const [email, setEmail] = useState(user?.email ?? '')
  const [currentPassword, setCurrentPassword] = useState('')
  const [newPassword, setNewPassword] = useState('')
  const [showCurrent, setShowCurrent] = useState(false)
  const [showNew, setShowNew] = useState(false)

  const [notifs, setNotifs] = useState<NotifPrefs>({
    critical_alerts: true,
    warning_alerts: true,
    daily_summary: true,
    weekly_report: true,
    recommended_actions: true,
    ...(user?.notifications as Partial<NotifPrefs>),
  })

  const [thresholds, setThresholds] = useState<Thresholds>({
    soil_moisture_min: 30,
    temperature_max: 35,
    humidity_min: 40,
    humidity_max: 80,
    light_min: 20,
    ...(user?.thresholds as Partial<Thresholds>),
  })

  const [exportFormat, setExportFormat] = useState('csv')
  const [exportRange, setExportRange] = useState('7')
  const [exporting, setExporting] = useState(false)
  const [exportError, setExportError] = useState('')

  const handleExport = async () => {
    setExportError('')
    setExporting(true)
    try {
      const url = `/api/v1/sensors/export?format=${exportFormat}&days=${exportRange}`
      const r = await fetch(url)
      if (!r.ok) {
        const d = await r.json().catch(() => ({}))
        throw new Error(d.detail || `Server error ${r.status}`)
      }
      const blob = await r.blob()
      const filename = `greenhouse_${exportRange}days.${exportFormat}`
      const a = document.createElement('a')
      a.href = URL.createObjectURL(blob)
      a.download = filename
      a.click()
      URL.revokeObjectURL(a.href)
    } catch (e: any) {
      setExportError(e.message || 'Export failed')
    } finally {
      setExporting(false)
    }
  }

  const authHeaders = {
    'Content-Type': 'application/json',
    Authorization: `Bearer ${token}`,
  }

  const showSuccess = () => {
    setSaved(true)
    setTimeout(() => setSaved(false), 3000)
  }

  const handleSaveProfile = async () => {
    setError('')
    try {
      const r = await fetch(`${API}/me`, {
        method: 'PUT',
        headers: authHeaders,
        body: JSON.stringify({ name, email }),
      })
      if (!r.ok) { const d = await r.json(); throw new Error(d.detail || 'Failed to update profile') }
      const updated = await r.json()
      updateUser(updated)
      if (currentPassword && newPassword) {
        const r2 = await fetch(`${API}/me/password`, {
          method: 'PUT',
          headers: authHeaders,
          body: JSON.stringify({ current_password: currentPassword, new_password: newPassword }),
        })
        if (!r2.ok) { const d2 = await r2.json(); throw new Error(d2.detail || 'Failed to change password') }
        setCurrentPassword(''); setNewPassword('')
      }
      showSuccess()
    } catch (e: any) { setError(e.message) }
  }

  const handleSaveNotifs = async () => {
    setError('')
    try {
      const r = await fetch(`${API}/me/notifications`, { method: 'PUT', headers: authHeaders, body: JSON.stringify(notifs) })
      if (!r.ok) throw new Error('Failed to save notification preferences')
      updateUser({ notifications: notifs as unknown as Record<string, boolean> })
      showSuccess()
    } catch (e: any) { setError(e.message) }
  }

  const handleSaveThresholds = async () => {
    setError('')
    try {
      const r = await fetch(`${API}/me/thresholds`, { method: 'PUT', headers: authHeaders, body: JSON.stringify(thresholds) })
      if (!r.ok) throw new Error('Failed to save thresholds')
      updateUser({ thresholds: thresholds as unknown as Record<string, number> })
      showSuccess()
    } catch (e: any) { setError(e.message) }
  }

  const tabs: { id: Tab; label: string; icon: React.ComponentType<{ className?: string }> }[] = [
    { id: 'profile', label: 'Profile Settings', icon: User },
    { id: 'notifications', label: 'Notification Settings', icon: Bell },
    { id: 'thresholds', label: 'Alert Thresholds', icon: AlertTriangle },
    { id: 'export', label: 'Data Export', icon: Download },
  ]

  return (
    <div className="space-y-6">
      <div><h1 className="text-3xl font-bold text-gray-900">Settings</h1></div>

      <div className="flex gap-6 min-h-[520px]">
        {/* Sidebar */}
        <div className="w-56 shrink-0 bg-white rounded-xl shadow-sm border border-gray-200 p-2 h-fit">
          {tabs.map(tab => {
            const Icon = tab.icon
            const isActive = activeTab === tab.id
            return (
              <button
                key={tab.id}
                onClick={() => { setActiveTab(tab.id); setError('') }}
                className={`w-full flex items-center justify-between gap-3 px-4 py-3 rounded-lg text-sm font-medium transition-colors text-left ${
                  isActive ? 'bg-green-50 text-green-800' : 'text-gray-600 hover:bg-gray-50'
                }`}
              >
                <span className="flex items-center gap-3"><Icon className="w-4 h-4" />{tab.label}</span>
                {isActive && <ChevronRight className="w-4 h-4" />}
              </button>
            )
          })}
        </div>

        {/* Panel */}
        <div className="flex-1 bg-white rounded-xl shadow-sm border border-gray-200 flex flex-col">
          <div className="flex-1 p-8">
            {error && (
              <div className="mb-4 px-4 py-3 bg-red-50 border border-red-200 text-red-700 rounded-lg text-sm">{error}</div>
            )}

            {activeTab === 'profile' && (
              <div className="space-y-6 max-w-lg">
                <h2 className="text-lg font-semibold text-gray-900">Profile Settings</h2>
                <div className="space-y-4">
                  <div>
                    <label className="block text-sm font-medium text-gray-700 mb-1.5">Full name</label>
                    <input type="text" value={name} onChange={e => setName(e.target.value)} className="w-full px-4 py-2.5 border border-gray-300 rounded-lg text-sm focus:ring-2 focus:ring-green-500 focus:border-transparent outline-none" />
                  </div>
                  <div>
                    <label className="block text-sm font-medium text-gray-700 mb-1.5">Email address</label>
                    <input type="email" value={email} onChange={e => setEmail(e.target.value)} className="w-full px-4 py-2.5 border border-gray-300 rounded-lg text-sm focus:ring-2 focus:ring-green-500 focus:border-transparent outline-none" />
                  </div>
                </div>
                <div className="border-t border-gray-100 pt-5">
                  <h3 className="text-sm font-semibold text-gray-900 mb-4">Change Password</h3>
                  <div className="space-y-4">
                    <div>
                      <label className="block text-sm font-medium text-gray-700 mb-1.5">Current password</label>
                      <div className="relative">
                        <input type={showCurrent ? 'text' : 'password'} value={currentPassword} onChange={e => setCurrentPassword(e.target.value)} placeholder="Leave blank to keep current" className="w-full px-4 py-2.5 pr-10 border border-gray-300 rounded-lg text-sm focus:ring-2 focus:ring-green-500 focus:border-transparent outline-none" />
                        <button type="button" onClick={() => setShowCurrent(p => !p)} className="absolute right-3 top-1/2 -translate-y-1/2 text-gray-400">{showCurrent ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}</button>
                      </div>
                    </div>
                    <div>
                      <label className="block text-sm font-medium text-gray-700 mb-1.5">New password</label>
                      <div className="relative">
                        <input type={showNew ? 'text' : 'password'} value={newPassword} onChange={e => setNewPassword(e.target.value)} placeholder="Min. 6 characters" className="w-full px-4 py-2.5 pr-10 border border-gray-300 rounded-lg text-sm focus:ring-2 focus:ring-green-500 focus:border-transparent outline-none" />
                        <button type="button" onClick={() => setShowNew(p => !p)} className="absolute right-3 top-1/2 -translate-y-1/2 text-gray-400">{showNew ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}</button>
                      </div>
                    </div>
                  </div>
                </div>
              </div>
            )}

            {activeTab === 'notifications' && (
              <div className="max-w-lg space-y-2">
                <h2 className="text-lg font-semibold text-gray-900 mb-6">Notification Preferences</h2>
                {([
                  { key: 'critical_alerts' as keyof NotifPrefs, label: 'Critical Alerts', desc: 'Receive alerts for urgent issues' },
                  { key: 'warning_alerts' as keyof NotifPrefs, label: 'Warning Alerts', desc: 'Receive alerts when values approach critical limits' },
                  { key: 'daily_summary' as keyof NotifPrefs, label: 'Daily Summary', desc: 'Receive daily plant health summary' },
                  { key: 'weekly_report' as keyof NotifPrefs, label: 'Weekly Report', desc: 'Receive weekly detailed environmental report' },
                  { key: 'recommended_actions' as keyof NotifPrefs, label: 'Recommended Actions', desc: 'Receive recommendations and tips' },
                ]).map(item => (
                  <div key={item.key} className="flex items-center justify-between py-4 border-b border-gray-50 last:border-none">
                    <div className="flex items-start gap-3">
                      <Toggle checked={notifs[item.key]} onChange={() => setNotifs(p => ({ ...p, [item.key]: !p[item.key] }))} />
                      <div>
                        <p className="text-sm font-semibold text-gray-900">{item.label}</p>
                        <p className="text-xs text-gray-500 mt-0.5">{item.desc}</p>
                      </div>
                    </div>
                    <InfoIcon title={item.desc} />
                  </div>
                ))}
              </div>
            )}

            {activeTab === 'thresholds' && (
              <div className="max-w-lg space-y-5">
                <h2 className="text-lg font-semibold text-gray-900">Alert Thresholds</h2>
                <p className="text-sm text-gray-500">Set the values at which alerts are triggered.</p>
                {([
                  { key: 'soil_moisture_min' as keyof Thresholds, label: 'Soil Moisture Min (%)', min: 0, max: 100 },
                  { key: 'temperature_max' as keyof Thresholds, label: 'Temperature Max (°C)', min: 0, max: 60 },
                  { key: 'humidity_min' as keyof Thresholds, label: 'Humidity Min (%)', min: 0, max: 100 },
                  { key: 'humidity_max' as keyof Thresholds, label: 'Humidity Max (%)', min: 0, max: 100 },
                  { key: 'light_min' as keyof Thresholds, label: 'Light Level Min (%)', min: 0, max: 100 },
                ]).map(item => (
                  <div key={item.key}>
                    <div className="flex justify-between mb-1.5">
                      <label className="text-sm font-medium text-gray-700">{item.label}</label>
                      <span className="text-sm font-semibold text-green-700">{thresholds[item.key]}</span>
                    </div>
                    <input type="range" min={item.min} max={item.max} value={thresholds[item.key]} onChange={e => setThresholds(p => ({ ...p, [item.key]: Number(e.target.value) }))} className="w-full accent-green-600" />
                    <div className="flex justify-between text-xs text-gray-400 mt-0.5"><span>{item.min}</span><span>{item.max}</span></div>
                  </div>
                ))}
              </div>
            )}

            {activeTab === 'export' && (
              <div className="max-w-lg space-y-6">
                <h2 className="text-lg font-semibold text-gray-900">Data Export</h2>
                <p className="text-sm text-gray-500">Download your greenhouse sensor data.</p>

                {exportError && (
                  <div className="px-4 py-3 bg-red-50 border border-red-200 text-red-700 rounded-lg text-sm">{exportError}</div>
                )}

                <div>
                  <label className="block text-sm font-medium text-gray-700 mb-1.5">Export format</label>
                  <select value={exportFormat} onChange={e => setExportFormat(e.target.value)} className="w-full px-4 py-2.5 border border-gray-300 rounded-lg text-sm focus:ring-2 focus:ring-green-500 outline-none">
                    <option value="csv">CSV</option>
                    <option value="json">JSON</option>
                  </select>
                </div>
                <div>
                  <label className="block text-sm font-medium text-gray-700 mb-1.5">Date range</label>
                  <select value={exportRange} onChange={e => setExportRange(e.target.value)} className="w-full px-4 py-2.5 border border-gray-300 rounded-lg text-sm focus:ring-2 focus:ring-green-500 outline-none">
                    <option value="1">Last 24 hours</option>
                    <option value="7">Last 7 days</option>
                    <option value="30">Last 30 days</option>
                    <option value="all">All data</option>
                  </select>
                </div>
                <button
                  onClick={handleExport}
                  disabled={exporting}
                  className="flex items-center gap-2 px-6 py-2.5 bg-green-600 hover:bg-green-700 disabled:opacity-60 disabled:cursor-not-allowed text-white rounded-lg text-sm font-medium transition-colors"
                >
                  <Download className="w-4 h-4" />
                  {exporting ? 'Preparing download…' : `Download ${exportFormat.toUpperCase()}`}
                </button>
              </div>
            )}
          </div>

          {activeTab !== 'export' && (
            <div className="flex items-center justify-end gap-3 px-8 py-5 border-t border-gray-100">
              {saved && (
                <span className="flex items-center gap-1.5 text-sm text-green-600 font-medium">
                  <Check className="w-4 h-4" /> Saved!
                </span>
              )}
              <button
                onClick={() => {
                  if (activeTab === 'profile') { setName(user?.name ?? ''); setEmail(user?.email ?? ''); setCurrentPassword(''); setNewPassword('') }
                  if (activeTab === 'notifications') setNotifs({ critical_alerts: true, warning_alerts: true, daily_summary: true, weekly_report: true, recommended_actions: true, ...(user?.notifications as Partial<NotifPrefs>) })
                  if (activeTab === 'thresholds') setThresholds({ soil_moisture_min: 30, temperature_max: 35, humidity_min: 40, humidity_max: 80, light_min: 20, ...(user?.thresholds as Partial<Thresholds>) })
                  setError('')
                }}
                className="px-5 py-2.5 border border-gray-300 text-gray-700 rounded-lg text-sm hover:bg-gray-50 transition-colors"
              >
                Cancel
              </button>
              <button
                onClick={() => {
                  if (activeTab === 'profile') handleSaveProfile()
                  if (activeTab === 'notifications') handleSaveNotifs()
                  if (activeTab === 'thresholds') handleSaveThresholds()
                }}
                className="flex items-center gap-2 px-5 py-2.5 bg-green-700 hover:bg-green-800 text-white rounded-lg text-sm font-medium transition-colors"
              >
                <Save className="w-4 h-4" /> Save
              </button>
            </div>
          )}
        </div>
      </div>
    </div>
  )
}
