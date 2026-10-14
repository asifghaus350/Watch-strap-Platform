const uploadService = require("./upload.service");
const { sendSuccess } = require("../../utils/response");

/**
 * Absolute URLs let the frontend (another origin) show the image directly.
 * PUBLIC_BASE_URL wins behind a proxy or CDN; otherwise the request's own
 * host is used.
 */
const baseUrlFor = (req) => process.env.PUBLIC_BASE_URL || `${req.protocol}://${req.get("host")}`;

/** POST /api/uploads and friends; `kind` picks the sizes (config/uploads.js). */
const uploadImages = (kind = "photo") => async (req, res) => {
  const data = await uploadService.saveImages(req.files, baseUrlFor(req), kind);

  sendSuccess(res, {
    status: 201,
    message: `${data.length} image(s) uploaded successfully`,
    data,
  });
};

module.exports = { uploadImages };
