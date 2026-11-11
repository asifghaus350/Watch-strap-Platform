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
  // A photo behind the Watch Reborn footer ("" for the plain green).
  rebornFooterImage: "",
  supportEmail: "support@watchstrap.local",
  // Alerts for the store team ("" sends them to the support email).
  alertEmail: "",
  alertNewOrders: true,
  alertLowStock: true,
  // One email to a signed-in customer who left items in the cart (E50), this many hours after the last change.
  cartReminders: true,
  // Reviews from verified buyers go live at once; staff can still hide one later.
  autoPublishReviews: true,
  // Off: a new account shops at once and no "confirm your email" link is sent. On: the link is emailed and My account asks for it.
  confirmEmails: false,
  cartReminderHours: 6,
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

  // Selling rules (M11 Part 4).
  // Orders above this total must be paid online: ₹15,000. 0 turns cash on delivery off.
  codLimit: 1500000,
  // A vintage piece stays reserved for the shopper at checkout this long.
  vintageHoldMinutes: 15,
  // Return windows, counted from delivery.
  returnDaysStrap: 7,
  returnDaysWatch: 7,
  returnHoursVintage: 48,

  // GST invoice. Confirm the GSTIN, HSN codes and rates with a CA before launch.
  legalName: "Watch Strap Co.",
  gstin: "",
  sellerAddress: "",
  // Same state as the delivery address: CGST + SGST; otherwise IGST.
  sellerState: "Karnataka",
  hsnStrap: "9113",
  hsnWatch: "9102",
  gstRateStrap: 18,
  gstRateWatch: 18,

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

  // The Watch Reborn home (/reborn), top to bottom.
  rebornHomeSections: [
    {
      type: "hero",
      title: "New watches, and vintage ones *with a story*",
      eyebrow: "Watch Reborn",
      text: "Brand-new watches with the official warranty, and pre-owned pieces checked by our watchmaker. Every watch knows its lug width, so the right strap is one tap away.",
    },
    { type: "conditions", title: "New or vintage", eyebrow: "", text: "", images: ["", ""] },
    { type: "brands", title: "Shop by brand", eyebrow: "Brands", text: "Explore watches from the brands we sell, new and vintage." },
    { type: "highlights", title: "Highlights", eyebrow: "", text: "" },
    { type: "new_arrivals", title: "New arrivals", eyebrow: "Just in", text: "", limit: 8 },
    { type: "best_sellers", title: "Best sellers", eyebrow: "Customers love", text: "", limit: 8 },
    { type: "vintage_picks", title: "Vintage picks", eyebrow: "One of each", text: "", limit: 8 },
  ].map((section, order) => ({ ...section, order, isVisible: true })),
});

module.exports = storeDefaults;
