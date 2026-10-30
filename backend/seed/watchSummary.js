/**
 * The demo watches' one-line summary, shown under the price on the watch
 * page. Built from the specs, so it adds something the title and the
 * "Ref. · Men's watch" line do not already say.
 *
 * Used by the seed and by `npm run db:migrate` (which replaces the old
 * "Timex | Men's watch" demo lines the seed used to write).
 */
const words = (value) => String(value || "").replace(/-/g, " ").trim();

const watchSummary = ({ condition, watch = {} }) => {
  const size = watch.caseSizeMm ? `${watch.caseSizeMm} mm ` : "";
  const movement = String(watch.movement || "").trim();
  if (condition === "vintage") {
    const year = watch.vintage?.year;
    const decade = watch.vintage?.decade;
    const when = year ? ` from ${year}` : decade ? ` from the ${decade}` : "";
    return `A ${size}${movement} piece${when}, checked by our watchmaker.`.replace(/\s+/g, " ");
  }
  const strap = watch.strapMaterial ? ` on a ${words(watch.strapMaterial)} strap` : "";
  return `A ${size}${movement} watch${strap}.`.replace(/\s+/g, " ");
};

// What the seed used to write: "Timex | Men's watch", "Vintage HMT | 1970s".
const OLD_DEMO_LINE = /^(Vintage .+ \| .+|.+ \| (Men's|Women's|Unisex) watch)$/;

module.exports = { watchSummary, OLD_DEMO_LINE };
