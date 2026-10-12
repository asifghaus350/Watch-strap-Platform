/**
 * A watch's full name without repeats. Series names often start with the
 * brand ("Apple Watch Series 9") and model names with the end of the
 * series ("Series 9", "SE (2nd gen)"), so a plain join would read
 * "Apple Apple Watch Series 9 Series 9". Each part is joined on the words
 * it shares with the end of the name so far.
 *
 * watchLabel({ brand: "Apple", series: "Apple Watch Series 9", model: "Series 9", size: "45mm" })
 *   -> "Apple Watch Series 9 45mm"
 */
const words = (text) => String(text).trim().split(/\s+/).filter(Boolean);

const join = (label, part) => {
  if (!part) return label;
  if (!label.length) return words(part);
  const next = words(part);
  for (let k = Math.min(label.length, next.length); k > 0; k -= 1) {
    const tail = label.slice(-k).join(" ").toLowerCase();
    const head = next.slice(0, k).join(" ").toLowerCase();
    if (tail === head) return [...label.slice(0, -k), ...next];
  }
  return [...label, ...next];
};

const watchLabel = ({ brand, series, model, size } = {}) => {
  let label = [];
  let previous = null;
  for (const part of [brand, series, model, size]) {
    if (!part) continue;
    // "Galaxy Watch" then "Galaxy Watch6 Classic": the longer name replaces the shorter.
    if (previous && part.toLowerCase().startsWith(previous.toLowerCase()) && label.length >= words(previous).length) {
      label = [...label.slice(0, -words(previous).length), ...words(part)];
    } else {
      label = join(label, part);
    }
    previous = part;
  }
  return label.join(" ");
};

/** Lowercase, without accents, so "fenix" finds "fēnix". */
const fold = (text) =>
  String(text)
    .normalize("NFD")
    // NFD splits "ē" into "e" plus an accent mark; drop the marks.
    .replace(/\p{M}/gu, "")
    .toLowerCase();

module.exports = { watchLabel, fold };
