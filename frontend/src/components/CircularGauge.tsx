import { ReactNode } from 'react'

export interface GaugeZone {
  from: number  // 0–1 fraction of arc
  to: number
  color: string
}

export interface GaugeLegend {
  label: string
  color: string
}

interface SemicircleGaugeProps {
  value: number
  min: number
  max: number
  title: string
  unit: string
  zones: GaugeZone[]       // colored arc segments
  legend: GaugeLegend[]    // dot legend at bottom
  statusLabel: string
  statusColor: string      // tailwind bg class e.g. 'bg-green-500'
  icon: ReactNode
}

/**
 * Speedometer-style semicircle gauge matching the screenshot design:
 * - Coloured arc segments (red / green / blue zones)
 * - Needle pointer rotated to current value
 * - Value + unit label under needle hub
 * - Dot legend row
 * - Solid coloured status badge
 */
export default function SemicircleGauge({
  value, min, max, title, unit, zones, legend, statusLabel, statusColor, icon,
}: SemicircleGaugeProps) {
  // Semicircle spans 180° — map value to angle (-90° left … +90° right)
  const fraction = Math.min(1, Math.max(0, (value - min) / (max - min)))

  const cx = 100
  const cy = 95   // slightly above centre so arc sits in top half
  const R = 72    // arc radius

  // Convert polar to cartesian (with 0° = right, angles go clockwise from top)
  const polarToCart = (r: number, deg: number) => ({
    x: cx + r * Math.cos((deg * Math.PI) / 180),
    y: cy + r * Math.sin((deg * Math.PI) / 180),
  })

  // Build arc path for each zone (arcs from 180° to 360° = left to right semicircle)
  const arcPath = (fromFrac: number, toFrac: number, r: number) => {
    const startDeg = 180 + fromFrac * 180
    const endDeg   = 180 + toFrac   * 180
    const s = polarToCart(r, startDeg)
    const e = polarToCart(r, endDeg)
    const large = toFrac - fromFrac > 0.5 ? 1 : 0
    return `M ${s.x} ${s.y} A ${r} ${r} 0 ${large} 1 ${e.x} ${e.y}`
  }

  // Needle tip and base
  const needleDeg = 180 + fraction * 180
  const tip = polarToCart(R - 8, needleDeg)
  const baseLeft  = polarToCart(8, needleDeg - 90)
  const baseRight = polarToCart(8, needleDeg + 90)

  return (
    <div className="bg-white rounded-2xl shadow-sm border border-gray-100 p-4 flex flex-col items-center justify-between h-full" style={{ minWidth: 170 }}>
      {/* Title row with icon */}
      <div className="flex w-full items-center justify-between mb-1">
        <div className="flex items-center gap-1.5 text-sm font-semibold text-gray-800">
          <span className="text-base">{icon}</span>
          {title}
        </div>
        <span className="text-gray-400 text-lg leading-none cursor-default">⋮</span>
      </div>

      {/* SVG gauge */}
      <svg viewBox="0 0 200 110" width="100%" style={{ maxWidth: 210, overflow: 'visible' }}>
        {/* Background arc */}
        <path
          d={arcPath(0, 1, R)}
          fill="none"
          stroke="#e5e7eb"
          strokeWidth="16"
          strokeLinecap="butt"
        />

        {/* Coloured zone arcs */}
        {zones.map((z, i) => (
          <path
            key={i}
            d={arcPath(z.from, z.to, R)}
            fill="none"
            stroke={z.color}
            strokeWidth="16"
            strokeLinecap="butt"
          />
        ))}

        {/* Needle */}
        <polygon
          points={`${tip.x},${tip.y} ${baseLeft.x},${baseLeft.y} ${baseRight.x},${baseRight.y}`}
          fill="#1f2937"
          className="transition-all duration-700"
        />

        {/* Hub circle */}
        <circle cx={cx} cy={cy} r="7" fill="#1f2937" />
        <circle cx={cx} cy={cy} r="3.5" fill="white" />

        {/* Value + unit inline */}
        <text x={cx} y={cy + 25} textAnchor="middle" fontSize="18" fontWeight="700" fill="#111827">
          {Number.isInteger(value) ? value : value.toFixed(1)}
          <tspan fontSize="14" fontWeight="400" fill="#6b7280" dy="-5">{unit}</tspan>
        </text>
      </svg>

      {/* Legend dots */}
      <div className="flex flex-nowrap justify-center py-1.5 gap-x-2 mt-1 mb-3 overflow-hidden">
        {legend.map((l) => (
          <span key={l.label} className="flex items-center gap-1 text-xs text-gray-600">
            <span className="inline-block w-2.5 h-2.5 rounded-full" style={{ backgroundColor: l.color }} />
            {l.label}
          </span>
        ))}
      </div>

      {/* Status badge */}
      <button
        className={`w-full py-1.5 rounded-lg text-white text-sm font-semibold ${statusColor} transition-colors`}
      >
        {statusLabel}
      </button>
    </div>
  )
}
