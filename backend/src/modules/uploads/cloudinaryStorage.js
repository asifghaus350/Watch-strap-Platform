const crypto = require("crypto");

const AppError = require("../../errors/AppError");

/**
 * Saves images on Cloudinary instead of the server's disk.
 *
 * Turned on by CLOUDINARY_URL, in the form Cloudinary shows on its
 * dashboard: cloudinary://<api_key>:<api_secret>@<cloud_name>. Uses
 * Cloudinary's signed upload API directly, so no extra package is needed.
 * An optional CLOUDINARY_FOLDER (default "watch-strap") groups the files.
 */
const parseCloudinaryUrl = (value = process.env.CLOUDINARY_URL) => {
  if (!value) return null;
  const match = /^cloudinary:\/\/([^:]+):([^@]+)@([\w-]+)$/.exec(value.trim());
  if (!match) {
    throw new Error("CLOUDINARY_URL must look like cloudinary://<api_key>:<api_secret>@<cloud_name>");
  }
  const [, apiKey, apiSecret, cloudName] = match;
  return { apiKey, apiSecret, cloudName };
};

const isEnabled = () => Boolean(process.env.CLOUDINARY_URL);

/** Cloudinary's signature: SHA-1 of the sorted parameters followed by the secret. */
const sign = (params, apiSecret) => {
  const text = Object.keys(params)
    .sort()
    .map((key) => `${key}=${params[key]}`)
    .join("&");
  return crypto.createHash("sha1").update(text + apiSecret).digest("hex");
};

/**
 * @param {Buffer} buffer the checked image
 * @param {{ ext: string, mime: string }} type
 * @returns {Promise<{ url: string, path: string }>} the https URL, and the public id as `path`
 */
const save = async (buffer, type) => {
  const { apiKey, apiSecret, cloudName } = parseCloudinaryUrl();
  const now = new Date();
  const folder = `${process.env.CLOUDINARY_FOLDER || "watch-strap"}/${now.getUTCFullYear()}/${String(now.getUTCMonth() + 1).padStart(2, "0")}`;
  const params = { folder, timestamp: Math.floor(now.getTime() / 1000) };

  const form = new FormData();
  form.append("file", new Blob([buffer], { type: type.mime }), `upload.${type.ext}`);
  form.append("api_key", apiKey);
  form.append("folder", params.folder);
  form.append("timestamp", String(params.timestamp));
  form.append("signature", sign(params, apiSecret));

  let response;
  try {
    response = await fetch(`https://api.cloudinary.com/v1_1/${cloudName}/image/upload`, { method: "POST", body: form });
  } catch {
    throw new AppError("Image storage is not reachable. Please try again.", 502);
  }

  const result = await response.json().catch(() => ({}));
  if (!response.ok || !result.secure_url) {
    throw new AppError(`Image storage refused the upload${result.error?.message ? `: ${result.error.message}` : ""}`, 502);
  }

  return { url: result.secure_url, path: result.public_id };
};

/** True for an image this store's Cloudinary account holds. */
const isCloudinaryImage = (url) => {
  const config = isEnabled() ? parseCloudinaryUrl() : null;
  if (!config) return false;
  return url.hostname === "res.cloudinary.com" && url.pathname.startsWith(`/${config.cloudName}/image/upload/`);
};

module.exports = { isEnabled, parseCloudinaryUrl, sign, save, isCloudinaryImage };
