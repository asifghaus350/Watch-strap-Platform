const fs = require("fs");
const os = require("os");
const path = require("path");

process.env.SEED_PHOTOS_FILE = path.join(os.tmpdir(), `watch-strap-photos-${process.pid}.json`);

const { db } = require("./helpers");
const Product = require("../src/models/Product");
const ProductVariant = require("../src/models/ProductVariant");
const { seedDatabase } = require("../seed/seedDatabase");
const { keepsPhotos, savePhotos, restorePhotos } = require("../seed/localPhotos");

beforeAll(db.connect);
afterAll(async () => {
  fs.rmSync(process.env.SEED_PHOTOS_FILE, { force: true });
  await db.disconnect();
});

const MY_PHOTO = "https://res.cloudinary.com/demo/image/upload/v1/watch-strap/my-blue-dial.webp";

describe("photos kept through a re-seed", () => {
  it("saves the uploaded photos, and puts them back after the demo data replaces everything", async () => {
    await seedDatabase();
    const watch = await Product.findOne({ kind: "watch", "images.0": { $exists: true } });
    const [dial] = await ProductVariant.find({ productId: watch._id });
    await Product.updateOne({ _id: watch._id }, { $set: { images: [] } });
    await ProductVariant.updateOne({ _id: dial._id }, { $set: { images: [MY_PHOTO] } });

    expect(await savePhotos()).toBe(1);

    await seedDatabase();
    const reseeded = await Product.findOne({ slug: watch.slug });
    expect(reseeded.images.some((url) => /placehold\.co/.test(url))).toBe(true);

    expect(await restorePhotos()).toBe(1);
    const restored = await Product.findOne({ slug: watch.slug });
    expect(restored.images).toEqual([]);
    expect((await ProductVariant.findOne({ productId: restored._id, sku: dial.sku })).images).toEqual([MY_PHOTO]);

    // A strap nobody touched keeps its demo pictures.
    const strap = await Product.findOne({ kind: { $ne: "watch" } });
    expect(strap.images.length).toBeGreaterThan(0);
  });

  it("leaves e2e and check databases as the seed makes them", () => {
    expect(keepsPhotos("watch_strap_platform")).toBe(true);
    expect(keepsPhotos("watch_strap_e2e")).toBe(false);
    expect(keepsPhotos("watch_strap_m6_check")).toBe(false);
  });
});
