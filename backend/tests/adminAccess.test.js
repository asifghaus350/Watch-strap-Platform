const { db, api, bearer, createUser, createAdmin } = require("./helpers");

beforeAll(db.connect);
afterEach(db.clear);
afterAll(db.disconnect);

const ID = "64b7f0c2a1b2c3d4e5f60718";

/**
 * Every route that changes the catalogue or reads store-wide data. Each one
 * must turn away visitors (401) and customers (403) before doing anything,
 * whatever the request body says.
 */
const ADMIN_ROUTES = [
  ["get", "/api/admin/dashboard"],
  ["get", "/api/admin/exports/customers"],
  ["get", "/api/admin/exports/inventory"],
  ["get", "/api/admin/exports/subscribers"],
  ["get", "/api/admin/exports/promotion-usage"],
  ["get", "/api/admin/reports/sales"],
  ["get", "/api/users"],
  ["post", "/api/users"],
  ["get", `/api/users/${ID}`],
  ["put", `/api/users/${ID}`],
  ["patch", `/api/users/${ID}/status`],
  ["get", "/api/inventory"],
  ["post", "/api/inventory/adjust"],
  ["get", `/api/inventory/${ID}/history`],
  ["get", "/api/coupons"],
  ["post", "/api/coupons"],
  ["get", `/api/coupons/${ID}`],
  ["put", `/api/coupons/${ID}`],
  ["patch", `/api/coupons/${ID}/status`],
  ["patch", `/api/orders/${ID}/status`],
  ["post", "/api/products"],
  ["put", `/api/products/${ID}`],
  ["patch", `/api/products/${ID}/status`],
  ["post", "/api/product-variants"],
  ["put", `/api/product-variants/${ID}`],
  ["patch", `/api/product-variants/${ID}/status`],
  ...["categories", "collections", "materials", "colors"].flatMap((resource) => [
    ["post", `/api/${resource}`],
    ["put", `/api/${resource}/${ID}`],
    ["patch", `/api/${resource}/${ID}/status`],
  ]),
  ["post", "/api/lug-widths"],
  ["put", `/api/lug-widths/${ID}`],
  ["patch", `/api/lug-widths/${ID}/status`],
  ["post", "/api/watch-brands"],
  ["put", `/api/watch-brands/${ID}`],
  ["patch", `/api/watch-brands/${ID}/status`],
  ["post", `/api/watch-brands/${ID}/series`],
  ["put", `/api/watch-series/${ID}`],
  ["patch", `/api/watch-series/${ID}/status`],
  ["post", "/api/watch-models"],
  ["put", `/api/watch-models/${ID}`],
  ["patch", `/api/watch-models/${ID}/status`],
  ["post", `/api/watch-models/${ID}/sizes`],
  ["put", `/api/watch-sizes/${ID}`],
  ["patch", `/api/watch-sizes/${ID}/status`],
  ["get", "/api/compatibility/mappings"],
  ["post", "/api/compatibility/mappings"],
  ["post", "/api/compatibility/mappings/bulk"],
  ["get", `/api/compatibility/mappings/${ID}`],
  ["put", `/api/compatibility/mappings/${ID}`],
  ["delete", `/api/compatibility/mappings/${ID}`],
  ["post", "/api/uploads"],
  ["get", "/api/reviews"],
  ["patch", `/api/reviews/${ID}/status`],
  ["get", "/api/gallery/manage"],
  ["patch", `/api/gallery/${ID}/status`],
  ["get", "/api/support"],
  ["get", `/api/support/${ID}`],
  ["post", `/api/support/${ID}/replies`],
  ["patch", `/api/support/${ID}/status`],
  ["get", "/api/newsletter/subscribers"],
  ["patch", `/api/newsletter/subscribers/${ID}/status`],
  ["put", "/api/settings"],
  ["get", "/api/promotions"],
  ["post", "/api/pages"],
  ["get", `/api/pages/${ID}`],
  ["put", `/api/pages/${ID}`],
  ["patch", `/api/pages/${ID}/status`],
  ["post", "/api/blog"],
  ["get", `/api/blog/${ID}`],
  ["put", `/api/blog/${ID}`],
  ["patch", `/api/blog/${ID}/status`],
  ["post", "/api/faqs"],
  ["put", `/api/faqs/${ID}`],
  ["patch", `/api/faqs/${ID}/status`],
  ["post", "/api/promotions"],
  ["get", `/api/promotions/${ID}`],
  ["put", `/api/promotions/${ID}`],
  ["patch", `/api/promotions/${ID}/status`],
  ["get", "/api/admin/activity"],
];

describe("admin-only routes", () => {
  it.each(ADMIN_ROUTES)("%s %s turns away visitors and customers", async (method, path) => {
    const customer = await createUser();

    const anonymous = await api()[method](path).send({});
    const asCustomer = await api()[method](path).set(bearer(customer.token)).send({});

    expect(anonymous.status).toBe(401);
    expect(asCustomer.status).toBe(403);
  });

  it("lets an admin through the same guard", async () => {
    const { token } = await createAdmin();

    for (const path of ["/api/admin/dashboard", "/api/users", "/api/inventory", "/api/coupons", "/api/compatibility/mappings"]) {
      expect((await api().get(path).set(bearer(token))).status).toBe(200);
    }
  });
});
