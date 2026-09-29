const fs = require("fs");
const path = require("path");

const { db, api, bearer, createUser, createAdmin } = require("./helpers");
const uploadConfig = require("../src/config/uploads");

beforeAll(db.connect);
afterAll(async () => {
  await db.disconnect();
  fs.rmSync(uploadConfig.dir, { recursive: true, force: true });
});

// Minimal byte signatures; enough for type detection.
const PNG = Buffer.concat([
  Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
  Buffer.alloc(32),
]);
const JPEG = Buffer.concat([Buffer.from([0xff, 0xd8, 0xff, 0xe0]), Buffer.alloc(32)]);
const WEBP = Buffer.concat([
  Buffer.from("RIFF"),
  Buffer.alloc(4),
  Buffer.from("WEBP"),
  Buffer.alloc(32),
]);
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
    expect(res.body.data.map((file) => file.mimeType)).toEqual([
      "image/png",
      "image/jpeg",
      "image/webp",
    ]);

    const [png] = res.body.data;
    expect(png.path).toMatch(/^\/uploads\/\d{4}\/\d{2}\/[0-9a-f-]{36}\.png$/);
    expect(png.url).toMatch(/^http:\/\/127\.0\.0\.1:\d+\/uploads\//);
    expect(png.originalName).toBe("strap.png");
  });

  it("serves an uploaded image so another origin can display it", async () => {
    const res = await upload([[PNG, "strap.png"]]);
    const served = await api().get(res.body.data[0].path);

    expect(served.status).toBe(200);
    expect(served.headers["content-type"]).toBe("image/png");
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
