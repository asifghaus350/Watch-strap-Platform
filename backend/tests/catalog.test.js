const { db, api, bearer, createUser, createAdmin } = require("./helpers");

beforeAll(db.connect);
afterEach(db.clear);
afterAll(db.disconnect);

const category = { name: "Leather Straps", slug: "leather-straps", type: "strapType" };

describe("catalog write routes are admin-only", () => {
  const writes = [
    ["post", "/api/categories"],
    ["post", "/api/collections"],
    ["post", "/api/materials"],
    ["post", "/api/colors"],
    ["post", "/api/products"],
    ["post", "/api/product-variants"],
  ];

  it.each(writes)("%s %s returns 401 without a token", async (method, url) => {
    const res = await api()[method](url).send({});
    expect(res.status).toBe(401);
  });

  it.each(writes)("%s %s returns 403 for a customer", async (method, url) => {
    const { token } = await createUser();
    const res = await api()[method](url).set(bearer(token)).send({});
    expect(res.status).toBe(403);
  });
});

describe("categories", () => {
  let adminToken;

  beforeEach(async () => {
    ({ token: adminToken } = await createAdmin());
  });

  const createCategory = (body = category) =>
    api().post("/api/categories").set(bearer(adminToken)).send(body);

  it("lets an admin create a category and strips unknown fields", async () => {
    const res = await createCategory({ ...category, createdAt: "2001-01-01", hacked: true });

    expect(res.status).toBe(201);
    expect(res.body.data.slug).toBe("leather-straps");
    expect(res.body.data.hacked).toBeUndefined();
    expect(new Date(res.body.data.createdAt).getFullYear()).not.toBe(2001);
  });

  it("rejects a duplicate slug with 409", async () => {
    await createCategory();
    const res = await createCategory({ ...category, name: "Other name" });
    expect(res.status).toBe(409);
  });

  it("accepts a partial update on PUT", async () => {
    const created = await createCategory();

    const res = await api()
      .put(`/api/categories/${created.body.data._id}`)
      .set(bearer(adminToken))
      .send({ sortOrder: 3 });

    expect(res.status).toBe(200);
    expect(res.body.data.sortOrder).toBe(3);
    expect(res.body.data.name).toBe(category.name);
  });

  it("deactivates through PATCH /:id/status", async () => {
    const created = await createCategory();

    const res = await api()
      .patch(`/api/categories/${created.body.data._id}/status`)
      .set(bearer(adminToken))
      .send({ isActive: false });

    expect(res.status).toBe(200);
    expect(res.body.data.isActive).toBe(false);
  });

  it("returns 400 for an invalid id and 404 for a missing one", async () => {
    expect((await api().get("/api/categories/not-an-id")).status).toBe(400);
    expect((await api().get("/api/categories/64b7f0c2a1b2c3d4e5f60718")).status).toBe(404);
  });
});

describe("lug widths", () => {
  it("defaults the unit to mm", async () => {
    const { token } = await createAdmin();

    const res = await api()
      .post("/api/lug-widths")
      .set(bearer(token))
      .send({ value: 20, label: "20mm" });

    expect(res.status).toBe(201);
    expect(res.body.data.unit).toBe("mm");
  });
});
