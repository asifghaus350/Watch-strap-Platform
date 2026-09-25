const { CATEGORY_TYPES } = require("../../constants/enums");
const {
  field,
  requiredString,
  optionalString,
  slugField,
  booleanField,
  sortOrderField,
} = require("../../utils/validators");

/** @param {boolean} partial true for update */
const categoryRules = (partial) => [
  requiredString("name", partial, "Category name"),
  slugField(partial, "Category slug"),
  field("type", partial, "Category type is required")
    .isIn(CATEGORY_TYPES)
    .withMessage(`Category type must be one of: ${CATEGORY_TYPES.join(", ")}`),
  optionalString("image", "Category image"),
  optionalString("description", "Category description"),
  sortOrderField(),
  booleanField("isActive"),
];

module.exports = { categoryRules };
