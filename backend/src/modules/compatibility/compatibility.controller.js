const compatibilityService = require("./compatibility.service");
const finderService = require("./finder.service");
const { sendSuccess } = require("../../utils/response");
const { rupeesToPaise } = require("../../utils/money");

const SEARCH_STRINGS = [
  "brand",
  "series",
  "model",
  "size",
  "lugWidth",
  "material",
  "color",
  "strapType",
  "sort",
];

/**
 * GET /api/compatibility/search — Find My Strap.
 * Prices arrive in rupees (readable URLs) and are converted to paise here.
 */
const searchStraps = async (req, res) => {
  const params = {};

  for (const key of SEARCH_STRINGS) {
    if (typeof req.query[key] === "string" && req.query[key] !== "") {
      params[key] = req.query[key];
    }
  }

  if (req.query.minPrice !== undefined) params.minPrice = rupeesToPaise(req.query.minPrice);
  if (req.query.maxPrice !== undefined) params.maxPrice = rupeesToPaise(req.query.maxPrice);

  params.inStock = req.query.inStock === "true";
  params.page = Number(req.query.page) || 1;
  params.limit = Number(req.query.limit) || 10;

  const { items, meta, ...result } = await finderService.findStraps(params);

  sendSuccess(res, {
    message: "Compatible straps retrieved successfully",
    data: { ...result, items },
    meta,
  });
};

// GET /api/product-variants/:id/compatibility
const getVariantCompatibility = async (req, res) => {
  const data = await finderService.getVariantCompatibility(req.params.id);
  sendSuccess(res, { message: "Variant compatibility retrieved successfully", data });
};

// POST /api/compatibility/mappings/bulk
const createMappingsBulk = async (req, res) => {
  const data = await compatibilityService.createMappingsBulk(req.body.mappings);

  sendSuccess(res, {
    status: 201,
    message: `${data.createdCount} mapping(s) created, ${data.skippedCount} already existed`,
    data,
  });
};

const createCompatibilityMapping = async (req, res) => {
  const data = await compatibilityService.createCompatibilityMapping(req.body);
  sendSuccess(res, { status: 201, message: "Compatibility mapping created successfully", data });
};

const getCompatibilityMappingById = async (req, res) => {
  const data = await compatibilityService.getCompatibilityMappingById(req.params.id);
  sendSuccess(res, { message: "Compatibility mapping retrieved successfully", data });
};

const listCompatibilityMappings = async (req, res) => {
  const filters = {};

  for (const key of compatibilityService.LIST_FILTERS) {
    if (req.query[key]) filters[key] = req.query[key];
  }

  if (req.query.isActive !== undefined) {
    filters.isActive = req.query.isActive === "true";
  }

  // Express 5 re-parses req.query on access, so convert here, not in the validator.
  const page = Number(req.query.page) || 1;
  const limit = Number(req.query.limit) || 10;

  const { items, pagination } = await compatibilityService.listCompatibilityMappings({
    ...filters,
    page,
    limit,
  });

  sendSuccess(res, {
    message: "Compatibility mappings retrieved successfully",
    data: items,
    meta: pagination,
  });
};

const updateCompatibilityMapping = async (req, res) => {
  const data = await compatibilityService.updateCompatibilityMapping(req.params.id, req.body);
  sendSuccess(res, { message: "Compatibility mapping updated successfully", data });
};

const deactivateCompatibilityMapping = async (req, res) => {
  const data = await compatibilityService.deactivateCompatibilityMapping(req.params.id);
  sendSuccess(res, { message: "Compatibility mapping deactivated successfully", data });
};

module.exports = {
  searchStraps,
  getVariantCompatibility,
  createMappingsBulk,
  createCompatibilityMapping,
  getCompatibilityMappingById,
  listCompatibilityMappings,
  updateCompatibilityMapping,
  deactivateCompatibilityMapping,
};
