import { useState } from 'react'
import { useQuery } from '@tanstack/react-query'
import { AlertTriangle, Droplet, Thermometer, Wind, CheckCircle } from 'lucide-react'
import { LineChart, Line, XAxis, YAxis, CartesianGrid, Tooltip, ResponsiveContainer, Legend } from 'recharts'
import api from '../services/api'

export default function Alerts() {
  const [activeTab, setActiveTab] = useState('active')

  // Fetch live alerts from backend
  const { data: alertsData, isLoading: alertsLoading } = useQuery({
    queryKey: ['alerts'],
    queryFn: () => api.get('/dashboard/alerts').then(r => r.data),
    refetchInterval: 30000,
  })

  // Fetch stress timeline (last 7 days) for the chart + History tab
  const { data: timelineData, isLoading: timelineLoading } = useQuery({
    queryKey: ['stressTimeline', 7],
    queryFn: () => api.get('/analytics/stress-timeline', { params: { days: 7 } }).then(r => r.data),
    staleTime: 5 * 60 * 1000,
  })

  // Fetch stress timeline (last 3 days) for 3 Days tab
  const { data: timeline3Data, isLoading: timeline3Loading } = useQuery({
    queryKey: ['stressTimeline', 3],
    queryFn: () => api.get('/analytics/stress-timeline', { params: { days: 3 } }).then(r => r.data),
    staleTime: 5 * 60 * 1000,
  })

  // Fetch live recommendations
  const { data: recsData } = useQuery({
    queryKey: ['recommendations'],
    queryFn: () => api.get('/dashboard/recommendations').then(r => r.data),
    refetchInterval: 60000,
  })

  const alerts: any[] = alertsData?.alerts ?? []
  const recommendations: any[] = recsData?.recommendations ?? recsData ?? []

  // Flatten timeline events for History / 3 Days tabs
  const flattenTimeline = (tl: Record<string, any[]> | undefined): any[] => {
    if (!tl) return []
    return Object.entries(tl)
      .sort(([a], [b]) => b.localeCompare(a)) // newest day first
      .flatMap(([, events]) =>
        [...events].sort((a, b) => b.timestamp.localeCompare(a.timestamp))
      )
  }

  const historyEvents = flattenTimeline(timelineData?.timeline?.timeline)
  const threeDayEvents = flattenTimeline(timeline3Data?.timeline?.timeline)

  // Build chart data from stress timeline
  const chartData: any[] = (() => {
    if (!timelineData?.timeline?.timeline) return []
    const tl = timelineData.timeline.timeline as Record<string, any[]>
    return Object.entries(tl)
      .sort(([a], [b]) => a.localeCompare(b))
      .map(([day, events]) => ({
        day: new Date(day).toLocaleDateString('en-US', { month: 'short', day: 'numeric' }),
        stressEvents: events.length,
        critical: events.filter((e: any) => e.severity >= 3).length,
        warning: events.filter((e: any) => e.severity === 2).length,
        mild: events.filter((e: any) => e.severity === 1).length,
      }))
  })()

  const getAlertIcon = (sensor: string) => {
    if (sensor?.toLowerCase().includes('moisture')) return Droplet
    if (sensor?.toLowerCase().includes('temperature')) return Thermometer
    if (sensor?.toLowerCase().includes('humidity')) return Wind
    return AlertTriangle
  }

  const getStatusBadge = (type: string) => {
    if (type === 'critical') return 'bg-red-100 text-red-800'
    if (type === 'warning')  return 'bg-orange-100 text-orange-800'
    return 'bg-yellow-100 text-yellow-800'
  }

  const getRecIcon = (category: string) => {
    if (category?.toLowerCase().includes('water')) return Droplet
    if (category?.toLowerCase().includes('temp') || category?.toLowerCase().includes('climat')) return Thermometer
    return CheckCircle
  }

  return (
    <div className="space-y-6 p-6">
      {/* Header */}
      <div>
        <h1 className="text-3xl font-bold text-gray-900">Environmental Alerts</h1>
        <p className="text-sm text-gray-500 mt-1">Live alerts based on ML-learned sensor thresholds</p>
      </div>

      {/* Tabs */}
      <div className="flex gap-2">
        {['active', 'history', '3days'].map(tab => (
          <button
            key={tab}
            onClick={() => setActiveTab(tab)}
            className={`px-4 py-2 rounded-lg font-medium transition-colors ${
              activeTab === tab
                ? 'bg-green-600 text-white'
                : 'bg-gray-100 text-gray-700 hover:bg-gray-200'
            }`}
          >
            {tab === 'active' ? 'Active' : tab === 'history' ? 'History' : '3 Days'}
          </button>
        ))}
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-4 gap-6">
        {/* Alert Table + Chart */}
        <div className="lg:col-span-3 space-y-6">

          {/* Alert Table */}
          <div className="bg-white rounded-xl shadow-sm border border-gray-200">
            <div className="p-6">
              <h2 className="text-lg font-semibold text-gray-900 mb-4">
                {activeTab === 'active' ? 'Active Alerts' : activeTab === 'history' ? 'Alert History — Last 7 Days' : 'Stress Events — Last 3 Days'}
                {activeTab === 'active' && alerts.length > 0 && (
                  <span className="ml-2 px-2 py-0.5 text-xs font-medium bg-red-100 text-red-700 rounded-full">
                    {alerts.length} active
                  </span>
                )}
                {activeTab === 'history' && historyEvents.length > 0 && (
                  <span className="ml-2 px-2 py-0.5 text-xs font-medium bg-gray-100 text-gray-600 rounded-full">
                    {historyEvents.length} events
                  </span>
                )}
                {activeTab === '3days' && threeDayEvents.length > 0 && (
                  <span className="ml-2 px-2 py-0.5 text-xs font-medium bg-blue-100 text-blue-700 rounded-full">
                    {threeDayEvents.length} events
                  </span>
                )}
              </h2>

              {/* Active tab */}
              {activeTab === 'active' && (
                <div className="overflow-x-auto">
                  <table className="w-full">
                    <thead className="bg-gray-50">
                      <tr>
                        <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">Type</th>
                        <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">Status</th>
                        <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">Value</th>
                        <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">Action</th>
                      </tr>
                    </thead>
                    <tbody className="bg-white divide-y divide-gray-200">
                      {alertsLoading ? (
                        <tr><td colSpan={4} className="px-6 py-8 text-center text-gray-400">Loading…</td></tr>
                      ) : alerts.length === 0 ? (
                        <tr>
                          <td colSpan={4} className="px-6 py-8 text-center">
                            <CheckCircle className="w-8 h-8 text-green-400 mx-auto mb-2" />
                            <p className="text-gray-500 font-medium">All conditions normal</p>
                            <p className="text-gray-400 text-sm">No active alerts at this time</p>
                          </td>
                        </tr>
                      ) : alerts.map((alert: any, index: number) => {
                        const Icon = getAlertIcon(alert.sensor)
                        return (
                          <tr key={index} className="hover:bg-gray-50">
                            <td className="px-6 py-4 whitespace-nowrap">
                              <div className="flex items-center gap-3">
                                <Icon className="w-5 h-5 text-gray-400" />
                                <span className="text-sm text-gray-900">{alert.message}</span>
                              </div>
                            </td>
                            <td className="px-6 py-4 whitespace-nowrap">
                              <span className={`px-3 py-1 inline-flex text-xs leading-5 font-semibold rounded-full ${getStatusBadge(alert.type)}`}>
                                {alert.type === 'critical' ? 'Critical' : 'Warning'}
                              </span>
                            </td>
                            <td className="px-6 py-4 whitespace-nowrap text-sm text-gray-500">
                              {alert.value != null ? `${alert.value}` : '—'}
                            </td>
                            <td className="px-6 py-4 whitespace-nowrap text-sm text-gray-500">
                              {alert.action ?? '—'}
                            </td>
                          </tr>
                        )
                      })}
                    </tbody>
                  </table>
                </div>
              )}

              {/* History / 3 Days tab — shared layout, different data */}
              {(activeTab === 'history' || activeTab === '3days') && (() => {
                const events = activeTab === 'history' ? historyEvents : threeDayEvents
                const loading = activeTab === 'history' ? timelineLoading : timeline3Loading
                const getSeverityBadge = (s: number) =>
                  s >= 3 ? 'bg-red-100 text-red-800' : s === 2 ? 'bg-orange-100 text-orange-800' : 'bg-yellow-100 text-yellow-800'
                const getSeverityLabel = (s: number) =>
                  s >= 3 ? 'Critical' : s === 2 ? 'Warning' : 'Mild'
                return (
                  <div className="overflow-x-auto">
                    <table className="w-full">
                      <thead className="bg-gray-50">
                        <tr>
                          <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">Time</th>
                          <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">Stressors</th>
                          <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">Severity</th>
                          <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">Status</th>
                        </tr>
                      </thead>
                      <tbody className="bg-white divide-y divide-gray-200">
                        {loading ? (
                          <tr><td colSpan={4} className="px-6 py-8 text-center text-gray-400">Loading…</td></tr>
                        ) : events.length === 0 ? (
                          <tr>
                            <td colSpan={4} className="px-6 py-8 text-center">
                              <CheckCircle className="w-8 h-8 text-green-400 mx-auto mb-2" />
                              <p className="text-gray-500 font-medium">No stress events recorded</p>
                              <p className="text-gray-400 text-sm">Greenhouse conditions were stable in this period</p>
                            </td>
                          </tr>
                        ) : events.map((ev: any, i: number) => (
                          <tr key={i} className="hover:bg-gray-50">
                            <td className="px-6 py-4 whitespace-nowrap text-sm text-gray-500">
                              {new Date(ev.timestamp).toLocaleString('en-US', { month: 'short', day: 'numeric', hour: '2-digit', minute: '2-digit' })}
                            </td>
                            <td className="px-6 py-4 text-sm text-gray-900">
                              <div className="flex flex-wrap gap-1">
                                {(ev.stressors as string[]).map((s, j) => (
                                  <span key={j} className="px-2 py-0.5 bg-gray-100 text-gray-700 rounded text-xs">{s}</span>
                                ))}
                              </div>
                            </td>
                            <td className="px-6 py-4 whitespace-nowrap">
                              <span className={`px-3 py-1 inline-flex text-xs leading-5 font-semibold rounded-full ${getSeverityBadge(ev.severity)}`}>
                                {getSeverityLabel(ev.severity)}
                              </span>
                            </td>
                            <td className="px-6 py-4 whitespace-nowrap">
                              <span className="px-3 py-1 inline-flex text-xs leading-5 font-semibold rounded-full bg-green-100 text-green-700">
                                Resolved
                              </span>
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                )
              })()}
            </div>
          </div>

          {/* Stress Events Chart */}
          <div className="bg-white rounded-xl shadow-sm border border-gray-200 p-6">
            <h2 className="text-lg font-semibold text-gray-900 mb-4">Stress Events — Last 7 Days</h2>
            {timelineLoading ? (
              <div className="h-52 bg-gray-50 rounded-lg animate-pulse" />
            ) : chartData.length === 0 ? (
              <div className="h-52 flex items-center justify-center text-gray-400 text-sm">
                No stress events recorded in this period
              </div>
            ) : (
              <ResponsiveContainer width="100%" height={220}>
                <LineChart data={chartData} margin={{ top: 4, right: 4, left: -10, bottom: 4 }}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#f0f0f0" />
                  <XAxis dataKey="day" tick={{ fontSize: 12 }} />
                  <YAxis tick={{ fontSize: 12 }} allowDecimals={false} />
                  <Tooltip contentStyle={{ fontSize: 12, borderRadius: 8 }} />
                  <Legend wrapperStyle={{ fontSize: 12 }} />
                  <Line type="monotone" dataKey="critical" stroke="#ef4444" strokeWidth={2} dot={{ r: 3 }} name="Critical" />
                  <Line type="monotone" dataKey="warning"  stroke="#f97316" strokeWidth={2} dot={{ r: 3 }} name="Warning" />
                  <Line type="monotone" dataKey="mild"     stroke="#eab308" strokeWidth={2} dot={{ r: 3 }} name="Mild" />
                </LineChart>
              </ResponsiveContainer>
            )}
          </div>
        </div>

        {/* Sidebar */}
        <div className="space-y-6">
          {/* Stress Severity Summary */}
          <div className="bg-white rounded-xl shadow-sm border border-gray-200 p-5">
            <h3 className="text-sm font-semibold text-gray-900 mb-3">Stress Summary</h3>
            <p className="text-xs text-gray-400 mb-4">Last 7 days</p>

            {timelineLoading ? (
              <div className="space-y-2 animate-pulse">
                {[1,2,3].map(i => <div key={i} className="h-8 bg-gray-100 rounded" />)}
              </div>
            ) : chartData.length === 0 ? (
              <div className="flex flex-col items-center justify-center py-4 text-gray-400">
                <CheckCircle className="w-7 h-7 text-green-400 mb-1" />
                <p className="text-xs">No stress events</p>
              </div>
            ) : (
              <div className="space-y-2">
                {chartData.slice(-7).map(d => (
                  <div key={d.day} className="flex items-center gap-2">
                    <span className="text-xs text-gray-500 w-16 flex-shrink-0">{d.day}</span>
                    <div className="flex gap-0.5 flex-1">
                      {d.critical > 0 && <div className="h-3 rounded-sm bg-red-500"    style={{ width: `${Math.min(d.critical * 12, 40)}px` }} title={`${d.critical} critical`} />}
                      {d.warning  > 0 && <div className="h-3 rounded-sm bg-orange-400" style={{ width: `${Math.min(d.warning  * 12, 40)}px` }} title={`${d.warning} warning`} />}
                      {d.mild     > 0 && <div className="h-3 rounded-sm bg-yellow-300" style={{ width: `${Math.min(d.mild     * 12, 40)}px` }} title={`${d.mild} mild`} />}
                      {d.stressEvents === 0 && <div className="h-3 rounded-sm bg-green-200 w-6" title="No stress" />}
                    </div>
                    <span className="text-xs text-gray-400">{d.stressEvents}</span>
                  </div>
                ))}
                <div className="flex gap-3 pt-2 text-xs text-gray-500 flex-wrap">
                  <span className="flex items-center gap-1"><span className="w-2.5 h-2.5 rounded-sm bg-red-500 inline-block" />Critical</span>
                  <span className="flex items-center gap-1"><span className="w-2.5 h-2.5 rounded-sm bg-orange-400 inline-block" />Warning</span>
                  <span className="flex items-center gap-1"><span className="w-2.5 h-2.5 rounded-sm bg-yellow-300 inline-block" />Mild</span>
                </div>
              </div>
            )}
          </div>

          {/* Recommendations */}
          <div className="bg-white rounded-xl shadow-sm border border-gray-200 p-5">
            <h3 className="text-sm font-semibold text-gray-900 mb-4">Recommendations</h3>
            <div className="space-y-3">
              {recommendations.length === 0 ? (
                <div className="text-center py-3">
                  <CheckCircle className="w-6 h-6 text-green-400 mx-auto mb-1" />
                  <p className="text-xs text-gray-400">No actions needed</p>
                </div>
              ) : recommendations.slice(0, 4).map((rec: any, i: number) => {
                const Icon = getRecIcon(rec.category)
                const bg   = rec.priority === 'high' ? 'bg-orange-50 border-orange-200' : 'bg-yellow-50 border-yellow-200'
                const iconColor = rec.priority === 'high' ? 'text-orange-500' : 'text-yellow-500'
                return (
                  <div key={i} className={`p-3 border rounded-lg ${bg}`}>
                    <div className="flex items-start gap-2">
                      <Icon className={`w-4 h-4 ${iconColor} mt-0.5 flex-shrink-0`} />
                      <div>
                        <p className="text-xs font-medium text-gray-900">{rec.category}:</p>
                        <p className="text-xs text-gray-600 mt-0.5">{rec.action}</p>
                      </div>
                    </div>
                  </div>
                )
              })}
            </div>
          </div>
        </div>
      </div>
    </div>
  )
}

