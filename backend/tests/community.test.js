const fs = require("fs");
const mongoose = require("mongoose");

const { db, api, bearer, createUser, createAdmin } = require("./helpers");
const { seedShop } = require("./shopFixtures");
const uploadConfig = require("../src/config/uploads");
const ActivityLog = require("../src/models/ActivityLog");
const GalleryPhoto = require("../src/models/GalleryPhoto");
const Order = require("../src/models/Order");
const Product = require("../src/models/Product");
const Subscriber = require("../src/models/Subscriber");
const SupportRequest = require("../src/models/SupportRequest");
const { isUploadedImage } = require("../src/utils/validators");

beforeAll(db.connect);
beforeEach(async () => {
  // Activity entries are written after the response; let earlier ones land first.
  await new Promise((resolve) => setTimeout(resolve, 50));
  await db.clear();
});
afterEach(() => {
  delete process.env.CLOUDINARY_URL;
});
afterAll(async () => {
  await db.disconnect();
  fs.rmSync(uploadConfig.dir, { recursive: true, force: true });
});

const PHOTO = "http://localhost:5000/uploads/2026/10/me.png";
const settle = () => new Promise((resolve) => setTimeout(resolve, 200));

/** A customer with one delivered order of the shop's product. */
const buyer = async () => {
  const shop = await seedShop();
  const customer = await createUser({ name: "Asha Rao" });
  await Order.collection.insertOne({
    orderNumber: "WS-261001-0001",
    userId: customer.user._id,
    orderStatus: "delivered",
    items: [{ productId: shop.product._id, variantId: shop.tan._id, productName: "Classic Tan", quantity: 1 }],
    createdAt: new Date(),
  });
  return { ...shop, ...customer };
};

describe("uploaded images", () => {
  it("accepts our /uploads/ files and, when turned on, our Cloudinary account only", () => {
    expect(isUploadedImage(PHOTO)).toBe(true);
    expect(isUploadedImage("https://example.com/cat.png")).toBe(false);
    expect(isUploadedImage("javascript:alert(1)")).toBe(false);
    expect(isUploadedImage("https://res.cloudinary.com/my-cloud/image/upload/v1/x.png")).toBe(false);

    process.env.CLOUDINARY_URL = "cloudinary://123:abc@my-cloud";
    expect(isUploadedImage("https://res.cloudinary.com/my-cloud/image/upload/v1/x.png")).toBe(true);
    expect(isUploadedImage("https://res.cloudinary.com/someone-else/image/upload/v1/x.png")).toBe(false);
  });
});

describe("customer gallery", () => {
  it("takes a photo, keeps it hidden until approved, then shows it publicly", async () => {
    const { token, product } = await buyer();
    const admin = await createAdmin();

    const sent = await api()
      .post("/api/gallery")
      .set(bearer(token))
      .send({ image: PHOTO, caption: "Love it", watchName: "Seiko Presage", productId: product._id });
    expect(sent.status).toBe(201);
    expect(sent.body.data.status).toBe("pending");
    expect((await api().get("/api/gallery")).body.data).toHaveLength(0);

    const mine = await api().get("/api/gallery/mine").set(bearer(token));
    expect(mine.body.data[0]).toMatchObject({ status: "pending", product: { name: "Classic Tan" } });

    const queue = await api().get("/api/gallery/manage?status=pending").set(bearer(admin.token));
    expect(queue.body.meta.pending).toBe(1);

    const approved = await api().patch(`/api/gallery/${sent.body.data._id}/status`).set(bearer(admin.token)).send({ status: "approved" });
    expect(approved.status).toBe(200);

    const pub = await api().get(`/api/gallery?productId=${product._id}`);
    expect(pub.body.data).toHaveLength(1);
    expect(pub.body.data[0]).toMatchObject({ caption: "Love it", author: "Asha R.", product: { slug: "classic-tan" } });
    expect(pub.body.data[0].userId).toBeUndefined();

    await settle();
    const log = await ActivityLog.findOne({ action: "galleryPhoto.approved" }).lean();
    expect(log.summary).toBe("Approved a gallery photo");
  });

  it("lists the straps from delivered orders and refuses other products", async () => {
    const { token } = await buyer();
    const other = await Product.create({
      name: "Not Bought",
      slug: "not-bought",
      description: "x",
      categoryIds: [new mongoose.Types.ObjectId()],
      images: ["https://example.com/x.jpg"],
      minPrice: 1000,
    });

    const straps = await api().get("/api/gallery/my-straps").set(bearer(token));
    expect(straps.body.data.map((product) => product.name)).toEqual(["Classic Tan"]);

    const res = await api().post("/api/gallery").set(bearer(token)).send({ image: PHOTO, productId: other._id });
    expect(res.status).toBe(400);
    expect(res.body.message).toBe("Choose a strap from your delivered orders");
  });

  it("refuses links to other sites and limits waiting photos", async () => {
    const { token } = await createUser();

    expect((await api().post("/api/gallery").set(bearer(token)).send({ image: "https://example.com/x.png" })).status).toBe(400);
    for (let n = 0; n < 5; n += 1) {
      expect((await api().post("/api/gallery").set(bearer(token)).send({ image: PHOTO })).status).toBe(201);
    }
    const sixth = await api().post("/api/gallery").set(bearer(token)).send({ image: PHOTO });
    expect(sixth.status).toBe(429);
  });

  it("shows a rejection reason to the customer, who can remove the photo", async () => {
    const { user, token } = await createUser();
    const admin = await createAdmin();
    const photo = await GalleryPhoto.create({ userId: user._id, image: PHOTO });

    await api().patch(`/api/gallery/${photo._id}/status`).set(bearer(admin.token)).send({ status: "rejected", note: "Too blurry" });
    expect((await api().get("/api/gallery/mine").set(bearer(token))).body.data[0]).toMatchObject({ status: "rejected", moderationNote: "Too blurry" });

    const other = await createUser();
    expect((await api().delete(`/api/gallery/${photo._id}`).set(bearer(other.token))).status).toBe(404);
    expect((await api().delete(`/api/gallery/${photo._id}`).set(bearer(token))).status).toBe(200);
    expect(await GalleryPhoto.countDocuments()).toBe(0);
  });

  it("takes one gallery upload at a time", async () => {
    const { token } = await createUser();
    const png = Buffer.concat([Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]), Buffer.alloc(32)]);

    const one = await api().post("/api/uploads/gallery").set(bearer(token)).attach("images", png, "a.png");
    expect(one.status).toBe(201);
    expect(isUploadedImage(one.body.data[0].url)).toBe(true);
    const two = await api().post("/api/uploads/gallery").set(bearer(token)).attach("images", png, "a.png").attach("images", png, "b.png");
    expect(two.body.message).toBe("Choose one photo");
  });
});

describe("support requests", () => {
  const message = "My strap arrived but the pins are loose. What should I do?";

  it("takes a request from a guest who leaves an email", async () => {
    const res = await api().post("/api/support").send({ name: "Kavya Menon", email: "Kavya@Example.com", topic: "product", subject: "19mm straps?", message });

    expect(res.status).toBe(201);
    expect(res.body.data.requestNumber).toMatch(/^SR-\d{6}-0001$/);
    expect(res.body.message).toBe(`Thanks! Your request ${res.body.data.requestNumber} has reached our team.`);
    const saved = await SupportRequest.findOne().lean();
    expect(saved).toMatchObject({ email: "kavya@example.com", userId: null, status: "open", lastMessageFrom: "customer" });

    const second = await api().post("/api/support").send({ name: "Ravi", phone: "+91 98450 12345", subject: "Hello there", message });
    expect(second.body.data.requestNumber).toMatch(/-0002$/);
  });

  it("asks a guest for a way to reply and validates the form", async () => {
    const noContact = await api().post("/api/support").send({ name: "Kavya", subject: "Question", message });
    expect(noContact.status).toBe(400);
    expect(noContact.body.message).toBe("Leave an email or a mobile number so we can reply");

    const bad = await api().post("/api/support").send({ name: "Kavya", email: "kavya@example.com", subject: "Hi", message: "short", topic: "spam" });
    expect(bad.status).toBe(400);
    expect(bad.body.errors.map((error) => error.field).sort()).toEqual(["message", "subject", "topic"]);
  });

  it("lets a customer follow the conversation, reply and reopen it", async () => {
    const { token, user } = await createUser({ name: "Asha Rao", email: "asha@example.com" });
    const admin = await createAdmin({ name: "Store Admin" });
    const order = await Order.collection.insertOne({ orderNumber: "WS-261001-0007", userId: user._id, orderStatus: "delivered", items: [], createdAt: new Date() });

    const created = await api().post("/api/support").set(bearer(token)).send({ topic: "order", orderId: order.insertedId, subject: "Loose pins", message });
    expect(created.body.data).toMatchObject({ order: { orderNumber: "WS-261001-0007" } });
    const saved = await SupportRequest.findOne().lean();
    expect(saved).toMatchObject({ name: "Asha Rao", email: "asha@example.com" });
    const id = created.body.data._id;

    const reply = await api().post(`/api/support/${id}/replies`).set(bearer(admin.token)).send({ message: "Sorry! We are sending new pins today." });
    expect(reply.status).toBe(201);
    expect(reply.body.data).toMatchObject({ status: "in_progress", lastMessageFrom: "staff" });
    expect(reply.body.data.messages[1].authorId.name).toBe("Store Admin");

    await api().patch(`/api/support/${id}/status`).set(bearer(admin.token)).send({ status: "resolved" });

    const mine = await api().get(`/api/support/mine/${id}`).set(bearer(token));
    expect(mine.body.data.status).toBe("resolved");
    expect(mine.body.data.messages.map((m) => m.from)).toEqual(["customer", "staff"]);
    expect(mine.body.data.messages[1].authorId).toBeUndefined();

    const again = await api().post(`/api/support/mine/${id}/replies`).set(bearer(token)).send({ message: "The new pins have not arrived yet." });
    expect(again.body.data).toMatchObject({ status: "open", lastMessageFrom: "customer" });

    const list = await api().get("/api/support/mine").set(bearer(token));
    expect(list.body.data).toHaveLength(1);
    expect(list.body.data[0].messages).toBeUndefined();

    await settle();
    const actions = (await ActivityLog.find().sort({ createdAt: 1 }).lean()).map((entry) => entry.summary);
    expect(actions).toEqual(expect.arrayContaining([`Replied to support request ${created.body.data.requestNumber}`, `Moved support request ${created.body.data.requestNumber} to resolved`]));
  });

  it("keeps customers out of other requests and other people's orders", async () => {
    const owner = await createUser();
    const other = await createUser();
    const order = await Order.collection.insertOne({ orderNumber: "WS-261001-0009", userId: owner.user._id, orderStatus: "delivered", items: [], createdAt: new Date() });

    const created = await api().post("/api/support").set(bearer(owner.token)).send({ subject: "Question", message });
    expect((await api().get(`/api/support/mine/${created.body.data._id}`).set(bearer(other.token))).status).toBe(404);
    expect((await api().post(`/api/support/mine/${created.body.data._id}/replies`).set(bearer(other.token)).send({ message })).status).toBe(404);

    const stolen = await api().post("/api/support").set(bearer(other.token)).send({ orderId: order.insertedId, subject: "Question", message });
    expect(stolen.status).toBe(400);
  });

  it("filters the inbox and counts requests waiting for a reply", async () => {
    const admin = await createAdmin();
    await api().post("/api/support").send({ name: "Kavya", email: "kavya@example.com", topic: "fit", subject: "Lug width help", message });
    await api().post("/api/support").send({ name: "Ravi", email: "ravi@example.com", topic: "return", subject: "Return please", message });

    const all = await api().get("/api/support").set(bearer(admin.token));
    expect(all.body.meta).toMatchObject({ total: 2, waiting: 2 });
    expect(all.body.data[0].messages).toBeUndefined();

    expect((await api().get("/api/support?topic=fit").set(bearer(admin.token))).body.data.map((r) => r.name)).toEqual(["Kavya"]);
    expect((await api().get("/api/support?search=ravi@").set(bearer(admin.token))).body.data.map((r) => r.name)).toEqual(["Ravi"]);

    const dashboard = await api().get("/api/admin/dashboard").set(bearer(admin.token));
    expect(dashboard.body.data.needsAction).toMatchObject({ supportWaiting: 2, photosToModerate: 0 });
  });
});

describe("newsletter admin and unsubscribe", () => {
  it("unsubscribes with the link token, and an admin can list and change subscribers", async () => {
    const admin = await createAdmin();
    await api().post("/api/newsletter/subscribe").send({ email: "reader@example.com" });
    await api().post("/api/newsletter/subscribe").send({ email: "fan@example.com", source: "footer" });
    const { unsubscribeToken } = await Subscriber.findOne({ email: "reader@example.com" }).select("+unsubscribeToken").lean();
    expect(unsubscribeToken).toMatch(/^[a-f0-9]{48}$/);

    const out = await api().post("/api/newsletter/unsubscribe").send({ token: unsubscribeToken });
    expect(out.status).toBe(200);
    expect(out.body.data).toEqual({ email: "reader@example.com", status: "unsubscribed" });
    expect((await api().post("/api/newsletter/unsubscribe").send({ token: unsubscribeToken })).status).toBe(200);
    expect((await api().post("/api/newsletter/unsubscribe").send({ token: "f".repeat(48) })).status).toBe(404);
    expect((await api().post("/api/newsletter/unsubscribe").send({ token: "nope" })).status).toBe(400);

    const list = await api().get("/api/newsletter/subscribers").set(bearer(admin.token));
    expect(list.body.meta).toMatchObject({ total: 2, subscribed: 1 });
    expect(list.body.data[0].unsubscribeToken).toBeUndefined();

    const fan = list.body.data.find((row) => row.email === "fan@example.com");
    const changed = await api().patch(`/api/newsletter/subscribers/${fan._id}/status`).set(bearer(admin.token)).send({ status: "unsubscribed" });
    expect(changed.body.message).toBe("Unsubscribed");
    expect((await api().get("/api/newsletter/subscribers?status=subscribed").set(bearer(admin.token))).body.data).toHaveLength(0);
    expect((await api().get("/api/newsletter/subscribers?search=fan").set(bearer(admin.token))).body.data).toHaveLength(1);

    await settle();
    expect((await ActivityLog.findOne({ action: "subscriber.unsubscribed" }).lean()).summary).toBe("Unsubscribed fan@example.com");
  });
});
