const fs = require("fs");
const mongoose = require("mongoose");

const { db, api, bearer, createUser } = require("./helpers");
const { seedShop } = require("./shopFixtures");
const uploadConfig = require("../src/config/uploads");
const cloudinaryStorage = require("../src/modules/uploads/cloudinaryStorage");
const Product = require("../src/models/Product");
const Review = require("../src/models/Review");
const Subscriber = require("../src/models/Subscriber");
const User = require("../src/models/User");
const { generateToken } = require("../src/utils/jwt");

beforeAll(db.connect);
afterEach(async () => {
  await db.clear();
  delete process.env.CLOUDINARY_URL;
  jest.restoreAllMocks();
});
afterAll(async () => {
  await db.disconnect();
  fs.rmSync(uploadConfig.dir, { recursive: true, force: true });
});

const PNG = Buffer.concat([Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]), Buffer.alloc(32)]);

const phoneOnly = async (phone = "9000000101") => {
  const user = await User.create({ name: "Phone Only", phone });
  return { user, token: generateToken(user) };
};

describe("profile: email and password", () => {
  const update = (token, body) => api().put("/api/auth/profile").set(bearer(token)).send(body);

  it("changes the email only with the current password", async () => {
    const { token } = await createUser({ email: "old@example.com" });

    expect((await update(token, { email: "new@example.com" })).body.message).toBe("Enter your current password to change your email");
    expect((await update(token, { email: "new@example.com", currentPassword: "Wrong1234" })).status).toBe(401);

    const res = await update(token, { email: "New@Example.com", currentPassword: "Password123" });
    expect(res.status).toBe(200);
    expect(res.body.data.user.email).toBe("new@example.com");

    const login = await api().post("/api/auth/login").send({ email: "new@example.com", password: "Password123" });
    expect(login.status).toBe(200);
  });

  it("refuses an email another account uses", async () => {
    await createUser({ email: "taken@example.com" });
    const { token } = await createUser();

    const res = await update(token, { email: "taken@example.com", currentPassword: "Password123" });
    expect(res.status).toBe(409);
  });

  it("lets a mobile-only account add an email without a password", async () => {
    const { token } = await phoneOnly();

    const res = await update(token, { email: "meera@example.com", name: "Meera Iyer" });
    expect(res.status).toBe(200);
    expect(res.body.data.user).toMatchObject({ email: "meera@example.com", name: "Meera Iyer", phone: "9000000101" });
  });

  it("tells the profile whether the account has a password", async () => {
    const { token } = await createUser();
    const { token: phoneToken } = await phoneOnly();

    expect((await api().get("/api/auth/profile").set(bearer(token))).body.data.user.hasPassword).toBe(true);
    expect((await api().get("/api/auth/profile").set(bearer(phoneToken))).body.data.user.hasPassword).toBe(false);
  });

  it("saves and clears the avatar", async () => {
    const { token } = await createUser();

    expect((await update(token, { avatar: "https://example.com/me.png" })).body.data.user.avatar).toBe("https://example.com/me.png");
    expect((await update(token, { avatar: null })).body.data.user.avatar).toBeNull();
  });

  it("lets a mobile-only account set its first password, then sign in by email", async () => {
    const { token } = await phoneOnly();
    await update(token, { email: "meera@example.com" });

    const res = await api().put("/api/auth/change-password").set(bearer(token)).send({ newPassword: "FirstPass123" });
    expect(res.status).toBe(200);
    expect(res.body.data.token).toEqual(expect.any(String));

    const login = await api().post("/api/auth/login").send({ email: "meera@example.com", password: "FirstPass123" });
    expect(login.status).toBe(200);
  });

  it("still asks an account with a password for the current one", async () => {
    const { token } = await createUser();

    const res = await api().put("/api/auth/change-password").set(bearer(token)).send({ newPassword: "NewPassword123" });
    expect(res.status).toBe(400);
    expect(res.body.message).toBe("Current password is required");
  });
});

describe("POST /api/uploads/avatar", () => {
  it("takes one photo from any signed-in user", async () => {
    const { token } = await createUser();

    const res = await api().post("/api/uploads/avatar").set(bearer(token)).attach("images", PNG, "me.png");
    expect(res.status).toBe(201);
    expect(res.body.data[0].url).toMatch(/^http:\/\/127\.0\.0\.1:\d+\/uploads\/\d{4}\/\d{2}\/[\w-]+\.png$/);
  });

  it("refuses two photos and visitors", async () => {
    const { token } = await createUser();

    const two = await api().post("/api/uploads/avatar").set(bearer(token)).attach("images", PNG, "a.png").attach("images", PNG, "b.png");
    expect(two.status).toBe(400);
    expect(two.body.message).toBe("Choose one photo for your profile");
    expect((await api().post("/api/uploads/avatar").attach("images", PNG, "a.png")).status).toBe(401);
  });
});

describe("Cloudinary storage", () => {
  it("reads CLOUDINARY_URL and rejects a malformed one", () => {
    expect(cloudinaryStorage.parseCloudinaryUrl("cloudinary://123:abc@my-cloud")).toEqual({
      apiKey: "123",
      apiSecret: "abc",
      cloudName: "my-cloud",
    });
    expect(() => cloudinaryStorage.parseCloudinaryUrl("https://my-cloud")).toThrow(/CLOUDINARY_URL must look like/);
  });

  it("signs the sorted parameters with the secret (Cloudinary's documented example)", () => {
    expect(cloudinaryStorage.sign({ timestamp: 1315060510, public_id: "sample_image", eager: "w_400,h_300,c_pad|w_260,h_200,c_crop" }, "abcd")).toBe(
      "bfd09f95f331f558cbd1320e67aa8d488770583e"
    );
  });

  it("sends uploads to Cloudinary when it is configured", async () => {
    process.env.CLOUDINARY_URL = "cloudinary://123:abc@my-cloud";
    const fetchMock = jest.spyOn(global, "fetch").mockResolvedValue({
      ok: true,
      json: async () => ({ secure_url: "https://res.cloudinary.com/my-cloud/image/upload/v1/watch-strap/x.png", public_id: "watch-strap/x" }),
    });
    const { token } = await createUser();

    const res = await api().post("/api/uploads/avatar").set(bearer(token)).attach("images", PNG, "me.png");

    expect(res.status).toBe(201);
    expect(res.body.data[0]).toMatchObject({ url: "https://res.cloudinary.com/my-cloud/image/upload/v1/watch-strap/x.png", path: "watch-strap/x" });
    const [url, init] = fetchMock.mock.calls[0];
    expect(url).toBe("https://api.cloudinary.com/v1_1/my-cloud/image/upload");
    expect(init.body.get("api_key")).toBe("123");
    expect(init.body.get("signature")).toMatch(/^[0-9a-f]{40}$/);
    expect(init.body.get("folder")).toMatch(/^watch-strap\/\d{4}\/\d{2}$/);
  });

  it("reports a refused upload as 502", async () => {
    process.env.CLOUDINARY_URL = "cloudinary://123:abc@my-cloud";
    jest.spyOn(global, "fetch").mockResolvedValue({ ok: false, json: async () => ({ error: { message: "Invalid Signature" } }) });
    const { token } = await createUser();

    const res = await api().post("/api/uploads/avatar").set(bearer(token)).attach("images", PNG, "me.png");
    expect(res.status).toBe(502);
    expect(res.body.message).toBe("Image storage refused the upload: Invalid Signature");
  });
});

describe("POST /api/newsletter/subscribe", () => {
  const subscribe = (body) => api().post("/api/newsletter/subscribe").send(body);

  it("subscribes once, and says so when asked again", async () => {
    const first = await subscribe({ email: "Reader@Example.com", source: "footer" });
    expect(first.status).toBe(201);
    expect(first.body.message).toBe("Thanks for subscribing");

    const again = await subscribe({ email: "reader@example.com" });
    expect(again.status).toBe(200);
    expect(again.body.data.status).toBe("already_subscribed");

    const saved = await Subscriber.find().lean();
    expect(saved).toHaveLength(1);
    expect(saved[0]).toMatchObject({ email: "reader@example.com", status: "subscribed", source: "footer" });
  });

  it("signs up again after unsubscribing", async () => {
    await Subscriber.create({ email: "back@example.com", status: "unsubscribed", unsubscribedAt: new Date() });

    const res = await subscribe({ email: "back@example.com" });
    expect(res.body.data.status).toBe("resubscribed");
    expect(await Subscriber.findOne({ email: "back@example.com" }).lean()).toMatchObject({ status: "subscribed", unsubscribedAt: null });
  });

  it("validates the email and the source", async () => {
    expect((await subscribe({ email: "not-an-email" })).status).toBe(400);
    expect((await subscribe({ email: "a@example.com", source: "popup" })).status).toBe(400);
  });
});

describe("GET /api/reviews/highlights", () => {
  const review = (fields) =>
    Review.create({
      orderId: new mongoose.Types.ObjectId(),
      content: "Fits well and feels good on the wrist.",
      status: "approved",
      ...fields,
    });

  it("gives the store rating from approved reviews and the latest good ones", async () => {
    const { product, tan, black } = await seedShop();
    const hidden = await Product.create({ name: "Retired", slug: "retired", description: "Old", categoryIds: product.categoryIds, images: ["https://example.com/old.jpg"], isActive: false, minPrice: 1000 });
    const { user: asha } = await createUser({ name: "Asha Rao" });
    const { user: ravi } = await createUser({ name: "Ravi Kumar" });
    const base = { productId: product._id, variantId: tan._id };

    await review({ ...base, userId: asha._id, rating: 5, title: "Lovely" });
    await review({ ...base, userId: ravi._id, rating: 3, variantId: black._id });
    await review({ ...base, userId: ravi._id, rating: 1, status: "pending" });
    await review({ productId: hidden._id, variantId: tan._id, userId: asha._id, rating: 4 });

    const res = await api().get("/api/reviews/highlights");

    expect(res.status).toBe(200);
    // Approved only: 5, 3 and 4.
    expect(res.body.data.summary).toEqual({ count: 3, average: 4 });
    expect(res.body.data.items).toHaveLength(1);
    expect(res.body.data.items[0]).toMatchObject({
      rating: 5,
      title: "Lovely",
      author: "Asha R.",
      product: { name: "Classic Tan", slug: "classic-tan" },
      verified: true,
    });
    expect(res.body.data.items[0].userId).toBeUndefined();
  });

  it("is empty for a new store and validates the limit", async () => {
    const res = await api().get("/api/reviews/highlights");
    expect(res.body.data).toEqual({ summary: { count: 0, average: 0 }, items: [] });
    expect((await api().get("/api/reviews/highlights?limit=20")).status).toBe(400);
  });
});
