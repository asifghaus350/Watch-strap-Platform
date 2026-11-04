/**
 * M10 Part 4: going live. Production start checks, the proxy setting, the
 * uptime health check and `npm run setup:live` (seed/liveSetup.js).
 */
const fs = require("fs");
const path = require("path");
const mongoose = require("mongoose");
const request = require("supertest");
const { MongoMemoryServer } = require("mongodb-memory-server");

const app = require("../src/app");
const validateEnv = require("../src/config/env");
const uploadConfig = require("../src/config/uploads");
const { seedDatabase } = require("../seed/seedDatabase");
const { setupLive } = require("../seed/liveSetup");
const User = require("../src/models/User");
const InventoryTransaction = require("../src/models/InventoryTransaction");

const GOOD = {
  NODE_ENV: "production",
  MONGODB_URI: "mongodb+srv://user:pass@cluster.example.net/watch_strap_live",
  JWT_SECRET: "a".repeat(48),
  CLIENT_URL: "https://watch-strap.onrender.com",
  CLOUDINARY_URL: "cloudinary://123:abc@demo-cloud",
};

describe("production start checks", () => {
  it("starts with everything set", () => {
    expect(() => validateEnv(GOOD)).not.toThrow();
  });

  it("refuses to start without Cloudinary, a storefront address or a strong secret", () => {
    expect(() => validateEnv({ ...GOOD, CLOUDINARY_URL: "" })).toThrow(/CLOUDINARY_URL is not set/);
    expect(() => validateEnv({ ...GOOD, CLIENT_URL: "" })).toThrow(/CLIENT_URL is not set/);
    expect(() => validateEnv({ ...GOOD, CLIENT_URL: "http://localhost:5173" })).toThrow(/CLIENT_URL points to localhost/);
    expect(() => validateEnv({ ...GOOD, JWT_SECRET: "short" })).toThrow(/JWT_SECRET must be a random value/);
    expect(() => validateEnv({ ...GOOD, JWT_SECRET: "replace_with_a_long_random_string" })).toThrow(/JWT_SECRET/);
  });

  it("asks nothing more in development", () => {
    expect(() => validateEnv({ NODE_ENV: "development", MONGODB_URI: "mongodb://localhost/x", JWT_SECRET: "dev" })).not.toThrow();
  });
});

describe("trust proxy", () => {
  it("trusts one hop in production unless TRUST_PROXY says otherwise", () => {
    const { trustProxy } = app;
    expect(trustProxy(undefined, "production")).toBe(1);
    expect(trustProxy(undefined, "development")).toBe(false);
    expect(trustProxy("2", "production")).toBe(2);
    expect(trustProxy("false", "production")).toBe(false);
  });
});

describe("live setup", () => {
  let mongo;
  const LAPTOP = "http://localhost:5000/uploads/2026/11";

  beforeAll(async () => {
    mongo = await MongoMemoryServer.create();
    // The laptop's shop, with one uploaded photo and one whose file is gone.
    await mongoose.connect(`${mongo.getUri()}laptop`);
    await seedDatabase();
    fs.mkdirSync(path.join(uploadConfig.dir, "2026", "11"), { recursive: true });
    fs.writeFileSync(path.join(uploadConfig.dir, "2026", "11", "dial-1600.webp"), "photo");
    const db = mongoose.connection.db;
    const watch = await db.collection("products").findOne({ kind: "watch" });
    await db.collection("products").updateOne({ _id: watch._id }, { $set: { images: [`${LAPTOP}/dial-1600.webp`, `${LAPTOP}/gone-1600.webp`], ratingAvg: 4.5, ratingCount: 2 } });
    await db.collection("cmspages").updateOne({ slug: "warranty" }, { $set: { body: `Our promise.\n\n![Box](${LAPTOP}/dial-1600.webp)` } });
    await mongoose.disconnect();
    await mongoose.connect(`${mongo.getUri()}live`);
  });

  afterAll(async () => {
    fs.rmSync(path.join(uploadConfig.dir, "2026"), { recursive: true, force: true });
    await mongoose.disconnect();
    await mongo.stop();
  });

  it("copies the shop without customers, moves the photos and makes the owner", async () => {
    const sourceDb = mongoose.connection.client.db("laptop");
    const uploads = [];
    const uploadFile = async (uploadPath) => {
      fs.readFileSync(path.join(uploadConfig.dir, ...uploadPath.split("/"))); // throws ENOENT when missing
      uploads.push(uploadPath);
      return `https://res.cloudinary.com/demo-cloud/image/upload/v1/watch-strap/${uploads.length}.webp`;
    };
    const owner = { name: "Asif", email: "owner@shop.in", password: "Very-long-pass-1" };

    const report = await setupLive({ sourceDb, owner, uploadFile });
    const live = mongoose.connection.db;

    // The catalogue and settings came across with the same ids; customers did not.
    expect(await live.collection("products").countDocuments()).toBe(await sourceDb.collection("products").countDocuments());
    expect(await live.collection("productvariants").countDocuments()).toBe(await sourceDb.collection("productvariants").countDocuments());
    expect(await live.collection("watchmodels").countDocuments()).toBeGreaterThan(0);
    expect(await live.collection("storesettings").countDocuments()).toBe(await sourceDb.collection("storesettings").countDocuments());
    for (const name of ["orders", "reviews", "carts", "addresses", "payments", "subscribers"]) {
      expect(await live.collection(name).countDocuments()).toBe(0);
    }

    // One owner account, signed in with the given password; no demo accounts.
    const users = await User.find({}).select("+password");
    expect(users.map((user) => [user.email, user.role])).toEqual([["owner@shop.in", "admin"]]);
    expect(await users[0].comparePassword("Very-long-pass-1")).toBe(true);

    // The photo moved once (product and page share it); the missing one is left out.
    expect(uploads).toEqual(["2026/11/dial-1600.webp"]);
    const watch = await live.collection("products").findOne({ kind: "watch", "images.0": /cloudinary/ });
    expect(watch.images).toEqual(["https://res.cloudinary.com/demo-cloud/image/upload/v1/watch-strap/1.webp"]);
    expect(watch.ratingCount).toBe(0);
    expect((await live.collection("cmspages").findOne({ slug: "warranty" })).body).toContain("(https://res.cloudinary.com/demo-cloud/");
    expect(report.photosUploaded).toBe(1);
    expect(report.photosMissing).toEqual([`${LAPTOP}/gone-1600.webp`]);

    // Stock history starts with the copied stock.
    const stocked = await live.collection("productvariants").countDocuments({ stock: { $gt: 0 } });
    expect(await InventoryTransaction.countDocuments({ type: "adjustment" })).toBe(stocked);
    expect(report.productsWithoutPhotos.length).toBeGreaterThan(0); // the demo straps

    // A second run refuses: the live database is no longer empty.
    await expect(setupLive({ sourceDb, owner, uploadFile })).rejects.toThrow(/is not empty/);
  });
});

describe("health check", () => {
  it("answers without touching the data and says when the database is away", async () => {
    // Not connected here (the live setup test disconnected).
    const down = await request(app).get("/api/health");
    expect(down.status).toBe(503);
    expect(down.body.database).toBe("down");

    const mongo = await MongoMemoryServer.create();
    await mongoose.connect(mongo.getUri());
    const up = await request(app).get("/api/health");
    expect(up.status).toBe(200);
    expect(up.body).toMatchObject({ success: true, database: "up" });
    await mongoose.disconnect();
    await mongo.stop();
  });
});
