const lugWidthService = require("../services/lugWidthService");

const getLugWidths = async (req, res, next) => {
  try {
    const lugWidths = await lugWidthService.getLugWidths();

    res.status(200).json({
      success: true,
      data: lugWidths,
    });
  } catch (error) {
    next(error);
  }
};

const createLugWidth = async (req, res, next) => {
  try {
    const lugWidth = await lugWidthService.createLugWidth(req.body);

    res.status(201).json({
      success: true,
      message: "Lug width created successfully",
      data: lugWidth,
    });
  } catch (error) {
    next(error);
  }
};

module.exports = {
  getLugWidths,
  createLugWidth,
};