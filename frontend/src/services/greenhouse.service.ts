import api from './api'

// Types
export interface SensorReading {
  timestamp: string
  soilMoisture: number
  temperature: number
  humidity: number
  lightPercent: number
  soilTemperature: number
  moisture_status: string
  temperature_status: string
  light_condition: string
  plant_health_score: number
  stress_level: string
  alert_level: string
  recommendation: string
}

export interface DashboardOverview {
  latest_readings: SensorReading
  plant_health: any
  environmental_stability: any
  active_alerts: any[]
  trends_summary: any
}

export interface HistoricalData {
  timestamp: string
  [key: string]: number | string
}

export interface Statistics {
  count: number
  mean: number
  std: number
  min: number
  max: number
  median: number
  q25: number
  q75: number
}

// Sensor APIs
export const sensorApi = {
  getCurrentReadings: () => 
    api.get<SensorReading>('/sensors/current'),
  
  getHistory: (params?: { hours?: number; interval?: string; sensor?: string }) =>
    api.get<HistoricalData[]>('/sensors/history', { params }),
  
  getStatistics: (sensor: string, period: string = '24h') =>
    api.get<Statistics>(`/sensors/statistics/${sensor}`, { params: { period } }),
  
  getComparison: (sensors: string[], startDate?: string, endDate?: string) =>
    api.get('/sensors/comparison', { 
      params: { sensors: sensors.join(','), start_date: startDate, end_date: endDate } 
    }),
}

// Dashboard APIs
export const dashboardApi = {
  getOverview: () =>
    api.get<DashboardOverview>('/dashboard/overview'),
  
  getEnvironmentalStability: (period: string = '24h') =>
    api.get('/dashboard/environmental-stability', { params: { period } }),
  
  getTrends: (period: string = '24h', granularity: string = '1hour') =>
    api.get('/dashboard/trends', { params: { period, granularity } }),
  
  getAlerts: (severity?: string) =>
    api.get('/dashboard/alerts', { params: { severity } }),
  
  getRecommendations: () =>
    api.get('/dashboard/recommendations'),

  getPredictiveInsights: () =>
    api.get('/dashboard/predictive-insights'),
}

// Analytics APIs
export const analyticsApi = {
  getPlantHealth: () =>
    api.get('/analytics/plant-health'),
  
  getStressTimeline: (hours: number = 24) =>
    api.get('/analytics/stress-timeline', { params: { hours } }),
  
  getPredictions: () =>
    api.get('/analytics/predictions'),
  
  getCorrelations: (period: string = '24h') =>
    api.get('/analytics/correlations', { params: { period } }),
  
  getAnomalies: (hours: number = 168) =>
    api.get('/analytics/anomalies', { params: { hours } }),
  
  getAnomaliesML: (hours: number = 48) =>
    api.get('/analytics/anomalies-ml', { params: { hours } }),

  getLearnedThresholds: () =>
    api.get('/analytics/learned-thresholds'),

  getBehaviorClusters: (hours: number = 168) =>
    api.get('/analytics/behavior-clusters', { params: { hours } }),

  getOptimalRanges: () =>
    api.get('/analytics/optimal-ranges'),
}

// Chatbot APIs
export const chatbotApi = {
  sendMessage: (message: string, sessionId?: string) =>
    api.post('/chatbot/chat', { message, session_id: sessionId }),
  
  getSuggestedQuestions: () =>
    api.get('/chatbot/suggested-questions'),
  
  getCapabilities: () =>
    api.get('/chatbot/capabilities'),
  
  clearSession: (sessionId: string) =>
    api.delete(`/chatbot/session/${sessionId}`),
}
