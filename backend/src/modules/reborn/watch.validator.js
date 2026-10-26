const { body, query } = require("express-validator");

const W = require("../../constants/watches");
const { requiredString, optionalString, slugField, booleanField, field, isUploadedImage } = require("../../utils/validators");

const oneOf = (name, list, label) =>
  body(name)
    .optional({ values: "null" })
    .isIn(W.values(list))
    .withMessage(`${label} must be one of: ${W.values(list).join(", ")}`);

const listOf = (name, list, label) => [
  body(name).optional().isArray().withMessage(`${label} must be a list`),
  body(`${name}.*`).isIn(W.values(list)).withMessage(`${label} must be from: ${W.values(list).join(", ")}`),
];

const number = (name, { min, max, label, integer = false }) =>
  body(name)
    .optional({ values: "null" })
    [integer ? "isInt" : "isFloat"]({ min, max })
    .withMessage(`${label} must be ${integer ? "a whole number " : ""}between ${min} and ${max}`)
    [integer ? "toInt" : "toFloat"]();

const text = (name, max, label) =>
  body(name).optional({ values: "null" }).isString().withMessage(`${label} must be text`).bail().trim().isLength({ max }).withMessage(`${label} can be up to ${max} characters`);

const objectId = (name, label) => body(name).optional({ values: "null" }).isMongoId().withMessage(`Choose a valid ${label}`);

const imageList = (name, label) => [
  body(name).optional().isArray({ max: 12 }).withMessage(`${label}: up to 12 images`),
  body(`${name}.*`)
    .isString()
    .bail()
    .trim()
    .custom((value) => /^https?:\/\//i.test(value) || isUploadedImage(value))
    .withMessage(`${label} must be uploaded images or https addresses`),
];

/**
 * A watch (M11). On create the maker, gender, movement, case size and strap
 * material are required, and a vintage watch needs its grade; on update
 * every field is optional. `condition` is fixed once the watch exists.
 */
const watchRules = (partial) => [
  requiredString("name", partial, "Watch name").isLength({ max: 120 }).withMessage("Watch name can be up to 120 characters"),
  slugField(partial, "Watch address (slug)"),
  requiredString("description", partial, "Description"),
  optionalString("shortDescription", "Short description"),
  // On update the photos may all live on the dial colours (checked by the service).
  partial
    ? body("images").optional().isArray({ max: 12 }).withMessage("Add up to 12 photos")
    : field("images", partial, "Add at least one photo").isArray({ min: 1, max: 12 }).withMessage("Add 1 to 12 photos"),
  body("images.*")
    .isString()
    .bail()
    .trim()
    .custom((value) => /^https?:\/\//i.test(value) || isUploadedImage(value))
    .withMessage("Photos must be uploaded images or https addresses"),
  booleanField("isFeatured"),
  booleanField("isNewArrival"),
  booleanField("bestSellerOverride"),
  booleanField("isActive"),

  ...(partial
    ? []
    : [body("condition").isIn(W.values(W.WATCH_CONDITIONS)).withMessage("Choose new or vintage")]),

  (partial ? body("watch").optional() : body("watch").exists().withMessage("Add the watch details").bail()).isObject().withMessage("watch must be an object"),
  (partial ? objectId("watch.makerId", "brand") : body("watch.makerId").isMongoId().withMessage("Choose the brand")),
  objectId("watch.watchModelId", "watch model"),
  objectId("watch.lugWidthId", "lug width"),
  text("watch.referenceNumber", 40, "Reference number"),
  (partial ? oneOf("watch.gender", W.WATCH_GENDERS, "Gender") : body("watch.gender").isIn(W.values(W.WATCH_GENDERS)).withMessage("Choose men, women or unisex")),
  ...listOf("watch.occasions", W.WATCH_OCCASIONS, "Occasions"),
  text("watch.collectionName", 60, "Collection"),
  (partial ? oneOf("watch.movement", W.WATCH_MOVEMENTS, "Movement") : body("watch.movement").isIn(W.values(W.WATCH_MOVEMENTS)).withMessage("Choose the movement")),
  oneOf("watch.displayType", W.WATCH_DISPLAY_TYPES, "Display type"),
  ...listOf("watch.functions", W.WATCH_FUNCTIONS, "Functions"),
  partial
    ? number("watch.caseSizeMm", { min: 10, max: 70, label: "Case size (mm)" })
    : body("watch.caseSizeMm").isFloat({ min: 10, max: 70 }).withMessage("Case size must be between 10 and 70 mm").toFloat(),
  number("watch.caseThicknessMm", { min: 2, max: 30, label: "Case thickness (mm)" }),
  oneOf("watch.dialShape", W.WATCH_DIAL_SHAPES, "Dial shape"),
  oneOf("watch.caseMaterial", W.WATCH_CASE_MATERIALS, "Case material"),
  oneOf("watch.glass", W.WATCH_GLASS, "Glass"),
  (partial ? oneOf("watch.strapMaterial", W.WATCH_STRAP_MATERIALS, "Strap material") : body("watch.strapMaterial").isIn(W.values(W.WATCH_STRAP_MATERIALS)).withMessage("Choose the strap material")),
  text("watch.strapColour", 30, "Strap colour"),
  number("watch.waterResistanceM", { min: 0, max: 2000, label: "Water resistance (m)", integer: true }),
  number("watch.warrantyMonths", { min: 0, max: 120, label: "Warranty (months)", integer: true }),
  text("watch.countryOfOrigin", 60, "Country of origin"),
  text("watch.manufacturer", 300, "Manufacturer"),

  // Vintage report.
  body("watch.vintage").optional({ values: "null" }).isObject().withMessage("watch.vintage must be an object"),
  number("watch.vintage.year", { min: 1900, max: new Date().getFullYear(), label: "Year", integer: true }),
  text("watch.vintage.decade", 20, "Decade"),
  oneOf("watch.vintage.grade", W.VINTAGE_GRADES, "Condition grade"),
  text("watch.vintage.conditionReport", 4000, "Condition report"),
  body("watch.vintage.flawPhotos").optional().isArray({ max: 20 }).withMessage("Up to 20 flaw photos"),
  body("watch.vintage.flawPhotos.*.url")
    .isString()
    .bail()
    .trim()
    .custom((value) => /^https?:\/\//i.test(value) || isUploadedImage(value))
    .withMessage("Flaw photos must be uploaded images"),
  text("watch.vintage.flawPhotos.*.caption", 140, "Photo caption"),
  oneOf("watch.vintage.boxAndPapers", W.BOX_AND_PAPERS, "Box and papers"),
  text("watch.vintage.serviceHistory", 500, "Service history"),
  text("watch.vintage.accuracy", 80, "Accuracy"),
  text("watch.vintage.originalParts", 500, "Original parts"),
  text("watch.vintage.authenticatedBy", 100, "Checked by"),
  text("watch.vintage.certificateNumber", 40, "Certificate number"),
];

/** A watch's dial-colour variant: SKU, price, MRP and stock (paise). */
const watchVariantRules = (partial) => [
  field("sku", partial, "SKU is required")
    .isString()
    .bail()
    .trim()
    .matches(/^[A-Za-z0-9_-]{2,40}$/)
    .withMessage("SKU: 2 to 40 letters, numbers, hyphens or underscores")
    .toUpperCase(),
  oneOf("dialColour", W.DIAL_COLOURS, "Dial colour"),
  field("price", partial, "Price is required").isInt({ min: 100, max: 100000000 }).withMessage("Price must be whole paise from 100 to 100000000").toInt(),
  body("compareAtPrice").optional({ values: "null" }).isInt({ min: 100, max: 100000000 }).withMessage("MRP must be whole paise").toInt(),
  body("stock").optional().isInt({ min: 0, max: 100000 }).withMessage("Stock must be a whole number").toInt(),
  body("lowStockThreshold").optional().isInt({ min: 0, max: 1000 }).withMessage("Low-stock alert must be a whole number").toInt(),
  ...imageList("images", "Variant photos"),
  booleanField("isActive"),
];

const listWatchRules = [
  query("condition").optional().isIn(W.values(W.WATCH_CONDITIONS)).withMessage("condition must be new or vintage"),
  query("makerId").optional().isMongoId().withMessage("Invalid makerId"),
  query("search").optional().isString().isLength({ max: 100 }),
  query("isActive").optional().isIn(["true", "false"]),
  query("page").optional().isInt({ min: 1 }).toInt(),
  query("limit").optional().isInt({ min: 1, max: 50 }).toInt(),
];

module.exports = { watchRules, watchVariantRules, listWatchRules };
