const watchSizeService = require("../services/watchSizeService");

const getSizesByModel = async (req, res, next) => {
  try {
    const { id } = req.params;

    const sizes = await watchSizeService.getSizesByModel(id);

    res.status(200).json({
      success: true,
      data: sizes,
    });
  } catch (error) {
    next(error);
  }
};

module.exports = {
  getSizesByModel,
};