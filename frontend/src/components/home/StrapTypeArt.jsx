/**
 * A small drawing of a strap in a material, for strap-type cards that have
 * no photo yet (Catalog settings → category photo replaces it). Our own
 * drawing, no brand marks: a buckle end and a tail with holes, with the
 * material's look (stitching, nap, weave, grooves or stripes).
 */
const LOOKS = {
  leather: { fill: '#8a5a3b', edge: '#6e4529', detail: 'stitch' },
  suede: { fill: '#b98a5e', edge: '#9c7149', detail: 'nap' },
  sailcloth: { fill: '#26334f', edge: '#1a2439', detail: 'weave' },
  rubber: { fill: '#2b2b2b', edge: '#171717', detail: 'grooves' },
  nylon: { fill: '#3f5b43', edge: '#2e4531', detail: 'stripes' },
}

/** Which look a category gets, from its name or slug ("Leather Straps", "fkm-rubber"). */
const lookOf = (text = '') => {
  const name = text.toLowerCase()
  return Object.keys(LOOKS).find((key) => name.includes(key)) ?? 'leather'
}

function Detail({ kind, x, y, width, height, id }) {
  if (kind === 'stitch') {
    return (
      <rect x={x + 4} y={y + 4} width={width - 8} height={height - 8} rx={(width - 8) / 2} fill="none" stroke="#e9d6bf" strokeWidth="1.2" strokeDasharray="3 3" opacity="0.8" />
    )
  }
  if (kind === 'stripes') {
    return (
      <>
        <rect x={x + width * 0.3} y={y} width={width * 0.12} height={height} fill="#e8e1d2" opacity="0.75" />
        <rect x={x + width * 0.58} y={y} width={width * 0.12} height={height} fill="#e8e1d2" opacity="0.75" />
      </>
    )
  }
  if (kind === 'grooves') {
    return Array.from({ length: Math.floor(height / 9) }, (_, index) => (
      <line key={index} x1={x + 5} x2={x + width - 5} y1={y + 6 + index * 9} y2={y + 6 + index * 9} stroke="#000" strokeWidth="1.4" opacity="0.35" />
    ))
  }
  // Nap and weave are textures laid over the strap shape.
  return <rect x={x} y={y} width={width} height={height} rx={width / 2} fill={`url(#${id}-${kind})`} />
}

export default function StrapTypeArt({ name, className = '' }) {
  const kind = lookOf(name)
  const look = LOOKS[kind]
  const id = `strap-art-${kind}`

  return (
    <svg viewBox="0 0 200 150" className={className} aria-hidden="true">
      <defs>
        <pattern id={`${id}-nap`} width="6" height="6" patternUnits="userSpaceOnUse">
          <circle cx="1.5" cy="1.5" r="0.9" fill="#fff" opacity="0.18" />
          <circle cx="4.5" cy="4" r="0.7" fill="#000" opacity="0.15" />
        </pattern>
        <pattern id={`${id}-weave`} width="6" height="6" patternUnits="userSpaceOnUse" patternTransform="rotate(45)">
          <line x1="0" y1="0" x2="0" y2="6" stroke="#fff" strokeWidth="1.2" opacity="0.14" />
        </pattern>
      </defs>
      {/* Soft shadow on the table */}
      <ellipse cx="100" cy="138" rx="70" ry="6" fill="#000" opacity="0.08" />

      {/* Buckle end */}
      <g transform="rotate(-8 75 80)">
        <rect x="58" y="44" width="34" height="88" rx="17" fill={look.fill} stroke={look.edge} strokeWidth="1.5" />
        <Detail kind={look.detail} x={58} y={44} width={34} height={88} id={id} />
        <rect x="52" y="30" width="46" height="24" rx="7" fill="none" stroke="#c9ccd1" strokeWidth="5" />
        <rect x="52" y="30" width="46" height="24" rx="7" fill="none" stroke="#8e939a" strokeWidth="1" />
        <line x1="75" y1="33" x2="75" y2="52" stroke="#b5b9bf" strokeWidth="3" strokeLinecap="round" />
      </g>

      {/* Tail with holes */}
      <g transform="rotate(10 125 75)">
        <rect x="108" y="14" width="34" height="118" rx="17" fill={look.fill} stroke={look.edge} strokeWidth="1.5" />
        <Detail kind={look.detail} x={108} y={14} width={34} height={118} id={id} />
        {[38, 54, 70, 86].map((y) => (
          <circle key={y} cx="125" cy={y} r="3" fill="#1f1b16" opacity="0.75" />
        ))}
      </g>
    </svg>
  )
}
