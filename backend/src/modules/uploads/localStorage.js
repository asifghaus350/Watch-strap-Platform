const fs = require("fs/promises");
const path = require("path");
const crypto = require("crypto");

const uploadConfig = require("../../config/uploads");

/**
 * Saves files on the server's disk under uploads/YYYY/MM/<random>.<ext>.
 *
 * Every storage backend exposes the same `save(buffer, ext)` returning the
 * public path, so a cloud backend (Cloudinary, S3) can replace this one at
 * deployment without changing the upload service.
 */
const save = async (buffer, ext) => {
  const now = new Date();
  const year = String(now.getUTCFullYear());
  const month = String(now.getUTCMonth() + 1).padStart(2, "0");

  // Random names: nothing from the client's file name reaches the disk.
  const fileName = `${crypto.randomUUID()}.${ext}`;
  const folder = path.join(uploadConfig.dir, year, month);

  await fs.mkdir(folder, { recursive: true });
  await fs.writeFile(path.join(folder, fileName), buffer, { flag: "wx" });

  return `${uploadConfig.publicPath}/${year}/${month}/${fileName}`;
};

module.exports = { save };
