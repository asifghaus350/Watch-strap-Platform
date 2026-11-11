const { body } = require("express-validator");

const {
  HOMEPAGE_SECTION_TYPES,
  PRODUCT_SECTION_TYPES,
  REBORN_HOME_SECTION_TYPES,
  REBORN_PRODUCT_SECTION_TYPES,
} = require("../../constants/enums");
const { isUploadedImage } = require("../../utils/validators");

const text = (name, label, { min = 0, max }) =>
  body(name)
    .optional()
    .isString()
    .withMessage(`${label} must be text`)
    .bail()
    .trim()
    .isLength({ min, max })
    .withMessage(min ? `${label} must be ${min}–${max} characters` : `${label} can be up to ${max} characters`);

const wholeNumber = (name, label, min, max) =>
  body(name)
    .optional()
    .isInt({ min, max })
    .withMessage(`${label} must be a whole number from ${min} to ${max}`)
    .toInt();

/** The type of the section a rule is checking ("homepageSections[2].limit" → that section's type). */
const typeAt = (req, field, path) => req.body[field][Number(path.match(/\[(\d+)\]/)[1])].type;

/** Rules for one homepage's complete list of sections. */
const sectionRules = (field, types, productTypes) => [
  body(field)
    .optional()
    .isArray({ min: types.length, max: types.length })
    .withMessage(`${field} must list all ${types.length} sections`)
    .bail()
    .custom((sections) => new Set(sections.map((section) => section?.type)).size === sections.length)
    .withMessage("Each homepage section can appear only once"),
  body(`${field}.*.type`).isIn(types).withMessage(`Section type must be one of: ${types.join(", ")}`),
  body(`${field}.*.title`)
    .isString()
    .withMessage("Each section needs a heading")
    .bail()
    .trim()
    .isLength({ min: 1, max: 120 })
    .withMessage("Section headings must be 1–120 characters"),
  body(`${field}.*.eyebrow`)
    .optional()
    .isString()
    .bail()
    .trim()
    .isLength({ max: 60 })
    .withMessage("The small line above a heading can be up to 60 characters"),
  body(`${field}.*.text`)
    .optional()
    .isString()
    .bail()
    .trim()
    .isLength({ max: 300 })
    .withMessage("The line under a heading can be up to 300 characters")
    .custom(() => field === "rebornHomeSections")
    .withMessage("Only Watch Reborn sections have a line under the heading"),
  body(`${field}.*.image`)
    .optional()
    .isString()
    .bail()
    .trim()
    .custom((value) => value === "" || /^https:\/\/\S+$/i.test(value) || isUploadedImage(value))
    .withMessage("The hero photo must be an uploaded image or an https address")
    .custom((value, { req, path }) => typeAt(req, field, path) === "hero")
    .withMessage("Only the hero has a photo"),
  body(`${field}.*.images`)
    .optional()
    .isArray({ max: 2 })
    .withMessage("The cards take up to 2 photos")
    .bail()
    .custom((value, { req, path }) => field === "rebornHomeSections" && typeAt(req, field, path) === "conditions")
    .withMessage("Only the New and vintage cards have photos")
    .bail()
    .custom((list) => list.every((value) => typeof value === "string" && (value === "" || /^https:\/\/\S+$/i.test(value) || isUploadedImage(value))))
    .withMessage("Card photos must be uploaded images or https addresses"),
  body(`${field}.*.isVisible`).isBoolean().withMessage("isVisible must be true or false").toBoolean(),
  body(`${field}.*.limit`)
    .optional()
    .isInt({ min: 4, max: 12 })
    .withMessage("Product sections show 4 to 12 products")
    .toInt()
    .custom((value, { req, path }) => productTypes.includes(typeAt(req, field, path)))
    .withMessage("Only product sections have a limit"),
];

const socialUrl = (network) =>
  body(`social.${network}`)
    .optional()
    .isString()
    .withMessage(`The ${network} link must be text`)
    .bail()
    .trim()
    .custom((value) => value === "" || /^https:\/\/\S+$/.test(value))
    .withMessage(`The ${network} link must start with https://`)
    .isLength({ max: 200 })
    .withMessage(`The ${network} link can be up to 200 characters`);

const updateSettingsRules = [
  text("storeName", "Store name", { min: 2, max: 60 }),
  text("tagline", "Tagline", { max: 120 }),
  body("rebornFooterImage")
    .optional()
    .isString()
    .bail()
    .trim()
    .custom((value) => value === "" || /^https:\/\/\S+$/i.test(value) || isUploadedImage(value))
    .withMessage("The footer photo must be an uploaded image or an https address"),
  body("alertEmail")
    .optional()
    .isString()
    .bail()
    .trim()
    .custom((value) => value === "" || /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value))
    .withMessage("Enter a valid email for alerts, or leave it empty")
    .customSanitizer((value) => value.toLowerCase()),
  body(["alertNewOrders", "alertLowStock"]).optional().isBoolean().withMessage("Alerts are on or off").toBoolean(),
  body("confirmEmails").optional().isBoolean().withMessage("Confirming emails is on or off").toBoolean(),
  body("autoPublishReviews").optional().isBoolean().withMessage("Publishing reviews is on or off").toBoolean(),
  body("cartReminders").optional().isBoolean().withMessage("Cart reminders are on or off").toBoolean(),
  wholeNumber("cartReminderHours", "Hours before the cart reminder", 1, 72),
  body("supportEmail")
    .optional()
    .isString()
    .bail()
    .trim()
    .isEmail()
    .withMessage("Enter a valid support email")
    .normalizeEmail({ gmail_remove_dots: false }),
  body("supportPhone")
    .optional()
    .isString()
    .bail()
    .trim()
    .matches(/^$|^\+?[0-9 -]{8,20}$/)
    .withMessage("Enter a valid support phone number"),
  text("supportHours", "Support hours", { max: 80 }),
  body("whatsappNumber")
    .optional()
    .isString()
    .withMessage("WhatsApp number must be text")
    .bail()
    // "+91 98450-12345" or "09845012345" -> "9845012345"
    .customSanitizer((value) => value.replace(/[\s()-]/g, "").replace(/^(\+91|91|0)(?=\d{10}$)/, ""))
    .matches(/^$|^[6-9]\d{9}$/)
    .withMessage("Enter a 10-digit Indian mobile number for WhatsApp"),
  text("businessHours", "Opening hours", { max: 80 }),

  body("announcement").optional().isObject().withMessage("announcement must be an object"),
  body("announcement.isVisible").optional().isBoolean().withMessage("announcement.isVisible must be true or false").toBoolean(),
  body("announcement.messages")
    .optional()
    .isArray({ max: 3 })
    .withMessage("Add up to 3 announcement messages"),
  body("announcement.messages.*")
    .isString()
    .withMessage("Each announcement must be text")
    .bail()
    .trim()
    .isLength({ min: 1, max: 120 })
    .withMessage("Each announcement must be 1–120 characters"),

  // Paise. Up to ₹1,00,000 for free shipping and ₹1,000 for the fee.
  wholeNumber("freeShippingThreshold", "Free-shipping threshold", 0, 10000000),
  wholeNumber("shippingFee", "Shipping fee", 0, 100000),
  wholeNumber("newArrivalDays", "New arrival days", 1, 365),

  // Selling rules (M11 Part 4). Paise: up to ₹1,00,000 for the COD limit.
  wholeNumber("codLimit", "Cash on delivery limit", 0, 10000000),
  wholeNumber("vintageHoldMinutes", "Vintage hold", 5, 60),
  wholeNumber("returnDaysStrap", "Return days for straps", 0, 30),
  wholeNumber("returnDaysWatch", "Return days for new watches", 0, 30),
  wholeNumber("returnHoursVintage", "Return hours for vintage", 0, 168),
  text("legalName", "Legal name", { max: 120 }),
  body("gstin")
    .optional()
    .isString()
    .bail()
    .trim()
    .toUpperCase()
    .matches(/^$|^\d{2}[A-Z]{5}\d{4}[A-Z][1-9A-Z]Z[0-9A-Z]$/)
    .withMessage("Enter a valid 15-character GSTIN"),
  text("sellerAddress", "Seller address", { max: 300 }),
  text("sellerState", "Seller state", { max: 40 }),
  body(["hsnStrap", "hsnWatch"]).optional().isString().bail().trim().matches(/^\d{4,8}$/).withMessage("HSN codes are 4 to 8 digits"),
  body(["gstRateStrap", "gstRateWatch"]).optional().isIn([0, 5, 12, 18, 28]).withMessage("GST rate must be 0, 5, 12, 18 or 28").toInt(),

  body("social").optional().isObject().withMessage("social must be an object"),
  socialUrl("instagram"),
  socialUrl("facebook"),
  socialUrl("x"),
  socialUrl("youtube"),

  ...sectionRules("homepageSections", HOMEPAGE_SECTION_TYPES, PRODUCT_SECTION_TYPES),
  ...sectionRules("rebornHomeSections", REBORN_HOME_SECTION_TYPES, REBORN_PRODUCT_SECTION_TYPES),
];

module.exports = { updateSettingsRules };
