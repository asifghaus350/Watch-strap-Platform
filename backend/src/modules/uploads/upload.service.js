const crypto = require("crypto");

const AppError = require("../../errors/AppError");
const uploadConfig = require("../../config/uploads");
const { detectImageType, SUPPORTED_IMAGE_TYPES } = require("../../utils/imageType");
const localStorage = require("./localStorage");
const cloudinaryStorage = require("./cloudinaryStorage");
const { processImage, THUMB_SIZE } = require("./imageProcessor");

const WEBP = { ext: "webp", mime: "image/webp" };

/** A Cloudinary image scaled on Cloudinary's side: no second upload needed. */
const cloudinaryThumb = (url) => url.replace("/image/upload/", `/image/upload/c_limit,w_${THUMB_SIZE},q_auto,f_auto/`);

/**
 * Cloudinary when CLOUDINARY_URL is set, otherwise the server's disk.
 * Returns the photo's URL and its thumbnail's (null when there is none).
 */
const saveProcessed = async ({ full, thumb }, maxSize, baseUrl) => {
  if (cloudinaryStorage.isEnabled()) {
    const { url, path } = await cloudinaryStorage.save(full.buffer, WEBP);
    return { url, path, thumbUrl: thumb ? cloudinaryThumb(url) : null };
  }
  const id = crypto.randomUUID();
  const at = new Date();
  const path = await localStorage.save(full.buffer, WEBP.ext, { id, suffix: `-${maxSize}`, at });
  const thumbPath = thumb ? await localStorage.save(thumb.buffer, WEBP.ext, { id, suffix: `-${THUMB_SIZE}`, at }) : null;
  return { url: `${baseUrl}${path}`, path, thumbUrl: thumbPath ? `${baseUrl}${thumbPath}` : null };
};

/**
 * Checks and processes every file before saving any, so a batch with one
 * bad file writes nothing. Every photo is turned upright, stripped of its
 * metadata, scaled down and saved as WebP (see imageProcessor.js).
 *
 * @param {Array<{ buffer: Buffer, originalname: string, size: number }>} files
 * @param {string} baseUrl e.g. "http://localhost:5000"
 * @param {"photo" | "avatar"} kind sizes from config/uploads.js
 */
const saveImages = async (files, baseUrl, kind = "photo") => {
  if (!files || files.length === 0) {
    throw new AppError("Attach at least one image in the 'images' field", 400);
  }
  const { maxSize, thumbnail } = uploadConfig.sizes[kind];

  for (const file of files) {
    if (!detectImageType(file.buffer)) {
      throw new AppError(`${file.originalname} is not a supported image. Allowed: ${SUPPORTED_IMAGE_TYPES.join(", ")}`, 400);
    }
  }
  const processed = await Promise.all(files.map((file) => processImage(file.buffer, { maxSize, thumbnail, name: file.originalname })));

  return Promise.all(
    files.map(async (file, index) => {
      const images = processed[index];
      const { url, path, thumbUrl } = await saveProcessed(images, maxSize, baseUrl);

      return {
        url,
        thumbUrl,
        path,
        mimeType: WEBP.mime,
        size: images.full.buffer.length,
        originalSize: file.size,
        width: images.full.width,
        height: images.full.height,
        originalName: file.originalname,
      };
    })
  );
};

module.exports = { saveImages };
