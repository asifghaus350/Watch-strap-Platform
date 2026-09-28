const { validationResult, matchedData } = require("express-validator");

/**
 * Keeps only fields that have a validation rule AND were sent by the client.
 *
 * matchedData() alone drops fields sent as null when their rule is
 * optional({ values: "null" }), but null is meaningful: it clears a value
 * (e.g. compareAtPrice: null ends a sale). includeOptionals lists every
 * validated field, and the client's own keys decide which ones to keep, so
 * fields that were not sent never appear as undefined.
 */
const pickValidatedBody = (req) => {
  const validated = matchedData(req, { locations: ["body"], includeOptionals: true });
  const sent = req.body && typeof req.body === "object" ? req.body : {};
  const body = {};

  for (const [key, value] of Object.entries(validated)) {
    if (Object.prototype.hasOwnProperty.call(sent, key)) {
      body[key] = value;
    }
  }

  return body;
};

/**
 * Runs express-validator chains, then:
 * - on failure, responds 400 with { success, message, errors: [{ field, message }] }
 * - on success, replaces req.body with only the validated fields, so
 *   unknown or server-controlled fields never reach a service.
 *
 * Usage: router.post("/", validate(createRules), controller.create)
 */
const validate = (rules) => [
  ...rules,
  (req, res, next) => {
    const result = validationResult(req);

    if (!result.isEmpty()) {
      const seen = new Set();
      const errors = [];

      for (const error of result.array()) {
        const field = error.path || error.param || "body";

        // Report only the first failure per field.
        if (!seen.has(field)) {
          seen.add(field);
          errors.push({ field, message: error.msg });
        }
      }

      return res.status(400).json({
        success: false,
        message: "Validation failed",
        errors,
      });
    }

    req.body = pickValidatedBody(req);

    return next();
  },
];

module.exports = validate;
