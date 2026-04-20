import { useState } from 'react'
import { useCorrelations, useAnomaliesML, useLearnedThresholds, useBehaviorClusters } from '../hooks/useGreenhouse'
import {
  BarChart, Bar, XAxis, YAxis, CartesianGrid, Tooltip, ResponsiveContainer,
  Cell,
} from 'recharts'
import { AlertTriangle, Activity, GitBranch, SlidersHorizontal, Info } from 'lucide-react'

// ── Helpers ──────────────────────────────────────────────────────────────────

function corrColor(v: number): string {
  const abs = Math.abs(v)
  if (abs >= 0.7) return v > 0 ? '#16a34a' : '#dc2626'
  if (abs >= 0.4) return v > 0 ? '#65a30d' : '#f97316'
  return '#94a3b8'
}

function corrBg(v: number): string {
  const abs = Math.abs(v)
  if (abs >= 0.7) return v > 0 ? '#dcfce7' : '#fee2e2'
  if (abs >= 0.4) return v > 0 ? '#f0fdf4' : '#fff7ed'
  return '#f8fafc'
}

const SENSOR_LABELS: Record<string, string> = {
  soilMoisture: 'Soil Moist.',
  soilMoisture_pct: 'Soil Moist.',
  temperature: 'Temp',
  humidity: 'Humidity',
  lightPercent: 'Light',
  soilTemperature: 'Soil Temp',
}

const SENSORS = ['soilMoisture', 'temperature', 'humidity', 'soilTemperature']

// ── Sub-components ────────────────────────────────────────────────────────────

function SectionTitle({ icon: Icon, title, subtitle }: { icon: any; title: string; subtitle?: string }) {
  return (
    <div className="flex items-start gap-3 mb-4">
      <div className="w-9 h-9 rounded-lg bg-green-50 flex items-center justify-center flex-shrink-0">
        <Icon className="w-5 h-5 text-green-600" />
      </div>
      <div>
        <h2 className="text-base font-semibold text-gray-900">{title}</h2>
        {subtitle && <p className="text-sm text-gray-500 mt-0.5">{subtitle}</p>}
      </div>
    </div>
  )
}

function Card({ children, className = '' }: { children: React.ReactNode; className?: string }) {
  return (
    <div className={`bg-white rounded-xl border border-gray-200 p-5 shadow-sm ${className}`}>
      {children}
    </div>
  )
}

function LoadingCard({ lines = 3 }: { lines?: number }) {
  return (
    <div className="animate-pulse space-y-3">
      {Array.from({ length: lines }).map((_, i) => (
        <div key={i} className="h-4 bg-gray-100 rounded w-full" />
      ))}
    </div>
  )
}

// ── 1. Correlation Heatmap ─────────────────────────────────────────────────

function CorrelationHeatmap({ period }: { period: string }) {
  const { data, isLoading, error } = useCorrelations(period)

  if (isLoading) return <LoadingCard lines={6} />
  if (error || !data) return <p className="text-sm text-red-500">Failed to load correlations.</p>

  // Build matrix from flat dict { "soilMoisture_vs_temperature": 0.43, ... }
  const corrs = (data as any).correlations ?? data
  const matrix: Record<string, Record<string, number>> = {}
  SENSORS.forEach(a => { matrix[a] = {}; SENSORS.forEach(b => { matrix[a][b] = a === b ? 1 : 0 }) })
  Object.entries(corrs as Record<string, number>).forEach(([key, val]) => {
    const parts = key.split('_vs_')
    if (parts.length === 2) {
      const [s1, s2] = parts
      if (matrix[s1] && matrix[s2] !== undefined) {
        matrix[s1][s2] = val as number
        matrix[s2][s1] = val as number
      }
    }
  })

  return (
    <div className="overflow-x-auto">
      <table className="w-full text-sm border-separate border-spacing-1">
        <thead>
          <tr>
            <th className="w-24" />
            {SENSORS.map(s => (
              <th key={s} className="text-center font-medium text-gray-500 text-xs pb-1">
                {SENSOR_LABELS[s] ?? s}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {SENSORS.map(row => (
            <tr key={row}>
              <td className="text-xs font-medium text-gray-500 pr-2 text-right leading-none py-1">
                {SENSOR_LABELS[row] ?? row}
              </td>
              {SENSORS.map(col => {
                const val = matrix[row]?.[col] ?? 0
                return (
                  <td
                    key={col}
                    title={`${row} vs ${col}: ${val.toFixed(3)}`}
                    style={{ backgroundColor: corrBg(val), color: corrColor(val) }}
                    className="text-center font-semibold rounded py-2 px-1 min-w-[60px] text-xs cursor-default select-none"
                  >
                    {val.toFixed(2)}
                  </td>
                )
              })}
            </tr>
          ))}
        </tbody>
      </table>
      <div className="flex gap-4 mt-3 text-xs text-gray-500">
        <span className="flex items-center gap-1"><span className="w-3 h-3 rounded inline-block bg-green-200" /> Strong positive</span>
        <span className="flex items-center gap-1"><span className="w-3 h-3 rounded inline-block bg-red-200" /> Strong negative</span>
        <span className="flex items-center gap-1"><span className="w-3 h-3 rounded inline-block bg-slate-100" /> Weak</span>
      </div>
    </div>
  )
}

// ── 2. ML Anomaly Detection ────────────────────────────────────────────────

function AnomalyDetection({ hours }: { hours: number }) {
  const { data, isLoading, error } = useAnomaliesML(hours)

  if (isLoading) return <LoadingCard lines={5} />
  if (error || !data) return <p className="text-sm text-red-500">Failed to load anomaly data.</p>

  const d = data as any
  const anomalies: any[] = d.anomalies ?? []
  const rate: number = d.anomaly_rate_pct ?? 0

  const rateColor = rate < 3 ? 'text-green-600' : rate < 8 ? 'text-amber-600' : 'text-red-600'
  const rateBg    = rate < 3 ? 'bg-green-50'   : rate < 8 ? 'bg-amber-50'    : 'bg-red-50'

  return (
    <div className="space-y-4">
      {/* KPI row */}
      <div className="grid grid-cols-3 gap-3">
        <div className={`rounded-lg p-3 text-center ${rateBg}`}>
          <p className={`text-2xl font-bold ${rateColor}`}>{rate}%</p>
          <p className="text-xs text-gray-500 mt-0.5">Anomaly Rate</p>
        </div>
        <div className="rounded-lg p-3 text-center bg-gray-50">
          <p className="text-2xl font-bold text-gray-800">{d.anomaly_count ?? 0}</p>
          <p className="text-xs text-gray-500 mt-0.5">Anomalous Readings</p>
        </div>
        <div className="rounded-lg p-3 text-center bg-gray-50">
          <p className="text-2xl font-bold text-gray-800">{d.total_checked ?? 0}</p>
          <p className="text-xs text-gray-500 mt-0.5">Total Checked</p>
        </div>
      </div>

      <p className="text-sm text-gray-600 italic">{d.summary}</p>

      {/* Top anomalies table */}
      {anomalies.length > 0 ? (
        <div className="overflow-x-auto">
          <table className="w-full text-xs">
            <thead>
              <tr className="border-b border-gray-100">
                <th className="text-left py-2 text-gray-500 font-medium">Timestamp</th>
                <th className="text-right py-2 text-gray-500 font-medium">Soil M %</th>
                <th className="text-right py-2 text-gray-500 font-medium">Temp °C</th>
                <th className="text-right py-2 text-gray-500 font-medium">Humidity %</th>
                <th className="text-left py-2 text-gray-500 font-medium pl-3">Flagged Sensors</th>
              </tr>
            </thead>
            <tbody>
              {anomalies.slice(0, 8).map((a, i) => (
                <tr key={i} className="border-b border-gray-50 hover:bg-red-50/30">
                  <td className="py-1.5 text-gray-600">
                    {new Date(a.timestamp).toLocaleString('en-US', { month:'short', day:'numeric', hour:'2-digit', minute:'2-digit' })}
                  </td>
                  <td className="py-1.5 text-right text-gray-800">{a.soilMoisture}</td>
                  <td className="py-1.5 text-right text-gray-800">{a.temperature}</td>
                  <td className="py-1.5 text-right text-gray-800">{a.humidity}</td>
                  <td className="py-1.5 pl-3 text-red-600">{(a.sensors_flagged ?? []).join('; ')}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      ) : (
        <div className="rounded-lg bg-green-50 border border-green-100 p-4 text-center">
          <p className="text-green-700 font-medium text-sm">No anomalies detected in this period</p>
          <p className="text-green-600 text-xs mt-1">System is operating within learned normal ranges</p>
        </div>
      )}
    </div>
  )
}

// ── 3. ML-Learned Thresholds ───────────────────────────────────────────────

function LearnedThresholds() {
  const { data, isLoading, error } = useLearnedThresholds()

  if (isLoading) return <LoadingCard lines={5} />
  if (error || !data) return <p className="text-sm text-red-500">Failed to load thresholds.</p>

  const thresholds = (data as any).thresholds ?? {}
  const method = (data as any).method ?? ''

  const hardcoded: Record<string, string> = {
    soilMoisture_pct: 'Soil < 1200 ADC (arbitrary)',
    temperature:      'Temp > 30°C (arbitrary)',
    humidity:         'Humidity > 80% (arbitrary)',
    lightPercent:     'No alert defined',
    soilTemperature:  'No alert defined',
  }

  return (
    <div className="space-y-4">
      <div className="flex items-center gap-2 rounded-lg bg-blue-50 border border-blue-100 px-3 py-2">
        <Info className="w-4 h-4 text-blue-500 flex-shrink-0" />
        <p className="text-xs text-blue-700">{method}</p>
      </div>
      <div className="overflow-x-auto">
        <table className="w-full text-xs">
          <thead>
            <tr className="border-b border-gray-100">
              <th className="text-left py-2 text-gray-500 font-medium">Sensor</th>
              <th className="text-center py-2 text-gray-500 font-medium">ML Normal Range</th>
              <th className="text-center py-2 text-gray-500 font-medium">Critical Bounds</th>
              <th className="text-left py-2 text-gray-500 font-medium pl-3">vs Hard-coded Rule</th>
            </tr>
          </thead>
          <tbody>
            {Object.entries(thresholds).map(([key, t]: [string, any]) => (
              <tr key={key} className="border-b border-gray-50">
                <td className="py-2 font-medium text-gray-800">{t.label}</td>
                <td className="py-2 text-center">
                  <span className="inline-block bg-green-100 text-green-800 rounded px-2 py-0.5">
                    {t.lower} – {t.upper} {t.unit}
                  </span>
                </td>
                <td className="py-2 text-center">
                  <span className="inline-block bg-red-50 text-red-700 rounded px-2 py-0.5">
                    &lt;{t.critical_low} or &gt;{t.critical_high} {t.unit}
                  </span>
                </td>
                <td className="py-2 pl-3 text-gray-500 italic">{hardcoded[key] ?? '—'}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  )
}

// ── 4. Behavior Cluster Analysis ──────────────────────────────────────────

const HOUR_OPTS = [
  { label: '24h', value: 24 },
  { label: '7d', value: 168 },
  { label: '30d', value: 720 },
]

function BehaviorClusters({ hours }: { hours: number }) {
  const { data, isLoading, error } = useBehaviorClusters(hours)

  if (isLoading) return <LoadingCard lines={6} />
  if (error || !data) return <p className="text-sm text-red-500">Failed to load cluster data.</p>

  const d = data as any
  const dist: any[] = d.pattern_distribution ?? []
  const current: any = d.current_pattern
  const summary: string = d.summary ?? ''

  // Bar chart data
  const barData = dist.map(c => ({
    name: c.label,
    value: c.percentage,
    color: c.color,
  }))

  return (
    <div className="space-y-4">
      {/* Current state badge */}
      {current && (
        <div className="flex items-center gap-3 rounded-lg border p-3" style={{ borderColor: current.color + '40', backgroundColor: current.color + '12' }}>
          <span className="w-3 h-3 rounded-full flex-shrink-0" style={{ backgroundColor: current.color }} />
          <div>
            <p className="text-sm font-semibold text-gray-800">Current: {current.label}</p>
            <p className="text-xs text-gray-500 mt-0.5">{current.description}</p>
          </div>
        </div>
      )}

      <p className="text-xs text-gray-500 italic">{summary}</p>

      {/* Distribution bar chart */}
      <div>
        <p className="text-xs font-medium text-gray-500 mb-2">Pattern Distribution (%)</p>
        <ResponsiveContainer width="100%" height={160}>
          <BarChart data={barData} margin={{ top: 4, right: 4, left: -20, bottom: 4 }}>
            <CartesianGrid strokeDasharray="3 3" stroke="#f1f5f9" />
            <XAxis dataKey="name" tick={{ fontSize: 10 }} interval={0} />
            <YAxis tick={{ fontSize: 10 }} unit="%" />
            <Tooltip
              formatter={(v: any) => [`${v}%`, 'Time spent']}
              contentStyle={{ fontSize: 12, borderRadius: 8 }}
            />
            <Bar dataKey="value" radius={[4, 4, 0, 0]}>
              {barData.map((entry, i) => (
                <Cell key={i} fill={entry.color} />
              ))}
            </Bar>
          </BarChart>
        </ResponsiveContainer>
      </div>

      {/* Per-cluster sensor averages table */}
      {dist.length > 0 && (
        <div className="overflow-x-auto">
          <p className="text-xs font-medium text-gray-500 mb-2">Cluster Sensor Averages</p>
          <table className="w-full text-xs">
            <thead>
              <tr className="border-b border-gray-100">
                <th className="text-left py-1.5 text-gray-400">Cluster</th>
                <th className="text-right py-1.5 text-gray-400">Soil M%</th>
                <th className="text-right py-1.5 text-gray-400">Temp °C</th>
                <th className="text-right py-1.5 text-gray-400">Humidity%</th>
                <th className="text-right py-1.5 text-gray-400">Light%</th>
                <th className="text-right py-1.5 text-gray-400">Time%</th>
              </tr>
            </thead>
            <tbody>
              {dist.map((c, i) => (
                <tr key={i} className="border-b border-gray-50">
                  <td className="py-1.5 flex items-center gap-2">
                    <span className="w-2.5 h-2.5 rounded-full flex-shrink-0" style={{ backgroundColor: c.color }} />
                    <span className="font-medium text-gray-800">{c.label}</span>
                  </td>
                  <td className="py-1.5 text-right text-gray-700">{c.avg_soilMoisture}</td>
                  <td className="py-1.5 text-right text-gray-700">{c.avg_temperature}</td>
                  <td className="py-1.5 text-right text-gray-700">{c.avg_humidity}</td>
                  <td className="py-1.5 text-right text-gray-700">{c.avg_lightPercent}</td>
                  <td className="py-1.5 text-right">
                    <span className="inline-block rounded px-1.5 py-0.5 font-medium text-white text-xs" style={{ backgroundColor: c.color }}>
                      {c.percentage}%
                    </span>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  )
}

// ── Main Page ──────────────────────────────────────────────────────────────

const TAB_OPTS = ['All', 'Correlations', 'Anomalies', 'Clusters', 'Thresholds']

export default function Analytics() {
  const [activeTab, setActiveTab] = useState<string>('All')
  const [corrPeriod, setCorrPeriod] = useState('24h')
  const [anomalyHours, setAnomalyHours] = useState(48)
  const [clusterHours, setClusterHours] = useState(168)

  const showAll   = activeTab === 'All'

  return (
    <div className="p-6 space-y-6 max-w-7xl mx-auto">
      {/* Header */}
      <div>
        <h1 className="text-2xl font-bold text-gray-900">ML Analytics</h1>
        <p className="text-sm text-gray-500 mt-1">
          Machine-learning powered analysis — IsolationForest anomaly detection, K-Means behavior clustering, and data-learned thresholds.
        </p>
      </div>

      {/* Tab bar */}
      <div className="flex gap-1 bg-gray-100 rounded-lg p-1 w-fit">
        {TAB_OPTS.map(t => (
          <button
            key={t}
            onClick={() => setActiveTab(t)}
            className={`px-4 py-1.5 rounded-md text-sm font-medium transition-colors ${
              activeTab === t
                ? 'bg-white text-gray-900 shadow-sm'
                : 'text-gray-500 hover:text-gray-700'
            }`}
          >
            {t}
          </button>
        ))}
      </div>

      {/* ── Row 1: Correlation heatmap + Learned Thresholds ── */}
      {(showAll || activeTab === 'Correlations' || activeTab === 'Thresholds') && (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
          {(showAll || activeTab === 'Correlations') && (
            <Card>
              <div className="flex flex-wrap items-start justify-between gap-4 mb-4">
                <SectionTitle
                  icon={GitBranch}
                  title="Sensor Correlation Matrix"
                  subtitle="Pearson correlation between all sensor pairs — identifies interdependencies"
                />
                <div className="flex gap-1 bg-gray-100 rounded-lg p-1">
                  {[{ label: '24h', value: '24h' }, { label: '7d', value: '7d' }].map(o => (
                    <button
                      key={o.value}
                      onClick={() => setCorrPeriod(o.value)}
                      className={`px-3 py-1 rounded-md text-xs font-medium transition-colors ${
                        corrPeriod === o.value
                          ? 'bg-white text-gray-900 shadow-sm'
                          : 'text-gray-500 hover:text-gray-700'
                      }`}
                    >
                      {o.label}
                    </button>
                  ))}
                </div>
              </div>
              <CorrelationHeatmap period={corrPeriod} />
            </Card>
          )}

          {(showAll || activeTab === 'Thresholds') && (
            <Card>
              <SectionTitle
                icon={SlidersHorizontal}
                title="ML-Learned Thresholds"
                subtitle="Data-derived alert bounds from IsolationForest normal-data percentiles"
              />
              <LearnedThresholds />
            </Card>
          )}
        </div>
      )}

      {/* ── Row 2: Anomaly Detection ── */}
      {(showAll || activeTab === 'Anomalies') && (
        <Card>
          <div className="flex flex-wrap items-start justify-between gap-4 mb-4">
            <SectionTitle
              icon={AlertTriangle}
              title="IsolationForest Anomaly Detection"
              subtitle="ML model trained on 43,523 readings — flags unusual multi-sensor patterns without hard-coded rules"
            />
            <div className="flex gap-1 bg-gray-100 rounded-lg p-1">
              {[{ label: '24h', value: 24 }, { label: '48h', value: 48 }, { label: '7d', value: 168 }].map(o => (
                <button
                  key={o.value}
                  onClick={() => setAnomalyHours(o.value)}
                  className={`px-3 py-1 rounded-md text-xs font-medium transition-colors ${
                    anomalyHours === o.value
                      ? 'bg-white text-gray-900 shadow-sm'
                      : 'text-gray-500 hover:text-gray-700'
                  }`}
                >
                  {o.label}
                </button>
              ))}
            </div>
          </div>
          <AnomalyDetection hours={anomalyHours} />
        </Card>
      )}

      {/* ── Row 3: Behavior Clusters ── */}
      {(showAll || activeTab === 'Clusters') && (
        <Card>
          <div className="flex flex-wrap items-start justify-between gap-4 mb-4">
            <SectionTitle
              icon={Activity}
              title="K-Means Behavior Pattern Analysis"
              subtitle="Unsupervised clustering discovers recurring greenhouse states from historical sensor data"
            />
            <div className="flex gap-1 bg-gray-100 rounded-lg p-1">
              {HOUR_OPTS.map(o => (
                <button
                  key={o.value}
                  onClick={() => setClusterHours(o.value)}
                  className={`px-3 py-1 rounded-md text-xs font-medium transition-colors ${
                    clusterHours === o.value
                      ? 'bg-white text-gray-900 shadow-sm'
                      : 'text-gray-500 hover:text-gray-700'
                  }`}
                >
                  {o.label}
                </button>
              ))}
            </div>
          </div>
          <BehaviorClusters hours={clusterHours} />
        </Card>
      )}
    </div>
  )
}
