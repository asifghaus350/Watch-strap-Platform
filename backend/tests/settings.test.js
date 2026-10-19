const { db, api, bearer, createUser, createAdmin } = require("./helpers");
const { seedShop } = require("./shopFixtures");
const Product = require("../src/models/Product");
const storeDefaults = require("../src/config/storeDefaults");
const { HOMEPAGE_SECTION_TYPES } = require("../src/constants/enums");

beforeAll(db.connect);
afterEach(db.clear);
afterAll(db.disconnect);

const saveSettings = async (body) => {
  const { token } = await createAdmin();
  return api().put("/api/settings").set(bearer(token)).send(body);
};

const sections = () => storeDefaults.homepageSections.map(({ type, title, eyebrow, isVisible, limit }) => ({ type, title, eyebrow, isVisible, ...(limit ? { limit } : {}) }));

describe("hero photo", () => {
  it("keeps a photo on the hero only, and only an uploaded or https one", async () => {
    const withHero = (image, type = "hero") => sections().map((section) => (section.type === type ? { ...section, image } : section));

    expect((await api().get("/api/settings")).body.data.homepageSections.find((section) => section.type === "hero").image).toBe("");
    const saved = await saveSettings({ homepageSections: withHero("https://images.example.com/hero.webp") });
    expect(saved.status).toBe(200);
    expect(saved.body.data.homepageSections.find((section) => section.type === "hero").image).toBe("https://images.example.com/hero.webp");

    expect((await saveSettings({ homepageSections: withHero("javascript:alert(1)") })).status).toBe(400);
    const other = sections().find((section) => section.type !== "hero").type;
    expect((await saveSettings({ homepageSections: withHero("https://images.example.com/x.webp", other) })).status).toBe(400);
  });
});

describe("store settings", () => {
  it("are public and start from the defaults", async () => {
    const res = await api().get("/api/settings");

    expect(res.status).toBe(200);
    expect(res.body.data).toMatchObject({
      storeName: "Watch Strap Co.",
      supportEmail: "support@watchstrap.local",
      freeShippingThreshold: 199900,
      shippingFee: 9900,
      newArrivalDays: 30,
      announcement: { isVisible: true },
    });
    expect(res.body.data.homepageSections.map((section) => section.type)).toEqual(HOMEPAGE_SECTION_TYPES);
    expect(res.body.data.homepageSections.map((section) => section.order)).toEqual(HOMEPAGE_SECTION_TYPES.map((_, i) => i));
    expect(res.body.data).not.toHaveProperty("updatedBy");
  });

  it("can only be changed by an admin", async () => {
    const { token } = await createUser();

    expect((await api().put("/api/settings").send({ storeName: "Mine" })).status).toBe(401);
    expect((await api().put("/api/settings").set(bearer(token)).send({ storeName: "Mine" })).status).toBe(403);
  });

  it("saves a partial update and merges nested groups", async () => {
    const res = await saveSettings({
      supportPhone: "+91 98450 12345",
      whatsappNumber: "+91 98450-12345",
      businessHours: "10 AM to 8 PM, every day",
      announcement: { isVisible: false },
      social: { instagram: "https://instagram.com/watchstrapco" },
    });

    expect(res.status).toBe(200);
    expect(res.body.data).toMatchObject({
      storeName: "Watch Strap Co.",
      supportPhone: "+91 98450 12345",
      whatsappNumber: "9845012345",
      businessHours: "10 AM to 8 PM, every day",
      announcement: { isVisible: false, messages: storeDefaults.announcement.messages },
      social: { instagram: "https://instagram.com/watchstrapco", facebook: "", x: "" },
    });

    const again = await api().get("/api/settings");
    expect(again.body.data.announcement.isVisible).toBe(false);
    expect(again.body.data.updatedAt).toEqual(expect.any(String));
  });

  it("reorders and hides homepage sections", async () => {
    const list = sections();
    const [hero, strapTypes, ...rest] = list;
    const res = await saveSettings({
      homepageSections: [hero, ...rest, { ...strapTypes, isVisible: false, title: "Shop by material" }],
    });

    expect(res.status).toBe(200);
    const saved = res.body.data.homepageSections;
    expect(saved.at(-1)).toMatchObject({ type: "strap_types", isVisible: false, title: "Shop by material", order: 10 });
    expect(saved.map((section) => section.order)).toEqual([0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10]);
    expect(saved.find((section) => section.type === "best_sellers").limit).toBe(4);
  });

  it.each([
    [{ supportEmail: "not-an-email" }, "supportEmail"],
    [{ shippingFee: -100 }, "shippingFee"],
    [{ freeShippingThreshold: 1999.5 }, "freeShippingThreshold"],
    [{ newArrivalDays: 0 }, "newArrivalDays"],
    [{ announcement: { messages: ["a", "b", "c", "d"] } }, "announcement.messages"],
    [{ social: { facebook: "http://facebook.com/x" } }, "social.facebook"],
    [{ whatsappNumber: "12345" }, "whatsappNumber"],
    [{ social: { x: "x.com/watchstrap" } }, "social.x"],
    [{ homepageSections: sections().slice(1) }, "homepageSections"],
    [{ homepageSections: [...sections().slice(1), sections()[1]] }, "homepageSections"],
    [{ homepageSections: sections().map((s) => (s.type === "hero" ? { ...s, limit: 8 } : s)) }, "homepageSections[0].limit"],
  ])("rejects %j", async (body, field) => {
    const res = await saveSettings(body);

    expect(res.status).toBe(400);
    expect(res.body.errors.map((error) => error.field)).toContain(field);
  });
});

describe("store settings drive the store", () => {
  it("prices delivery with the saved shipping rules", async () => {
    const { tan, black } = await seedShop();
    const preview = () => api().post("/api/cart/preview").send({ items: [{ variantId: tan._id, quantity: 1 }] });

    expect((await preview()).body.data.summary).toMatchObject({ subtotal: 99900, shipping: 9900, freeShippingThreshold: 199900 });

    await saveSettings({ freeShippingThreshold: 99900, shippingFee: 4900 });
    expect((await preview()).body.data.summary).toMatchObject({ shipping: 0, total: 99900, freeShippingThreshold: 99900 });

    const blackOnly = await api().post("/api/cart/preview").send({ items: [{ variantId: black._id, quantity: 1 }] });
    expect(blackOnly.body.data.summary.shipping).toBe(0);
    expect(blackOnly.body.data).not.toHaveProperty("rules");
  });

  it("uses newArrivalDays for the new-arrivals filter", async () => {
    const { product } = await seedShop();
    await Product.collection.updateOne({ _id: product._id }, { $set: { createdAt: new Date(Date.now() - 10 * 86400000) } });
    const newArrivals = async () => (await api().get("/api/products?newArrival=true")).body.meta.total;

    expect(await newArrivals()).toBe(1);
    await saveSettings({ newArrivalDays: 7 });
    expect(await newArrivals()).toBe(0);
  });
});
