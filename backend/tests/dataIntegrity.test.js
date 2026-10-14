const { db, api, bearer } = require("./helpers");
const { seedShop, shopper, admin } = require("./shopFixtures");
const Address = require("../src/models/Address");
const Cart = require("../src/models/Cart");
const Category = require("../src/models/Category");
const Wishlist = require("../src/models/Wishlist");
const { repairData } = require("../seed/dataRepair");

beforeAll(db.connect);
afterEach(db.clear);
afterAll(db.disconnect);

const address = (overrides = {}) => ({
  fullName: "Asha Rao",
  phone: "9876543210",
  addressLine1: "12 MG Road",
  city: "Bengaluru",
  state: "Karnataka",
  postalCode: "560001",
  ...overrides,
});

describe("requests that arrive together", () => {
  it("adds the same strap as one cart line, never two", async () => {
    const shop = await seedShop();
    const { token, user } = await shopper();

    const results = await Promise.all(
      Array.from({ length: 4 }, () => api().post("/api/cart/items").set(bearer(token)).send({ variantId: shop.black._id, quantity: 1 }))
    );
    const added = results.filter((res) => res.status === 201).length;

    const cart = await Cart.findOne({ userId: user._id }).lean();
    expect(cart.items).toHaveLength(1);
    expect(cart.items[0].quantity).toBe(added);
    expect(added).toBeGreaterThan(0);
    expect(results.every((res) => [201, 409].includes(res.status))).toBe(true);
  });

  it("keeps both straps when two different ones are added at once", async () => {
    const shop = await seedShop();
    const { token, user } = await shopper();

    await Promise.all([
      api().post("/api/cart/items").set(bearer(token)).send({ variantId: shop.tan._id, quantity: 1 }),
      api().post("/api/cart/items").set(bearer(token)).send({ variantId: shop.black._id, quantity: 2 }),
    ]);

    const cart = await Cart.findOne({ userId: user._id }).lean();
    expect(cart.items.map((item) => [String(item.variantId), item.quantity]).sort()).toEqual(
      [
        [String(shop.tan._id), 1],
        [String(shop.black._id), 2],
      ].sort()
    );
    expect(cart.revision).toBeGreaterThanOrEqual(2);
  });

  it("never lets parallel adds go over the stock left", async () => {
    const shop = await seedShop(); // tan: 5 in stock
    const { token, user } = await shopper();

    await Promise.all(Array.from({ length: 4 }, () => api().post("/api/cart/items").set(bearer(token)).send({ variantId: shop.tan._id, quantity: 2 })));

    const cart = await Cart.findOne({ userId: user._id }).lean();
    expect(cart.items).toHaveLength(1);
    expect(cart.items[0].quantity).toBeLessThanOrEqual(5);
  });

  it("works on a cart saved before carts had a revision", async () => {
    const shop = await seedShop();
    const { token, user } = await shopper();
    await Cart.collection.insertOne({ userId: user._id, items: [{ variantId: shop.tan._id, quantity: 1, addedAt: new Date() }] });

    const res = await api().post("/api/cart/items").set(bearer(token)).send({ variantId: shop.tan._id, quantity: 1 });
    expect(res.status).toBe(201);
    expect((await Cart.findOne({ userId: user._id }).lean()).items[0].quantity).toBe(2);
  });

  it("saves a product to the wishlist once", async () => {
    const shop = await seedShop();
    const { token, user } = await shopper();

    const results = await Promise.all(Array.from({ length: 4 }, () => api().post(`/api/wishlist/${shop.product._id}`).set(bearer(token))));
    expect(results.every((res) => res.status < 300)).toBe(true);
    expect((await Wishlist.findOne({ userId: user._id }).lean()).items).toHaveLength(1);

    await api().delete(`/api/wishlist/${shop.product._id}`).set(bearer(token));
    expect((await Wishlist.findOne({ userId: user._id }).lean()).items).toHaveLength(0);
  });

  it("keeps exactly one default address", async () => {
    const { token, user } = await shopper(); // has one default address already

    await Promise.all(
      Array.from({ length: 3 }, (_, index) =>
        api().post("/api/addresses").set(bearer(token)).send(address({ addressLine1: `${index + 1} Park Street`, isDefault: true }))
      )
    );
    expect(await Address.countDocuments({ userId: user._id, isDefault: true })).toBe(1);

    const [first, second] = await Address.find({ userId: user._id, isDefault: false }).lean();
    await Promise.all([
      api().patch(`/api/addresses/${first._id}/default`).set(bearer(token)),
      api().patch(`/api/addresses/${second._id}/default`).set(bearer(token)),
    ]);
    expect(await Address.countDocuments({ userId: user._id, isDefault: true })).toBe(1);
  });

  it("moves the default when the customer unsets or deletes it", async () => {
    const { token, user, address: home } = await shopper();
    const work = await api().post("/api/addresses").set(bearer(token)).send(address({ addressLine1: "5 Office Road" }));
    expect(work.body.data.isDefault).toBe(false);

    await api().put(`/api/addresses/${home._id}`).set(bearer(token)).send({ isDefault: false });
    expect((await Address.findOne({ userId: user._id, isDefault: true }).lean()).addressLine1).toBe("5 Office Road");

    await api().delete(`/api/addresses/${work.body.data._id}`).set(bearer(token));
    expect((await Address.findById(home._id).lean()).isDefault).toBe(true);
  });
});

describe("unique names", () => {
  it("refuses a name that differs only in case, in the API and in the database", async () => {
    const { token } = await admin();
    const create = (name, slug) => api().post("/api/categories").set(bearer(token)).send({ name, slug, type: "strapType" });

    expect((await create("Leather Straps", "leather")).status).toBe(201);
    const clash = await create("leather STRAPS", "leather-2");
    expect(clash.status).toBe(409);
    expect(clash.body.message).toBe("Category with the same name or slug already exists");

    // The database rule holds even when the check before it is skipped.
    await expect(Category.create({ name: "LEATHER straps", slug: "leather-3", type: "strapType" })).rejects.toMatchObject({ code: 11000 });
  });

  it("refuses two default addresses written straight to the database", async () => {
    const { user } = await shopper();
    await expect(Address.create({ ...address(), userId: user._id, isDefault: true })).rejects.toMatchObject({ code: 11000 });
  });
});

describe("repairing data from before the unique rules", () => {
  it("keeps the newest default address, merges cart lines and dedupes wishlists", async () => {
    const shop = await seedShop();
    const { user } = await shopper();
    await Address.collection.dropIndex("one_default_per_user");
    await Address.collection.insertOne({ ...address({ addressLine1: "Newest" }), userId: user._id, isDefault: true, createdAt: new Date(), updatedAt: new Date(Date.now() + 1000) });
    await Cart.collection.insertOne({
      userId: user._id,
      items: [
        { variantId: shop.tan._id, quantity: 7, addedAt: new Date() },
        { variantId: shop.tan._id, quantity: 6, addedAt: new Date() },
        { variantId: shop.black._id, quantity: 1, addedAt: new Date() },
      ],
    });
    await Wishlist.collection.insertOne({
      userId: user._id,
      items: [
        { productId: shop.product._id, addedAt: new Date(2026, 0, 1) },
        { productId: shop.product._id, addedAt: new Date(2026, 5, 1) },
      ],
    });

    const result = await repairData();
    expect(result).toMatchObject({ defaultAddresses: 1, carts: 1, wishlists: 1, duplicateNames: [] });

    const defaults = await Address.find({ userId: user._id, isDefault: true }).lean();
    expect(defaults.map((item) => item.addressLine1)).toEqual(["Newest"]);
    const cart = await Cart.findOne({ userId: user._id }).lean();
    expect(cart.items.map((item) => item.quantity)).toEqual([10, 1]);
    const wishlist = await Wishlist.findOne({ userId: user._id }).lean();
    expect(wishlist.items).toHaveLength(1);
    expect(new Date(wishlist.items[0].addedAt).getFullYear()).toBe(2026);
    expect(new Date(wishlist.items[0].addedAt).getMonth()).toBe(0);

    // The index can be built again now.
    await expect(Address.syncIndexes()).resolves.toBeDefined();
    expect(await repairData()).toMatchObject({ defaultAddresses: 0, carts: 0, wishlists: 0 });
  });

  it("lists names used twice instead of changing them", async () => {
    await Category.collection.dropIndex("name_1");
    await Category.collection.insertMany([
      { name: "Nylon Straps", slug: "nylon", type: "strapType" },
      { name: "NYLON straps", slug: "nylon-2", type: "strapType" },
    ]);

    const { duplicateNames } = await repairData();
    expect(duplicateNames).toEqual([{ model: "Category", name: expect.stringMatching(/Nylon Straps|NYLON straps/), count: 2 }]);
    expect(await Category.countDocuments()).toBe(2);

    await Category.deleteMany({});
    await Category.syncIndexes();
  });
});
