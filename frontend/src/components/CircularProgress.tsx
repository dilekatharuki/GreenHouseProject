interface CircularProgressProps {
  value: number
  max: number
  title: string
  subtitle?: string
  size?: number
}

export default function CircularProgress({ value, max, title, subtitle, size = 160 }: CircularProgressProps) {
  const percentage = (value / max) * 100
  const radius = 60
  const circumference = 2 * Math.PI * radius
  const strokeDashoffset = circumference - (percentage / 100) * circumference

  const getColor = () => {
    if (percentage >= 80) return '#22c55e'
    if (percentage >= 60) return '#eab308'
    return '#ef4444'
  }

  const getLabel = () => {
    if (percentage >= 80) return 'Excellent'
    if (percentage >= 60) return 'Good'
    return 'Needs Attention'
  }

  return (
    <div className="bg-white rounded-xl shadow-sm border border-gray-200 p-6">
      <h3 className="text-sm font-semibold text-gray-900 mb-4">{title}</h3>
      <div className="flex flex-col items-center justify-center">
        <div className="relative" style={{ width: size, height: size }}>
          <svg className="transform -rotate-90" width={size} height={size}>
            {/* Background circle */}
            <circle
              cx={size / 2}
              cy={size / 2}
              r={radius}
              stroke="#e5e7eb"
              strokeWidth="12"
              fill="none"
            />
            {/* Progress circle */}
            <circle
              cx={size / 2}
              cy={size / 2}
              r={radius}
              stroke={getColor()}
              strokeWidth="12"
              fill="none"
              strokeDasharray={circumference}
              strokeDashoffset={strokeDashoffset}
              strokeLinecap="round"
              className="transition-all duration-500"
            />
          </svg>
          <div className="absolute inset-0 flex items-center justify-center flex-col">
            <span className="text-4xl font-bold text-gray-900">{value}</span>
            <span className="text-sm text-gray-600">/{max}</span>
          </div>
        </div>
        <p className="mt-4 text-sm font-semibold text-gray-700">{subtitle || getLabel()}</p>
      </div>
    </div>
  )
}
