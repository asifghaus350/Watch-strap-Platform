/**
 * Real, tiny images (24 x 16 pixels) for upload tests: uploads are decoded
 * and re-encoded (modules/uploads/imageProcessor.js), so byte signatures
 * alone are no longer enough. bigJpeg() makes a large photo on the fly.
 */
const sharp = require("sharp");

const PNG = Buffer.from("iVBORw0KGgoAAAANSUhEUgAAABgAAAAQCAIAAACDRijCAAAACXBIWXMAAAPoAAAD6AG1e1JrAAAAIElEQVQ4jWOYE6VHFcQwatCc0TCaM5qOokazSBT56QAAFCi2EFoqDnUAAAAASUVORK5CYII=", "base64");
const JPEG = Buffer.from("/9j/2wBDAAYEBQYFBAYGBQYHBwYIChAKCgkJChQODwwQFxQYGBcUFhYaHSUfGhsjHBYWICwgIyYnKSopGR8tMC0oMCUoKSj/2wBDAQcHBwoIChMKChMoGhYaKCgoKCgoKCgoKCgoKCgoKCgoKCgoKCgoKCgoKCgoKCgoKCgoKCgoKCgoKCgoKCgoKCj/wAARCAAQABgDASIAAhEBAxEB/8QAFQABAQAAAAAAAAAAAAAAAAAAAAX/xAAUEAEAAAAAAAAAAAAAAAAAAAAA/8QAFQEBAQAAAAAAAAAAAAAAAAAAAAb/xAAUEQEAAAAAAAAAAAAAAAAAAAAA/9oADAMBAAIRAxEAPwCAAmVUAA//2Q==", "base64");
const WEBP = Buffer.from("UklGRkIAAABXRUJQVlA4IDYAAADQAgCdASoYABAAPm0skkWkIqGYBABABsSgB2AAEDYAAP7p7P//2LOWwLx///BBbUemHEAAAAA=", "base64");

/** A width x height JPEG with EXIF data (orientation 6: stored on its side). */
const bigJpeg = (width = 3000, height = 2000) =>
  sharp({ create: { width, height, channels: 3, background: "#22362c" } })
    .jpeg({ quality: 90 })
    .withMetadata({ orientation: 6, exif: { IFD0: { Copyright: "Asha", Artist: "GPS test" } } })
    .toBuffer();

module.exports = { PNG, JPEG, WEBP, bigJpeg };
