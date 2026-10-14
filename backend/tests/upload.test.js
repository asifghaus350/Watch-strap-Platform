const fs = require("fs");
const path = require("path");

const { db, api, bearer, createUser, createAdmin } = require("./helpers");
const uploadConfig = require("../src/config/uploads");
const sharp = require("sharp");
const { PNG, JPEG, WEBP, bigJpeg } = require("./imageFixtures");

beforeAll(db.connect);
afterAll(async () => {
  await db.disconnect();
  fs.rmSync(uploadConfig.dir, { recursive: true, force: true });
});

const SCRIPT = Buffer.from("#!/bin/sh\necho not an image\n");

const countStoredFiles = () => {
  if (!fs.existsSync(uploadConfig.dir)) return 0;
  return fs.readdirSync(uploadConfig.dir, { recursive: true }).filter((entry) =>
    fs.statSync(path.join(uploadConfig.dir, entry)).isFile()
  ).length;
};

let adminToken;

beforeAll(async () => {
  ({ token: adminToken } = await createAdmin());
});

const upload = (files, { token = adminToken, field = "images" } = {}) => {
  const req = api().post("/api/uploads").set(bearer(token));
  for (const [buffer, name, contentType = "image/png"] of files) {
    req.attach(field, buffer, { filename: name, contentType });
  }
  return req;
};

describe("POST /api/uploads", () => {
  it("stores jpg, png and webp images and returns their URLs", async () => {
    const res = await upload([
      [PNG, "strap.png"],
      [JPEG, "strap.jpg", "image/jpeg"],
      [WEBP, "strap.webp", "image/webp"],
    ]);

    expect(res.status).toBe(201);
    // Every photo is saved as WebP, with a thumbnail next to it.
    expect(res.body.data.map((file) => file.mimeType)).toEqual(["image/webp", "image/webp", "image/webp"]);

    const [png] = res.body.data;
    expect(png.path).toMatch(/^\/uploads\/\d{4}\/\d{2}\/[0-9a-f-]{36}-1600\.webp$/);
    expect(png.url).toMatch(/^http:\/\/127\.0\.0\.1:\d+\/uploads\//);
    expect(png.thumbUrl).toBe(png.url.replace("-1600.webp", "-480.webp"));
    expect(png).toMatchObject({ originalName: "strap.png", width: 24, height: 16 });
  });

  it("turns a phone photo upright, scales it down, removes its metadata and makes a thumbnail", async () => {
    const photo = await bigJpeg(3000, 2000);
    const res = await upload([[photo, "IMG_2041.jpg", "image/jpeg"]]);
    expect(res.status).toBe(201);

    const [saved] = res.body.data;
    // Stored on its side (orientation 6), so upright it is 2000 wide and 3000 tall.
    expect(saved).toMatchObject({ width: 1067, height: 1600, originalSize: photo.length });
    expect(saved.size).toBeLessThan(photo.length);

    // Read into memory first: sharp keeps files it opened, which Windows then cannot delete.
    const stored = (relative) => fs.readFileSync(path.join(uploadConfig.dir, relative));
    const full = await sharp(stored(saved.path.replace("/uploads/", ""))).metadata();
    expect(full).toMatchObject({ format: "webp", width: 1067, height: 1600 });
    expect(full.exif).toBeUndefined();
    expect(full.orientation).toBeUndefined();

    const thumb = await sharp(stored(saved.thumbUrl.split("/uploads/")[1])).metadata();
    expect(thumb).toMatchObject({ format: "webp", width: 320, height: 480 });
  });

  it("sends the processed WebP to Cloudinary and gets the thumbnail from Cloudinary", async () => {
    const realFetch = global.fetch;
    process.env.CLOUDINARY_URL = "cloudinary://key:secret@my-cloud";
    let sent;
    global.fetch = jest.fn(async (url, options) => {
      sent = options.body.get("file");
      return { ok: true, json: async () => ({ secure_url: "https://res.cloudinary.com/my-cloud/image/upload/v1/watch-strap/2026/10/x.webp", public_id: "watch-strap/2026/10/x" }) };
    });
    try {
      const res = await upload([[await bigJpeg(2400, 1200), "strap.jpg", "image/jpeg"]]);
      expect(res.status).toBe(201);
      expect(sent.type).toBe("image/webp");
      expect(res.body.data[0]).toMatchObject({
        url: "https://res.cloudinary.com/my-cloud/image/upload/v1/watch-strap/2026/10/x.webp",
        thumbUrl: "https://res.cloudinary.com/my-cloud/image/upload/c_limit,w_480,q_auto,f_auto/v1/watch-strap/2026/10/x.webp",
      });
    } finally {
      global.fetch = realFetch;
      delete process.env.CLOUDINARY_URL;
    }
  });

  it("refuses a file that has an image's first bytes but is not an image", async () => {
    const before = countStoredFiles();
    const fake = Buffer.concat([Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]), Buffer.alloc(32)]);
    const res = await upload([[fake, "fake.png"]]);

    expect(res.status).toBe(400);
    expect(res.body.message).toBe("fake.png could not be read as an image. Try another photo.");
    expect(countStoredFiles()).toBe(before);
  });

  it("serves an uploaded image so another origin can display it", async () => {
    const res = await upload([[PNG, "strap.png"]]);
    const served = await api().get(res.body.data[0].path);

    expect(served.status).toBe(200);
    expect(served.headers["content-type"]).toBe("image/webp");
    expect(served.headers["cross-origin-resource-policy"]).toBe("cross-origin");
  });

  it("judges files by their bytes, not their name or content type", async () => {
    const before = countStoredFiles();

    const res = await upload([[SCRIPT, "photo.png", "image/png"]]);

    expect(res.status).toBe(400);
    expect(res.body.message).toMatch(/photo\.png is not a supported image/);
    expect(countStoredFiles()).toBe(before);
  });

  it("writes nothing when one file in the batch is invalid", async () => {
    const before = countStoredFiles();

    const res = await upload([
      [PNG, "good.png"],
      [SCRIPT, "bad.jpg", "image/jpeg"],
    ]);

    expect(res.status).toBe(400);
    expect(countStoredFiles()).toBe(before);
  });

  it("rejects files larger than 5 MB with 413", async () => {
    const big = Buffer.concat([PNG, Buffer.alloc(uploadConfig.maxFileSizeBytes)]);

    const res = await upload([[big, "huge.png"]]);

    expect(res.status).toBe(413);
  });

  it("rejects more than 10 files", async () => {
    const files = Array.from({ length: 11 }, (_, i) => [PNG, `strap-${i}.png`]);

    const res = await upload(files);

    expect(res.status).toBe(400);
    expect(res.body.message).toMatch(/at most 10/);
  });

  it("rejects a request without images or with the wrong field", async () => {
    expect((await upload([])).status).toBe(400);
    expect((await upload([[PNG, "strap.png"]], { field: "photo" })).status).toBe(400);
  });

  it("is admin-only", async () => {
    const { token } = await createUser();

    expect((await api().post("/api/uploads")).status).toBe(401);
    expect((await upload([[PNG, "strap.png"]], { token })).status).toBe(403);
  });

  it("returns 404 for a missing file", async () => {
    const res = await api().get("/uploads/2026/01/does-not-exist.png");

    expect(res.status).toBe(404);
    expect(res.body.success).toBe(false);
  });
});
