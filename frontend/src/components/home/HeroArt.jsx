import { useId } from 'react'

/**
 * The home hero's picture until the store uploads a photo (Store settings,
 * Homepage): our own drawing, no brand marks. A watch on a brown leather
 * strap and three straps (green leather, tan suede, black rubber) on a
 * stone block, in front of a Watch Strap Co. box.
 */

/** A strap standing on its tip, buckle at the top. */
function StandingStrap({ x, angle, fill, edge, stitch, pattern, filter, ids, holes = true }) {
  const width = 58
  const height = 330
  return (
    <g transform={`translate(${x} 548) rotate(${angle})`}>
      <ellipse cx="6" cy="2" rx="40" ry="9" fill="#000" opacity="0.18" filter={`url(#${ids.blur})`} />
      <g transform={`translate(${-width / 2} ${-height})`}>
        <rect width={width} height={height} rx="27" fill={fill} filter={filter} />
        {pattern ? <rect width={width} height={height} rx="27" fill={`url(#${pattern})`} /> : null}
        <rect width={width} height={height} rx="27" fill={`url(#${ids.strapEdge})`} />
        <rect x="0" y="0" width={width} height={height} rx="27" fill="none" stroke={edge} strokeWidth="1.5" opacity="0.6" />
        {stitch ? (
          <g stroke={stitch} strokeWidth="1.6" strokeDasharray="5 4" strokeLinecap="round" opacity="0.85">
            <path d={`M7 70V${height - 26}`} />
            <path d={`M${width - 7} 70V${height - 26}`} />
          </g>
        ) : null}
        {holes
          ? [150, 185, 220, 255].map((y) => <ellipse key={y} cx={width / 2} cy={y} rx="3.6" ry="4.4" fill="#000" opacity="0.45" />)
          : null}
        {/* Keeper and buckle */}
        <rect x="-3" y="62" width={width + 6} height="12" rx="4" fill={fill} stroke={edge} strokeWidth="1.5" />
        <rect x="-9" y="8" width={width + 18} height="50" rx="10" fill="none" stroke={`url(#${ids.steel})`} strokeWidth="7" />
        <path d={`M${width / 2} 12V54`} stroke={`url(#${ids.steel})`} strokeWidth="5" strokeLinecap="round" />
      </g>
    </g>
  )
}

export default function HeroArt({ className = '' }) {
  const uid = useId().replace(/[^a-zA-Z0-9]/g, '')
  const ids = Object.fromEntries(
    ['sky', 'stoneTop', 'stoneFront', 'speckle', 'steel', 'dial', 'leather', 'green', 'suede', 'rubber', 'ribs', 'strapEdge', 'blur', 'soft', 'nap', 'box', 'gold'].map((key) => [key, `${key}${uid}`])
  )

  return (
    <svg viewBox="0 0 640 600" preserveAspectRatio="xMidYMid slice" className={className} role="img" aria-label="A watch on a brown leather strap beside green leather, tan suede and black rubber straps">
      <defs>
        <linearGradient id={ids.sky} x1="0" y1="0" x2="1" y2="1">
          <stop offset="0" stopColor="#efe6d8" />
          <stop offset="1" stopColor="#ddd0bd" />
        </linearGradient>
        <linearGradient id={ids.stoneTop} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#e3d9cc" />
          <stop offset="1" stopColor="#d3c6b5" />
        </linearGradient>
        <linearGradient id={ids.stoneFront} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#c8b9a5" />
          <stop offset="1" stopColor="#b3a28c" />
        </linearGradient>
        <pattern id={ids.speckle} width="23" height="19" patternUnits="userSpaceOnUse">
          <circle cx="3" cy="4" r="0.9" fill="#7d6f5f" opacity="0.35" />
          <circle cx="15" cy="11" r="0.7" fill="#5d5145" opacity="0.3" />
          <circle cx="9" cy="16" r="1.1" fill="#fff" opacity="0.35" />
          <circle cx="20" cy="2" r="0.6" fill="#fff" opacity="0.4" />
        </pattern>
        <linearGradient id={ids.steel} x1="0" y1="0" x2="1" y2="1">
          <stop offset="0" stopColor="#f2f2f0" />
          <stop offset="0.45" stopColor="#a9aba9" />
          <stop offset="0.7" stopColor="#e3e4e2" />
          <stop offset="1" stopColor="#8b8d8b" />
        </linearGradient>
        <radialGradient id={ids.dial} cx="0.4" cy="0.35" r="0.75">
          <stop offset="0" stopColor="#2f6a52" />
          <stop offset="0.6" stopColor="#1b4636" />
          <stop offset="1" stopColor="#0f2c21" />
        </radialGradient>
        <linearGradient id={ids.leather} x1="0" y1="0" x2="1" y2="0">
          <stop offset="0" stopColor="#5a321c" />
          <stop offset="0.5" stopColor="#7b4a2b" />
          <stop offset="1" stopColor="#5a321c" />
        </linearGradient>
        <linearGradient id={ids.strapEdge} x1="0" y1="0" x2="1" y2="0">
          <stop offset="0" stopColor="#000" stopOpacity="0.28" />
          <stop offset="0.18" stopColor="#000" stopOpacity="0" />
          <stop offset="0.5" stopColor="#fff" stopOpacity="0.1" />
          <stop offset="0.82" stopColor="#000" stopOpacity="0" />
          <stop offset="1" stopColor="#000" stopOpacity="0.3" />
        </linearGradient>
        <pattern id={ids.ribs} width="58" height="9" patternUnits="userSpaceOnUse">
          <rect y="0" width="58" height="3" fill="#000" opacity="0.35" />
        </pattern>
        <filter id={ids.nap}>
          <feTurbulence type="fractalNoise" baseFrequency="0.9" numOctaves="2" seed="4" result="noise" />
          <feColorMatrix in="noise" type="saturate" values="0" result="grey" />
          <feComponentTransfer in="grey" result="faint">
            <feFuncA type="linear" slope="0.25" />
          </feComponentTransfer>
          <feComposite in="faint" in2="SourceGraphic" operator="in" result="grain" />
          <feBlend in="SourceGraphic" in2="grain" mode="multiply" />
        </filter>
        <filter id={ids.blur} x="-50%" y="-50%" width="200%" height="200%">
          <feGaussianBlur stdDeviation="6" />
        </filter>
        <filter id={ids.soft} x="-50%" y="-50%" width="200%" height="200%">
          <feGaussianBlur stdDeviation="14" />
        </filter>
        <linearGradient id={ids.box} x1="0" y1="0" x2="1" y2="1">
          <stop offset="0" stopColor="#24473a" />
          <stop offset="1" stopColor="#16301f" />
        </linearGradient>
        <linearGradient id={ids.gold} x1="0" y1="0" x2="1" y2="0">
          <stop offset="0" stopColor="#d8bc84" />
          <stop offset="1" stopColor="#b8945a" />
        </linearGradient>
      </defs>

      <rect width="640" height="600" fill={`url(#${ids.sky})`} />

      {/* Leaf shadows */}
      <g fill="#556b45" opacity="0.28" filter={`url(#${ids.soft})`}>
        <ellipse cx="150" cy="40" rx="60" ry="20" transform="rotate(-35 150 40)" />
        <ellipse cx="220" cy="90" rx="55" ry="18" transform="rotate(25 220 90)" />
        <ellipse cx="110" cy="120" rx="45" ry="15" transform="rotate(-10 110 120)" />
        <ellipse cx="260" cy="20" rx="40" ry="14" transform="rotate(40 260 20)" />
      </g>

      {/* The box */}
      <g>
        <rect x="390" y="0" width="250" height="300" fill={`url(#${ids.box})`} />
        <rect x="390" y="0" width="10" height="300" fill="#000" opacity="0.25" />
        <g fill={`url(#${ids.gold})`} fontFamily="Georgia, 'Times New Roman', serif" textAnchor="middle">
          <text x="520" y="92" fontSize="21" letterSpacing="4">WATCH STRAP</text>
          <text x="520" y="122" fontSize="21" letterSpacing="4">CO.</text>
          <rect x="490" y="138" width="60" height="1.5" />
          <text x="520" y="162" fontSize="10" letterSpacing="3">HANDCRAFTED STRAPS</text>
        </g>
      </g>

      {/* Stone block */}
      <path d="M120 400 L640 330 L640 372 L132 452 Z" fill={`url(#${ids.stoneTop})`} />
      <path d="M120 400 L640 330 L640 372 L132 452 Z" fill={`url(#${ids.speckle})`} />
      <path d="M132 452 L640 372 L640 600 L140 600 Z" fill={`url(#${ids.stoneFront})`} />
      <path d="M132 452 L640 372 L640 600 L140 600 Z" fill={`url(#${ids.speckle})`} />
      <path d="M132 452 L640 372" stroke="#fff" strokeOpacity="0.45" strokeWidth="1.5" />

      {/* Straps standing against the box */}
      <StandingStrap x={430} angle={-13} fill="#2c5a43" edge="#183526" stitch="#d9d2bf" ids={ids} />
      <StandingStrap x={510} angle={-11} fill="#b06b35" edge="#7a4520" stitch="#e8c9a4" filter={`url(#${ids.nap})`} ids={ids} />
      <StandingStrap x={592} angle={-9} fill="#1d1d1d" edge="#000" pattern={ids.ribs} ids={ids} holes={false} />

      {/* The watch, on its leather strap */}
      <g transform="translate(250 300) rotate(-10)">
        <ellipse cx="18" cy="150" rx="95" ry="22" fill="#000" opacity="0.2" filter={`url(#${ids.blur})`} />
        {/* Strap, top and bottom */}
        <rect x="-36" y="-250" width="72" height="190" rx="12" fill={`url(#${ids.leather})`} />
        <rect x="-36" y="60" width="72" height="200" rx="30" fill={`url(#${ids.leather})`} />
        <g stroke="#e3c9a6" strokeWidth="1.6" strokeDasharray="5 4" opacity="0.85">
          <path d="M-28 -244V-70M28 -244V-70M-28 70V230M28 70V230" />
        </g>
        {[120, 150, 180].map((y) => (
          <ellipse key={y} cx="0" cy={y} rx="3.8" ry="4.6" fill="#2b170c" opacity="0.8" />
        ))}
        {/* Lugs */}
        <g fill={`url(#${ids.steel})`}>
          <rect x="-46" y="-92" width="18" height="40" rx="5" />
          <rect x="28" y="-92" width="18" height="40" rx="5" />
          <rect x="-46" y="52" width="18" height="40" rx="5" />
          <rect x="28" y="52" width="18" height="40" rx="5" />
        </g>
        {/* Crown */}
        <rect x="80" y="-11" width="16" height="22" rx="4" fill={`url(#${ids.steel})`} />
        {/* Case, bezel and dial */}
        <circle r="84" fill={`url(#${ids.steel})`} />
        <circle r="78" fill="#cfd0ce" />
        <circle r="72" fill={`url(#${ids.dial})`} />
        <g stroke="#e9e3d2" strokeLinecap="round">
          {Array.from({ length: 12 }, (_, hour) => (
            <line key={hour} x1="0" y1={hour % 3 === 0 ? -62 : -64} x2="0" y2="-54" strokeWidth={hour % 3 === 0 ? 4 : 2.4} transform={`rotate(${hour * 30})`} />
          ))}
        </g>
        <rect x="38" y="-7" width="16" height="14" rx="2" fill="#f4f1e8" />
        <text x="46" y="4" fontSize="9" textAnchor="middle" fill="#1b4636" fontFamily="Arial, sans-serif">
          28
        </text>
        <g stroke="#f1ead7" strokeLinecap="round">
          <line x1="0" y1="0" x2="-30" y2="-26" strokeWidth="5" />
          <line x1="0" y1="0" x2="34" y2="-44" strokeWidth="3.5" />
          <line x1="0" y1="10" x2="0" y2="-60" strokeWidth="1.4" stroke="#d9b56a" transform="rotate(130)" />
        </g>
        <circle r="5" fill="#d9b56a" />
        {/* Glass glint */}
        <path d="M-50 -40 A72 72 0 0 1 20 -68" stroke="#fff" strokeOpacity="0.25" strokeWidth="8" fill="none" strokeLinecap="round" />
      </g>
    </svg>
  )
}
