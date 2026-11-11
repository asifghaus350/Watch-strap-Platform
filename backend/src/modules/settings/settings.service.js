const StoreSettings = require("../../models/StoreSettings");
const storeDefaults = require("../../config/storeDefaults");
const {
  HOMEPAGE_SECTION_TYPES,
  PRODUCT_SECTION_TYPES,
  REBORN_HOME_SECTION_TYPES,
  REBORN_PRODUCT_SECTION_TYPES,
} = require("../../constants/enums");

/** The two homepages: the strap store's and Watch Reborn's. */
const HOMEPAGES = {
  homepageSections: { types: HOMEPAGE_SECTION_TYPES, productTypes: PRODUCT_SECTION_TYPES, withText: false },
  rebornHomeSections: { types: REBORN_HOME_SECTION_TYPES, productTypes: REBORN_PRODUCT_SECTION_TYPES, withText: true },
};

const KEY = "store";

const SCALAR_FIELDS = [
  "storeName",
  "tagline",
  "alertEmail",
  "alertNewOrders",
  "alertLowStock",
  "cartReminders",
  "autoPublishReviews",
  "confirmEmails",
  "cartReminderHours",
  "rebornFooterImage",
  "supportEmail",
  "supportPhone",
  "supportHours",
  "whatsappNumber",
  "businessHours",
  "freeShippingThreshold",
  "shippingFee",
  "newArrivalDays",
  "codLimit",
  "vintageHoldMinutes",
  "returnDaysStrap",
  "returnDaysWatch",
  "returnHoursVintage",
  "legalName",
  "gstin",
  "sellerAddress",
  "sellerState",
  "hsnStrap",
  "hsnWatch",
  "gstRateStrap",
  "gstRateWatch",
];

/**
 * Saved sections in their order, then any section type the store learned
 * about after the admin last saved (hidden at the end until they place it).
 */
const mergeSections = (saved, field = "homepageSections") => {
  const { types, productTypes, withText } = HOMEPAGES[field];
  const defaults = storeDefaults[field];
  if (!saved?.length) saved = defaults;

  const known = saved.filter((section) => types.includes(section.type)).sort((a, b) => a.order - b.order);
  const missing = defaults
    .filter((section) => !known.some((item) => item.type === section.type))
    .map((section) => ({ ...section, isVisible: false }));

  return [...known, ...missing].map((section, order) => {
    const { type, title, eyebrow = "", isVisible = true, limit, image, text, images } = section;
    const merged = { type, title, eyebrow, order, isVisible };
    if (productTypes.includes(type)) merged.limit = limit ?? defaults.find((item) => item.type === type)?.limit ?? 4;
    if (type === "hero") merged.image = image || "";
    if (withText) merged.text = text ?? "";
    if (field === "rebornHomeSections" && type === "conditions") merged.images = [images?.[0] || "", images?.[1] || ""];
    return merged;
  });
};

/** Saved settings with every gap filled from the defaults. */
const toSettings = (doc) => {
  const settings = {};
  for (const field of SCALAR_FIELDS) settings[field] = doc?.[field] ?? storeDefaults[field];

  settings.announcement = {
    isVisible: doc?.announcement?.isVisible ?? storeDefaults.announcement.isVisible,
    messages: doc?.announcement?.messages ?? [...storeDefaults.announcement.messages],
  };
  settings.social = { ...storeDefaults.social, ...(doc?.social || {}) };
  settings.homepageSections = mergeSections(doc?.homepageSections);
  settings.rebornHomeSections = mergeSections(doc?.rebornHomeSections, "rebornHomeSections");
  settings.updatedAt = doc?.updatedAt ?? null;

  return settings;
};

/**
 * The store's settings. Not cached: it is one small document, and reading
 * it fresh means a change shows up on the very next request.
 */
const getSettings = async () => toSettings(await StoreSettings.findOne({ key: KEY }).lean());

/** What pricing needs: free-shipping threshold and flat fee, in paise. */
const getShippingRules = async () => {
  const { freeShippingThreshold, shippingFee } = await getSettings();
  return { freeShippingThreshold, shippingFee };
};

const getNewArrivalDays = async () => (await getSettings()).newArrivalDays;

/**
 * Applies a partial update. Nested groups (announcement, social) merge
 * field by field; homepageSections and rebornHomeSections, when sent, are
 * the complete new list and its order is the order of the array.
 */
const updateSettings = async (changes, adminId) => {
  const current = await getSettings();
  const next = { ...current };

  for (const field of SCALAR_FIELDS) {
    if (changes[field] !== undefined) next[field] = changes[field];
  }
  if (changes.announcement) next.announcement = { ...current.announcement, ...changes.announcement };
  if (changes.social) next.social = { ...current.social, ...changes.social };
  for (const field of Object.keys(HOMEPAGES)) {
    if (!changes[field]) continue;
    next[field] = changes[field].map((section, order) => {
      const previous = current[field].find((item) => item.type === section.type);
      return { ...previous, ...section, order };
    });
  }

  delete next.updatedAt;
  const doc = await StoreSettings.findOneAndUpdate(
    { key: KEY },
    { $set: { ...next, updatedBy: adminId } },
    { upsert: true, returnDocument: "after", runValidators: true, setDefaultsOnInsert: true }
  ).lean();

  const settings = toSettings(doc);
  const fields = [...SCALAR_FIELDS, "announcement", "social", ...Object.keys(HOMEPAGES)];
  const changed = fields.filter((field) => JSON.stringify(current[field]) !== JSON.stringify(settings[field]));

  return { settings, changed };
};

module.exports = {
  getSettings,
  getShippingRules,
  getNewArrivalDays,
  updateSettings,
};
