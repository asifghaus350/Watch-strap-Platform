const AppError = require("../../errors/AppError");
const { detectImageType, SUPPORTED_IMAGE_TYPES } = require("../../utils/imageType");
const storage = require("./localStorage");

/**
 * Checks every file before saving any, so a batch with one bad file
 * writes nothing.
 *
 * @param {Array<{ buffer: Buffer, originalname: string, size: number }>} files
 * @param {string} baseUrl e.g. "http://localhost:5000"
 */
const saveImages = async (files, baseUrl) => {
  if (!files || files.length === 0) {
    throw new AppError("Attach at least one image in the 'images' field", 400);
  }

  const checked = files.map((file) => {
    const type = detectImageType(file.buffer);

    if (!type) {
      throw new AppError(
        `${file.originalname} is not a supported image. Allowed: ${SUPPORTED_IMAGE_TYPES.join(", ")}`,
        400
      );
    }

    return { file, type };
  });

  return Promise.all(
    checked.map(async ({ file, type }) => {
      const path = await storage.save(file.buffer, type.ext);

      return {
        url: `${baseUrl}${path}`,
        path,
        mimeType: type.mime,
        size: file.size,
        originalName: file.originalname,
      };
    })
  );
};

module.exports = { saveImages };
