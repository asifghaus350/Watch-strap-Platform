const { db, api, bearer, createAdmin } = require("./helpers");
const Category = require("../src/models/Category");
const Collection = require("../src/models/Collection");
const Material = require("../src/models/Material");
const Color = require("../src/models/Color");
const LugWidth = require("../src/models/LugWidth");
const Product = require("../src/models/Product");
const ProductVariant = require("../src/models/ProductVariant");

beforeAll(db.connect);
afterAll(db.disconnect);

let adminToken;

const DAY = 24 * 60 * 60 * 1000;

beforeAll(async () => {
  ({ token: adminToken } = await createAdmin());

  const [leather, rubber, sailcloth] = await Category.create([
    { name: "Leather", slug: "leather", type: "strapType" },
    { name: "Rubber", slug: "rubber", type: "strapType" },
    { name: "Sailcloth", slug: "sailcloth", type: "strapType" },
  ]);
  const heritage = await Collection.create({ name: "Heritage", slug: "heritage" });
  const [fullGrain, fkm] = await Material.create([
    { name: "Full Grain", slug: "full-grain" },
    { name: "FKM Rubber", slug: "fkm" },
  ]);
  const [tan, black, navy] = await Color.create([
    { name: "Tan", slug: "tan" },
    { name: "Black", slug: "black" },
    { name: "Navy", slug: "navy" },
  ]);
  const [lug20, lug22] = await LugWidth.create([
    { value: 20, unit: "mm", label: "20mm" },
    { value: 22, unit: "mm", label: "22mm" },
  ]);

  const make = (name, category, extra = {}) =>
    Product.create({
      name,
      slug: name.toLowerCase().replace(/\s+/g, "-"),
      description: `${name} description`,
      categoryIds: [category._id],
      images: [`https://example.com/${name}.jpg`],
      ...extra,
    });

  const classic = await make("Classic Tan Leather", leather, { collectionIds: [heritage._id] });
  const sail = await make("Sailcloth Navy", sailcloth, { shortDescription: "Feels like soft leather" });
  const diver = await make("Diver Rubber", rubber, { soldCount: 20, ratingAvg: 4.8, ratingCount: 12 });
  const heritageOld = await make("Heritage Brown", leather, { isFeatured: true, ratingAvg: 4.2 });
  const hidden = await make("Hidden Strap", leather, { isActive: false });
  await make("No Variants Yet", leather);

  // Fixed creation times, so "newest first" never depends on two products
  // landing in the same millisecond. Heritage Brown is outside the 30-day
  // new-arrival window.
  const ages = [
    [classic, 3 * 60 * 1000],
    [sail, 2 * 60 * 1000],
    [diver, 60 * 1000],
    [heritageOld, 90 * DAY],
  ];
  for (const [product, age] of ages) {
    await Product.collection.updateOne({ _id: product._id }, { $set: { createdAt: new Date(Date.now() - age) } });
  }

  await ProductVariant.create([
    { productId: classic._id, sku: "CT-20-TAN", price: 249900, stock: 5, lugWidthId: lug20._id, colorId: tan._id, materialId: fullGrain._id },
    { productId: classic._id, sku: "CT-22-BLK", price: 199900, compareAtPrice: 249900, stock: 0, lugWidthId: lug22._id, colorId: black._id, materialId: fullGrain._id },
    { productId: sail._id, sku: "SN-20", price: 229900, stock: 4, lugWidthId: lug20._id, colorId: navy._id },
    { productId: diver._id, sku: "DV-22", price: 299900, stock: 3, lugWidthId: lug22._id, colorId: black._id, materialId: fkm._id },
    { productId: heritageOld._id, sku: "HB-20", price: 279900, stock: 2, lugWidthId: lug20._id },
    { productId: hidden._id, sku: "HD-20", price: 99900, stock: 9, lugWidthId: lug20._id },
  ]);
});

const list = (query = "", token) => {
  const req = api().get(`/api/products?${query}`);
  return token ? req.set(bearer(token)) : req;
};

const slugs = (res) => res.body.data.map((product) => product.slug);

describe("GET /api/products — listing", () => {
  it("lists active products that have an active variant, newest first, with meta", async () => {
    const res = await list();

    expect(res.status).toBe(200);
    expect(slugs(res)).toEqual(["diver-rubber", "sailcloth-navy", "classic-tan-leather", "heritage-brown"]);
    expect(res.body.meta).toEqual({ page: 1, limit: 10, total: 4, totalPages: 1 });
  });

  it("returns listing cards with derived fields", async () => {
    const res = await list("search=classic");
    const [card] = res.body.data;

    expect(card).toMatchObject({
      name: "Classic Tan Leather",
      image: "https://example.com/Classic Tan Leather.jpg",
      fromPrice: 199900,
      variantCount: 2,
      inStock: true,
      onSale: true,
      isNewArrival: true,
    });
    expect(card.description).toBeUndefined();
  });

  it("paginates", async () => {
    const res = await list("limit=3&page=2");

    expect(slugs(res)).toEqual(["heritage-brown"]);
    expect(res.body.meta).toEqual({ page: 2, limit: 3, total: 4, totalPages: 2 });
  });
});

describe("search", () => {
  it("ranks name matches above description matches above category matches", async () => {
    const res = await list("search=leather");

    expect(slugs(res)).toEqual(["classic-tan-leather", "sailcloth-navy", "heritage-brown"]);
  });

  it("finds products by SKU, material name and collection name", async () => {
    expect(slugs(await list("search=dv-22"))).toEqual(["diver-rubber"]);
    expect(slugs(await list("search=fkm"))).toEqual(["diver-rubber"]);
    expect(slugs(await list("search=heritage&sort=newest"))).toEqual([
      "classic-tan-leather",
      "heritage-brown",
    ]);
  });

  it("matches every word in any order, at the start of a word, plurals included (C39)", async () => {
    expect(slugs(await list("search=leather%20tan"))).toEqual(["classic-tan-leather"]);
    expect(slugs(await list("search=fkm%20diver"))).toEqual(["diver-rubber"]);
    expect(slugs(await list("search=Leathers"))).toEqual(["classic-tan-leather", "sailcloth-navy", "heritage-brown"]);
    // "ber" is inside "Rubber" but starts no word.
    expect(slugs(await list("search=ber"))).toEqual([]);
    expect(slugs(await list("search=leat"))).toEqual(["classic-tan-leather", "sailcloth-navy", "heritage-brown"]);
  });

  it("corrects a misspelt search and says so (C39)", async () => {
    const res = await list("search=lether");
    expect(slugs(res)).toEqual(["classic-tan-leather", "sailcloth-navy", "heritage-brown"]);
    expect(res.body.meta.didYouMean).toBe("leather");

    const fine = await list("search=leather");
    expect(fine.body.meta.didYouMean).toBeUndefined();
    const hopeless = await list("search=zzzzzz");
    expect(hopeless.body.data).toEqual([]);
    expect(hopeless.body.meta.didYouMean).toBeUndefined();
  });

  it("puts the better seller first when two match as well (C39)", async () => {
    const rubber = await list("search=black");
    expect(slugs(rubber)).toEqual(["diver-rubber", "classic-tan-leather"]);
  });

  it("treats regex characters in the search as plain text", async () => {
    const res = await list(`search=${encodeURIComponent(".*")}`);

    expect(res.status).toBe(200);
    expect(res.body.data).toEqual([]);
  });
});

describe("filters", () => {
  it.each([
    ["category=rubber", ["diver-rubber"]],
    ["collection=heritage", ["classic-tan-leather"]],
    ["material=fkm", ["diver-rubber"]],
    ["color=navy", ["sailcloth-navy"]],
    ["lugWidth=22mm", ["diver-rubber", "classic-tan-leather"]],
    ["minPrice=2600", ["diver-rubber", "heritage-brown"]],
    ["maxPrice=2000", ["classic-tan-leather"]],
    ["onSale=true", ["classic-tan-leather"]],
    ["newArrival=true", ["diver-rubber", "sailcloth-navy", "classic-tan-leather"]],
    ["bestSeller=true", ["diver-rubber"]],
    ["featured=true", ["heritage-brown"]],
    ["minRating=4.5", ["diver-rubber"]],
  ])("%s", async (query, expected) => {
    expect(slugs(await list(query))).toEqual(expected);
  });

  it("requires one variant to satisfy every variant filter", async () => {
    // Classic has a tan 20mm and a black 22mm variant, but no tan 22mm.
    expect(slugs(await list("color=tan&lugWidth=22"))).toEqual([]);
    expect(slugs(await list("color=tan&lugWidth=20"))).toEqual(["classic-tan-leather"]);
  });

  it("prices cards from the matching variants", async () => {
    const res = await list("search=classic&minPrice=2400");

    expect(res.body.data[0].fromPrice).toBe(249900);
  });

  it("drops out-of-stock variants with inStock=true", async () => {
    const res = await list("search=classic&inStock=true");

    expect(res.body.data[0]).toMatchObject({ variantCount: 1, onSale: false });
  });
});

describe("sorting", () => {
  it.each([
    ["price_asc", ["classic-tan-leather", "sailcloth-navy", "heritage-brown", "diver-rubber"]],
    ["price_desc", ["diver-rubber", "heritage-brown", "sailcloth-navy", "classic-tan-leather"]],
    ["oldest", ["heritage-brown", "classic-tan-leather", "sailcloth-navy", "diver-rubber"]],
    ["best_selling", ["diver-rubber"]],
    ["top_rated", ["diver-rubber", "heritage-brown"]],
    ["featured", ["heritage-brown"]],
  ])("sort=%s", async (sort, expectedStart) => {
    const res = await list(`sort=${sort}`);
    expect(slugs(res).slice(0, expectedStart.length)).toEqual(expectedStart);
  });
});

describe("admin view and errors", () => {
  it("shows inactive products and products without variants to admins only", async () => {
    const admin = await list("includeInactive=true", adminToken);
    expect(slugs(admin)).toEqual(expect.arrayContaining(["hidden-strap", "no-variants-yet"]));
    expect(admin.body.data.find((p) => p.slug === "hidden-strap").isActive).toBe(false);

    const publicView = await list("includeInactive=true");
    expect(slugs(publicView)).not.toContain("hidden-strap");
  });

  it.each([
    ["category=watches", 404],
    ["sort=cheapest", 400],
    ["limit=51", 400],
    ["minPrice=3000&maxPrice=1000", 400],
    ["onSale=yes", 400],
  ])("rejects %s with %i", async (query, status) => {
    expect((await list(query)).status).toBe(status);
  });
});

describe("GET /api/products/slug/:slug", () => {
  it("returns the product with its active variants, cheapest first", async () => {
    const res = await api().get("/api/products/slug/classic-tan-leather");

    expect(res.status).toBe(200);
    expect(res.body.data.variants.map((v) => v.sku)).toEqual(["CT-22-BLK", "CT-20-TAN"]);
    expect(res.body.data.variants[0].lugWidthId.label).toBe("22mm");
    expect(res.body.data.variants[0].colorId.slug).toBe("black");
  });
});
