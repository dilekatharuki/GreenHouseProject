import { useState } from 'react'
import { useTrends } from '../hooks/useGreenhouse'
import { 
  LineChart, 
  Line, 
  AreaChart,
  Area,
  BarChart,
  Bar,
  XAxis, 
  YAxis, 
  CartesianGrid, 
  Tooltip, 
  ResponsiveContainer 
} from 'recharts'
import { format } from 'date-fns'

const TIME_PERIODS = [
  { value: '24h', label: '24 Hours' },
  { value: '7d', label: '7 Days' },
  { value: '30d', label: '30 Days' },
]

export default function Trends() {
  const [period, setPeriod] = useState('24h')

  const { data: trends, isFetching } = useTrends(period, period === '24h' ? '1hour' : period === '7d' ? '6hour' : '1day')

  // Prepare chart data
  const chartData = trends?.timestamps?.map((timestamp: string, index: number) => ({
    time: format(new Date(timestamp), period === '30d' ? 'MMM dd' : period === '7d' ? 'MMM dd' : 'HH:mm'),
    // Normalize soil moisture from raw ADC to percentage
    soilMoisture: parseFloat(((trends.soilMoisture?.[index] ?? 0) / 4095 * 100).toFixed(1)),
    temperature: trends.temperature?.[index],
    humidity: trends.humidity?.[index],
    lightLevel: trends.lightPercent?.[index],
  })) || []

  // Skeleton shown while fetching — keeps layout stable
  const ChartSkeleton = () => (
    <div className="flex items-center justify-center h-[250px] w-full">
      <div className="flex flex-col items-center gap-3 text-gray-400">
        <div className="w-8 h-8 border-4 border-green-400 border-t-transparent rounded-full animate-spin" />
        <span className="text-sm">Loading chart data…</span>
      </div>
    </div>
  )

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-3xl font-bold text-gray-900">Environmental Trends</h1>
          <p className="mt-1 text-gray-600">Historical sensor data analysis</p>
        </div>
        
        {/* Time Period Tabs */}
        <div className="flex gap-2">
          {TIME_PERIODS.map(p => (
            <button
              key={p.value}
              onClick={() => setPeriod(p.value)}
              className={`px-4 py-2 rounded-lg font-medium transition-colors ${
                period === p.value
                  ? 'bg-green-600 text-white'
                  : 'bg-gray-100 text-gray-700 hover:bg-gray-200'
              }`}
            >
              {p.label}
            </button>
          ))}
        </div>
      </div>

      {/* 4-Chart Grid */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        {/* Temperature Trend */}
        <div className="bg-white rounded-xl shadow-sm border border-gray-200 p-6">
          <h2 className="text-lg font-semibold text-gray-900 mb-4">Temperature Trend</h2>
          {isFetching ? <ChartSkeleton /> : (
          <ResponsiveContainer width="100%" height={250}>
            <AreaChart data={chartData}>
              <defs>
                <linearGradient id="colorTemp" x1="0" y1="0" x2="0" y2="1">
                  <stop offset="5%" stopColor="#ef4444" stopOpacity={0.4}/>
                  <stop offset="95%" stopColor="#ef4444" stopOpacity={0.05}/>
                </linearGradient>
              </defs>
              <CartesianGrid strokeDasharray="3 3" stroke="#f0f0f0" />
              <XAxis dataKey="time" tick={{ fontSize: 12 }} axisLine={{ stroke: '#e0e0e0' }} />
              <YAxis tick={{ fontSize: 12 }} axisLine={{ stroke: '#e0e0e0' }} label={{ value: '°C', angle: -90, position: 'insideLeft' }} />
              <Tooltip />
              <Area type="monotone" dataKey="temperature" stroke="#ef4444" fillOpacity={1} fill="url(#colorTemp)" strokeWidth={2} />
            </AreaChart>
          </ResponsiveContainer>
          )}
        </div>

        {/* Humidity */}
        <div className="bg-white rounded-xl shadow-sm border border-gray-200 p-6">
          <h2 className="text-lg font-semibold text-gray-900 mb-4">Humidity</h2>
          {isFetching ? <ChartSkeleton /> : (
          <ResponsiveContainer width="100%" height={250}>
            <AreaChart data={chartData}>
              <defs>
                <linearGradient id="colorHumidity" x1="0" y1="0" x2="0" y2="1">
                  <stop offset="5%" stopColor="#22c55e" stopOpacity={0.4}/>
                  <stop offset="95%" stopColor="#22c55e" stopOpacity={0.05}/>
                </linearGradient>
              </defs>
              <CartesianGrid strokeDasharray="3 3" stroke="#f0f0f0" />
              <XAxis dataKey="time" tick={{ fontSize: 12 }} axisLine={{ stroke: '#e0e0e0' }} />
              <YAxis tick={{ fontSize: 12 }} axisLine={{ stroke: '#e0e0e0' }} label={{ value: '%', angle: -90, position: 'insideLeft' }} />
              <Tooltip />
              <Area type="monotone" dataKey="humidity" stroke="#22c55e" fillOpacity={1} fill="url(#colorHumidity)" strokeWidth={2} />
            </AreaChart>
          </ResponsiveContainer>
          )}
        </div>

        {/* Soil Moisture Levels */}
        <div className="bg-white rounded-xl shadow-sm border border-gray-200 p-6">
          <h2 className="text-lg font-semibold text-gray-900 mb-4">Soil Moisture Levels</h2>
          {isFetching ? <ChartSkeleton /> : (
          <ResponsiveContainer width="100%" height={250}>
            <LineChart data={chartData}>
              <CartesianGrid strokeDasharray="3 3" stroke="#f0f0f0" />
              <XAxis dataKey="time" tick={{ fontSize: 12 }} axisLine={{ stroke: '#e0e0e0' }} />
              <YAxis tick={{ fontSize: 12 }} axisLine={{ stroke: '#e0e0e0' }} label={{ value: '%', angle: -90, position: 'insideLeft' }} />
              <Tooltip />
              <Line type="monotone" dataKey="soilMoisture" stroke="#3b82f6" strokeWidth={2} dot={{ fill: '#3b82f6', r: 3 }} />
            </LineChart>
          </ResponsiveContainer>
          )}
        </div>

        {/* Light Intensity */}
        <div className="bg-white rounded-xl shadow-sm border border-gray-200 p-6">
          <h2 className="text-lg font-semibold text-gray-900 mb-4">Light Intensity</h2>
          {isFetching ? <ChartSkeleton /> : (
          <ResponsiveContainer width="100%" height={250}>
            <BarChart data={chartData}>
              <CartesianGrid strokeDasharray="3 3" stroke="#f0f0f0" />
              <XAxis dataKey="time" tick={{ fontSize: 12 }} axisLine={{ stroke: '#e0e0e0' }} />
              <YAxis tick={{ fontSize: 12 }} axisLine={{ stroke: '#e0e0e0' }} label={{ value: 'lx', angle: -90, position: 'insideLeft' }} />
              <Tooltip />
              <Bar dataKey="lightLevel" fill="#eab308" radius={[4, 4, 0, 0]} />
            </BarChart>
          </ResponsiveContainer>
          )}
        </div>
      </div>
    </div>
  )
}
