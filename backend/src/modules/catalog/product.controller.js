const productService = require("./product.service");
const productSearchService = require("./productSearch.service");
const { sendSuccess } = require("../../utils/response");
const { rupeesToPaise } = require("../../utils/money");
const { wantsInactive } = require("../../middleware/auth");

const STRING_PARAMS = ["search", "category", "collection", "material", "color", "lugWidth", "sort"];
const FLAG_PARAMS = ["inStock", "onSale", "newArrival", "bestSeller", "featured"];

/**
 * Reads the validated listing query. Express 5 re-parses req.query on
 * access, so values are converted here rather than by validator sanitizers.
 */
const readListParams = (req) => {
  const params = {};

  for (const key of STRING_PARAMS) {
    const value = req.query[key];
    if (typeof value === "string" && value.trim() !== "") params[key] = value.trim();
  }

  for (const key of FLAG_PARAMS) {
    if (req.query[key] === "true") params[key] = true;
  }

  if (req.query.minPrice !== undefined) params.minPrice = rupeesToPaise(req.query.minPrice);
  if (req.query.maxPrice !== undefined) params.maxPrice = rupeesToPaise(req.query.maxPrice);
  if (req.query.minRating !== undefined) params.minRating = Number(req.query.minRating);

  if (typeof req.query.ids === "string") params.ids = [...new Set(req.query.ids.split(",").filter(Boolean))];

  params.includeInactive = wantsInactive(req);
  params.page = Number(req.query.page) || 1;
  params.limit = Number(req.query.limit) || 10;

  return params;
};

const createProduct = async (req, res) => {
  const data = await productService.createProduct(req.body);
  sendSuccess(res, { status: 201, message: "Product created successfully", data });
};

const getProducts = async (req, res) => {
  const { items, meta } = await productSearchService.searchProducts(readListParams(req));
  sendSuccess(res, { message: "Products retrieved successfully", data: items, meta });
};

const getProductById = async (req, res) => {
  const data = await productService.getProductById(req.params.id, {
    includeInactive: wantsInactive(req),
  });
  sendSuccess(res, { message: "Product retrieved successfully", data });
};

const getProductBySlug = async (req, res) => {
  const data = await productService.getProductBySlug(req.params.slug, {
    includeInactive: wantsInactive(req),
  });
  sendSuccess(res, { message: "Product retrieved successfully", data });
};

const updateProduct = async (req, res) => {
  const data = await productService.updateProduct(req.params.id, req.body);
  sendSuccess(res, { message: "Product updated successfully", data });
};

const setProductStatus = async (req, res) => {
  const data = await productService.setProductStatus(req.params.id, req.body.isActive);
  const state = req.body.isActive ? "activated" : "deactivated";
  sendSuccess(res, { message: `Product ${state} successfully`, data });
};

module.exports = {
  createProduct,
  getProducts,
  getProductById,
  getProductBySlug,
  updateProduct,
  setProductStatus,
};
