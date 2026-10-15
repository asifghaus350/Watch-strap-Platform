const { db, api, bearer, createAdmin } = require("./helpers");
const { seedShop } = require("./shopFixtures");
const BlogPost = require("../src/models/BlogPost");
const CmsPage = require("../src/models/CmsPage");
const WatchBrand = require("../src/models/WatchBrand");
const WatchSeries = require("../src/models/WatchSeries");
const WatchModel = require("../src/models/WatchModel");

beforeAll(db.connect);
afterEach(db.clear);
afterAll(db.disconnect);

const SITE = "https://watchstrap.example";
beforeEach(() => {
  process.env.APP_URL = SITE;
});
afterEach(() => {
  delete process.env.APP_URL;
});

const DAY = 24 * 60 * 60 * 1000;
const post = (fields) => BlogPost.create({ title: fields.slug, body: "Text", status: "published", publishedAt: new Date(Date.now() - DAY), ...fields });

describe("sitemap.xml and robots.txt (C37)", () => {
  it("lists the public pages a search engine should find, and nothing private or unpublished", async () => {
    await seedShop();
    await CmsPage.create({ title: "About", slug: "about", body: "Us", status: "published" });
    await CmsPage.create({ title: "Draft", slug: "draft-page", body: "Soon" });
    await post({ slug: "fit-guide" });
    await post({ slug: "next-week", publishedAt: new Date(Date.now() + 7 * DAY) });
    await post({ slug: "draft-post", status: "draft", publishedAt: null });
    const brand = await WatchBrand.create({ name: "Seiko", slug: "seiko", type: "traditional", compatibilityMode: "lugWidth" });
    const series = await WatchSeries.create({ brandId: brand._id, name: "Presage", slug: "presage" });
    await WatchModel.create({ seriesId: series._id, name: "Cocktail Time", slug: "cocktail-time" });

    const res = await api().get("/sitemap.xml");
    expect(res.status).toBe(200);
    expect(res.headers["content-type"]).toMatch(/application\/xml/);
    const locs = [...res.text.matchAll(/<loc>([^<]+)<\/loc>/g)].map((match) => match[1].replace(SITE, ""));

    expect(locs).toEqual(
      expect.arrayContaining([
        "/",
        "/shop",
        "/find-my-strap",
        "/lug-width-guide",
        "/shop?category=leather",
        "/products/classic-tan",
        "/watches/seiko",
        "/watches/seiko/presage",
        "/watches/seiko/presage/cocktail-time",
        "/pages/about",
        "/blog/fit-guide",
      ])
    );
    expect(locs).not.toEqual(expect.arrayContaining(["/pages/draft-page"]));
    expect(locs.some((loc) => loc.includes("next-week") || loc.includes("draft-post"))).toBe(false);
    expect(res.text).toMatch(/<loc>https:\/\/watchstrap\.example\/products\/classic-tan<\/loc><lastmod>\d{4}-\d{2}-\d{2}<\/lastmod>/);
  });

  it("keeps private pages out of search results and points to the sitemap", async () => {
    const res = await api().get("/robots.txt");
    expect(res.status).toBe(200);
    expect(res.text).toContain("Disallow: /admin");
    expect(res.text).toContain("Disallow: /checkout");
    expect(res.text).toContain(`Sitemap: ${SITE}/sitemap.xml`);
  });
});

describe("scheduled posts and search descriptions (C37)", () => {
  it("publishes a post on its date, not before, and tells the admin it is scheduled", async () => {
    const { token } = await createAdmin();
    const later = new Date(Date.now() + 2 * DAY).toISOString();
    const created = await api()
      .post("/api/blog")
      .set(bearer(token))
      .send({ title: "Monsoon care", slug: "monsoon-care", body: "Dry your strap.", status: "published", publishedAt: later, seoDescription: "How to care for a strap in the rain." });

    expect(created.status).toBe(201);
    expect(created.body.data).toMatchObject({ scheduled: true, seoDescription: "How to care for a strap in the rain." });
    expect((await api().get("/api/blog")).body.data).toEqual([]);
    expect((await api().get("/api/blog/slug/monsoon-care")).status).toBe(404);
    expect((await api().get("/api/blog?includeDrafts=true").set(bearer(token))).body.data[0].scheduled).toBe(true);

    await BlogPost.updateOne({ slug: "monsoon-care" }, { publishedAt: new Date(Date.now() - 1000) });
    expect((await api().get("/api/blog")).body.data.map((item) => item.slug)).toEqual(["monsoon-care"]);
    expect((await api().get("/api/blog/slug/monsoon-care")).status).toBe(200);
  });

  it("saves a page's search description and share image, and checks the image address", async () => {
    const { token } = await createAdmin();
    const page = await api()
      .post("/api/pages")
      .set(bearer(token))
      .send({ title: "About us", slug: "about-us", body: "We make straps.", status: "published", seoDescription: "Who makes Watch Strap Co. straps.", shareImage: "https://res.cloudinary.com/shop/image/upload/v1/about.webp" });
    expect(page.status).toBe(201);
    expect((await api().get("/api/pages/slug/about-us")).body.data).toMatchObject({ seoDescription: "Who makes Watch Strap Co. straps.", shareImage: expect.stringContaining("about.webp") });

    const bad = await api().post("/api/pages").set(bearer(token)).send({ title: "Bad", slug: "bad", body: "x", shareImage: "javascript:alert(1)" });
    expect(bad.status).toBe(400);
  });
});
