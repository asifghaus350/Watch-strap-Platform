import { useId, useState } from 'react'

import { CASE_FINISHES, DIALS, caseShapeFor, isDark, shade, strapWidthMm, textureFor } from '../../utils/strapPreview'

// The watch last chosen, kept while the customer switches colours and sizes.
const lastWatch = { finish: 'steel', dial: 'black' }

// Millimetres to drawing units: a 40 mm case is 144 units across.
const PX = 3.6
const CENTER = 200

/** The strap's surface: base colour, texture pattern and stitching. */
function strapLook(hex, texture, ids) {
  const stitch = isDark(hex) ? shade(hex, 0.55) : shade(hex, -0.45)
  return {
    fill: hex,
    // Suede's nap is a noise filter drawn over the pieces (see WatchDrawing), not a pattern.
    pattern: { rubber: ids.ribs, nylon: ids.weave, sailcloth: ids.sail, canvas: ids.canvas }[texture] ?? null,
    stitch: ['leather', 'suede', 'sailcloth', 'canvas'].includes(texture) ? stitch : null,
    gloss: texture === 'rubber' ? 0.35 : texture === 'leather' ? 0.18 : 0.06,
  }
}

/** One straight strap section, with its surface, edge shading and optional stitching. */
function StrapPiece({ x, y, width, height, look, ids, round = 'none' }) {
  const radius = width * 0.18
  const path =
    round === 'bottom'
      ? `M${x} ${y} h${width} v${height - radius} q0 ${radius} ${-radius} ${radius} h${-(width - radius * 2)} q${-radius} 0 ${-radius} ${-radius} Z`
      : `M${x} ${y} h${width} v${height} h${-width} Z`
  const inset = 5
  return (
    <g>
      <path d={path} fill={look.fill} />
      {look.pattern ? <path d={path} fill={`url(#${look.pattern})`} /> : null}
      <path d={path} fill={`url(#${ids.edges})`} />
      <path d={path} fill={`url(#${ids.gloss})`} opacity={look.gloss} />
      {look.stitch ? (
        <g stroke={look.stitch} strokeWidth="1.6" strokeDasharray="5 4" strokeLinecap="round" opacity="0.9">
          <line x1={x + inset} y1={y} x2={x + inset} y2={y + height - (round === 'bottom' ? radius : 0)} />
          <line x1={x + width - inset} y1={y} x2={x + width - inset} y2={y + height - (round === 'bottom' ? radius : 0)} />
        </g>
      ) : null}
    </g>
  )
}

function WatchDrawing({ product, variant, finish, dial, label }) {
  const uid = useId().replace(/[^a-zA-Z0-9]/g, '')
  const ids = Object.fromEntries(['edges', 'gloss', 'metal', 'suede', 'ribs', 'weave', 'sail', 'canvas', 'shadow'].map((key) => [key, `${key}${uid}`]))
  const hex = variant?.colorId?.hexCode || '#8a6a4f'
  const texture = textureFor(variant?.materialId?.name, product?.name)
  const square = caseShapeFor(product) === 'square'
  const width = (square ? 24 : strapWidthMm(variant)) * PX
  const left = CENTER - width / 2
  const look = strapLook(hex, texture, ids)
  const metal = CASE_FINISHES[finish]
  const face = DIALS[dial]
  const nylon = texture === 'nylon'
  const holes = isDark(hex) ? shade(hex, -0.6) : shade(hex, -0.55)

  // Case: 40 mm round, or a 40 × 46 mm rounded square for Apple Watch bands.
  const radius = 20 * PX
  const caseWidth = 40 * PX
  const caseHeight = 46 * PX

  return (
    <svg viewBox="0 0 400 400" role="img" aria-label={label} className="size-full" data-texture={texture} data-strap-width={Math.round(width / PX)}>
      <defs>
        <linearGradient id={ids.edges} x1="0" x2="1">
          <stop offset="0" stopColor="#000" stopOpacity="0.28" />
          <stop offset="0.12" stopColor="#000" stopOpacity="0" />
          <stop offset="0.88" stopColor="#000" stopOpacity="0" />
          <stop offset="1" stopColor="#000" stopOpacity="0.28" />
        </linearGradient>
        <linearGradient id={ids.gloss} x1="0" x2="1">
          <stop offset="0.3" stopColor="#fff" stopOpacity="0" />
          <stop offset="0.45" stopColor="#fff" stopOpacity="1" />
          <stop offset="0.6" stopColor="#fff" stopOpacity="0" />
        </linearGradient>
        <linearGradient id={ids.metal} x1="0" y1="0" x2="1" y2="1">
          <stop offset="0" stopColor={metal.light} />
          <stop offset="0.5" stopColor={metal.mid} />
          <stop offset="1" stopColor={metal.dark} />
        </linearGradient>
        <filter id={ids.suede} x="0" y="0" width="100%" height="100%">
          <feTurbulence type="fractalNoise" baseFrequency="1.2" numOctaves="2" seed="3" />
          <feColorMatrix values="0 0 0 0 0  0 0 0 0 0  0 0 0 0 0  0 0 0 0.35 0" />
        </filter>
        <pattern id={ids.ribs} width="12" height="12" patternUnits="userSpaceOnUse">
          <rect y="10" width="12" height="2" fill="#000" opacity="0.18" />
        </pattern>
        <pattern id={ids.weave} width="6" height="4" patternUnits="userSpaceOnUse">
          <rect width="6" height="1.4" fill="#fff" opacity="0.12" />
          <rect y="2" width="3" height="1.2" fill="#000" opacity="0.12" />
        </pattern>
        <pattern id={ids.sail} width="8" height="8" patternUnits="userSpaceOnUse" patternTransform="rotate(45)">
          <rect width="8" height="2" fill="#fff" opacity="0.1" />
          <rect width="2" height="8" fill="#000" opacity="0.1" />
        </pattern>
        <pattern id={ids.canvas} width="5" height="5" patternUnits="userSpaceOnUse">
          <rect width="5" height="1" fill="#000" opacity="0.12" />
          <rect width="1" height="5" fill="#fff" opacity="0.1" />
        </pattern>
        <filter id={ids.shadow} x="-30%" y="-30%" width="160%" height="160%">
          <feDropShadow dx="0" dy="6" stdDeviation="8" floodColor="#000" floodOpacity="0.28" />
        </filter>
      </defs>

      <g filter={`url(#${ids.shadow})`}>
        {nylon ? (
          // One piece that passes under the case, with metal keepers and a buckle.
          <>
            <StrapPiece x={left} y={-10} width={width} height={420} look={look} ids={ids} />
            {[312, 336].map((y) => (
              <rect key={y} x={left - 4} y={y} width={width + 8} height={9} rx="3" fill={`url(#${ids.metal})`} />
            ))}
            <rect x={left - 7} y={18} width={width + 14} height={34} rx="7" fill="none" stroke={`url(#${ids.metal})`} strokeWidth="6" />
          </>
        ) : (
          <>
            {/* Buckle side (top): keeper and pin buckle near the end. */}
            <StrapPiece x={left} y={-10} width={width} height={CENTER + 10} look={look} ids={ids} />
            <rect x={left - 7} y={12} width={width + 14} height={34} rx="7" fill="none" stroke={`url(#${ids.metal})`} strokeWidth="6" />
            <line x1={CENTER} y1={14} x2={CENTER} y2={44} stroke={`url(#${ids.metal})`} strokeWidth="4" strokeLinecap="round" />
            <rect x={left - 2} y={62} width={width + 4} height={12} rx="3" fill={shade(hex, isDark(hex) ? 0.08 : -0.12)} />
            {/* Tail side (bottom): holes. */}
            <StrapPiece x={left} y={CENTER} width={width} height={230} look={look} ids={ids} />
            {[300, 324, 348, 372].map((y) => (
              <circle key={y} cx={CENTER} cy={y} r={width * 0.05 + 1.5} fill={holes} />
            ))}
          </>
        )}
        {texture === 'suede' ? (
          // The matte nap of suede.
          <>
            <rect x={left} y={-10} width={width} height={CENTER + 10} filter={`url(#${ids.suede})`} />
            <rect x={left} y={CENTER} width={width} height={230} filter={`url(#${ids.suede})`} />
          </>
        ) : null}

        {square ? (
          <>
            <rect x={CENTER - caseWidth / 2} y={CENTER - caseHeight / 2} width={caseWidth} height={caseHeight} rx="38" fill={`url(#${ids.metal})`} />
            <rect x={CENTER + caseWidth / 2 - 3} y={CENTER - 38} width="10" height="26" rx="4" fill={metal.dark} />
            <rect x={CENTER - caseWidth / 2 + 9} y={CENTER - caseHeight / 2 + 9} width={caseWidth - 18} height={caseHeight - 18} rx="30" fill="#0b0b0c" />
            <rect x={CENTER - caseWidth / 2 + 18} y={CENTER - caseHeight / 2 + 18} width={caseWidth - 36} height={caseHeight - 36} rx="24" fill={face.face} />
          </>
        ) : (
          <>
            {/* Lugs either side of the strap. */}
            {[-1, 1].map((side) =>
              [CENTER - radius - 22, CENTER + radius - 18].map((y) => (
                <rect key={`${side}${y}`} x={side < 0 ? left - 12 : left + width + 2} y={y} width="10" height="40" rx="4" fill={`url(#${ids.metal})`} />
              ))
            )}
            <rect x={CENTER + radius - 4} y={CENTER - 10} width="14" height="20" rx="4" fill={metal.dark} />
            <circle cx={CENTER} cy={CENTER} r={radius} fill={`url(#${ids.metal})`} />
            <circle cx={CENTER} cy={CENTER} r={radius - 9} fill={face.face} />
          </>
        )}

        {/* Hour marks and hands (10:10). */}
        <g stroke={face.marks} strokeLinecap="round">
          {Array.from({ length: 12 }, (_, hour) => {
            const angle = (hour * Math.PI) / 6
            const outer = square ? 46 : radius - 16
            const inner = outer - (hour % 3 === 0 ? 10 : 6)
            return (
              <line
                key={hour}
                x1={CENTER + Math.sin(angle) * inner}
                y1={CENTER - Math.cos(angle) * inner}
                x2={CENTER + Math.sin(angle) * outer}
                y2={CENTER - Math.cos(angle) * outer}
                strokeWidth={hour % 3 === 0 ? 3 : 1.6}
              />
            )
          })}
          <line x1={CENTER} y1={CENTER} x2={CENTER - 22} y2={CENTER - 14} strokeWidth="4" />
          <line x1={CENTER} y1={CENTER} x2={CENTER + 30} y2={CENTER - 26} strokeWidth="3" />
        </g>
        <circle cx={CENTER} cy={CENTER} r="4" fill={face.marks} />
      </g>
    </svg>
  )
}

function Options({ legend, value, options, onChange }) {
  return (
    <fieldset className="flex flex-wrap items-center gap-1.5">
      <legend className="sr-only">{legend}</legend>
      <span className="mr-1 text-xs text-muted" aria-hidden="true">
        {legend}
      </span>
      {Object.entries(options).map(([key, option]) => (
        <button
          key={key}
          type="button"
          onClick={() => onChange(key)}
          aria-pressed={value === key}
          aria-label={`${legend}: ${option.label}`}
          className={`rounded-full border px-3 py-1 text-xs transition ${value === key ? 'border-ink bg-ink text-paper' : 'border-line hover:border-ink'}`}
        >
          {option.label}
        </button>
      ))}
    </fieldset>
  )
}

/**
 * The selected strap drawn on a watch: its colour, material texture and lug
 * width, on a case and dial the customer picks. An illustration, not a photo.
 */
export default function StrapPreview({ product, variant }) {
  const [finish, setFinishState] = useState(lastWatch.finish)
  const [dial, setDialState] = useState(lastWatch.dial)
  const setFinish = (value) => setFinishState((lastWatch.finish = value))
  const setDial = (value) => setDialState((lastWatch.dial = value))
  const texture = textureFor(variant?.materialId?.name, product?.name)
  const size = variant?.optionLabel || variant?.lugWidthId?.label || ''
  const label = `${[variant?.colorId?.name, variant?.materialId?.name].filter(Boolean).join(' ') || product.name} strap${size ? `, ${size}` : ''}, on a ${CASE_FINISHES[finish].label.toLowerCase()} watch with a ${DIALS[dial].label.toLowerCase()} dial`

  return (
    <div className="flex size-full flex-col">
      <div className="min-h-0 flex-1">
        <WatchDrawing product={product} variant={variant} finish={finish} dial={dial} label={label} />
      </div>
      <div className="space-y-2 border-t border-line/70 bg-surface/80 px-4 py-3">
        <div className="flex flex-wrap gap-x-5 gap-y-2">
          <Options legend="Case" value={finish} options={CASE_FINISHES} onChange={setFinish} />
          <Options legend="Dial" value={dial} options={DIALS} onChange={setDial} />
        </div>
        <p className="text-xs text-muted">
          An illustration of the {texture === 'leather' ? 'leather' : texture} strap at its real width. Colours vary between screens.
        </p>
      </div>
    </div>
  )
}
