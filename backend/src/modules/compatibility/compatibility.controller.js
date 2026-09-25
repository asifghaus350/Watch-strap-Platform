const compatibilityService = require("./compatibility.service");
const { sendSuccess } = require("../../utils/response");

const createCompatibilityMapping = async (req, res) => {
  const data = await compatibilityService.createCompatibilityMapping(req.body);
  sendSuccess(res, { status: 201, message: "Compatibility mapping created successfully", data });
};

const getCompatibilityMappingById = async (req, res) => {
  const data = await compatibilityService.getCompatibilityMappingById(req.params.id);
  sendSuccess(res, { message: "Compatibility mapping retrieved successfully", data });
};

const LIST_FILTERS = [
  "variantId",
  "watchBrandId",
  "watchSeriesId",
  "watchModelId",
  "watchSizeId",
  "lugWidthId",
];

const listCompatibilityMappings = async (req, res) => {
  const filters = {};

  for (const key of LIST_FILTERS) {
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
  createCompatibilityMapping,
  getCompatibilityMappingById,
  listCompatibilityMappings,
  updateCompatibilityMapping,
  deactivateCompatibilityMapping,
};
