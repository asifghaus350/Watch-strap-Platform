const mongoose = require("mongoose");
const { db } = require("./helpers");
const { standardFamilies, proprietaryFamilies } = require("../seed/data/products");
const strapDescriptions = require("../seed/data/strapDescriptions");
const { DEMO_LINE, strapDescription, watchDescription } = require("../seed/productDescriptions");
const { migrations } = require("../seed/migrate");

beforeAll(db.connect);
afterEach(db.clear);
afterAll(db.disconnect);

const slugOf = (name) => name.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/(^-|-$)/g, "");

describe("demo product descriptions", () => {
  it("has a written description for every seed strap, with no demo wording", () => {
    for (const family of [...standardFamilies, ...proprietaryFamilies]) {
      expect(strapDescriptions[slugOf(family.name)]).toEqual(expect.any(String));
    }
    for (const text of Object.values(strapDescriptions)) {
      expect(text).not.toMatch(/demo|seed|lorem/i);
    }
    expect(strapDescription({ slug: "new-strap", name: "New Strap" }, "FKM Rubber")).toBe(
      "New Strap, a FKM Rubber strap. It fits watches with standard spring bars and closes with a pin buckle."
    );
  });

  it("builds a watch description from its specs only", () => {
    expect(
      watchDescription(
        { condition: "new", watch: { caseSizeMm: 45, movement: "quartz", caseMaterial: "resin", strapMaterial: "resin", functions: ["alarm", "gmt"], waterResistanceM: 200, warrantyMonths: 24 } },
        "Casio"
      )
    ).toBe("A 45 mm quartz watch from Casio with a resin case on a resin strap. Features: alarm, GMT / dual time. Water resistant to 200 m. New, with a 24-month warranty.");
    expect(watchDescription({ condition: "new", watch: { caseSizeMm: 43, movement: "automatic", strapMaterial: "metal", glass: "sapphire" } }, "Titan")).toBe(
      "A 43 mm automatic watch from Titan on a metal bracelet. The crystal is sapphire, which resists scratches. New and unworn."
    );
    expect(watchDescription({ condition: "vintage", watch: { caseSizeMm: 35, movement: "hand-wound", vintage: { decade: "1970s" } } }, "HMT")).toBe(
      "A pre-owned 35 mm hand-wound watch from HMT, from the 1970s. There is only one of this piece; its condition is described in the vintage report on this page."
    );
  });

  it("db:migrate replaces only descriptions that still hold the demo line", async () => {
    const { db: raw } = mongoose.connection;
    const [maker, material] = [new mongoose.Types.ObjectId(), new mongoose.Types.ObjectId()];
    await raw.collection("watchmakers").insertOne({ _id: maker, name: "Titan" });
    await raw.collection("materials").insertOne({ _id: material, name: "Suede" });
    const strap = new mongoose.Types.ObjectId();
    await raw.collection("products").insertMany([
      { _id: strap, slug: "vintage-suede", name: "Vintage Suede", description: "Vintage Suede in grey. Demo product created by the seed script for local development." },
      { slug: "my-strap", name: "My Strap", description: "Written by the owner." },
      { slug: "w", name: "W", kind: "watch", condition: "new", description: "W: a watch. Demo product created by the seed script for local development.", watch: { makerId: maker, caseSizeMm: 40, movement: "quartz", strapMaterial: "leather" } },
    ]);
    await raw.collection("productvariants").insertOne({ productId: strap, materialId: material });

    const step = migrations.find((migration) => migration.name === "Product descriptions without the demo line");
    expect(await step.up(raw)).toBe("2 product(s) updated");

    const bySlug = async (slug) => (await raw.collection("products").findOne({ slug })).description;
    expect(await bySlug("vintage-suede")).toBe(strapDescriptions["vintage-suede"]);
    expect(await bySlug("my-strap")).toBe("Written by the owner.");
    expect(await bySlug("w")).toBe("A 40 mm quartz watch from Titan on a leather strap. New and unworn.");
    expect(await raw.collection("products").countDocuments({ description: DEMO_LINE })).toBe(0);
    expect(await step.up(raw)).toBe("0 product(s) updated");
  });
});
