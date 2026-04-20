interface LightGaugeProps {
  value: number       // 0–100 (lightPercent)
  statusLabel: string
  statusColor: string // tailwind bg class
}

/**
 * Light Intensity card — same layout as SemicircleGauge:
 * title row → value+unit → horizontal indicator bar → legend dots → status badge
 */
export default function LightGauge({ value, statusLabel, statusColor }: LightGaugeProps) {
  const pct = Math.min(100, Math.max(0, value))

  return (
    <div className="bg-white rounded-2xl shadow-sm border border-gray-100 p-4 flex flex-col items-center justify-between h-full" style={{ minWidth: 170 }}>

      {/* Title row — identical to SemicircleGauge */}
      <div className="flex w-full items-center justify-between mb-1">
        <div className="flex items-center gap-1.5 text-sm font-semibold text-gray-800">
          <span className="text-base">🌟</span>
          Light Intensity
        </div>
        <span className="text-gray-400 text-lg leading-none cursor-default">⋮</span>
      </div>

      {/* Value + unit inline */}
      <div className="flex items-baseline justify-center gap-1" style={{ height: 60 }}>
        <span className="text-2xl font-bold text-gray-900 leading-tight">{Math.round(pct)}</span>
        <span className="text-xs text-gray-500">lx</span>
      </div>

      {/* Horizontal indicator bar + knob — unchanged */}
      <div className="w-full relative mb-2" style={{ height: 24 }}>
        <div
          className="absolute inset-y-0 left-0 right-0 rounded-full"
          style={{
            background: 'linear-gradient(to right, #ca8a04 0%, #eab308 40%, #84cc16 70%, #22c55e 100%)',
          }}
        />
        <div
          className="absolute top-1/2 -translate-y-1/2 w-6 h-6 bg-white border-2 border-gray-300 rounded-full shadow-md transition-all duration-700"
          style={{ left: `calc(${pct}% - 12px)` }}
        />
      </div>

      {/* Legend dots — identical to SemicircleGauge */}
      <div className="flex flex-nowrap justify-center gap-x-2 mt-1 mb-3 overflow-hidden">
        {[
          { label: 'Low',      color: '#ca8a04' },
          { label: 'Moderate', color: '#eab308' },
          { label: 'High',     color: '#22c55e' },
        ].map((l) => (
          <span key={l.label} className="flex items-center gap-1 text-xs text-gray-600">
            <span className="inline-block w-2.5 h-2.5 rounded-full" style={{ backgroundColor: l.color }} />
            {l.label}
          </span>
        ))}
      </div>

      {/* Status badge — identical to SemicircleGauge */}
      <button className={`w-full py-1.5 rounded-lg text-white text-sm font-semibold ${statusColor} transition-colors`}>
        {statusLabel}
      </button>
    </div>
  )
}
