const { db, api, bearer, createUser } = require("./helpers");
const { seedShop, shopper, admin } = require("./shopFixtures");

beforeAll(db.connect);
afterEach(db.clear);
afterAll(db.disconnect);

const download = (orderId, token) =>
  api()
    .get(`/api/orders/${orderId}/packing-slip`)
    .set(bearer(token))
    .buffer(true)
    .parse((res, done) => {
      const chunks = [];
      res.on("data", (chunk) => chunks.push(chunk));
      res.on("end", () => done(null, Buffer.concat(chunks)));
    });

describe("packing slip", () => {
  it("prints a confirmed order for the people who pack it, and nothing for a pending one", async () => {
    const { tan, black } = await seedShop();
    const buyer = await shopper([[tan, 2], [black, 1]]);
    const order = (await buyer.placeOrder({ notes: "Call before delivery" })).body.data;
    const staff = await admin();
    const operations = await createUser({ role: "operations" });

    // A COD order waits for confirmation: nothing to pack yet.
    const early = await api().get(`/api/orders/${order._id}/packing-slip`).set(bearer(staff.token));
    expect(early.status).toBe(400);
    expect(early.body.message).toBe("The order is not confirmed yet: there is nothing to pack");

    await staff.setStatus(order._id, "confirmed");
    const slip = await download(order._id, operations.token);
    expect(slip.status).toBe(200);
    expect(slip.headers["content-type"]).toBe("application/pdf");
    expect(slip.headers["content-disposition"]).toBe(`attachment; filename="packing-slip-${order.orderNumber}.pdf"`);
    expect(slip.body.subarray(0, 4).toString()).toBe("%PDF");

    // Customers and support staff cannot print it.
    expect((await api().get(`/api/orders/${order._id}/packing-slip`).set(bearer(buyer.token))).status).toBe(403);
    const support = await createUser({ role: "support" });
    expect((await api().get(`/api/orders/${order._id}/packing-slip`).set(bearer(support.token))).status).toBe(403);
  });
});
