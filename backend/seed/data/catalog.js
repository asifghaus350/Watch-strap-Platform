/**
 * Demo reference data for local development. Not real business data.
 */

// Demo accounts only. Never reuse these passwords outside local development.
const users = [
  { name: "Store Admin", email: "admin@watchstrap.local", password: "Admin@12345", role: "admin" },
  // Staff roles (D45): operations runs orders, catalog and stock; support answers customers.
  { name: "Ravi Kumar", email: "ops@watchstrap.local", password: "Staff@12345", role: "operations" },
  { name: "Neha Singh", email: "support@watchstrap.local", password: "Staff@12345", role: "support" },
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

// Saved delivery addresses, keyed by the customer's email.
const addresses = {
  "asha@example.com": {
    fullName: "Asha Rao",
    phone: "9876543210",
    addressLine1: "14, 2nd Cross, Indiranagar",
    addressLine2: "Near 100 Feet Road",
    city: "Bengaluru",
    state: "Karnataka",
    postalCode: "560038",
  },
  "rahul@example.com": {
    fullName: "Rahul Mehta",
    phone: "9820012345",
    addressLine1: "B-702, Sea Breeze Apartments, Carter Road",
    city: "Mumbai",
    state: "Maharashtra",
    postalCode: "400050",
  },
};

const DAY = 24 * 60 * 60 * 1000;

/** Demo coupons. Amounts in rupees; the seed converts them to paise. */
const coupons = () => [
  {
    code: "WELCOME10",
    description: "10% off your first order, up to ₹300",
    discountType: "percentage",
    discountValue: 10,
    maximumDiscount: 300,
    perUserLimit: 1,
  },
  {
    code: "FLAT200",
    description: "₹200 off orders above ₹1,499",
    discountType: "fixed",
    discountValue: 200,
    minimumOrderValue: 1499,
  },
  {
    code: "FESTIVE15",
    description: "Festive sale: 15% off orders above ₹2,499, up to ₹500",
    discountType: "percentage",
    discountValue: 15,
    minimumOrderValue: 2499,
    maximumDiscount: 500,
    usageLimit: 100,
    startAt: new Date(Date.now() - DAY),
    endAt: new Date(Date.now() + 30 * DAY),
  },
];

/**
 * Demo orders, placed through the real checkout so stock, the inventory
 * ledger and sold counts stay consistent. `items` are indexes into the
 * seed's list of in-stock standard variants; `steps` are the admin status
 * changes applied afterwards; `pay` settles a mock online payment.
 */
const DELIVER = ["confirmed", "processing", "shipped", "delivered"];

const orders = [
  { customer: "asha@example.com", daysAgo: 28, paymentMethod: "cod", items: [[20, 1], [27, 1]], steps: DELIVER },
  { customer: "rahul@example.com", daysAgo: 24, paymentMethod: "mock", pay: true, items: [[33, 1]], steps: ["processing", "shipped", "delivered"] },
  { customer: "rahul@example.com", daysAgo: 20, paymentMethod: "cod", items: [[40, 1], [46, 1]], steps: DELIVER },
  { customer: "asha@example.com", daysAgo: 16, paymentMethod: "cod", items: [[52, 1]], steps: DELIVER },
  { customer: "asha@example.com", daysAgo: 12, paymentMethod: "cod", items: [[0, 1], [3, 1]], steps: ["confirmed", "processing", "shipped", "delivered"] },
  { customer: "rahul@example.com", daysAgo: 7, paymentMethod: "cod", items: [[5, 2]], steps: ["cancelled"] },
  { customer: "asha@example.com", daysAgo: 4, paymentMethod: "mock", pay: true, items: [[8, 1]], steps: ["processing", "shipped"] },
  { customer: "asha@example.com", daysAgo: 1, paymentMethod: "cod", couponCode: "WELCOME10", items: [[11, 1], [14, 1]], steps: ["confirmed"] },
  { customer: "rahul@example.com", daysAgo: 0, paymentMethod: "cod", items: [[2, 1]], steps: [] },
];

/**
 * Verified reviews, one per item of the delivered demo orders, in order.
 * Most are approved; one waits for moderation and one was rejected, so the
 * moderation screen has something to show.
 */
const reviews = [
  { rating: 5, title: "Better than the original", content: "Soft from day one and the stitching is neat. Looks great on my Seiko Presage." },
  { rating: 4, title: "Good strap, long tail", content: "Lovely leather and colour. The tail is a little long on my 160 mm wrist, but the keeper holds it." },
  { rating: 5, title: "Survived the commute", content: "Fits my Casio perfectly and survived a sweaty Mumbai commute without a mark." },
  { rating: 4, title: "Comfortable all day", content: "Breathes well in the heat. The quick-release pins made swapping it on a two-minute job." },
  { rating: 3, title: "Nice, but stiff at first", content: "Took about a week to soften. Now it sits well, but I expected it to be supple out of the box." },
  { rating: 5, title: "Worth it", content: "Delivered in three days, well packed, and the colour is exactly as shown. Ordering another." },
  { rating: 4, title: "Waiting to see how it ages", content: "Looks smart and fits well. Will update after the monsoon to see how it handles the rain.", status: "pending" },
  { rating: 1, title: "Visit my shop", content: "Cheaper straps on my website, message me for a discount code!", status: "rejected", note: "Advertising another shop" },
];

module.exports = {
  users,
  addresses,
  coupons,
  orders,
  reviews,
  lugWidths,
  materials,
  colors,
  categories,
  collections,
};
