import { useCurrentReadings, useTrends, useRecommendations, useEnvironmentalStability, usePredictiveInsights } from '../hooks/useGreenhouse'
import { useQuery } from '@tanstack/react-query'
import { 
  AlertCircle,
  Clock,

} from 'lucide-react'
import { LineChart, Line, AreaChart, Area, XAxis, YAxis, CartesianGrid, Tooltip, ResponsiveContainer, Legend } from 'recharts'
import { format } from 'date-fns'
import SemicircleGauge from '../components/CircularGauge'
import LightGauge from '../components/LightGauge'
import CircularProgress from '../components/CircularProgress'

// ── Gauge configuration helpers ────────────────────────────────────────────
function soilMoistureConfig(pct: number) {
  return {
    zones: [
      { from: 0,    to: 0.35, color: '#ef4444' }, // Low  – red
      { from: 0.35, to: 0.70, color: '#22c55e' }, // Optimal – green
      { from: 0.70, to: 1,    color: '#3b82f6' }, // High – blue
    ],
    legend: [
      { label: 'Low',     color: '#ef4444' },
      { label: 'Optimal', color: '#22c55e' },
      { label: 'High',    color: '#3b82f6' },
    ],
    ...moistureStatus(pct),
  }
}

function moistureStatus(pct: number) {
  if (pct < 35)  return { statusLabel: 'Low',     statusColor: 'bg-red-500'   }
  if (pct < 70)  return { statusLabel: 'Optimal', statusColor: 'bg-green-500' }
  return              { statusLabel: 'High',    statusColor: 'bg-blue-500'  }
}

function temperatureConfig(val: number) {
  return {
    zones: [
      { from: 0,    to: 0.33, color: '#3b82f6' }, // Cool – blue
      { from: 0.33, to: 0.66, color: '#22c55e' }, // Normal – green
      { from: 0.66, to: 1,    color: '#ef4444' }, // Hot – red
    ],
    legend: [
      { label: 'Cool',   color: '#3b82f6' },
      { label: 'Normal', color: '#22c55e' },
      { label: 'Hot',    color: '#ef4444' },
    ],
    ...tempStatus(val),
  }
}

function tempStatus(val: number) {
  if (val < 18)  return { statusLabel: 'Cool',   statusColor: 'bg-blue-500'  }
  if (val < 30)  return { statusLabel: 'Normal',  statusColor: 'bg-green-500' }
  return              { statusLabel: 'Hot',     statusColor: 'bg-red-500'   }
}

function humidityConfig(pct: number) {
  return {
    zones: [
      { from: 0,    to: 0.35, color: '#ca8a04' }, // Low – amber
      { from: 0.35, to: 0.70, color: '#22c55e' }, // Normal – green
      { from: 0.70, to: 1,    color: '#3b82f6' }, // High – blue
    ],
    legend: [
      { label: 'Low',    color: '#ca8a04' },
      { label: 'Normal', color: '#22c55e' },
      { label: 'High',   color: '#3b82f6' },
    ],
    ...humidityStatus(pct),
  }
}

function humidityStatus(pct: number) {
  if (pct < 35)  return { statusLabel: 'Low',    statusColor: 'bg-yellow-600' }
  if (pct < 70)  return { statusLabel: 'Normal', statusColor: 'bg-green-500'  }
  return              { statusLabel: 'High',   statusColor: 'bg-blue-500'   }
}

function lightStatus(pct: number) {
  if (pct < 30)  return { statusLabel: 'Low',      statusColor: 'bg-yellow-600' }
  if (pct < 65)  return { statusLabel: 'Moderate', statusColor: 'bg-yellow-400' }
  return              { statusLabel: 'High',     statusColor: 'bg-green-500'  }
}

function soilTempConfig(val: number) {
  return {
    zones: [
      { from: 0,    to: 0.33, color: '#3b82f6' }, // Cool – blue
      { from: 0.33, to: 0.66, color: '#22c55e' }, // Optimal – green
      { from: 0.66, to: 1,    color: '#f97316' }, // Warm – orange
    ],
    legend: [
      { label: 'Cool',    color: '#3b82f6' },
      { label: 'Optimal', color: '#22c55e' },
      { label: 'Warm',    color: '#f97316' },
    ],
    ...soilTempStatus(val),
  }
}

function soilTempStatus(val: number) {
  // Thresholds match gauge zone boundaries: zones cover 0–16.5 / 16.5–33 / 33–50
  // (0.33 × 50 = 16.5, 0.66 × 50 = 33)
  if (val < 16.5) return { statusLabel: 'Cool',    statusColor: 'bg-blue-500'   }
  if (val < 33)   return { statusLabel: 'Optimal', statusColor: 'bg-green-500'  }
  return               { statusLabel: 'Warm',    statusColor: 'bg-orange-500' }
}
// ───────────────────────────────────────────────────────────────────────────

export default function Dashboard() {
  const { data: currentReadings, isLoading: readingsLoading, isError: readingsError } = useCurrentReadings()
  const { data: trends, isError: trendsError, isFetching: trendsFetching } = useTrends('24h', '1hour')
  useRecommendations()
  const { data: stabilityData } = useEnvironmentalStability('24h')
  const { data: stabilityPrevData } = useEnvironmentalStability('7d')   // for week comparison
  const { data: predictionData } = usePredictiveInsights()

  // Fetch alerts
  const { data: alertsData } = useQuery({
    queryKey: ['alerts'],
    queryFn: async () => {
      const response = await fetch('http://localhost:8000/api/v1/dashboard/alerts')
      return response.json()
    }
  })

  if (readingsLoading) {
    return (
      <div className="flex items-center justify-center h-96">
        <div className="text-center">
          <div className="inline-block w-12 h-12 border-4 border-green-500 border-t-transparent rounded-full animate-spin"></div>
          <p className="mt-4 text-gray-600">Loading dashboard...</p>
        </div>
      </div>
    )
  }

  const readings = currentReadings
  const alerts = alertsData?.alerts || []
  const chartData = trends?.timestamps?.map((timestamp: string, index: number) => ({
    time: format(new Date(timestamp), 'HH:mm'),
    temperature: trends.temperature?.[index],
    humidity: trends.humidity?.[index],
    soilMoisture: parseFloat(((trends.soilMoisture?.[index] ?? 0) / 4095 * 100).toFixed(1)),
    lightLevel: trends.lightPercent?.[index],
  })) || []

  const sm   = readings?.soilMoisture    ?? 55
  const temp = readings?.temperature     ?? 27
  const hum  = readings?.humidity        ?? 72
  const lux  = readings?.lightLevel      ?? 0
  const st   = readings?.soilTemperature ?? 24

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-3xl font-bold text-gray-900">Environmental Dashboard</h1>
          <p className="mt-1 text-gray-600">Real-time monitoring of your greenhouse</p>
        </div>
        <div className="text-right text-xs text-gray-500">
          <div className="flex items-center gap-1.5 justify-end">
            {readingsError
              ? <><span className="inline-block w-2 h-2 rounded-full bg-red-500"></span><span className="text-red-500">Device Offline</span></>
              : <><span className="inline-block w-2 h-2 rounded-full bg-green-500 animate-pulse"></span><span>Live</span></>}
          </div>
          {readings?.timestamp && (
            <div className="mt-1">
              Last updated: {format(new Date(readings.timestamp), 'MMM d, HH:mm:ss')}
            </div>
          )}
        </div>
      </div>

      {/* Main Grid */}
      <div className="grid grid-cols-1 lg:grid-cols-4 gap-6">
        {/* Left Section - Gauges and Charts */}
        <div className="lg:col-span-3 space-y-6">
          {/* Sensor Gauges */}
          <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-5 gap-4">
            {/* Soil Moisture */}
            <SemicircleGauge
              title="Soil Moisture"
              value={sm}
              min={0}
              max={100}
              unit="%"
              icon={<span className="text-lg">💧</span>}
              {...soilMoistureConfig(sm)}
            />
            {/* Air Temperature */}
            <SemicircleGauge
              title="Air Temperature"
              value={temp}
              min={0}
              max={50}
              unit="°C"
              icon={<span className="text-lg">🌡️</span>}
              {...temperatureConfig(temp)}
            />
            {/* Humidity */}
            <SemicircleGauge
              title="Humidity"
              value={hum}
              min={0}
              max={100}
              unit="%"
              icon={<span className="text-lg">💦</span>}
              {...humidityConfig(hum)}
            />
            {/* Light Intensity */}
            <LightGauge
              value={lux}
              {...lightStatus(lux)}
            />
            {/* Soil Temperature */}
            <SemicircleGauge
              title="Soil Temperature"
              value={st}
              min={0}
              max={50}
              unit="°C"
              icon={<span className="text-lg">🌱</span>}
              {...soilTempConfig(st)}
            />
          </div>

          {/* Environmental Trends Chart */}
          <div className="bg-white rounded-xl shadow-sm border border-gray-200 p-6">
            <h2 className="text-lg font-semibold text-gray-900 mb-4">Environmental Trends</h2>
            {(trendsError || chartData.length === 0) && !trendsFetching ? (
              <div className="flex flex-col items-center justify-center h-[300px] text-gray-400 gap-2">
                <svg className="w-10 h-10 opacity-40" fill="none" viewBox="0 0 24 24" stroke="currentColor"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.5} d="M9 19v-6a2 2 0 00-2-2H5a2 2 0 00-2 2v6a2 2 0 002 2h2a2 2 0 002-2zm0 0V9a2 2 0 012-2h2a2 2 0 012 2v10m-6 0a2 2 0 002 2h2a2 2 0 002-2m0 0V5a2 2 0 012-2h2a2 2 0 012 2v14a2 2 0 01-2 2h-2a2 2 0 01-2-2z" /></svg>
                <p className="text-sm font-medium">No trend data available</p>
                <p className="text-xs">{trendsError ? 'Could not reach the server' : 'Waiting for sensor readings...'}</p>
              </div>
            ) : (
            <ResponsiveContainer width="100%" height={300}>
              <AreaChart data={chartData}>
                <defs>
                  <linearGradient id="colorTemp" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="5%" stopColor="#ef4444" stopOpacity={0.3}/>
                    <stop offset="95%" stopColor="#ef4444" stopOpacity={0}/>
                  </linearGradient>
                  <linearGradient id="colorHumidity" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="5%" stopColor="#22c55e" stopOpacity={0.3}/>
                    <stop offset="95%" stopColor="#22c55e" stopOpacity={0}/>
                  </linearGradient>
                  <linearGradient id="colorSoil" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="5%" stopColor="#3b82f6" stopOpacity={0.3}/>
                    <stop offset="95%" stopColor="#3b82f6" stopOpacity={0}/>
                  </linearGradient>
                  <linearGradient id="colorLight" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="5%" stopColor="#eab308" stopOpacity={0.3}/>
                    <stop offset="95%" stopColor="#eab308" stopOpacity={0}/>
                  </linearGradient>
                </defs>
                <CartesianGrid strokeDasharray="3 3" stroke="#e5e7eb" />
                <XAxis dataKey="time" tick={{ fontSize: 12 }} />
                <YAxis tick={{ fontSize: 12 }} />
                <Tooltip />
                <Legend />
                <Area 
                  type="monotone" 
                  dataKey="temperature" 
                  stroke="#ef4444" 
                  fillOpacity={1}
                  fill="url(#colorTemp)"
                  name="Temperature"
                />
                <Area 
                  type="monotone" 
                  dataKey="humidity" 
                  stroke="#22c55e" 
                  fillOpacity={1}
                  fill="url(#colorHumidity)"
                  name="Humidity"
                />
                <Area 
                  type="monotone" 
                  dataKey="soilMoisture" 
                  stroke="#3b82f6" 
                  fillOpacity={1}
                  fill="url(#colorSoil)"
                  name="Soil Moisture"
                />
              </AreaChart>
            </ResponsiveContainer>
            )}
          </div>

          {/* Stress Timeline */}
          <div className="bg-white rounded-xl shadow-sm border border-gray-200 p-6">
            <h2 className="text-lg font-semibold text-gray-900 mb-4">Stress Timeline</h2>
            {(trendsError || chartData.length === 0) && !trendsFetching ? (
              <div className="flex flex-col items-center justify-center h-[200px] text-gray-400 gap-2">
                <svg className="w-8 h-8 opacity-40" fill="none" viewBox="0 0 24 24" stroke="currentColor"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.5} d="M13 17h8m0 0V9m0 8l-8-8-4 4-6-6" /></svg>
                <p className="text-sm font-medium">No timeline data available</p>
                <p className="text-xs">{trendsError ? 'Could not reach the server' : 'Waiting for sensor readings...'}</p>
              </div>
            ) : (
            <ResponsiveContainer width="100%" height={200}>
              <LineChart data={chartData}>
                <CartesianGrid strokeDasharray="3 3" stroke="#e5e7eb" />
                <XAxis dataKey="time" tick={{ fontSize: 12 }} />
                <YAxis tick={{ fontSize: 12 }} />
                <Tooltip />
                <Line 
                  type="monotone" 
                  dataKey="soilMoisture" 
                  stroke="#ef4444" 
                  strokeWidth={2}
                  dot={false}
                />
              </LineChart>
            </ResponsiveContainer>
            )}
          </div>
        </div>

        {/* Right Sidebar */}
        <div className="space-y-6">
          {/* Plant Health Score */}
          <CircularProgress
            value={Math.round(readings?.health_score || 78)}
            max={100}
            title="Plant Health Score"
            subtitle={readings?.health_score >= 80 ? 'Excellent' : readings?.health_score >= 60 ? 'Good' : 'Needs Attention'}
          />

          {/* Environmental Stability Score */}
          <div className="bg-white rounded-xl shadow-sm border border-gray-200 p-5">
            {/* Header */}
            <div className="flex items-center justify-between mb-4">
              <div className="flex items-center gap-2">
                <svg className="w-5 h-5 text-green-600" viewBox="0 0 24 24" fill="currentColor">
                  <rect x="2" y="12" width="4" height="10" rx="1"/>
                  <rect x="9" y="7" width="4" height="15" rx="1"/>
                  <rect x="16" y="3" width="4" height="19" rx="1"/>
                </svg>
                <span className="text-sm font-semibold text-gray-900">Environmental Stability Score</span>
              </div>
              <span className="text-gray-400 cursor-default leading-none">⋮</span>
            </div>

            {stabilityData ? (() => {
              const score   = stabilityData.stability_score ?? 0
              const prevScore = stabilityPrevData?.stability_score ?? score
              const delta   = parseFloat((score - prevScore).toFixed(1))
              const isUp    = delta >= 0
              const interpretation = stabilityData.interpretation ?? 'Stable'
              const isStable     = interpretation === 'Very Stable' || interpretation === 'Stable'
              const isModerate   = interpretation === 'Moderately Stable'
              const scoreColor   = isStable ? 'text-green-500' : isModerate ? 'text-yellow-500' : 'text-red-500'
              const badgeColor   = isStable ? 'bg-green-500' : isModerate ? 'bg-yellow-400' : 'bg-red-500'

              return (
                <>
                  {/* Big score */}
                  <div className={`text-6xl font-black leading-none mb-1 ${scoreColor}`}>
                    {score}
                    <span className="text-3xl font-bold">%</span>
                  </div>

                  {/* Label */}
                  <p className="text-sm text-gray-500 mb-3">System Performance</p>

                  {/* Week-over-week delta */}
                  <div className={`flex items-center gap-1 text-sm font-medium mb-5 ${isUp ? 'text-green-500' : 'text-red-500'}`}>
                    <svg className="w-4 h-4" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5">
                      {isUp
                        ? <polyline points="23 6 13.5 15.5 8.5 10.5 1 18"/>
                        : <polyline points="23 18 13.5 8.5 8.5 13.5 1 6"/>}
                      {isUp
                        ? <polyline points="17 6 23 6 23 12"/>
                        : <polyline points="17 18 23 18 23 12"/>}
                    </svg>
                    <span>
                      {Math.abs(delta)}% {isUp ? 'increase' : 'decrease'} from last week
                    </span>
                  </div>

                  {/* Status badge */}
                  <button className={`w-full py-2.5 rounded-xl text-white font-semibold text-sm ${badgeColor}`}>
                    {interpretation}
                  </button>
                </>
              )
            })() : (
              <div className="flex items-center justify-center h-32 text-gray-400 text-sm">
                Calculating…
              </div>
            )}
          </div>

          {/* Predictive Insights */}
          {(() => {
            const p = predictionData
            const isDrySoon  = p?.status === 'dry_soon'
            const isLow      = p?.status === 'low'
            const chartPts   = p?.chart_points ?? []
            const maxY       = 100
            const w          = 340
            const h          = 140
            const padL       = 36
            const padB       = 28
            const padR       = 8
            const padT       = 12
            const innerW     = w - padL - padR
            const innerH     = h - padT - padB

            // SVG polyline points
            const toX = (i: number) => padL + (i / (chartPts.length - 1 || 1)) * innerW
            const toY = (v: number) => padT + innerH - (v / maxY) * innerH

            const points    = chartPts.map((pt: any, i: number) => `${toX(i)},${toY(pt.value)}`).join(' ')
            const fillPts   = chartPts.length
              ? `${toX(0)},${toY(0)} ${points} ${toX(chartPts.length - 1)},${toY(0)}`
              : ''

            const yTicks = [0, 50, 100]

            return (
              <div className="bg-white rounded-xl shadow-sm border border-gray-200 p-5">
                {/* Header */}
                <div className="flex items-center justify-between mb-4">
                  <div className="flex items-center gap-2">
                    <Clock className="w-4 h-4 text-gray-600" />
                    <span className="text-sm font-semibold text-gray-900">Predictive Insights</span>
                  </div>
                  <span className="text-gray-400 cursor-default leading-none">⋮</span>
                </div>

                {/* Alert banner */}
                <div className={`flex items-start gap-2 rounded-xl p-3 mb-3 ${
                  isDrySoon ? 'bg-pink-50 border border-pink-100'
                  : isLow   ? 'bg-yellow-50 border border-yellow-100'
                  :           'bg-green-50 border border-green-100'
                }`}>
                  <span className={`text-base mt-0.5 ${isDrySoon ? 'text-pink-500' : isLow ? 'text-yellow-500' : 'text-green-500'}`}>⚠</span>
                  <div>
                    <p className={`text-sm font-bold ${isDrySoon ? 'text-pink-700' : isLow ? 'text-yellow-700' : 'text-green-700'}`}>
                      {p?.alert_title ?? 'Analyzing…'}
                    </p>
                    <p className={`text-xs mt-0.5 ${isDrySoon ? 'text-pink-500' : isLow ? 'text-yellow-500' : 'text-green-500'}`}>
                      {p?.alert_body ?? ''}
                    </p>
                  </div>
                </div>

                {/* Status badges */}
                <div className="grid grid-cols-2 gap-2 mb-4">
                  <div className={`rounded-xl py-2 px-3 flex items-center justify-center gap-1.5 border ${
                    isDrySoon ? 'bg-red-50 border-red-200' : 'bg-gray-50 border-gray-200'
                  }`}>
                    <span className="text-sm">⚠️</span>
                    <span className={`text-xs font-semibold ${isDrySoon ? 'text-red-600' : 'text-gray-500'}`}>
                      {isDrySoon ? 'Moisture Low' : isLow ? 'Moisture Low' : 'Moisture OK'}
                    </span>
                  </div>
                  <div className={`rounded-xl py-2 px-3 flex items-center justify-center gap-1.5 border ${
                    isDrySoon || isLow ? 'bg-yellow-50 border-yellow-200' : 'bg-gray-50 border-gray-200'
                  }`}>
                    <span className="text-sm">💧</span>
                    <span className={`text-xs font-semibold ${isDrySoon || isLow ? 'text-yellow-700' : 'text-gray-400'}`}>
                      {isDrySoon ? 'Water Soon!' : isLow ? 'Plan Watering' : 'No Action'}
                    </span>
                  </div>
                </div>

                {/* Chart */}
                <div>
                  <p className="text-xs font-semibold text-gray-700 mb-2">Predicted Soil Dryness</p>
                  {chartPts.length > 1 ? (
                    <div className="bg-gray-50 rounded-xl p-2">
                      <svg viewBox={`0 0 ${w} ${h}`} className="w-full" style={{ height: 140 }}>
                        {/* Y-axis ticks */}
                        {yTicks.map(v => (
                          <g key={v}>
                            <text x={padL - 4} y={toY(v) + 4} textAnchor="end" fontSize={9} fill="#9ca3af">{v}</text>
                            <line x1={padL} y1={toY(v)} x2={w - padR} y2={toY(v)} stroke="#e5e7eb" strokeWidth={0.8} />
                          </g>
                        ))}
                        {/* Filled area */}
                        <polygon points={fillPts} fill="#86efac" fillOpacity={0.35} />
                        {/* Line */}
                        <polyline points={points} fill="none" stroke="#4b5563" strokeWidth={2} strokeLinejoin="round" />
                        {/* X-axis labels */}
                        {chartPts.map((pt: any, i: number) => (
                          <text key={i} x={toX(i)} y={h - 6} textAnchor="middle" fontSize={9} fill="#9ca3af">{pt.label}</text>
                        ))}
                      </svg>
                    </div>
                  ) : (
                    <div className="flex items-center justify-center h-20 text-gray-400 text-xs">Awaiting data…</div>
                  )}
                </div>

                {/* Recommended action */}
                <div className="mt-3 bg-green-700 rounded-xl px-4 py-3 flex items-start gap-2">
                  <svg className="w-4 h-4 text-green-200 mt-0.5 shrink-0" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
                    <path strokeLinecap="round" strokeLinejoin="round" d="M15 17h5l-1.405-1.405A2.032 2.032 0 0118 14.158V11a6.002 6.002 0 00-4-5.659V5a2 2 0 10-4 0v.341C7.67 6.165 6 8.388 6 11v3.159c0 .538-.214 1.055-.595 1.436L4 17h5m6 0v1a3 3 0 11-6 0v-1m6 0H9" />
                  </svg>
                  <div>
                    <p className="text-xs font-bold text-white">Recommended Action</p>
                    <p className="text-xs text-green-200 mt-0.5">{p?.action ?? 'Monitor plant conditions regularly'}</p>
                  </div>
                </div>
              </div>
            )
          })()}

          {/* Alerts & Notifications */}
          <div className="bg-white rounded-xl shadow-sm border border-gray-200 p-4">
            <h3 className="text-sm font-semibold text-gray-900 mb-3">Alerts & Notifications</h3>
            <div className="space-y-3">
              {alerts.length === 0 ? (
                <div className="flex flex-col items-center justify-center py-4 gap-1 text-gray-400">
                  <AlertCircle className="w-6 h-6 opacity-40" />
                  <p className="text-xs font-medium">No active alerts</p>
                  <p className="text-xs">All sensors are within normal range</p>
                </div>
              ) : (
                alerts.slice(0, 3).map((alert: any, index: number) => (
                  <div key={index} className={`flex items-start gap-2 p-2 rounded-lg ${
                    alert.type === 'critical' ? 'bg-red-50' : 'bg-orange-50'
                  }`}>
                    <AlertCircle className={`w-4 h-4 mt-0.5 ${
                      alert.type === 'critical' ? 'text-red-600' : 'text-orange-500'
                    }`} />
                    <div className="flex-1">
                      <p className={`text-xs font-medium ${
                        alert.type === 'critical' ? 'text-red-900' : 'text-orange-900'
                      }`}>{alert.message}</p>
                      {alert.action && (
                        <p className={`text-xs mt-0.5 ${
                          alert.type === 'critical' ? 'text-red-700' : 'text-orange-700'
                        }`}>{alert.action}</p>
                      )}
                    </div>
                  </div>
                ))
              )}
            </div>
          </div>
        </div>
      </div>
    </div>
  )
}
