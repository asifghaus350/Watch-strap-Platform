/**
 * Demo watch hierarchy: brand → series → model → sizes.
 *
 * Lug widths are illustrative demo values, not verified manufacturer
 * specifications. `lugWidth` on a size is the width in mm.
 *
 * Modes:
 * - traditional brands match straps by lug width
 * - Samsung is a smart brand whose watches use standard 20mm spring bars,
 *   so it is also matched by lug width (compatibilityMode override)
 * - Apple, Google and Garmin are matched by explicit mappings
 */
const watchBrands = [
  {
    name: "Apple",
    slug: "apple",
    type: "smart",
    series: [
      { name: "Apple Watch Series 9", slug: "series-9", models: [{ name: "Series 9", slug: "series-9", sizes: ["41mm", "45mm"] }] },
      { name: "Apple Watch Series 10", slug: "series-10", models: [{ name: "Series 10", slug: "series-10", sizes: ["42mm", "46mm"] }] },
      { name: "Apple Watch SE", slug: "se", models: [{ name: "SE (2nd gen)", slug: "se-2", sizes: ["40mm", "44mm"] }] },
      { name: "Apple Watch Ultra", slug: "ultra", models: [{ name: "Ultra 2", slug: "ultra-2", sizes: ["49mm"] }] },
    ],
  },
  {
    name: "Google",
    slug: "google",
    type: "smart",
    series: [
      {
        name: "Pixel Watch",
        slug: "pixel-watch",
        models: [
          { name: "Pixel Watch 2", slug: "pixel-watch-2", sizes: ["41mm"] },
          { name: "Pixel Watch 3", slug: "pixel-watch-3", sizes: ["41mm", "45mm"] },
        ],
      },
    ],
  },
  {
    name: "Garmin",
    slug: "garmin",
    type: "smart",
    series: [
      { name: "fēnix", slug: "fenix", models: [{ name: "fēnix 7", slug: "fenix-7", sizes: ["47mm"] }] },
      { name: "Forerunner", slug: "forerunner", models: [{ name: "Forerunner 265", slug: "forerunner-265", sizes: ["46mm"] }] },
      { name: "Venu", slug: "venu", models: [{ name: "Venu 3", slug: "venu-3", sizes: ["45mm"] }] },
    ],
  },
  {
    name: "Samsung",
    slug: "samsung",
    type: "smart",
    compatibilityMode: "lugWidth",
    series: [
      {
        name: "Galaxy Watch",
        slug: "galaxy-watch",
        models: [
          { name: "Galaxy Watch6", slug: "galaxy-watch6", sizes: [["40mm", 20], ["44mm", 20]] },
          { name: "Galaxy Watch6 Classic", slug: "galaxy-watch6-classic", sizes: [["43mm", 20], ["47mm", 20]] },
        ],
      },
    ],
  },
  {
    name: "Seiko",
    slug: "seiko",
    type: "traditional",
    series: [
      { name: "Presage", slug: "presage", models: [{ name: "Cocktail Time", slug: "cocktail-time", sizes: [["40.5mm", 20]] }] },
      { name: "Seiko 5 Sports", slug: "seiko-5-sports", models: [{ name: "SRPD", slug: "srpd", sizes: [["42.5mm", 22]] }] },
      { name: "Prospex", slug: "prospex", models: [{ name: "Turtle", slug: "turtle", sizes: [["45mm", 22]] }] },
    ],
  },
  {
    name: "Casio",
    slug: "casio",
    type: "traditional",
    series: [
      { name: "Vintage", slug: "vintage", models: [{ name: "A168", slug: "a168", sizes: [["36mm", 18]] }] },
      { name: "Edifice", slug: "edifice", models: [{ name: "EFR-526", slug: "efr-526", sizes: [["44mm", 22]] }] },
    ],
  },
  {
    name: "Titan",
    slug: "titan",
    type: "traditional",
    series: [
      { name: "Neo", slug: "neo", models: [{ name: "Neo Classic", slug: "neo-classic", sizes: [["40mm", 20]] }] },
      { name: "Edge", slug: "edge", models: [{ name: "Edge Slim", slug: "edge-slim", sizes: [["38mm", 16]] }] },
    ],
  },
  {
    name: "Fossil",
    slug: "fossil",
    type: "traditional",
    series: [
      { name: "Grant", slug: "grant", models: [{ name: "Grant Chronograph", slug: "grant-chronograph", sizes: [["44mm", 22]] }] },
      { name: "Neutra", slug: "neutra", models: [{ name: "Neutra", slug: "neutra", sizes: [["42mm", 22], ["36mm", 18]] }] },
    ],
  },
];

module.exports = { watchBrands };
