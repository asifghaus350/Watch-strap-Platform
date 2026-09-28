const {
  requiredString,
  optionalString,
  slugField,
  booleanField,
  sortOrderField,
} = require("../../utils/validators");

/** @param {boolean} partial true for update */
const materialRules = (partial) => [
  requiredString("name", partial, "Material name"),
  slugField(partial, "Material slug"),
  optionalString("description", "Material description"),
  optionalString("image", "Material image"),
  booleanField("isActive"),
  sortOrderField(),
];

module.exports = { materialRules };
