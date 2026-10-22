const { db, api, bearer, createUser, createAdmin } = require("./helpers");
const { seedShop } = require("./shopFixtures");
const Product = require("../src/models/Product");
const ProductVariant = require("../src/models/ProductVariant");
const InventoryTransaction = require("../src/models/InventoryTransaction");
const LugWidth = require("../src/models/LugWidth");
const ActivityLog = require("../src/models/ActivityLog");

beforeAll(db.connect);
afterEach(db.clear);
afterAll(db.disconnect);

const ADMIN = "/api/reborn/admin";

const maker = (token, fields = {}) =>
  api().post("/api/watch-makers").set(bearer(token)).send({ name: "Titan", slug: "titan", isAuthorised: true, countryOfOrigin: "India", ...fields });

const newWatch = (token, makerId, fields = {}) =>
  api()
    .post(`${ADMIN}/watches`)
    .set(bearer(token))
    .send({
      name: "Titan Neo Splash Blue",
      slug: "titan-neo-splash-blue",
      description: "A sporty 42 mm quartz watch with a sunray blue dial.",
      images: ["https://placehold.co/800x800/png?text=Neo"],
      condition: "new",
      watch: {
        makerId,
        referenceNumber: "nr1730km01",
        gender: "men",
        occasions: ["casual", "sports"],
        movement: "quartz",
        displayType: "analog",
        functions: ["date"],
        caseSizeMm: 42,
        dialShape: "round",
        strapMaterial: "metal",
        waterResistanceM: 50,
        warrantyMonths: 24,
        countryOfOrigin: "India",
      },
      ...fields,
    });

const vintageWatch = (token, makerId, fields = {}) =>
  newWatch(token, makerId, {
    name: "1978 Seiko 5 Automatic",
    slug: "1978-seiko-5-automatic",
    condition: "vintage",
    watch: {
      makerId,
      gender: "men",
      movement: "automatic",
      caseSizeMm: 37,
      strapMaterial: "leather",
      vintage: { year: 1978, grade: "very-good", boxAndPapers: "box", conditionReport: "Light marks on the case back.", accuracy: "+8 s/day" },
    },
    ...fields,
  });

describe("Watch Reborn back office (M11 Part 1)", () => {
  it("adds a brand, a new watch with dial-colour variants, and keeps stock in the ledger", async () => {
    const { user, token } = await createAdmin();
    const titan = (await maker(token)).body.data;
    expect(titan).toMatchObject({ name: "Titan", isAuthorised: true });

    const created = await newWatch(token, titan._id);
    expect(created.status).toBe(201);
    const watch = created.body.data;
    expect(watch).toMatchObject({
      kind: "watch",
      condition: "new",
      categoryIds: [],
      watch: { referenceNumber: "NR1730KM01", gender: "men", movement: "quartz", caseSizeMm: 42, vintage: null, makerId: { name: "Titan" } },
    });

    const blue = await api().post(`${ADMIN}/watches/${watch._id}/variants`).set(bearer(token)).send({ sku: "nr1730-blu", dialColour: "blue", price: 549500, compareAtPrice: 599500, stock: 4 });
    expect(blue.status).toBe(201);
    const black = await api().post(`${ADMIN}/watches/${watch._id}/variants`).set(bearer(token)).send({ sku: "NR1730-BLK", dialColour: "black", price: 529500, stock: 2 });
    expect(black.body.data.variants.map((variant) => [variant.sku, variant.dialColour, variant.productKind, variant.stock])).toEqual([
      ["NR1730-BLU", "blue", "watch", 4],
      ["NR1730-BLK", "black", "watch", 2],
    ]);
    expect(black.body.data).toMatchObject({ minPrice: 529500, maxPrice: 549500, onSale: true });

    const ledger = await InventoryTransaction.find().lean();
    expect(ledger.map((row) => row.quantity).sort()).toEqual([2, 4]);
    expect(String(ledger[0].performedBy)).toBe(String(user._id));

    const variantId = blue.body.data.variants[0]._id;
    const restocked = await api().put(`${ADMIN}/variants/${variantId}`).set(bearer(token)).send({ stock: 9 });
    expect(restocked.body.data.variants[0].stock).toBe(9);

    const list = await api().get(`${ADMIN}/watches`).set(bearer(token));
    expect(list.body.data).toEqual([expect.objectContaining({ name: "Titan Neo Splash Blue", stock: 11, variantCount: 2, fromPrice: 529500, maker: expect.objectContaining({ name: "Titan" }) })]);
  });

  it("lets every photo live on the dial colours, but never leaves a watch with none", async () => {
    const { token } = await createAdmin();
    const titan = (await maker(token)).body.data;
    const watch = (await newWatch(token, titan._id)).body.data;
    // A new watch has no dials yet, so it needs a photo.
    expect((await newWatch(token, titan._id, { slug: "no-photo", name: "No photo", images: [] })).status).toBe(400);

    const blue = (
      await api().post(`${ADMIN}/watches/${watch._id}/variants`).set(bearer(token)).send({ sku: "NEO-BLU", dialColour: "blue", price: 549500, stock: 4 })
    ).body.data.variants[0];
    // No dial photo yet: the watch photos cannot be cleared.
    expect((await api().put(`${ADMIN}/watches/${watch._id}`).set(bearer(token)).send({ images: [] })).status).toBe(400);

    expect((await api().put(`${ADMIN}/variants/${blue._id}`).set(bearer(token)).send({ images: ["https://images.example.com/blue.webp"] })).status).toBe(200);
    const cleared = await api().put(`${ADMIN}/watches/${watch._id}`).set(bearer(token)).send({ images: [] });
    expect(cleared.status).toBe(200);
    expect(cleared.body.data.images).toEqual([]);

    // The dial photo stands in wherever the watch shows one.
    const card = (await api().get("/api/reborn/watches")).body.data.find((item) => item._id === watch._id);
    expect(card.image).toBe("https://images.example.com/blue.webp");
    expect((await api().get(`${ADMIN}/watches`).set(bearer(token))).body.data[0].image).toBe("https://images.example.com/blue.webp");

    // ...and the last photo cannot be taken off the only dial.
    expect((await api().put(`${ADMIN}/variants/${blue._id}`).set(bearer(token)).send({ images: [] })).status).toBe(400);
  });

  it("keeps a vintage watch to one piece and requires its grade", async () => {
    const { token } = await createAdmin();
    const seiko = (await maker(token, { name: "Seiko", slug: "seiko", isAuthorised: false })).body.data;

    const noGrade = await vintageWatch(token, seiko._id, { watch: { makerId: seiko._id, gender: "men", movement: "automatic", caseSizeMm: 37, strapMaterial: "leather" } });
    expect(noGrade.status).toBe(400);
    expect(noGrade.body.message).toBe("A vintage watch needs its condition grade");

    const watch = (await vintageWatch(token, seiko._id)).body.data;
    expect(watch.watch.vintage).toMatchObject({ year: 1978, grade: "very-good", boxAndPapers: "box", accuracy: "+8 s/day" });

    const tooMany = await api().post(`${ADMIN}/watches/${watch._id}/variants`).set(bearer(token)).send({ sku: "VS5-1978", price: 1850000, stock: 2 });
    expect(tooMany.status).toBe(400);
    expect(tooMany.body.message).toBe("A vintage watch is a single piece: stock can only be 0 or 1");

    const piece = await api().post(`${ADMIN}/watches/${watch._id}/variants`).set(bearer(token)).send({ sku: "VS5-1978", price: 1850000, stock: 1 });
    expect(piece.body.data.variants[0]).toMatchObject({ stock: 1, lowStockThreshold: 0 });
    const second = await api().post(`${ADMIN}/watches/${watch._id}/variants`).set(bearer(token)).send({ sku: "VS5-1978-B", price: 1850000, stock: 1 });
    expect(second.status).toBe(400);

    // Taken off sale by hand (stock 0, no sale): "Off sale", not "Sold"; a sale in the ledger makes it Sold.
    const pieceId = piece.body.data.variants[0]._id;
    await api().put(`${ADMIN}/variants/${pieceId}`).set(bearer(token)).send({ stock: 0 });
    const listed = async () => (await api().get(`${ADMIN}/watches`).set(bearer(token))).body.data.find((item) => item._id === watch._id);
    expect(await listed()).toMatchObject({ stock: 0, sold: false });
    expect((await api().get(`${ADMIN}/watches/${watch._id}`).set(bearer(token))).body.data.variants[0].sold).toBe(false);
    await InventoryTransaction.create({ variantId: pieceId, type: "sale", quantity: -1, previousStock: 1, newStock: 0, reason: "Order WS-TEST" });
    expect(await listed()).toMatchObject({ stock: 0, sold: true });
    expect((await api().get(`${ADMIN}/watches/${watch._id}`).set(bearer(token))).body.data.variants[0].sold).toBe(true);

    // A partial edit of the report keeps the rest of it.
    const edited = await api().put(`${ADMIN}/watches/${watch._id}`).set(bearer(token)).send({ watch: { vintage: { grade: "excellent" }, caseThicknessMm: 11 } });
    expect(edited.body.data.watch).toMatchObject({ caseSizeMm: 37, caseThicknessMm: 11, vintage: { grade: "excellent", year: 1978, accuracy: "+8 s/day" } });
  });

  it("checks the details", async () => {
    const { token } = await createAdmin();
    const res = await api()
      .post(`${ADMIN}/watches`)
      .set(bearer(token))
      .send({ name: "X", slug: "x", description: "d", images: [], condition: "old", watch: { gender: "kids", movement: "steam", caseSizeMm: 5, strapMaterial: "wood" } });
    expect(res.status).toBe(400);
    const fields = res.body.errors.map((error) => error.field);
    expect(fields).toEqual(expect.arrayContaining(["images", "condition", "watch.makerId", "watch.gender", "watch.movement", "watch.caseSizeMm", "watch.strapMaterial"]));

    const fake = await newWatch(token, "64b7f0c2a1b2c3d4e5f60718");
    expect(fake.status).toBe(400);
    expect(fake.body.message).toBe("Choose a valid brand");
  });

  it("is for catalogue staff only and logs changes", async () => {
    const support = await createUser({ role: "support" });
    expect((await api().get(`${ADMIN}/watches`).set(bearer(support.token))).status).toBe(403);
    expect((await api().get(`${ADMIN}/watches`)).status).toBe(401);

    const ops = await createUser({ role: "operations", name: "Ravi Kumar" });
    const titan = (await maker(ops.token)).body.data;
    await new Promise((resolve) => setTimeout(resolve, 200));
    await ActivityLog.deleteMany({});
    await newWatch(ops.token, titan._id);
    let entries = [];
    for (let tries = 0; tries < 40 && !entries.length; tries += 1) {
      await new Promise((resolve) => setTimeout(resolve, 25));
      entries = await ActivityLog.find().lean();
    }
    expect(entries[0]).toMatchObject({ action: "watch.create", summary: "Created watch Titan Neo Splash Blue", actorName: "Ravi Kumar" });
  });
});

describe("straps and watches stay apart", () => {
  const withWatch = async () => {
    const shop = await seedShop();
    const { token } = await createAdmin();
    const titan = (await maker(token)).body.data;
    const lug20 = await LugWidth.findOne({ value: 20 });
    const watch = (await newWatch(token, titan._id, { name: "Classic Tan Chronograph", slug: "classic-tan-chronograph" })).body.data;
    await api().put(`${ADMIN}/watches/${watch._id}`).set(bearer(token)).send({ watch: { lugWidthId: lug20._id } });
    await api().post(`${ADMIN}/watches/${watch._id}/variants`).set(bearer(token)).send({ sku: "CTC-TAN", dialColour: "white", price: 499900, stock: 3 });
    return { ...shop, token, watch, lug20 };
  };

  it("keeps watches out of the strap shop, search, suggestions, Find My Strap and the sitemap", async () => {
    const { watch } = await withWatch();

    const shop = await api().get("/api/products");
    expect(shop.body.data.map((item) => item.name)).toEqual(["Classic Tan"]);
    expect((await api().get("/api/products").query({ search: "classic tan" })).body.data.map((item) => item.name)).toEqual(["Classic Tan"]);
    expect((await api().get("/api/products").query({ search: "chronograph" })).body.data).toEqual([]);
    expect((await api().get("/api/products").query({ lugWidth: "20mm" })).body.data.map((item) => item.name)).toEqual(["Classic Tan"]);

    const suggest = await api().get("/api/search/suggest").query({ q: "classic" });
    expect(suggest.body.data.products.map((item) => item.name)).toEqual(["Classic Tan"]);

    const sitemap = await api().get("/sitemap.xml");
    expect(sitemap.text).toContain("/products/classic-tan<");
    // A watch's address is its Watch Reborn page, never a strap page.
    expect(sitemap.text).not.toContain(`/products/${watch.slug}`);
  });

  it("refuses to edit a watch through the strap screens, and a strap through Watch Reborn", async () => {
    const { token, watch, product } = await withWatch();
    const strapPut = await api().put(`/api/products/${watch._id}`).set(bearer(token)).send({ name: "Renamed" });
    expect(strapPut.status).toBe(400);
    expect(strapPut.body.message).toBe("This product is a watch: edit it in Watch Reborn");

    const strapVariant = await api()
      .post("/api/product-variants")
      .set(bearer(token))
      .send({ productId: watch._id, sku: "X-1", price: 100000, lugWidthId: (await LugWidth.findOne())._id });
    expect(strapVariant.status).toBe(400);

    const watchVariant = await ProductVariant.findOne({ productKind: "watch" });
    const viaStrap = await api().put(`/api/product-variants/${watchVariant._id}`).set(bearer(token)).send({ price: 1 });
    expect(viaStrap.status).toBe(400);

    expect((await api().get(`${ADMIN}/watches/${product._id}`).set(bearer(token))).status).toBe(404);
    const strapVariantId = (await ProductVariant.findOne({ productId: product._id }))._id;
    expect((await api().put(`${ADMIN}/variants/${strapVariantId}`).set(bearer(token)).send({ price: 100000 })).status).toBe(404);
  });

  it("never sets up a strap set with a watch in it", async () => {
    const { token, watch, product } = await withWatch();
    const res = await api()
      .post("/api/bundles")
      .set(bearer(token))
      .send({ name: "Mixed", slug: "mixed", productIds: [product._id, watch._id], price: 100000 });
    expect(res.status).toBe(400);
    expect(res.body.message).toBe("A strap in the set was not found");
  });

  it("treats products saved before M11 (no kind) as straps", async () => {
    const { product } = await seedShop();
    await Product.collection.updateOne({ _id: product._id }, { $unset: { kind: "" } });
    await ProductVariant.collection.updateMany({ productId: product._id }, { $unset: { productKind: "" } });
    expect((await api().get("/api/products")).body.data.map((item) => item.name)).toEqual(["Classic Tan"]);
  });
});
