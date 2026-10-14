const sharp = require("sharp");

const AppError = require("../../errors/AppError");

/**
 * Prepares an uploaded photo for the store (C36):
 * - turns it the right way up (phones store the rotation separately),
 * - removes its metadata, so a customer's GPS location never goes online,
 * - scales it down to fit `maxSize` pixels (never up),
 * - saves it as WebP, usually a fraction of the original size,
 * - and, when asked, makes a THUMB_SIZE thumbnail for listings and tables.
 *
 * File names end in `-<size>.webp` (e.g. "-1600.webp", thumbnail "-480.webp"),
 * which is how the storefront knows a thumbnail exists (utils/images.js).
 */
const THUMB_SIZE = 480;
const QUALITY = { full: 82, thumb: 76 };

// Refuse images over 40 megapixels (a "decompression bomb" could fill the server's memory).
const MAX_INPUT_PIXELS = 40_000_000;

const encode = (input, size, quality) =>
  sharp(input, { limitInputPixels: MAX_INPUT_PIXELS, failOn: "error" })
    .rotate()
    .resize({ width: size, height: size, fit: "inside", withoutEnlargement: true })
    .webp({ quality, effort: 4 })
    .toBuffer({ resolveWithObject: true });

/**
 * @param {Buffer} buffer the uploaded file
 * @param {{ maxSize: number, thumbnail: boolean, name: string }} options name is used in error messages
 * @returns {Promise<{ full: { buffer, width, height }, thumb: { buffer, width, height } | null }>}
 */
const processImage = async (buffer, { maxSize, thumbnail, name }) => {
  try {
    const full = await encode(buffer, maxSize, QUALITY.full);
    const thumb = thumbnail && maxSize > THUMB_SIZE ? await encode(buffer, THUMB_SIZE, QUALITY.thumb) : null;
    const pick = (result) => result && { buffer: result.data, width: result.info.width, height: result.info.height };
    return { full: pick(full), thumb: pick(thumb) };
  } catch (error) {
    const tooBig = /pixel limit/i.test(error.message);
    throw new AppError(tooBig ? `${name} is too large. Use a photo of up to 40 megapixels.` : `${name} could not be read as an image. Try another photo.`, 400);
  }
};

module.exports = { processImage, THUMB_SIZE };
