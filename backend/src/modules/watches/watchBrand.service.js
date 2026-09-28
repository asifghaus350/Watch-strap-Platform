const WatchBrand = require("../../models/WatchBrand");
const CompatibilityMapping = require("../../models/CompatibilityMapping");
const AppError = require("../../errors/AppError");
const createWatchCrud = require("./watchCrud");
const { updateWatchBrandRules } = require("./watchBrand.validator");

const getWatchBrands = async ({ includeInactive = false } = {}) => {
  const query = includeInactive ? {} : { isActive: true };
  return WatchBrand.find(query).sort({ name: 1 }).lean();
};

const createWatchBrand = async ({ name, slug, logo, type, compatibilityMode }) => {
  if (await WatchBrand.exists({ slug })) {
    throw new AppError("Watch brand with this slug already exists", 409);
  }

  return WatchBrand.create({ name, slug, logo: logo || null, type, compatibilityMode });
};

/**
 * Switching a brand to lug-width matching would silently ignore its
 * explicit mappings, so it is refused while active mappings exist.
 */
const guardModeChange = async (brand, data) => {
  const leavingExplicit =
    brand.compatibilityMode === "explicit" &&
    data.compatibilityMode &&
    data.compatibilityMode !== "explicit";

  if (!leavingExplicit) return;

  const activeMappings = await CompatibilityMapping.countDocuments({
    watchBrandId: brand._id,
    isActive: true,
  });

  if (activeMappings > 0) {
    throw new AppError(
      `Deactivate this brand's ${activeMappings} compatibility mapping(s) before switching it to lug-width matching`,
      400
    );
  }
};

// GET /:id, PUT /:id, PATCH /:id/status
const crud = createWatchCrud({
  Model: WatchBrand,
  label: "Watch brand",
  uniqueKey: ["slug"],
  beforeUpdate: guardModeChange,
  updateRules: updateWatchBrandRules,
});

module.exports = {
  crud,
  getWatchBrands,
  createWatchBrand,
};
