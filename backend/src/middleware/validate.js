const { validationResult, matchedData } = require("express-validator");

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

    req.body = matchedData(req, { locations: ["body"] });

    return next();
  },
];

module.exports = validate;
