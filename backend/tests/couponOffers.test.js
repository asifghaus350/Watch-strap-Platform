const { db, api, bearer, createAdmin } = require("./helpers");
const Coupon = require("../src/models/Coupon");

beforeAll(db.connect);
afterEach(db.clear);
afterAll(db.disconnect);

const DAY = 24 * 60 * 60 * 1000;

describe("GET /api/coupons/offers (Offers available)", () => {
  it("lists only live coupons the store chose to show, with no private fields", async () => {
    const now = Date.now();
    await Coupon.create([
      { code: "WATCH500", discountType: "fixed", discountValue: 50000, appliesTo: "watches", minimumOrderValue: 1000000, showOnSite: true, usageLimit: 100, usedCount: 4 },
      { code: "STRAP10", discountType: "percentage", discountValue: 10, maximumDiscount: 30000, showOnSite: true },
      { code: "SECRET", discountType: "percentage", discountValue: 20 },
      { code: "OFFNOW", discountType: "percentage", discountValue: 5, showOnSite: true, isActive: false },
      { code: "LATER", discountType: "percentage", discountValue: 5, showOnSite: true, startAt: new Date(now + DAY) },
      { code: "OVER", discountType: "percentage", discountValue: 5, showOnSite: true, startAt: new Date(now - 2 * DAY), endAt: new Date(now - DAY) },
      { code: "USEDUP", discountType: "percentage", discountValue: 5, showOnSite: true, usageLimit: 3, usedCount: 3 },
    ]);

    const res = await api().get("/api/coupons/offers");

    expect(res.status).toBe(200);
    expect(res.body.data.map((coupon) => coupon.code)).toEqual(["STRAP10", "WATCH500"]);
    expect(res.body.data[1]).toEqual({
      _id: expect.any(String),
      code: "WATCH500",
      discountType: "fixed",
      discountValue: 50000,
      appliesTo: "watches",
      minimumOrderValue: 1000000,
      maximumDiscount: null,
      endAt: null,
    });
  });

  it("lets an admin turn showOnSite on and off", async () => {
    const { token } = await createAdmin();
    const made = await api()
      .post("/api/coupons")
      .set(bearer(token))
      .send({ code: "FIRST10", discountType: "percentage", discountValue: 10, showOnSite: true });
    expect(made.status).toBe(201);
    expect(made.body.data.showOnSite).toBe(true);
    expect((await api().get("/api/coupons/offers")).body.data).toHaveLength(1);

    await api().put(`/api/coupons/${made.body.data._id}`).set(bearer(token)).send({ showOnSite: false });
    expect((await api().get("/api/coupons/offers")).body.data).toHaveLength(0);
    expect((await api().post("/api/coupons").set(bearer(token)).send({ code: "BAD1", discountType: "fixed", discountValue: 100, showOnSite: "maybe" })).status).toBe(400);
  });
});
