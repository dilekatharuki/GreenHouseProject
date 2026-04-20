import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query'
import { sensorApi, dashboardApi, analyticsApi, chatbotApi } from '../services/greenhouse.service'

const REALTIME_ENDPOINT = 'https://ooe38qd7ok.execute-api.ap-southeast-2.amazonaws.com/readings'

// Sensor Hooks
export const useCurrentReadings = () => {
  return useQuery({
    queryKey: ['currentReadings'],
    queryFn: async () => {
      // Use real-time AWS endpoint — returns array sorted newest-first; take [0]
      // cache: 'no-store' prevents browser from caching the response
      const res = await fetch(REALTIME_ENDPOINT, { cache: 'no-store' })
      const data: any[] = await res.json()
      const d = data[0] ?? {}
      // soilMoisture is raw ADC (0-4095) — convert to 0-100%
      return {
        soilMoisture: parseFloat(((d.soilMoisture ?? 0) / 4095 * 100).toFixed(1)),
        soilMoistureRaw: d.soilMoisture ?? 0,
        soilMoistureStatus: d.moisture_status ?? 'Unknown',
        temperature: d.temperature ?? 0,
        temperatureStatus: d.temperature_status ?? 'Unknown',
        humidity: d.humidity ?? 0,
        lightLevel: d.lightPercent ?? 0,
        lightCondition: d.light_condition ?? 'Unknown',
        soilTemperature: d.soilTemperature ?? 0,
        health_score: d.plant_health_score ?? 0,
        stress_level: d.stress_level ?? 'Unknown',
        alert_level: d.alert_level ?? 'Normal',
        recommendation: d.recommendation ?? '',
        timestamp: d.timestamp,
      }
    },
    refetchInterval: 5000,   // poll every 5 seconds
    staleTime: 0,            // override global 30s staleTime — always consider data stale so interval fires
    gcTime: 4500,            // keep previous value visible during the 5s poll gap (no flicker)
    refetchIntervalInBackground: true, // keep polling even when tab is not focused
  })
}

export const useSensorHistory = (hours: number = 24, interval: string = '5min', sensor?: string) => {
  return useQuery({
    queryKey: ['sensorHistory', hours, interval, sensor],
    // API returns { period, interval, data_points, data: [...] } — unwrap the data array
    queryFn: () => sensorApi.getHistory({ hours, interval, sensor }).then(res => (res.data as any).data as any[]),
  })
}

export const useSensorStatistics = (sensor: string, period: string = '24h') => {
  return useQuery({
    queryKey: ['sensorStatistics', sensor, period],
    queryFn: () => sensorApi.getStatistics(sensor, period).then(res => res.data),
    enabled: !!sensor,
  })
}

// Dashboard Hooks
export const useDashboardOverview = () => {
  return useQuery({
    queryKey: ['dashboardOverview'],
    queryFn: () => dashboardApi.getOverview().then(res => res.data),
    refetchInterval: 10000, // Refresh every 10 seconds
  })
}

export const useEnvironmentalStability = (period: string = '24h') => {
  return useQuery({
    queryKey: ['environmentalStability', period],
    queryFn: () => dashboardApi.getEnvironmentalStability(period).then(res => res.data),
  })
}

export const useTrends = (period: string = '24h', granularity: string = '1hour') => {
  return useQuery({
    queryKey: ['trends', period, granularity],
    // API returns { period, granularity, trends: { timestamps, soilMoisture, ... } } — unwrap trends key
    queryFn: () => dashboardApi.getTrends(period, granularity).then(res => (res.data as any).trends),
    staleTime: 2 * 60 * 1000,  // serve cached data for 2 min — re-clicking same tab is instant
    gcTime: 5 * 60 * 1000,
  })
}

export const useAlerts = (severity?: string) => {
  return useQuery({
    queryKey: ['alerts', severity],
    queryFn: () => dashboardApi.getAlerts(severity).then(res => res.data),
    refetchInterval: 30000,
    staleTime: 20 * 1000,  // don't re-fetch more often than every 20s
  })
}

export const useRecommendations = () => {
  return useQuery({
    queryKey: ['recommendations'],
    queryFn: () => dashboardApi.getRecommendations().then(res => res.data),
    staleTime: 30 * 1000,
    gcTime: 2 * 60 * 1000,
  })
}

export const usePredictiveInsights = () => {
  return useQuery({
    queryKey: ['predictiveInsights'],
    queryFn: () => dashboardApi.getPredictiveInsights().then(res => res.data),
    refetchInterval: 60000,   // refresh every 60s (backend caches for 60s anyway)
    staleTime: 55 * 1000,     // serve cached value for 55s before re-fetching
    gcTime: 2 * 60 * 1000,
  })
}

// Analytics Hooks
export const usePlantHealth = () => {
  return useQuery({
    queryKey: ['plantHealth'],
    queryFn: () => analyticsApi.getPlantHealth().then(res => res.data),
  })
}

export const useStressTimeline = (hours: number = 24) => {
  return useQuery({
    queryKey: ['stressTimeline', hours],
    queryFn: () => analyticsApi.getStressTimeline(hours).then(res => res.data),
  })
}

export const usePredictions = () => {
  return useQuery({
    queryKey: ['predictions'],
    queryFn: () => analyticsApi.getPredictions().then(res => res.data),
  })
}

export const useCorrelations = (period: string = '24h') => {
  return useQuery({
    queryKey: ['correlations', period],
    queryFn: () => analyticsApi.getCorrelations(period).then(res => res.data),
    staleTime: 5 * 60 * 1000, // 5-min client cache
  })
}

export const useAnomalies = (hours: number = 168) => {
  return useQuery({
    queryKey: ['anomalies', hours],
    queryFn: () => analyticsApi.getAnomalies(hours).then(res => res.data),
  })
}

export const useAnomaliesML = (hours: number = 48) => {
  return useQuery({
    queryKey: ['anomaliesML', hours],
    queryFn: () => analyticsApi.getAnomaliesML(hours).then(res => res.data),
    staleTime: 2 * 60 * 1000,
  })
}

export const useLearnedThresholds = () => {
  return useQuery({
    queryKey: ['learnedThresholds'],
    queryFn: () => analyticsApi.getLearnedThresholds().then(res => res.data),
    staleTime: 10 * 60 * 1000, // thresholds change rarely
  })
}

export const useBehaviorClusters = (hours: number = 168) => {
  return useQuery({
    queryKey: ['behaviorClusters', hours],
    queryFn: () => analyticsApi.getBehaviorClusters(hours).then(res => res.data),
    staleTime: 5 * 60 * 1000,
  })
}

// Chatbot Hooks
export const useSendMessage = () => {
  const queryClient = useQueryClient()
  
  return useMutation({
    mutationFn: ({ message, sessionId }: { message: string; sessionId?: string }) =>
      chatbotApi.sendMessage(message, sessionId).then(res => res.data),
    onSuccess: () => {
      // Optionally invalidate suggested questions
      queryClient.invalidateQueries({ queryKey: ['suggestedQuestions'] })
    },
  })
}

export const useSuggestedQuestions = () => {
  return useQuery({
    queryKey: ['suggestedQuestions'],
    queryFn: () => chatbotApi.getSuggestedQuestions().then(res => res.data),
  })
}

export const useChatbotCapabilities = () => {
  return useQuery({
    queryKey: ['chatbotCapabilities'],
    queryFn: () => chatbotApi.getCapabilities().then(res => res.data),
  })
}
