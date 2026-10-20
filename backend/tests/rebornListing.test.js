const { db, api, bearer, createUser, createAdmin } = require("./helpers");
const { seedShop } = require("./shopFixtures");
const Product = require("../src/models/Product");
const ProductVariant = require("../src/models/ProductVariant");
const WatchMaker = require("../src/models/WatchMaker");
const InventoryTransaction = require("../src/models/InventoryTransaction");
const PromoTile = require("../src/models/PromoTile");
const ActivityLog = require("../src/models/ActivityLog");

beforeAll(db.connect);
afterEach(db.clear);
afterAll(db.disconnect);

const DAY = 24 * 60 * 60 * 1000;
let counter = 0;

const addWatch = async (maker, { name, condition = "new", watch = {}, variants, isActive = true, ...fields }) => {
  counter += 1;
  const product = await Product.create({
    kind: "watch",
    condition,
    name,
    slug: name.toLowerCase().replace(/[^a-z0-9]+/g, "-"),
    description: `${name} description`,
    images: [`https://example.com/${counter}.png`],
    categoryIds: [],
    isActive,
    ...fields,
    watch: {
      makerId: maker._id,
      gender: "men",
      movement: "quartz",
      caseSizeMm: 40,
      strapMaterial: "metal",
      ...watch,
      vintage: condition === "vintage" ? { grade: "good", ...(watch.vintage || {}) } : null,
    },
  });
  const created = [];
  for (const [index, variant] of variants.entries()) {
    created.push(
      await ProductVariant.create({ productId: product._id, productKind: "watch", sku: `W${counter}-${index}`, lowStockThreshold: 0, ...variant })
    );
  }
  return { product, variants: created };
};

/** A vintage piece that went to stock 0 this many days ago (as the ledger records it). */
const soldDaysAgo = (variant, days) =>
  InventoryTransaction.collection.insertOne({
    variantId: variant._id,
    type: "sale",
    quantity: -1,
    previousStock: 1,
    newStock: 0,
    reason: "Sold",
    createdAt: new Date(Date.now() - days * DAY),
  });

/**
 * Titan (authorised): Neo (men, blue 5,495 / MRP 5,995 and black 5,295 out
 * of stock), Raga (women, rose gold 2,195 / MRP 2,495, one left), and a
 * hidden one. Casio: A168 (unisex, digital, silver 3,995). HMT vintage: a
 * 1970s Janata on sale, a Pilot sold 10 days ago, a Kohinoor sold 40 days
 * ago. Plus the strap shop.
 */
const catalogue = async () => {
  await seedShop();
  const [titan, casio, hmt] = await WatchMaker.create([
    { name: "Titan", slug: "titan", isAuthorised: true, sortOrder: 1 },
    { name: "Casio", slug: "casio", isAuthorised: true, sortOrder: 2 },
    { name: "HMT", slug: "hmt", isAuthorised: false, sortOrder: 3 },
  ]);

  const neo = await addWatch(titan, {
    name: "Titan Neo Splash",
    watch: { caseSizeMm: 42, occasions: ["casual", "sports"], collectionName: "Neo", referenceNumber: "1730KM01", displayType: "analog" },
    variants: [
      { dialColour: "blue", price: 549500, compareAtPrice: 599500, stock: 4 },
      { dialColour: "black", price: 529500, stock: 0 },
    ],
  });
  const raga = await addWatch(titan, {
    name: "Titan Raga Rose",
    watch: { gender: "women", caseSizeMm: 28, occasions: ["party"], collectionName: "Raga", displayType: "analog" },
    variants: [{ dialColour: "rose-gold", price: 219500, compareAtPrice: 249500, stock: 1 }],
  });
  await addWatch(titan, { name: "Titan Hidden", isActive: false, variants: [{ dialColour: "blue", price: 100000, stock: 3 }] });
  const a168 = await addWatch(casio, {
    name: "Casio Vintage A168",
    isFeatured: true,
    watch: { gender: "unisex", caseSizeMm: 36, strapMaterial: "metal", strapColour: "Silver", displayType: "digital", functions: ["alarm", "stopwatch"] },
    variants: [{ dialColour: "silver", price: 399500, stock: 5 }],
  });
  const janata = await addWatch(hmt, {
    name: "1970s HMT Janata",
    condition: "vintage",
    watch: { movement: "hand-wound", caseSizeMm: 35, strapMaterial: "leather", vintage: { decade: "1970s", grade: "good", boxAndPapers: "none" } },
    variants: [{ dialColour: "white", price: 650000, stock: 1 }],
  });
  const pilot = await addWatch(hmt, {
    name: "1982 HMT Pilot",
    condition: "vintage",
    watch: { movement: "hand-wound", caseSizeMm: 35, strapMaterial: "leather", vintage: { year: 1982, grade: "very-good", boxAndPapers: "box" } },
    variants: [{ dialColour: "black", price: 950000, stock: 0 }],
  });
  await soldDaysAgo(pilot.variants[0], 10);
  const kohinoor = await addWatch(hmt, {
    name: "1990s HMT Kohinoor",
    condition: "vintage",
    watch: { movement: "hand-wound", caseSizeMm: 33, strapMaterial: "leather", vintage: { decade: "1990s", grade: "fair" } },
    variants: [{ dialColour: "silver", price: 420000, stock: 0 }],
  });
  await soldDaysAgo(kohinoor.variants[0], 40);

  return { titan, casio, hmt, neo, raga, a168, janata, pilot, kohinoor };
};

const list = (query = "") => api().get(`/api/reborn/watches${query}`);
const facet = (meta, key) => Object.fromEntries((meta.facets.find((item) => item.key === key)?.options || []).map((option) => [option.value, option.count]));
const names = (res) => res.body.data.map((watch) => watch.name);

describe("Watch Reborn listings (M11 Part 2)", () => {
  it("lists new watches with brand and type counts, never straps, hidden watches or inactive ones", async () => {
    await catalogue();
    const res = await list("?condition=new&sort=price_asc");
    expect(res.status).toBe(200);
    expect(names(res)).toEqual(["Titan Raga Rose", "Casio Vintage A168", "Titan Neo Splash"]);
    expect(res.body.meta).toMatchObject({ total: 3, page: 1, totalPages: 1, sort: "price_asc" });
    expect(facet(res.body.meta, "brand")).toEqual({ titan: 2, casio: 1 });
    // Type counts ignore the type filter itself: what you would get by ticking it.
    expect(facet(res.body.meta, "condition")).toEqual({ new: 3, vintage: 2 });
    expect(facet(res.body.meta, "gender")).toEqual({ men: 1, women: 1, unisex: 1 });

    const raga = res.body.data[0];
    expect(raga).toMatchObject({
      price: 219500,
      compareAtPrice: 249500,
      discountPercent: 12,
      priceVaries: false,
      maker: { name: "Titan", slug: "titan", isAuthorised: true },
      badge: { type: "few", label: "Only 1 left" },
      dialColours: ["rose-gold"],
      inStock: true,
      sold: false,
    });
    // The price shown is the cheapest dial colour in stock (blue), not the sold-out black.
    expect(res.body.data[2]).toMatchObject({ price: 549500, compareAtPrice: 599500, discountPercent: 8, priceVaries: true, dialColours: ["blue", "black"] });
  });

  it("narrows by each filter and counts every filter's options with the others applied", async () => {
    await catalogue();

    const titan = await list("?condition=new&brand=titan");
    expect(names(titan).sort()).toEqual(["Titan Neo Splash", "Titan Raga Rose"]);
    // Brand counts keep Casio (ticking it would add one); gender counts follow the brand.
    expect(facet(titan.body.meta, "brand")).toEqual({ titan: 2, casio: 1 });
    expect(facet(titan.body.meta, "gender")).toEqual({ men: 1, women: 1 });
    expect(titan.body.meta.facets.find((item) => item.key === "brand").options.find((option) => option.value === "titan").selected).toBe(true);

    const two = await list("?condition=new&brand=titan,casio&gender=women,unisex");
    expect(names(two).sort()).toEqual(["Casio Vintage A168", "Titan Raga Rose"]);

    expect(names(await list("?condition=new&price=5000-10000"))).toEqual(["Titan Neo Splash"]);
    expect(names(await list("?condition=new&dialSize=under-32"))).toEqual(["Titan Raga Rose"]);
    expect(names(await list("?condition=new&function=alarm"))).toEqual(["Casio Vintage A168"]);
    expect(names(await list("?condition=new&occasion=party"))).toEqual(["Titan Raga Rose"]);
    expect(names(await list("?condition=new&collection=neo"))).toEqual(["Titan Neo Splash"]);
    expect(names(await list("?condition=new&strapColour=silver"))).toEqual(["Casio Vintage A168"]);
    expect(names(await list("?condition=new&displayType=digital"))).toEqual(["Casio Vintage A168"]);

    // Discount is a threshold on the dial colour's own MRP: 12% passes 10%, 8% does not.
    const discount = await list("?condition=new&discount=10");
    expect(names(discount)).toEqual(["Titan Raga Rose"]);
    expect(facet(discount.body.meta, "discount")).toEqual({ 10: 1 });

    // Variant filters work per dial colour: black Neo is out of stock.
    const black = await list("?condition=new&dialColour=black");
    expect(black.body.data).toHaveLength(1);
    expect(black.body.data[0]).toMatchObject({ name: "Titan Neo Splash", price: 529500 });
    expect(black.body.data[0].variantId).toBeTruthy();
    expect((await list("?condition=new&dialColour=black&inStock=true")).body.data).toHaveLength(0);
    const colours = facet((await list("?condition=new&inStock=true")).body.meta, "dialColour");
    expect(colours).toEqual({ blue: 1, "rose-gold": 1, silver: 1 });

    const search = await list("?search=casio%20a168");
    expect(names(search)).toEqual(["Casio Vintage A168"]);
    expect(names(await list("?search=1730km01"))).toEqual(["Titan Neo Splash"]);
    expect((await list("?search=suede")).body.data).toHaveLength(0);
    // The words people search by: type, movement, display, dial colour.
    expect(names(await list("?search=digital"))).toEqual(["Casio Vintage A168"]);
    expect(names(await list("?search=titan%20blue"))).toEqual(["Titan Neo Splash"]);
    expect(names(await list("?search=vintage%20hmt&sort=price_asc"))).toEqual(["1970s HMT Janata", "1982 HMT Pilot"]);
  });

  it("lists vintage pieces: on sale first, a sold one as Sold for 30 days, then gone", async () => {
    await catalogue();
    const res = await list("?condition=vintage");
    expect(names(res)).toEqual(["1970s HMT Janata", "1982 HMT Pilot"]);
    expect(res.body.data[0]).toMatchObject({ inStock: true, vintage: { grade: "good", decade: "1970s", boxAndPapers: "none" } });
    expect(res.body.data[1]).toMatchObject({ sold: true, inStock: false, badge: { type: "sold", label: "Sold" }, vintage: { year: 1982, decade: "1980s" } });
    expect(facet(res.body.meta, "decade")).toEqual({ "1970s": 1, "1980s": 1 });
    expect(facet(res.body.meta, "grade")).toEqual({ good: 1, "very-good": 1 });
    expect(facet(res.body.meta, "boxAndPapers")).toEqual({ none: 1, box: 1 });

    expect(names(await list("?condition=vintage&inStock=true"))).toEqual(["1970s HMT Janata"]);
    expect(names(await list("?condition=vintage&grade=very-good"))).toEqual(["1982 HMT Pilot"]);
  });

  it("refuses unknown sorts and oversized pages", async () => {
    expect((await list("?sort=cheapest")).status).toBe(400);
    expect((await list("?limit=100")).status).toBe(400);
    expect((await list("?inStock=yes")).status).toBe(400);
  });

  it("gives one watch by its address, a sold piece marked sold, and never a strap", async () => {
    const { pilot } = await catalogue();
    const res = await api().get("/api/reborn/watches/titan-neo-splash");
    expect(res.status).toBe(200);
    expect(res.body.data).toMatchObject({ kind: "watch", condition: "new", maker: { name: "Titan" }, inStock: true, sold: false });
    expect(res.body.data.variants.map((variant) => variant.dialColour)).toEqual(["blue", "black"]);

    const sold = await api().get(`/api/reborn/watches/${pilot.product.slug}`);
    expect(sold.body.data).toMatchObject({ sold: true, inStock: false });

    const strap = await Product.findOne({ kind: { $ne: "watch" } }).lean();
    expect((await api().get(`/api/reborn/watches/${strap.slug}`)).status).toBe(404);
    expect((await api().get("/api/reborn/watches/titan-hidden")).status).toBe(404);
  });

  it("saves a watch to the wishlist as a watch", async () => {
    const { neo } = await catalogue();
    const { token } = await createUser();

    expect((await api().post(`/api/wishlist/${neo.product._id}`).set(bearer(token))).status).toBeLessThan(300);
    const list = (await api().get("/api/wishlist").set(bearer(token))).body.data;
    expect(list).toEqual([expect.objectContaining({ name: "Titan Neo Splash", slug: "titan-neo-splash", kind: "watch", condition: "new" })]);
  });

  it("builds the Watch Reborn home and brand pages", async () => {
    await catalogue();
    await PromoTile.create([
      { title: "Live tile", link: "/reborn/new", placement: "reborn-home", position: 1 },
      { title: "Later tile", link: "/reborn/new", placement: "reborn-home", startAt: new Date(Date.now() + DAY) },
      { title: "Listing tile", link: "/reborn/new", placement: "reborn-new" },
    ]);

    const home = await api().get("/api/reborn/home");
    expect(home.status).toBe(200);
    expect(home.body.data.counts).toEqual({ new: 3, vintage: 1 });
    expect(home.body.data.makers.map((maker) => [maker.slug, maker.counts])).toEqual([
      ["titan", { new: 2, vintage: 0 }],
      ["casio", { new: 1, vintage: 0 }],
      ["hmt", { new: 0, vintage: 1 }],
    ]);
    expect(home.body.data.newArrivals.map((watch) => watch.name).sort()).toEqual(["Casio Vintage A168", "Titan Neo Splash", "Titan Raga Rose"]);
    expect(home.body.data.vintagePicks.map((watch) => watch.name)).toEqual(["1970s HMT Janata"]);
    expect(home.body.data.tiles.map((tile) => tile.title)).toEqual(["Live tile"]);
    expect(home.body.data.cardImages).toEqual({ new: expect.stringMatching(/^https:/), vintage: expect.stringMatching(/^https:/) });
    // A brand tile shows its own photo, or else its newest watch's.
    await WatchMaker.updateOne({ slug: "casio" }, { tileImage: "https://images.example.com/casio-tile.webp" });
    await Product.updateOne({ slug: "titan-raga-rose" }, { images: ["https://images.example.com/raga.webp"] });
    const again = (await api().get("/api/reborn/home")).body.data;
    expect(again.makers.find((maker) => maker.slug === "casio").tileImage).toBe("https://images.example.com/casio-tile.webp");
    expect(again.makers.find((maker) => maker.slug === "titan").tileImage).toBe("https://images.example.com/raga.webp");

    // The admin's limit for a section caps its watches.
    const { token } = await createAdmin();
    const settings = (await api().get("/api/settings")).body.data;
    const rebornHomeSections = settings.rebornHomeSections.map(({ type, title, eyebrow, text, isVisible, limit, image }) => ({
      type,
      title,
      eyebrow,
      text,
      isVisible,
      ...(limit ? { limit: type === "new_arrivals" ? 4 : limit } : {}),
      ...(type === "hero" ? { image } : {}),
    }));
    expect((await api().put("/api/settings").set(bearer(token)).send({ rebornHomeSections })).status).toBe(200);
    expect((await api().get("/api/reborn/home")).body.data.newArrivals).toHaveLength(3);

    const brand = await api().get("/api/reborn/brands/hmt");
    expect(brand.body.data).toMatchObject({ name: "HMT", isAuthorised: false, counts: { new: 0, vintage: 1 } });
    expect((await api().get("/api/reborn/brands/rolex")).status).toBe(404);
    expect((await api().get("/api/reborn/brands")).body.data.map((maker) => maker.slug)).toEqual(["titan", "casio", "hmt"]);

    // Watch Reborn pages are in the sitemap, never at a strap address.
    const sitemap = (await api().get("/sitemap.xml")).text;
    expect(sitemap).toContain("/reborn/new</loc>");
    expect(sitemap).toContain("/reborn/watches</loc>");
    expect(sitemap).toContain("/reborn/brand/hmt</loc>");
    expect(sitemap).not.toContain("/products/titan-neo-splash");
    expect(sitemap).toContain("/reborn/watch/titan-neo-splash</loc>");
    expect(sitemap).not.toContain("/reborn/watch/titan-hidden<");
  });
});

describe("Promo tiles (M11 Part 2)", () => {
  it("lets catalogue staff manage tiles, shows only live ones, and logs the changes", async () => {
    const { token } = await createUser({ role: "operations" });
    const support = await createUser({ role: "support" });
    const send = (method, path, body) => api()[method](`/api/promo-tiles${path}`).set(bearer(token)).send(body);

    expect((await api().get("/api/promo-tiles/admin").set(bearer(support.token))).status).toBe(403);
    expect((await send("post", "/admin", { title: "Bad", link: "javascript:alert(1)", placement: "reborn-new" })).status).toBe(400);
    expect((await send("post", "/admin", { title: "Bad", link: "//evil.example", placement: "reborn-new" })).status).toBe(400);
    expect((await send("post", "/admin", { title: "No place", link: "/reborn" })).status).toBe(400);
    const backwards = await send("post", "/admin", { title: "Backwards", link: "/reborn", placement: "reborn-new", startAt: "2026-11-02", endAt: "2026-11-01" });
    expect(backwards.status).toBe(400);

    const created = await send("post", "/admin", { title: "Casio week", text: "Ten percent off G-Shock.", link: "/reborn/brand/casio", placement: "reborn-new", position: 2 });
    expect(created.status).toBe(201);
    expect(created.body.data).toMatchObject({ title: "Casio week", tone: "dark", linkLabel: "Shop now", isActive: true });
    const id = created.body.data._id;

    let live = await api().get("/api/promo-tiles?placement=reborn-new");
    expect(live.body.data.map((tile) => tile.title)).toEqual(["Casio week"]);
    expect((await api().get("/api/promo-tiles?placement=everywhere")).status).toBe(400);

    expect((await send("put", `/admin/${id}`, { position: 6, tone: "light" })).body.data).toMatchObject({ position: 6, tone: "light" });
    expect((await send("patch", `/admin/${id}/status`, { isActive: false })).status).toBe(200);
    live = await api().get("/api/promo-tiles?placement=reborn-new");
    expect(live.body.data).toHaveLength(0);
    expect((await send("get", "/admin?placement=reborn-new")).body.data).toHaveLength(1);

    expect((await send("delete", `/admin/${id}`)).status).toBe(200);
    expect(await PromoTile.countDocuments()).toBe(0);

    await new Promise((resolve) => setTimeout(resolve, 50));
    const actions = (await ActivityLog.find({ entityType: "promoTile" }).sort({ createdAt: 1 }).lean()).map((entry) => entry.action);
    expect(actions).toEqual(["promoTile.create", "promoTile.update", "promoTile.deactivate", "promoTile.delete"]);
  });

  it("only the admin side needs staff: the public list is open", async () => {
    const admin = await createAdmin();
    await api().post("/api/promo-tiles/admin").set(bearer(admin.token)).send({ title: "Vintage", link: "/reborn/vintage", placement: "reborn-vintage" });
    expect((await api().get("/api/promo-tiles?placement=reborn-vintage")).body.data).toHaveLength(1);
    expect((await api().get("/api/promo-tiles/admin")).status).toBe(401);
  });
});
