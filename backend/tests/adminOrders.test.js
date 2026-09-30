const mongoose = require("mongoose");

const { db, api, bearer } = require("./helpers");
const { seedShop, shopper, admin } = require("./shopFixtures");
const Order = require("../src/models/Order");
const User = require("../src/models/User");

beforeAll(db.connect);
afterEach(db.clear);
afterAll(db.disconnect);

const place = async (lines, { name, email, at } = {}) => {
  const buyer = await shopper(lines);
  if (name || email) await User.updateOne({ _id: buyer.user._id }, { ...(name ? { name } : {}), ...(email ? { email } : {}) });
  const res = await buyer.placeOrder();
  if (at) await Order.collection.updateOne({ _id: new mongoose.Types.ObjectId(res.body.data._id) }, { $set: { createdAt: at } });
  return { ...buyer, order: res.body.data };
};

describe("admin order list", () => {
  it("searches by order number, customer name or email", async () => {
    const { tan } = await seedShop();
    const { token } = await admin();
    const asha = await place([[tan, 1]], { name: "Asha Rao", email: "asha.rao@example.com" });
    const rahul = await place([[tan, 1]], { name: "Rahul Mehta", email: "rahul.m@example.com" });
    const list = (query) => api().get(`/api/orders?${query}`).set(bearer(token));
    const ids = (res) => res.body.data.map((order) => order._id);

    expect(ids(await list("search=rahul"))).toEqual([rahul.order._id]);
    expect(ids(await list("search=ASHA.RAO@"))).toEqual([asha.order._id]);
    expect(ids(await list(`search=${asha.order.orderNumber.toLowerCase()}`))).toEqual([asha.order._id]);
    expect(ids(await list(`search=${encodeURIComponent("(.*")}`))).toEqual([]);
  });

  it("filters by placed date in Indian days and sorts by total", async () => {
    const { tan, black } = await seedShop();
    const { token } = await admin();
    const early = await place([[tan, 1]], { at: new Date("2026-09-10T20:00:00.000Z") }); // 11 Sep IST
    const big = await place([[black, 3]], { at: new Date("2026-09-12T06:00:00.000Z") });
    await place([[tan, 1]], { at: new Date("2026-09-20T06:00:00.000Z") });
    const list = (query) => api().get(`/api/orders?${query}`).set(bearer(token));

    const inRange = await list("from=2026-09-11&to=2026-09-12");
    expect(inRange.body.data.map((order) => order._id)).toEqual([big.order._id, early.order._id]);

    const byTotal = await list("sort=total_desc");
    expect(byTotal.body.data[0]._id).toBe(big.order._id);
    const cheapest = await list("sort=total_asc");
    expect(cheapest.body.data.at(-1)._id).toBe(big.order._id);

    expect((await list("from=2026-13-01")).status).toBe(400);
    expect((await list("sort=price")).status).toBe(400);
  });

  it("counts orders per status for the other filters, so tabs can show numbers", async () => {
    const { tan } = await seedShop();
    const { token, setStatus } = await admin();
    const first = await place([[tan, 1]]);
    await place([[tan, 1]]);
    await setStatus(first.order._id, "confirmed");

    const res = await api().get("/api/orders?status=confirmed").set(bearer(token));

    expect(res.body.meta.total).toBe(1);
    expect(res.body.meta.statusCounts).toEqual({
      pending: 1,
      confirmed: 1,
      processing: 0,
      shipped: 0,
      delivered: 0,
      cancelled: 0,
      returned: 0,
    });
  });

  it("keeps customers to their own orders, without admin extras", async () => {
    const { tan } = await seedShop();
    const mine = await place([[tan, 1]], { name: "Asha Rao" });
    await place([[tan, 1]], { name: "Someone Else" });

    const res = await api().get("/api/orders?search=Someone&sort=total_desc").set(bearer(mine.token));

    expect(res.body.data.map((order) => order._id)).toEqual([mine.order._id]);
    expect(res.body.meta.statusCounts).toBeUndefined();
  });
});

describe("admin order detail", () => {
  it("names who made each status change and counts the customer's orders", async () => {
    const { tan } = await seedShop();
    const { token, setStatus } = await admin();
    const buyer = await shopper([[tan, 1]]);
    const first = (await buyer.placeOrder()).body.data;
    await api().post("/api/cart/items").set(bearer(buyer.token)).send({ variantId: tan._id });
    await buyer.placeOrder();
    await setStatus(first._id, "confirmed", "Called the customer");

    const res = await api().get(`/api/orders/${first._id}`).set(bearer(token));

    expect(res.body.data.customerOrderCount).toBe(2);
    expect(res.body.data.statusHistory.map((event) => [event.status, event.by?.name, event.note])).toEqual([
      ["pending", "Test User", "Order placed"],
      ["confirmed", "Test User", "Called the customer"],
    ]);
    expect(res.body.data.statusHistory[1].by.role).toBe("admin");
    expect(res.body.data.actions.nextStatuses).toEqual(["processing", "cancelled"]);
  });
});
