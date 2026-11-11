/**
 * Descriptions for the demo products (2026-11-11), replacing the old
 * "Demo product created by the seed script" lines that showed on product
 * pages. Straps come from seed/data/strapDescriptions.js; watches are built
 * from their specs, so they never say more than the data does.
 *
 * Used by the seed and by `npm run db:migrate`, which replaces a
 * description only while it still holds the old demo line.
 */
const strapDescriptions = require("./data/strapDescriptions");
const W = require("../src/constants/watches");

const DEMO_LINE = /Demo product created by the seed script/;

const labelOf = (list, value) => list.find((item) => item.value === value)?.label ?? String(value || "").replace(/-/g, " ");
// "Day and date" -> "day and date", but "GMT / dual time" keeps its capitals.
const lower = (text) => (/^[A-Z]{2}/.test(text) ? text : text.charAt(0).toLowerCase() + text.slice(1));

/** A strap's description; a strap missing from the list gets a plain one. */
const strapDescription = ({ slug, name }, materialName) =>
  strapDescriptions[slug] ??
  `${name}${materialName ? `, a ${lower(materialName)} strap` : ""}. It fits watches with standard spring bars and closes with a pin buckle.`;

/** A watch's description from its specs: new or vintage. */
const watchDescription = ({ condition, watch = {} }, makerName) => {
  const movement = lower(labelOf(W.WATCH_MOVEMENTS, watch.movement));
  const size = watch.caseSizeMm ? `${watch.caseSizeMm} mm ` : "";
  const from = makerName ? ` from ${makerName}` : "";

  if (condition === "vintage") {
    const vintage = watch.vintage || {};
    const when = vintage.year ? `, made in ${vintage.year}` : vintage.decade ? `, from the ${vintage.decade}` : "";
    return `A pre-owned ${size}${movement} watch${from}${when}. There is only one of this piece; its condition is described in the vintage report on this page.`
      .replace(/\s+/g, " ")
      .replace(/ a ([aeiou])/g, " an $1");
  }

  const case_ = watch.caseMaterial ? ` with a ${lower(labelOf(W.WATCH_CASE_MATERIALS, watch.caseMaterial))} case` : "";
  const strap =
    watch.strapMaterial === "metal"
      ? " on a metal bracelet"
      : watch.strapMaterial
        ? ` on a ${lower(labelOf(W.WATCH_STRAP_MATERIALS, watch.strapMaterial))} strap`
        : "";
  const functions = (watch.functions || []).filter((value) => value !== "smart").map((value) => lower(labelOf(W.WATCH_FUNCTIONS, value)));
  const extras = [
    functions.length ? `Features: ${functions.join(", ")}.` : "",
    watch.waterResistanceM ? `Water resistant to ${watch.waterResistanceM} m.` : "",
    watch.glass === "sapphire" ? "The crystal is sapphire, which resists scratches." : "",
    watch.warrantyMonths ? `New, with a ${watch.warrantyMonths}-month warranty.` : "New and unworn.",
  ].filter(Boolean);

  return `A ${size}${movement} watch${from}${case_}${strap}. ${extras.join(" ")}`.replace(/\s+/g, " ").replace(/ a ([aeiou])/g, " an $1");
};

module.exports = { DEMO_LINE, strapDescription, watchDescription };
