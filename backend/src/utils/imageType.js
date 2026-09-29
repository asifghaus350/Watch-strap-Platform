/**
 * Detects an image type from the file's first bytes ("magic numbers").
 *
 * The file name and the Content-Type sent by the client are not trusted:
 * a script renamed to photo.png must be rejected.
 */
const SIGNATURES = [
  {
    ext: "jpg",
    mime: "image/jpeg",
    matches: (b) => b.length >= 3 && b[0] === 0xff && b[1] === 0xd8 && b[2] === 0xff,
  },
  {
    ext: "png",
    mime: "image/png",
    matches: (b) =>
      b.length >= 8 &&
      b.subarray(0, 8).equals(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a])),
  },
  {
    ext: "webp",
    mime: "image/webp",
    // "RIFF" <4-byte size> "WEBP"
    matches: (b) =>
      b.length >= 12 &&
      b.subarray(0, 4).toString("ascii") === "RIFF" &&
      b.subarray(8, 12).toString("ascii") === "WEBP",
  },
];

/** @returns {{ ext: string, mime: string } | null} */
const detectImageType = (buffer) => {
  const signature = SIGNATURES.find((candidate) => candidate.matches(buffer));
  return signature ? { ext: signature.ext, mime: signature.mime } : null;
};

const SUPPORTED_IMAGE_TYPES = SIGNATURES.map((signature) => signature.ext);

module.exports = {
  detectImageType,
  SUPPORTED_IMAGE_TYPES,
};
