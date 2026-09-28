const {
  requiredString,
  optionalString,
  slugField,
  booleanField,
  sortOrderField,
} = require("../../utils/validators");

/** @param {boolean} partial true for update */
const collectionRules = (partial) => [
  requiredString("name", partial, "Collection name"),
  slugField(partial, "Collection slug"),
  optionalString("description", "Collection description"),
  optionalString("image", "Collection image"),
  booleanField("featured"),
  sortOrderField(),
  booleanField("isActive"),
];

module.exports = { collectionRules };
