const { db, api, bearer, createAdmin } = require("./helpers");
const Bundle = require("../src/models/Bundle");
const Category = require("../src/models/Category");
const LugWidth = require("../src/models/LugWidth");
const Product = require("../src/models/Product");
const ProductVariant = require("../src/models/ProductVariant");
const WatchBrand = require("../src/models/WatchBrand");
const WatchModel = require("../src/models/WatchModel");
const WatchSeries = require("../src/models/WatchSeries");
const WatchSize = require("../src/models/WatchSize");

beforeAll(db.connect);
afterAll(db.disconnect);

const ORANGE = "https://example.com/diver-orange.jpg";
let f;

beforeAll(async () => {
  const rubber = await Category.create({ name: "Rubber", slug: "rubber", type: "strapType" });
  const lug22 = await LugWidth.create({ value: 22, unit: "mm", label: "22mm" });
  const seiko = await WatchBrand.create({ name: "Seiko", slug: "seiko", type: "traditional" });
  const prospex = await WatchSeries.create({ brandId: seiko._id, name: "Prospex", slug: "prospex" });
  const turtle = await WatchModel.create({ seriesId: prospex._id, name: "Turtle", slug: "turtle" });
  await WatchSize.create({ modelId: turtle._id, label: "45mm", lugWidthId: lug22._id });
  const { token } = await createAdmin();
  f = { rubber, lug22, token };
});

describe("Strap photos kept on the colours only", () => {
  it("saves a strap with no product photo and shows its first colour photo everywhere", async () => {
    const created = await api()
      .post("/api/products")
      .set(bearer(f.token))
      .send({ name: "Diver FKM", slug: "diver-fkm", description: "FKM rubber", categoryIds: [String(f.rubber._id)], images: [] });
    expect(created.status).toBe(201);
    const product = await Product.findById(created.body.data._id);
    expect(product.images).toEqual([]);

    // Leaving the field out on an update is fine too.
    expect((await api().put(`/api/products/${product._id}`).set(bearer(f.token)).send({ name: "Diver FKM Rubber" })).status).toBe(200);

    const [black, orange] = await ProductVariant.create([
      { productId: product._id, sku: "DFK-22-BLACK", price: 299900, stock: 0, lugWidthId: f.lug22._id },
      { productId: product._id, sku: "DFK-22-ORANGE", price: 299900, stock: 4, lugWidthId: f.lug22._id, images: [ORANGE] },
    ]);
    await Product.updateOne({ _id: product._id }, { minPrice: 299900, maxPrice: 299900 });

    const shop = await api().get("/api/products");
    expect(shop.body.data.find((item) => item.slug === "diver-fkm").image).toBe(ORANGE);

    const finder = await api().get("/api/compatibility/search?brand=seiko&series=prospex&model=turtle&size=45mm");
    expect(finder.status).toBe(200);
    expect(finder.body.data.items.find((item) => item.slug === "diver-fkm").image).toBe(ORANGE);

    const suggest = await api().get("/api/search/suggest?q=diver");
    expect(suggest.body.data.products[0].image).toBe(ORANGE);

    const partner = await Product.create({ name: "Classic Leather", slug: "classic-leather", description: "Leather", categoryIds: [f.rubber._id], images: ["https://example.com/leather.jpg"], minPrice: 199900 });
    await ProductVariant.create({ productId: partner._id, sku: "CL-22", price: 199900, stock: 3, lugWidthId: f.lug22._id });
    await Bundle.create({ name: "Diver pair", slug: "diver-pair", description: "Two straps", productIds: [product._id, partner._id], price: 399900 });
    const sets = await api().get("/api/bundles");
    const cards = sets.body.data[0].products;
    expect(cards.find((item) => item.slug === "diver-fkm").image).toBe(ORANGE);
    expect(cards.find((item) => item.slug === "classic-leather").image).toBe("https://example.com/leather.jpg");
    const set = await api().get("/api/bundles/slug/diver-pair");
    expect(set.body.data.products.find((item) => item.slug === "diver-fkm").image).toBe(ORANGE);

    expect(black.images).toEqual([]);
    expect(orange.images).toEqual([ORANGE]);
  });
});
