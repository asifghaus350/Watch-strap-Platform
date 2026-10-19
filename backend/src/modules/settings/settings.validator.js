const { body } = require("express-validator");

const { HOMEPAGE_SECTION_TYPES, PRODUCT_SECTION_TYPES } = require("../../constants/enums");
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

  body("social").optional().isObject().withMessage("social must be an object"),
  socialUrl("instagram"),
  socialUrl("facebook"),
  socialUrl("x"),
  socialUrl("youtube"),

  body("homepageSections")
    .optional()
    .isArray({ min: HOMEPAGE_SECTION_TYPES.length, max: HOMEPAGE_SECTION_TYPES.length })
    .withMessage(`homepageSections must list all ${HOMEPAGE_SECTION_TYPES.length} sections`)
    .bail()
    .custom((sections) => new Set(sections.map((section) => section?.type)).size === sections.length)
    .withMessage("Each homepage section can appear only once"),
  body("homepageSections.*.type")
    .isIn(HOMEPAGE_SECTION_TYPES)
    .withMessage(`Section type must be one of: ${HOMEPAGE_SECTION_TYPES.join(", ")}`),
  body("homepageSections.*.title")
    .isString()
    .withMessage("Each section needs a heading")
    .bail()
    .trim()
    .isLength({ min: 1, max: 120 })
    .withMessage("Section headings must be 1–120 characters"),
  body("homepageSections.*.eyebrow")
    .optional()
    .isString()
    .bail()
    .trim()
    .isLength({ max: 60 })
    .withMessage("The small line above a heading can be up to 60 characters"),
  body("homepageSections.*.image")
    .optional()
    .isString()
    .bail()
    .trim()
    .custom((value) => value === "" || /^https:\/\/\S+$/i.test(value) || isUploadedImage(value))
    .withMessage("The hero photo must be an uploaded image or an https address")
    .custom((value, { req, path }) => {
      const index = Number(path.match(/\[(\d+)\]/)[1]);
      return req.body.homepageSections[index].type === "hero";
    })
    .withMessage("Only the hero has a photo"),
  body("homepageSections.*.isVisible").isBoolean().withMessage("isVisible must be true or false").toBoolean(),
  body("homepageSections.*.limit")
    .optional()
    .isInt({ min: 4, max: 12 })
    .withMessage("Product sections show 4 to 12 products")
    .toInt()
    .custom((value, { req, path }) => {
      const index = Number(path.match(/\[(\d+)\]/)[1]);
      return PRODUCT_SECTION_TYPES.includes(req.body.homepageSections[index].type);
    })
    .withMessage("Only product sections have a limit"),
];

module.exports = { updateSettingsRules };
