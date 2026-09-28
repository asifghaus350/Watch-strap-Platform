const watchBrandService = require("./watchBrand.service");
const { wantsInactive } = require("../../middleware/auth");
const { sendSuccess } = require("../../utils/response");

const getWatchBrands = async (req, res) => {
  const data = await watchBrandService.getWatchBrands({
    includeInactive: wantsInactive(req),
  });
  sendSuccess(res, { message: "Watch brands retrieved successfully", data });
};

const createWatchBrand = async (req, res) => {
  const data = await watchBrandService.createWatchBrand(req.body);
  sendSuccess(res, { status: 201, message: "Watch brand created successfully", data });
};

module.exports = {
  getWatchBrands,
  createWatchBrand,
};
