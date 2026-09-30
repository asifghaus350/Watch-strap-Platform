const productVariantService = require("./productVariant.service");
const { sendSuccess } = require("../../utils/response");

const createProductVariant = async (req, res) => {
  const data = await productVariantService.createProductVariant(req.body, { performedBy: req.user.userId });
  sendSuccess(res, { status: 201, message: "Product variant created successfully", data });
};

const getProductVariants = async (req, res) => {
  const filters = {};

  for (const key of productVariantService.FILTER_FIELDS) {
    if (typeof req.query[key] === "string") filters[key] = req.query[key];
  }

  if (req.query.isActive === "true") filters.isActive = true;
  if (req.query.isActive === "false") filters.isActive = false;

  const data = await productVariantService.getProductVariants(filters);
  sendSuccess(res, { message: "Product variants retrieved successfully", data });
};

const getProductVariantById = async (req, res) => {
  const data = await productVariantService.getProductVariantById(req.params.id);
  sendSuccess(res, { message: "Product variant retrieved successfully", data });
};

const getProductVariantBySku = async (req, res) => {
  const data = await productVariantService.getProductVariantBySku(req.params.sku);
  sendSuccess(res, { message: "Product variant retrieved successfully", data });
};

const updateProductVariant = async (req, res) => {
  const data = await productVariantService.updateProductVariant(req.params.id, req.body, {
    performedBy: req.user.userId,
  });
  sendSuccess(res, { message: "Product variant updated successfully", data });
};

const setProductVariantStatus = async (req, res) => {
  const data = await productVariantService.setProductVariantStatus(
    req.params.id,
    req.body.isActive
  );
  const state = req.body.isActive ? "activated" : "deactivated";
  sendSuccess(res, { message: `Product variant ${state} successfully`, data });
};

module.exports = {
  createProductVariant,
  getProductVariants,
  getProductVariantById,
  getProductVariantBySku,
  updateProductVariant,
  setProductVariantStatus,
};
