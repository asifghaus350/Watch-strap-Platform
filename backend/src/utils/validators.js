const { body, param } = require("express-validator");

const SLUG_PATTERN = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;

/**
 * True for an image uploaded to this store: served from /uploads/ on our
 * own server, or from our Cloudinary account when that is turned on.
 * Customers can attach only these, never links to other sites.
 */
const isUploadedImage = (value) => {
  let url;
  try {
    url = new URL(value);
  } catch {
    return false;
  }
  if (!["http:", "https:"].includes(url.protocol)) return false;
  // Required here, not at the top: the uploads module loads this file too.
  const { isCloudinaryImage } = require("../modules/uploads/cloudinaryStorage");
  return url.pathname.startsWith("/uploads/") || isCloudinaryImage(url);
};

/**
 * Starts a body chain that is required on create and optional on update.
 * `partial` is true for update (PUT with a partial body).
 */
const field = (name, partial, requiredMessage) => {
  const chain = body(name);

  if (partial) {
    return chain.optional();
  }

  return chain
    .exists({ values: "falsy" })
    .withMessage(requiredMessage || `${name} is required`)
    .bail();
};

/** Validates a route parameter as a MongoDB ObjectId. */
const idParam = (name = "id") =>
  param(name).isMongoId().withMessage(`Invalid ${name}`);

const requiredString = (name, partial, label = name) =>
  field(name, partial, `${label} is required`)
    .isString()
    .withMessage(`${label} must be a string`)
    .bail()
    .trim()
    .notEmpty()
    .withMessage(`${label} cannot be empty`);

const optionalString = (name, label = name) =>
  body(name)
    .optional({ values: "null" })
    .isString()
    .withMessage(`${label} must be a string`)
    .trim();

const slugField = (partial, label = "Slug") =>
  field("slug", partial, `${label} is required`)
    .isString()
    .withMessage(`${label} must be a string`)
    .bail()
    .trim()
    .toLowerCase()
    .matches(SLUG_PATTERN)
    .withMessage(
      `${label} must contain only lowercase letters, numbers and hyphens`
    );

const objectIdField = (name, partial, label = name) =>
  field(name, partial, `${label} is required`)
    .isMongoId()
    .withMessage(`${label} must be a valid id`);

const optionalObjectId = (name, label = name) =>
  body(name)
    .optional({ values: "null" })
    .isMongoId()
    .withMessage(`${label} must be a valid id`);

const booleanField = (name) =>
  body(name)
    .optional()
    .isBoolean({ strict: true })
    .withMessage(`${name} must be true or false`);

const sortOrderField = () =>
  body("sortOrder")
    .optional()
    .isInt({ min: 0 })
    .withMessage("sortOrder must be a non-negative integer")
    .toInt();

/** Body rule for PATCH /:id/status */
const statusRules = [
  idParam(),
  body("isActive")
    .exists()
    .withMessage("isActive is required")
    .bail()
    .isBoolean({ strict: true })
    .withMessage("isActive must be true or false"),
];

module.exports = {
  isUploadedImage,
  SLUG_PATTERN,
  field,
  idParam,
  requiredString,
  optionalString,
  slugField,
  objectIdField,
  optionalObjectId,
  booleanField,
  sortOrderField,
  statusRules,
};
