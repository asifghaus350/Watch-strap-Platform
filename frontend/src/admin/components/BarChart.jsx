import { useId } from 'react'

import { formatDay } from '../format'

/**
 * Daily bars with a hover/focus tooltip. Built from plain elements so it
 * resizes with its container. A hidden table carries the same numbers for
 * screen readers.
 *
 * data: [{ date: "2026-09-30", value, detail? }]
 */
export default function BarChart({ data, formatValue, label, height = 'h-48' }) {
  const tableId = useId()
  const max = Math.max(...data.map((point) => point.value), 0)
  // About five evenly spaced date labels, always including the last day.
  const step = Math.max(1, Math.ceil(data.length / 5))
  const labelled = data
    .map((point, index) => ({ point, index }))
    .filter(({ index }) => index % step === 0 || index === data.length - 1)
    // Drop a label that would sit too close to the last one and overlap it.
    .filter(({ index }, position, list) => position === list.length - 1 || data.length - 1 - index >= step)

  return (
    <figure aria-describedby={tableId}>
      <figcaption className="sr-only">{label}</figcaption>
      <div className="flex gap-3">
        <div className={`flex ${height} flex-col justify-between py-0.5 text-right text-[11px] text-muted`} aria-hidden="true">
          <span>{formatValue(max)}</span>
          <span>{formatValue(Math.round(max / 2))}</span>
          <span>0</span>
        </div>

        <div className="min-w-0 flex-1">
          <div className={`relative flex ${height} items-end gap-[3px] border-b border-l border-line`}>
            <div className="pointer-events-none absolute inset-x-0 top-0 border-t border-dashed border-line" aria-hidden="true" />
            <div className="pointer-events-none absolute inset-x-0 top-1/2 border-t border-dashed border-line" aria-hidden="true" />
            {data.map((point) => {
              const percent = max ? Math.max((point.value / max) * 100, point.value ? 2 : 0) : 0
              const text = `${formatDay(point.date)}: ${formatValue(point.value)}${point.detail ? ` · ${point.detail}` : ''}`
              return (
                <div key={point.date} className="group relative flex h-full min-w-0 flex-1 items-end" tabIndex={0} role="img" aria-label={text}>
                  <div
                    className="w-full rounded-t-sm bg-cognac/80 transition group-hover:bg-cognac group-focus:bg-cognac"
                    style={{ height: `${percent}%` }}
                  />
                  <span className="pointer-events-none absolute bottom-full left-1/2 z-10 mb-1 hidden -translate-x-1/2 whitespace-nowrap rounded-md bg-ink px-2 py-1 text-xs text-paper shadow-lg group-hover:block group-focus:block">
                    {text}
                  </span>
                </div>
              )
            })}
          </div>
          <div className="relative mt-1.5 h-4 text-[11px] text-muted" aria-hidden="true">
            {labelled.map(({ point, index }) => {
              const center = ((index + 0.5) / data.length) * 100
              // Keep the first and last labels inside the chart.
              const shift = center < 10 ? 'translate-x-0' : center > 90 ? '-translate-x-full' : '-translate-x-1/2'
              return (
                <span
                  key={point.date}
                  className={`absolute top-0 whitespace-nowrap ${shift}`}
                  style={{ left: center < 10 ? 0 : center > 90 ? '100%' : `${center}%` }}
                >
                  {formatDay(point.date)}
                </span>
              )
            })}
          </div>
        </div>
      </div>

      {/* sr-only on a wrapper: a table ignores the 1px size and would widen the page. */}
      <div className="sr-only">
        <table id={tableId}>
          <caption>{label}</caption>
          <thead>
            <tr>
              <th scope="col">Day</th>
              <th scope="col">Value</th>
            </tr>
          </thead>
          <tbody>
            {data.map((point) => (
              <tr key={point.date}>
                <td>{formatDay(point.date)}</td>
                <td>{formatValue(point.value)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </figure>
  )
}
