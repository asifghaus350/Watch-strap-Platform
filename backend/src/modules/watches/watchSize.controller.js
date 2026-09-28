const watchSizeService = require("./watchSize.service");
const { wantsInactive } = require("../../middleware/auth");
const { sendSuccess } = require("../../utils/response");

const getSizesByModel = async (req, res) => {
  const data = await watchSizeService.getSizesByModel(req.params.id, {
    includeInactive: wantsInactive(req),
  });
  sendSuccess(res, { message: "Watch sizes retrieved successfully", data });
};

const createSizeForModel = async (req, res) => {
  const data = await watchSizeService.createSizeForModel(req.params.id, req.body);
  sendSuccess(res, { status: 201, message: "Watch size created successfully", data });
};

module.exports = {
  getSizesByModel,
  createSizeForModel,
};
