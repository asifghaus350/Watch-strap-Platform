const lugWidthService = require("./lugWidth.service");
const { wantsInactive } = require("../../middleware/auth");
const { sendSuccess } = require("../../utils/response");

const getLugWidths = async (req, res) => {
  const data = await lugWidthService.getLugWidths({
    includeInactive: wantsInactive(req),
  });
  sendSuccess(res, { message: "Lug widths retrieved successfully", data });
};

const createLugWidth = async (req, res) => {
  const data = await lugWidthService.createLugWidth(req.body);
  sendSuccess(res, { status: 201, message: "Lug width created successfully", data });
};

module.exports = {
  getLugWidths,
  createLugWidth,
};
