import { useState } from 'react'
import { useSensorHistory, useCurrentReadings } from '../hooks/useGreenhouse'
import { LineChart, Line, XAxis, YAxis, CartesianGrid, Tooltip, ResponsiveContainer, Legend } from 'recharts'
import { format } from 'date-fns'
import { Droplet, Thermometer, Wind, Sun, Leaf } from 'lucide-react'

const TIME_PERIODS = [
  { value: '6', label: 'Last 6 hours' },
  { value: '24', label: 'Last 24 hours' },
  { value: '168', label: 'Last 7 days' },
]

// ── Status helpers ──────────────────────────────────────────────────────────
function moistureSt(pct: number)     { return pct < 35 ? 'Low' : pct < 70 ? 'Optimal' : 'High' }
function tempSt(val: number)         { return val < 18 ? 'Cool' : val < 30 ? 'Normal'  : 'Hot'  }
function humiditySt(pct: number)     { return pct < 40 ? 'Low'  : pct < 70 ? 'Normal'  : 'High' }
function lightSt(pct: number)        { return pct < 30 ? 'Low'  : pct < 65 ? 'Moderate': 'High' }
function soilTempSt(val: number)     { return val < 16.5 ? 'Cool': val < 33 ? 'Normal'  : 'Warm' }

function getStatusColor(status: string) {
  const s = status.toLowerCase()
  if (['optimal', 'normal', 'high'].includes(s) && status !== 'High') return 'bg-green-100 text-green-800'
  if (s === 'high')     return 'bg-blue-100 text-blue-800'
  if (s === 'low')      return 'bg-yellow-100 text-yellow-800'
  if (s === 'cool')     return 'bg-blue-100 text-blue-800'
  if (s === 'warm')     return 'bg-orange-100 text-orange-800'
  if (s === 'hot')      return 'bg-red-100 text-red-800'
  if (s === 'moderate') return 'bg-yellow-100 text-yellow-800'
  return 'bg-gray-100 text-gray-700'
}

function getCardAccent(status: string) {
  const s = status.toLowerCase()
  if (s === 'hot' || s === 'low')  return 'border-l-4 border-red-400'
  if (s === 'cool')                return 'border-l-4 border-blue-400'
  if (s === 'warm')                return 'border-l-4 border-orange-400'
  if (s === 'high')                return 'border-l-4 border-blue-300'
  if (s === 'moderate')            return 'border-l-4 border-yellow-400'
  return 'border-l-4 border-green-400'
}

export default function Sensors() {
  const [sensorTypeFilter, setSensorTypeFilter] = useState('all')
  const [timePeriod, setTimePeriod] = useState('24')
  const [currentPage, setCurrentPage] = useState(1)
  const itemsPerPage = 5

  const { data: currentReadings } = useCurrentReadings()
  const { data: soilMoistureData, isError: historyError } = useSensorHistory(Number(timePeriod), '1hour', 'soilMoisture')
  const { data: temperatureData }   = useSensorHistory(Number(timePeriod), '1hour', 'temperature')
  const { data: humidityData }      = useSensorHistory(Number(timePeriod), '1hour', 'humidity')
  const { data: lightData }         = useSensorHistory(Number(timePeriod), '1hour', 'lightPercent')
  const { data: soilTempHistData }  = useSensorHistory(Number(timePeriod), '1hour', 'soilTemperature')

  const sm   = currentReadings?.soilMoisture    ?? 0
  const temp = currentReadings?.temperature     ?? 0
  const hum  = currentReadings?.humidity        ?? 0
  const lux  = currentReadings?.lightLevel      ?? 0
  const st   = currentReadings?.soilTemperature ?? 0
  const lastTs = currentReadings?.timestamp
    ? format(new Date(currentReadings.timestamp), 'MMM dd, yyyy HH:mm')
    : '--'

  // ── Live sensor card definitions ─────────────────────────────────────────
  const liveCards = [
    { id: 'SOIL-001', label: 'Soil Moisture',    value: sm,   unit: '%',  status: moistureSt(sm),   icon: Droplet,    iconColor: 'text-blue-500',   bg: 'bg-blue-50'   },
    { id: 'TEMP-001', label: 'Air Temperature',  value: temp, unit: '°C', status: tempSt(temp),     icon: Thermometer,iconColor: 'text-red-500',    bg: 'bg-red-50'    },
    { id: 'HUM-001',  label: 'Humidity',         value: hum,  unit: '%',  status: humiditySt(hum),  icon: Wind,       iconColor: 'text-green-500',  bg: 'bg-green-50'  },
    { id: 'LIGHT-001',label: 'Light Intensity',  value: lux,  unit: '%',  status: lightSt(lux),     icon: Sun,        iconColor: 'text-yellow-500', bg: 'bg-yellow-50' },
    { id: 'SOILT-001',label: 'Soil Temperature', value: st,   unit: '°C', status: soilTempSt(st),   icon: Leaf,       iconColor: 'text-orange-500', bg: 'bg-orange-50' },
  ]

  // ── Table rows ────────────────────────────────────────────────────────────
  const sensorData = liveCards.map(c => ({
    id:        c.id,
    type:      c.label,
    value:     currentReadings ? c.value.toFixed(c.unit === '%' ? 1 : 1) : '--',
    unit:      c.unit,
    status:    currentReadings ? c.status : 'Unknown',
    timestamp: lastTs,
    icon:      c.icon,
  }))

  // ── History comparison data ───────────────────────────────────────────────
  const comparisonData = soilMoistureData?.map((item: any, index: number) => ({
    time:         format(new Date(item.timestamp), timePeriod === '168' ? 'MMM dd' : 'HH:mm'),
    soilMoisture: parseFloat(((item.soilMoisture ?? 0) / 4095 * 100).toFixed(1)),
    temperature:  temperatureData?.[index]?.temperature     ?? null,
    soilTemp:     soilTempHistData?.[index]?.soilTemperature ?? null,
    humidity:     humidityData?.[index]?.humidity           ?? null,
    light:        lightData?.[index]?.lightPercent          ?? null,
  })) || []

  // ── Stats for single-sensor view ─────────────────────────────────────────
  const STATS_KEY: Record<string, { key: string; unit: string; label: string }> = {
    soil:        { key: 'soilMoisture', unit: '%',  label: 'Soil Moisture'    },
    temperature: { key: 'temperature',  unit: '°C', label: 'Air Temperature'  },
    humidity:    { key: 'humidity',     unit: '%',  label: 'Humidity'         },
    light:       { key: 'light',        unit: '%',  label: 'Light Intensity'  },
  }
  const statsCfg = sensorTypeFilter !== 'all' ? STATS_KEY[sensorTypeFilter] : null
  const statsVals = statsCfg
    ? comparisonData.map((d: any) => d[statsCfg.key]).filter((v: any) => v != null) as number[]
    : []
  const statsMin = statsVals.length ? Math.min(...statsVals).toFixed(1) : '--'
  const statsMax = statsVals.length ? Math.max(...statsVals).toFixed(1) : '--'
  const statsAvg = statsVals.length ? (statsVals.reduce((a, b) => a + b, 0) / statsVals.length).toFixed(1) : '--'

  // ── Filter table rows ─────────────────────────────────────────────────────
  const FILTER_MAP: Record<string, string> = {
    soil: 'Soil Moisture',
    temperature: 'Temperature',
    humidity: 'Humidity',
    light: 'Light Intensity',
  }
  const filteredSensorData = sensorTypeFilter === 'all'
    ? sensorData
    : sensorData.filter(s =>
        sensorTypeFilter === 'temperature'
          ? s.type.toLowerCase().includes('temperature')
          : s.type === FILTER_MAP[sensorTypeFilter]
      )

  const totalPages = Math.ceil(filteredSensorData.length / itemsPerPage)
  const startIndex = (currentPage - 1) * itemsPerPage
  const endIndex   = startIndex + itemsPerPage

  return (
    <div className="space-y-6">
      {/* Header */}
      <div>
        <h1 className="text-3xl font-bold text-gray-900">Sensors Monitoring</h1>
        <p className="mt-1 text-gray-600">Real-time sensor data and comparisons</p>
      </div>

      {/* Filters */}
      <div className="flex flex-wrap gap-4">
        <select
          value={sensorTypeFilter}
          onChange={(e) => { setSensorTypeFilter(e.target.value); setCurrentPage(1) }}
          className="px-4 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-green-500 focus:border-transparent"
        >
          <option value="all">All Sensor Types</option>
          <option value="soil">Soil Moisture</option>
          <option value="temperature">Temperature</option>
          <option value="humidity">Humidity</option>
          <option value="light">Light Intensity</option>
        </select>

        <select
          value={timePeriod}
          onChange={(e) => { setTimePeriod(e.target.value); setCurrentPage(1) }}
          className="px-4 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-green-500 focus:border-transparent"
        >
          {TIME_PERIODS.map(period => (
            <option key={period.value} value={period.value}>
              {period.label}
            </option>
          ))}
        </select>
      </div>

      {/* Sensor Data Table */}
      <div className="bg-white rounded-xl shadow-sm border border-gray-200">
        <div className="p-6">
          <h2 className="text-lg font-semibold text-gray-900 mb-4">Sensor Data Table</h2>
          <div className="overflow-x-auto">
            <table className="w-full">
              <thead className="bg-gray-50">
                <tr>
                  <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">
                    Sensor ID
                  </th>
                  <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">
                    Type
                  </th>
                  <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">
                    Value
                  </th>
                  <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">
                    Status
                  </th>
                  <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">
                    Timestamp
                  </th>
                </tr>
              </thead>
              <tbody className="bg-white divide-y divide-gray-200">
                {filteredSensorData.map((sensor) => {
                  const Icon = sensor.icon
                  return (
                    <tr key={sensor.id} className="hover:bg-gray-50">
                      <td className="px-6 py-4 whitespace-nowrap text-sm font-medium text-gray-900">
                        {sensor.id}
                      </td>
                      <td className="px-6 py-4 whitespace-nowrap">
                        <div className="flex items-center gap-2">
                          <Icon className="w-5 h-5 text-gray-400" />
                          <span className="text-sm text-gray-900">{sensor.type}</span>
                        </div>
                      </td>
                      <td className="px-6 py-4 whitespace-nowrap text-sm text-gray-900">
                        {sensor.value !== '--' ? `${sensor.value} ${sensor.unit}` : '--'}
                      </td>
                      <td className="px-6 py-4 whitespace-nowrap">
                        <span className={`px-3 py-1 inline-flex text-xs leading-5 font-semibold rounded-full ${getStatusColor(sensor.status)}`}>
                          {sensor.status}
                        </span>
                      </td>
                      <td className="px-6 py-4 whitespace-nowrap text-sm text-gray-500">
                        {sensor.timestamp}
                      </td>
                    </tr>
                  )
                })}
              </tbody>
            </table>
          </div>

          <div className="mt-4 pt-4 border-t border-gray-200">
            <p className="text-sm text-gray-500">
              {filteredSensorData.length === sensorData.length
                ? `${sensorData.length} sensors — all showing live readings`
                : `${filteredSensorData.length} of ${sensorData.length} sensors match the selected filter`}
            </p>
          </div>
        </div>
      </div>

      {/* Sensor Comparison Chart */}
      <div className="bg-white rounded-xl shadow-sm border border-gray-200 p-6">
        <h2 className="text-lg font-semibold text-gray-900 mb-4">Sensor Comparison Chart</h2>

        {/* Stats row — shown when a single sensor is filtered */}
        {statsCfg && statsVals.length > 0 && (
          <div className="grid grid-cols-3 gap-3 mb-5">
            {[
              { label: 'Min', value: statsMin },
              { label: 'Avg', value: statsAvg },
              { label: 'Max', value: statsMax },
            ].map(s => (
              <div key={s.label} className="bg-gray-50 rounded-xl p-3 text-center border border-gray-100">
                <p className="text-xs text-gray-500 mb-1">{s.label} ({TIME_PERIODS.find(t => t.value === timePeriod)?.label})</p>
                <p className="text-xl font-bold text-gray-800">{s.value}<span className="text-sm font-normal text-gray-500 ml-1">{statsCfg.unit}</span></p>
              </div>
            ))}
          </div>
        )}

        {(historyError || comparisonData.length === 0) ? (
          <div className="flex flex-col items-center justify-center h-[350px] text-gray-400 gap-2">
            <svg className="w-10 h-10 opacity-40" fill="none" viewBox="0 0 24 24" stroke="currentColor"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.5} d="M13 17h8m0 0V9m0 8l-8-8-4 4-6-6" /></svg>
            <p className="text-sm font-medium">No comparison data available</p>
            <p className="text-xs">{historyError ? 'Could not reach the server — check if the backend is running' : 'No history recorded yet for this period'}</p>
          </div>
        ) : (
          <>
            {/* Dual-axis note */}
            {sensorTypeFilter === 'all' && (
              <p className="text-xs text-gray-400 mb-2">
                Left axis: Soil Moisture &amp; Humidity (%) &nbsp;·&nbsp; Right axis: Temperature (°C)
              </p>
            )}
            <ResponsiveContainer width="100%" height={350}>
              <LineChart data={comparisonData}>
                <CartesianGrid strokeDasharray="3 3" stroke="#e5e7eb" />
                <XAxis dataKey="time" tick={{ fontSize: 12 }} stroke="#6b7280" />

                {/* Left Y-axis: percentage sensors */}
                <YAxis
                  yAxisId="pct"
                  domain={[0, 100]}
                  tick={{ fontSize: 12 }}
                  stroke="#6b7280"
                  label={{ value: '%', angle: -90, position: 'insideLeft', offset: 10, style: { fontSize: 11, fill: '#9ca3af' } }}
                />
                {/* Right Y-axis: temperature sensors (only shown when relevant) */}
                {(sensorTypeFilter === 'all' || sensorTypeFilter === 'temperature') && (
                  <YAxis
                    yAxisId="temp"
                    orientation="right"
                    domain={[0, 50]}
                    tick={{ fontSize: 12 }}
                    stroke="#6b7280"
                    label={{ value: '°C', angle: 90, position: 'insideRight', offset: 10, style: { fontSize: 11, fill: '#9ca3af' } }}
                  />
                )}

                <Tooltip
                  contentStyle={{ backgroundColor: '#fff', border: '1px solid #e5e7eb', borderRadius: '8px' }}
                  formatter={(value: any, name: string) => {
                    const unit = name.includes('Temperature') ? '°C' : '%'
                    return [`${Number(value).toFixed(1)} ${unit}`, name]
                  }}
                />
                <Legend />

                {(sensorTypeFilter === 'all' || sensorTypeFilter === 'soil') && (
                  <Line yAxisId="pct" type="monotone" dataKey="soilMoisture" stroke="#3b82f6" strokeWidth={2} name="Soil Moisture %" dot={false} connectNulls />
                )}
                {(sensorTypeFilter === 'all' || sensorTypeFilter === 'humidity') && (
                  <Line yAxisId="pct" type="monotone" dataKey="humidity" stroke="#22c55e" strokeWidth={2} name="Humidity %" dot={false} connectNulls />
                )}
                {(sensorTypeFilter === 'all' || sensorTypeFilter === 'light') && (
                  <Line yAxisId="pct" type="monotone" dataKey="light" stroke="#eab308" strokeWidth={2} name="Light %" dot={false} connectNulls />
                )}
                {(sensorTypeFilter === 'all' || sensorTypeFilter === 'temperature') && (
                  <Line yAxisId="temp" type="monotone" dataKey="temperature" stroke="#ef4444" strokeWidth={2} name="Air Temperature °C" dot={false} connectNulls />
                )}
                {(sensorTypeFilter === 'all' || sensorTypeFilter === 'temperature') && (
                  <Line yAxisId="temp" type="monotone" dataKey="soilTemp" stroke="#f97316" strokeWidth={2} name="Soil Temperature °C" dot={false} connectNulls />
                )}
              </LineChart>
            </ResponsiveContainer>
          </>
        )}
      </div>
    </div>
  )
}
