const zlib = require("zlib");

const { PNG } = require("./imageFixtures");
const { db, api, bearer, createUser } = require("./helpers");
const { seedShop, shopper, admin } = require("./shopFixtures");
const Product = require("../src/models/Product");
const User = require("../src/models/User");
const StoreSettings = require("../src/models/StoreSettings");

beforeAll(db.connect);
afterEach(db.clear);
afterAll(db.disconnect);

const DELIVER = ["confirmed", "processing", "shipped", "delivered"];

/** A customer with a delivered order for these lines. */
const delivered = async (lines, name) => {
  const buyer = await shopper(lines);
  if (name) await User.updateOne({ _id: buyer.user._id }, { name });
  const order = (await buyer.placeOrder()).body.data;
  const { setStatus, token: adminToken } = await admin();
  for (const status of DELIVER) await setStatus(order._id, status);
  const review = (body) =>
    api()
      .post("/api/reviews")
      .set(bearer(buyer.token))
      .send({ orderId: order._id, variantId: lines[0][0]._id, rating: 5, content: "Lovely leather, fits my Seiko perfectly.", ...body });
  return { ...buyer, order, adminToken, review };
};

const moderate = (token, id, status, note) => api().patch(`/api/reviews/${id}/status`).set(bearer(token)).send({ status, note });

/** These tests check moderation, so reviews wait for approval here. */
const moderated = () => beforeEach(() => StoreSettings.create({ key: "store", autoPublishReviews: false }));

describe("writing a review", () => {
  moderated();
  it("accepts a review of a delivered item and keeps it hidden until approved", async () => {
    const { product, tan } = await seedShop();
    const { review } = await delivered([[tan, 1]]);

    const res = await review({ title: "Perfect fit", rating: 4 });

    expect(res.status).toBe(201);
    expect(res.body.data).toMatchObject({ status: "pending", rating: 4, variantName: "20mm", title: "Perfect fit" });

    const listing = await api().get(`/api/products/${product._id}/reviews`);
    expect(listing.body.data.items).toEqual([]);
    expect(listing.body.data.summary.count).toBe(0);
  });

  it("refuses someone who did not buy it, an undelivered order and a strap not in the order", async () => {
    const { tan, black } = await seedShop();
    const buyer = await delivered([[tan, 1]]);
    const stranger = await createUser();
    const pendingBuyer = await shopper([[tan, 1]]);
    const pendingOrder = (await pendingBuyer.placeOrder()).body.data;
    const body = { variantId: tan._id, rating: 5, content: "Great strap, would buy again." };

    const notMine = await api().post("/api/reviews").set(bearer(stranger.token)).send({ ...body, orderId: buyer.order._id });
    expect(notMine.status).toBe(403);

    const notDelivered = await api().post("/api/reviews").set(bearer(pendingBuyer.token)).send({ ...body, orderId: pendingOrder._id });
    expect(notDelivered.status).toBe(403);
    expect(notDelivered.body.message).toBe("You can review this strap once your order is delivered");

    expect((await buyer.review({ variantId: black._id })).status).toBe(400);
    expect((await api().post("/api/reviews").send({ ...body, orderId: buyer.order._id })).status).toBe(401);
  });

  it("allows one review per order item", async () => {
    const { tan } = await seedShop();
    const { review } = await delivered([[tan, 1]]);

    expect((await review()).status).toBe(201);
    const again = await review({ rating: 1 });
    expect(again.status).toBe(409);
  });

  it("checks the rating, the text and that photos were uploaded here", async () => {
    const { tan } = await seedShop();
    const { review } = await delivered([[tan, 1]]);

    const bad = await review({ rating: 6, content: "short", images: ["https://example.com/a.jpg"] });
    expect(bad.status).toBe(400);
    expect(bad.body.errors.map((error) => error.field).sort()).toEqual(["content", "images[0]", "rating"]);

    const ok = await review({ images: ["http://localhost:5000/uploads/abc.webp"] });
    expect(ok.status).toBe(201);
    // Too many photos is refused before anything else is checked.
    const tooMany = await review({ images: ["a", "b", "c", "d"] });
    expect(tooMany.status).toBe(400);
    expect(tooMany.body.errors[0]).toEqual({ field: "images", message: "Add up to 3 photos" });
  });
});

describe("moderation and ratings", () => {
  moderated();
  it("counts only approved reviews in the product rating", async () => {
    const { product, tan } = await seedShop();
    const asha = await delivered([[tan, 1]], "Asha Rao");
    const rahul = await delivered([[tan, 1]], "Rahul Mehta");
    const first = (await asha.review({ rating: 5, title: "Beautiful" })).body.data;
    const second = (await rahul.review({ rating: 2, content: "The holes were too far apart for me." })).body.data;

    expect((await moderate(asha.adminToken, first._id, "approved")).status).toBe(200);
    expect(await Product.findById(product._id).lean()).toMatchObject({ ratingAvg: 5, ratingCount: 1 });

    await moderate(asha.adminToken, second._id, "approved");
    expect(await Product.findById(product._id).lean()).toMatchObject({ ratingAvg: 3.5, ratingCount: 2 });

    const listing = await api().get(`/api/products/${product._id}/reviews?sort=highest`);
    expect(listing.body.data.summary).toEqual({ average: 3.5, count: 2, distribution: { 5: 1, 4: 0, 3: 0, 2: 1, 1: 0 } });
    expect(listing.body.data.items.map((item) => [item.author, item.rating, item.verified])).toEqual([
      ["Asha R.", 5, true],
      ["Rahul M.", 2, true],
    ]);
    expect(listing.body.data.items[0].userId).toBeUndefined();

    const lowest = await api().get(`/api/products/${product._id}/reviews?sort=lowest`);
    expect(lowest.body.data.items[0].rating).toBe(2);
    const fives = await api().get(`/api/products/${product._id}/reviews?rating=5`);
    expect(fives.body.meta.total).toBe(1);

    const hidden = await moderate(asha.adminToken, second._id, "hidden", "Mentions another shop");
    expect(hidden.body.data).toMatchObject({ status: "hidden", moderationNote: "Mentions another shop" });
    expect(await Product.findById(product._id).lean()).toMatchObject({ ratingAvg: 5, ratingCount: 1 });
  });

  it("sends an edited review back to moderation and out of the rating", async () => {
    const { product, tan } = await seedShop();
    const asha = await delivered([[tan, 1]]);
    const review = (await asha.review({ rating: 5 })).body.data;
    await moderate(asha.adminToken, review._id, "approved");

    const edit = await api().put(`/api/reviews/${review._id}`).set(bearer(asha.token)).send({ rating: 3, content: "Softened a lot after a month." });

    expect(edit.status).toBe(200);
    expect(edit.body.data).toMatchObject({ status: "pending", rating: 3 });
    expect(await Product.findById(product._id).lean()).toMatchObject({ ratingAvg: 0, ratingCount: 0 });

    const stranger = await createUser();
    expect((await api().put(`/api/reviews/${review._id}`).set(bearer(stranger.token)).send({ rating: 1 })).status).toBe(404);

    const mine = await api().get("/api/reviews/mine").set(bearer(asha.token));
    expect(mine.body.data).toMatchObject([{ status: "pending", productId: { name: "Classic Tan" } }]);
  });

  it("gives admins a queue with the pending count, and nobody else", async () => {
    const { tan } = await seedShop();
    const asha = await delivered([[tan, 1]]);
    await asha.review();

    const queue = await api().get("/api/reviews?status=pending").set(bearer(asha.adminToken));
    expect(queue.status).toBe(200);
    expect(queue.body.meta.pending).toBe(1);
    expect(queue.body.data[0]).toMatchObject({ productId: { name: "Classic Tan" }, orderId: { orderNumber: asha.order.orderNumber } });

    expect((await api().get("/api/reviews").set(bearer(asha.token))).status).toBe(403);
    expect((await moderate(asha.token, queue.body.data[0]._id, "approved")).status).toBe(403);
  });

  it("does not list reviews of an inactive product", async () => {
    const { product } = await seedShop();
    await Product.updateOne({ _id: product._id }, { isActive: false });

    expect((await api().get(`/api/products/${product._id}/reviews`)).status).toBe(404);
  });
});

describe("publishing without approval (autoPublishReviews, the default)", () => {
  it("puts a buyer's review live at once and counts it in the rating", async () => {
    const { product, tan } = await seedShop();
    const asha = await delivered([[tan, 1]], "Asha Rao");

    const res = await asha.review({ rating: 4, title: "Nice" });

    expect(res.status).toBe(201);
    expect(res.body.data.status).toBe("approved");
    expect(res.body.message).toMatch(/now live/);
    expect(await Product.findById(product._id).lean()).toMatchObject({ ratingAvg: 4, ratingCount: 1 });
    const listing = await api().get(`/api/products/${product._id}/reviews`);
    expect(listing.body.data.items.map((item) => [item.author, item.rating])).toEqual([["Asha R.", 4]]);
  });

  it("keeps an edited review live, but sends one staff took down back to moderation", async () => {
    const { product, tan } = await seedShop();
    const asha = await delivered([[tan, 1]]);
    const review = (await asha.review({ rating: 5 })).body.data;

    const edit = await api().put(`/api/reviews/${review._id}`).set(bearer(asha.token)).send({ rating: 3, content: "Softened a lot after a month." });
    expect(edit.body.data.status).toBe("approved");
    expect(await Product.findById(product._id).lean()).toMatchObject({ ratingAvg: 3, ratingCount: 1 });

    await moderate(asha.adminToken, review._id, "hidden", "Off topic");
    expect(await Product.findById(product._id).lean()).toMatchObject({ ratingAvg: 0, ratingCount: 0 });
    const again = await api().put(`/api/reviews/${review._id}`).set(bearer(asha.token)).send({ content: "Still a good strap after a month." });
    expect(again.body.data.status).toBe("pending");
    expect(await Product.findById(product._id).lean()).toMatchObject({ ratingAvg: 0, ratingCount: 0 });
  });
});

describe("POST /api/uploads/reviews", () => {
  // A real image: uploads are decoded and re-encoded.
  const png = () => PNG;

  it("lets a signed-in customer upload up to 3 photos", async () => {
    const { token } = await createUser();

    const one = await api().post("/api/uploads/reviews").set(bearer(token)).attach("images", png(), "strap.png");
    expect(one.status).toBe(201);
    expect(one.body.data[0].url).toMatch(/\/uploads\/.+-1600\.webp$/);

    let four = api().post("/api/uploads/reviews").set(bearer(token));
    for (let i = 0; i < 4; i += 1) four = four.attach("images", png(), `strap-${i}.png`);
    const res = await four;
    expect(res.status).toBe(400);
    expect(res.body.message).toBe("Add up to 3 photos to a review");

    expect((await api().post("/api/uploads/reviews").attach("images", png(), "strap.png")).status).toBe(401);
  });
});
