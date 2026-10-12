/**
 * A watch's full name without repeats (the same rule as the API's
 * utils/watchLabel.js). Series names often start with the brand ("Apple
 * Watch Series 9") and model names with the end of the series ("Series 9"),
 * so a plain join would read "Apple Apple Watch Series 9 Series 9".
 *
 * watchLabel({ brand: 'Apple', series: 'Apple Watch Series 9', model: 'Series 9' }) -> 'Apple Watch Series 9'
 */
const words = (text) => String(text).trim().split(/\s+/).filter(Boolean)

const join = (label, part) => {
  if (!label.length) return words(part)
  const next = words(part)
  for (let k = Math.min(label.length, next.length); k > 0; k -= 1) {
    if (label.slice(-k).join(' ').toLowerCase() === next.slice(0, k).join(' ').toLowerCase()) return [...label.slice(0, -k), ...next]
  }
  return [...label, ...next]
}

export const watchLabel = ({ brand, series, model, size } = {}) => {
  let label = []
  let previous = null
  for (const part of [brand, series, model, size]) {
    if (!part) continue
    // "Galaxy Watch" then "Galaxy Watch6 Classic": the longer name replaces the shorter.
    if (previous && part.toLowerCase().startsWith(previous.toLowerCase()) && label.length >= words(previous).length) {
      label = [...label.slice(0, -words(previous).length), ...words(part)]
    } else {
      label = join(label, part)
    }
    previous = part
  }
  return label.join(' ')
}
