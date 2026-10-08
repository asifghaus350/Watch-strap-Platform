/**
 * Store settings used until an admin saves their own. Money is in paise.
 *
 * `{freeShipping}` in an announcement is replaced on the storefront with
 * the current free-shipping threshold, so the bar never shows a stale
 * amount after the threshold changes.
 */
const storeDefaults = Object.freeze({
  storeName: "Watch Strap Co.",
  tagline: "Handcrafted straps, matched to your watch.",
  supportEmail: "support@watchstrap.local",
  supportPhone: "",
  supportHours: "We reply within 1 business day",
  // A 10-digit Indian mobile number for "Chat with us on WhatsApp"; empty hides it.
  whatsappNumber: "",
  // When the support team answers phone and chat.
  businessHours: "10 AM to 7 PM, Monday to Saturday",

  announcement: {
    isVisible: true,
    messages: [
      "Free delivery across India on orders over {freeShipping}",
      "Cash on delivery available",
      "1 year warranty on every strap",
    ],
  },

  // Orders whose subtotal after discounts reaches this ship free: ₹1,999.
  freeShippingThreshold: 199900,
  // Flat delivery charge below the threshold: ₹99.
  shippingFee: 9900,

  // A product counts as a new arrival for this many days after it is added.
  newArrivalDays: 30,

  social: { instagram: "", facebook: "", x: "", youtube: "" },

  homepageSections: [
    { type: "hero", title: "The right strap for the watch you already love.", eyebrow: "Handcrafted watch straps" },
    { type: "strap_types", title: "Find your material", eyebrow: "Shop by strap type" },
    { type: "best_sellers", title: "Best sellers", eyebrow: "Customer favourites", limit: 4 },
    { type: "lug_widths", title: "Know your width? Start here.", eyebrow: "Shop by lug width" },
    { type: "new_arrivals", title: "New arrivals", eyebrow: "Just in", limit: 4 },
    { type: "smartwatch_brands", title: "Made for your smartwatch", eyebrow: "Smartwatch straps" },
    { type: "craft_story", title: "Straps built around the watch, not the other way round.", eyebrow: "" },
    { type: "on_sale", title: "On sale", eyebrow: "Limited time", limit: 4 },
    { type: "reviews", title: "What customers say", eyebrow: "Verified reviews" },
    { type: "newsletter", title: "New straps and offers, once a month", eyebrow: "Newsletter" },
    { type: "trust", title: "Why shop with us", eyebrow: "" },
  ].map((section, order) => ({ ...section, order, isVisible: true })),
});

module.exports = storeDefaults;
