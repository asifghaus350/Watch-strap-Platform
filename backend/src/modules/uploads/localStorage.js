const fs = require("fs/promises");
const path = require("path");
const crypto = require("crypto");

const uploadConfig = require("../../config/uploads");

/**
 * Saves files on the server's disk under uploads/YYYY/MM/<id><suffix>.<ext>.
 * Without an id the name is random; a photo and its thumbnail share one id
 * ("<id>-1600.webp", "<id>-480.webp").
 *
 * Every storage backend exposes the same `save(buffer, ext)` returning the
 * public path, so a cloud backend (Cloudinary, S3) can replace this one at
 * deployment without changing the upload service.
 */
const save = async (buffer, ext, { id = crypto.randomUUID(), suffix = "", at = new Date() } = {}) => {
  const now = at;
  const year = String(now.getUTCFullYear());
  const month = String(now.getUTCMonth() + 1).padStart(2, "0");

  // Random names: nothing from the client's file name reaches the disk.
  const fileName = `${id}${suffix}.${ext}`;
  const folder = path.join(uploadConfig.dir, year, month);

  await fs.mkdir(folder, { recursive: true });
  await fs.writeFile(path.join(folder, fileName), buffer, { flag: "wx" });

  return `${uploadConfig.publicPath}/${year}/${month}/${fileName}`;
};

module.exports = { save };
