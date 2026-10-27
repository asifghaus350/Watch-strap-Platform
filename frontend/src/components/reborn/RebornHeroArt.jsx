/**
 * The Watch Reborn hero's picture when the admin has not uploaded a photo
 * (Homepage → Watches → hero image replaces it): our own drawing of a
 * vintage piece on leather and a new steel watch, no brand marks. Drawn for
 * the deep green hero background.
 */
import { useId } from 'react'

const HOURS = Array.from({ length: 12 }, (_, index) => index * 30)

function Indices({ cx, cy, outer, inner, colour, width = 3 }) {
  return HOURS.map((angle) => {
    const rad = (angle * Math.PI) / 180
    const long = angle % 90 === 0
    const from = long ? inner - 6 : inner
    return (
      <line
        key={angle}
        x1={cx + Math.sin(rad) * from}
        y1={cy - Math.cos(rad) * from}
        x2={cx + Math.sin(rad) * outer}
        y2={cy - Math.cos(rad) * outer}
        stroke={colour}
        strokeWidth={long ? width + 1 : width}
        strokeLinecap="round"
      />
    )
  })
}

export default function RebornHeroArt({ className = '' }) {
  // Gradient ids of their own: the page can hold two drawings (wide and phone) and a hidden one's ids do not paint.
  const uid = useId().replace(/:/g, '')
  const ref = (name) => `url(#${name}-${uid})`
  return (
    <svg viewBox="0 0 600 480" className={className} aria-hidden="true" preserveAspectRatio="xMidYMid slice">
      <defs>
        <radialGradient id={`reborn-glow-${uid}`} cx="55%" cy="45%" r="60%">
          <stop offset="0%" stopColor="#3d6b52" stopOpacity="0.9" />
          <stop offset="100%" stopColor="#3d6b52" stopOpacity="0" />
        </radialGradient>
        <linearGradient id={`reborn-gold-${uid}`} x1="0" y1="0" x2="1" y2="1">
          <stop offset="0%" stopColor="#e7cf98" />
          <stop offset="55%" stopColor="#c49a55" />
          <stop offset="100%" stopColor="#8f6a32" />
        </linearGradient>
        <linearGradient id={`reborn-steel-${uid}`} x1="0" y1="0" x2="1" y2="1">
          <stop offset="0%" stopColor="#f1f3f5" />
          <stop offset="60%" stopColor="#b9bfc6" />
          <stop offset="100%" stopColor="#7d848c" />
        </linearGradient>
        <radialGradient id={`reborn-dial-${uid}`} cx="45%" cy="40%" r="70%">
          <stop offset="0%" stopColor="#fbf4e3" />
          <stop offset="100%" stopColor="#e3d5b5" />
        </radialGradient>
        <radialGradient id={`reborn-blue-${uid}`} cx="40%" cy="35%" r="75%">
          <stop offset="0%" stopColor="#3e5f93" />
          <stop offset="100%" stopColor="#1c2f52" />
        </radialGradient>
      </defs>

      <rect width="600" height="480" fill={ref('reborn-glow')} />
      {/* A low table edge the watches rest on */}
      <ellipse cx="330" cy="440" rx="260" ry="26" fill="#000" opacity="0.18" />

      {/* Vintage piece on a brown leather strap */}
      <g transform="rotate(-14 270 230)">
        <rect x="222" y="-20" width="96" height="150" rx="14" fill="#7a4a2c" />
        <rect x="222" y="330" width="96" height="170" rx="14" fill="#7a4a2c" />
        <rect x="230" y="-12" width="80" height="134" rx="10" fill="none" stroke="#e7cfae" strokeWidth="1.6" strokeDasharray="5 4" opacity="0.7" />
        <rect x="230" y="338" width="80" height="154" rx="10" fill="none" stroke="#e7cfae" strokeWidth="1.6" strokeDasharray="5 4" opacity="0.7" />
        {[372, 402, 432].map((y) => (
          <circle key={y} cx="270" cy={y} r="5" fill="#2a1a10" opacity="0.8" />
        ))}
        {/* Lugs and case */}
        <rect x="214" y="118" width="22" height="40" rx="6" fill={ref('reborn-gold')} />
        <rect x="304" y="118" width="22" height="40" rx="6" fill={ref('reborn-gold')} />
        <rect x="214" y="302" width="22" height="40" rx="6" fill={ref('reborn-gold')} />
        <rect x="304" y="302" width="22" height="40" rx="6" fill={ref('reborn-gold')} />
        <circle cx="270" cy="230" r="112" fill={ref('reborn-gold')} />
        <rect x="378" y="218" width="18" height="24" rx="4" fill={ref('reborn-gold')} />
        <circle cx="270" cy="230" r="98" fill={ref('reborn-dial')} />
        <circle cx="270" cy="230" r="98" fill="none" stroke="#000" strokeOpacity="0.12" strokeWidth="2" />
        <Indices cx={270} cy={230} outer={88} inner={74} colour="#8f6a32" />
        {/* Small seconds */}
        <circle cx="270" cy="278" r="20" fill="none" stroke="#a88b5c" strokeWidth="1.5" />
        <line x1="270" y1="278" x2="270" y2="262" stroke="#5a4325" strokeWidth="1.5" />
        {/* Hands at ten past ten */}
        <line x1="270" y1="230" x2="222" y2="202" stroke="#3a2a17" strokeWidth="6" strokeLinecap="round" />
        <line x1="270" y1="230" x2="336" y2="196" stroke="#3a2a17" strokeWidth="4" strokeLinecap="round" />
        <circle cx="270" cy="230" r="7" fill="#3a2a17" />
        {/* Glass shine */}
        <path d="M200 175 A98 98 0 0 1 300 136" fill="none" stroke="#fff" strokeOpacity="0.45" strokeWidth="8" strokeLinecap="round" />
      </g>

      {/* New steel watch on a bracelet, lying in front */}
      <g transform="rotate(18 470 330)">
        {[-150, -120, -90, -60, 120, 150, 180, 210].map((offset) => (
          <rect key={offset} x="428" y={330 + offset} width="84" height="26" rx="5" fill={ref('reborn-steel')} stroke="#6f767e" strokeWidth="1" />
        ))}
        <circle cx="470" cy="330" r="84" fill={ref('reborn-steel')} />
        <circle cx="470" cy="330" r="72" fill="#2a2f35" />
        <circle cx="470" cy="330" r="64" fill={ref('reborn-blue')} />
        <Indices cx={470} cy={330} outer={58} inner={47} colour="#e8edf3" width={2.5} />
        <rect x="508" y="322" width="16" height="14" rx="2" fill="#f4f1ea" />
        <line x1="470" y1="330" x2="440" y2="300" stroke="#f4f1ea" strokeWidth="5" strokeLinecap="round" />
        <line x1="470" y1="330" x2="514" y2="312" stroke="#f4f1ea" strokeWidth="3.5" strokeLinecap="round" />
        <line x1="470" y1="350" x2="470" y2="282" stroke="#d6a957" strokeWidth="1.5" />
        <circle cx="470" cy="330" r="5" fill="#f4f1ea" />
        <rect x="550" y="320" width="14" height="20" rx="3" fill={ref('reborn-steel')} />
      </g>
    </svg>
  )
}
