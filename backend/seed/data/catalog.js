/**
 * Demo reference data for local development. Not real business data.
 */

// Demo accounts only. Never reuse these passwords outside local development.
const users = [
  { name: "Store Admin", email: "admin@watchstrap.local", password: "Admin@12345", role: "admin" },
  { name: "Asha Rao", email: "asha@example.com", password: "Customer@123", role: "customer" },
  { name: "Rahul Mehta", email: "rahul@example.com", password: "Customer@123", role: "customer" },
];

const lugWidths = [16, 18, 19, 20, 21, 22, 24].map((value) => ({
  value,
  unit: "mm",
  label: `${value}mm`,
}));

const materials = [
  { name: "Full-Grain Leather", slug: "full-grain-leather", sortOrder: 1 },
  { name: "Suede", slug: "suede", sortOrder: 2 },
  { name: "Sailcloth", slug: "sailcloth", sortOrder: 3 },
  { name: "FKM Rubber", slug: "fkm-rubber", sortOrder: 4 },
  { name: "Nylon", slug: "nylon", sortOrder: 5 },
];

const colors = [
  { name: "Black", slug: "black", hexCode: "#1C1C1C" },
  { name: "Brown", slug: "brown", hexCode: "#6B4226" },
  { name: "Tan", slug: "tan", hexCode: "#C68E57" },
  { name: "Navy", slug: "navy", hexCode: "#1F2A44" },
  { name: "Grey", slug: "grey", hexCode: "#7D7D7D" },
  { name: "Green", slug: "green", hexCode: "#3E5E3A" },
  { name: "Orange", slug: "orange", hexCode: "#E0662B" },
  { name: "Burgundy", slug: "burgundy", hexCode: "#6D1F2E" },
  { name: "Beige", slug: "beige", hexCode: "#D8C8A8" },
  { name: "Blue", slug: "blue", hexCode: "#2F6FB0" },
].map((color, index) => ({ ...color, sortOrder: index + 1 }));

const categories = [
  { name: "Leather Straps", slug: "leather", type: "strapType", sortOrder: 1 },
  { name: "Suede Straps", slug: "suede", type: "strapType", sortOrder: 2 },
  { name: "Sailcloth Straps", slug: "sailcloth", type: "strapType", sortOrder: 3 },
  { name: "Rubber Straps", slug: "rubber", type: "strapType", sortOrder: 4 },
  { name: "Nylon Straps", slug: "nylon", type: "strapType", sortOrder: 5 },
  { name: "Apple Watch Straps", slug: "apple-watch-straps", type: "device", sortOrder: 1 },
  { name: "Samsung Watch Straps", slug: "samsung-watch-straps", type: "device", sortOrder: 2 },
  { name: "Garmin Watch Straps", slug: "garmin-watch-straps", type: "device", sortOrder: 3 },
  { name: "Google Pixel Watch Straps", slug: "google-pixel-watch-straps", type: "device", sortOrder: 4 },
];

const collections = [
  { name: "Heritage", slug: "heritage", featured: true, sortOrder: 1, description: "Classic straps for dress and vintage watches." },
  { name: "Everyday Essentials", slug: "everyday-essentials", featured: true, sortOrder: 2, description: "Comfortable straps for daily wear." },
  { name: "Outdoor", slug: "outdoor", featured: false, sortOrder: 3, description: "Water-ready straps for sport and travel." },
];

module.exports = {
  users,
  lugWidths,
  materials,
  colors,
  categories,
  collections,
};
