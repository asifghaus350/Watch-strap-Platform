const productService = require("./product.service");
const { sendSuccess } = require("../../utils/response");

const parseBoolean = (value) => {
  if (value === "true") return true;
  if (value === "false") return false;
  return undefined;
};

const createProduct = async (req, res) => {
  const data = await productService.createProduct(req.body);
  sendSuccess(res, { status: 201, message: "Product created successfully", data });
};

const getProducts = async (req, res) => {
  const filters = {};

  for (const key of Object.keys(productService.FILTER_FIELDS)) {
    if (typeof req.query[key] === "string") filters[key] = req.query[key];
  }

  for (const flag of productService.FLAG_FIELDS) {
    const value = parseBoolean(req.query[flag]);
    if (value !== undefined) filters[flag] = value;
  }

  const data = await productService.getProducts(filters);
  sendSuccess(res, { message: "Products retrieved successfully", data });
};

const getProductById = async (req, res) => {
  const data = await productService.getProductById(req.params.id);
  sendSuccess(res, { message: "Product retrieved successfully", data });
};

const getProductBySlug = async (req, res) => {
  const data = await productService.getProductBySlug(req.params.slug);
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
