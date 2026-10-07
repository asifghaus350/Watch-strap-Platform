const { db, api, bearer, createUser, createAdmin } = require("./helpers");
const BlogPost = require("../src/models/BlogPost");
const ActivityLog = require("../src/models/ActivityLog");

beforeAll(db.connect);
afterEach(db.clear);
afterAll(db.disconnect);

const page = (overrides = {}) => ({
  title: "About us",
  slug: "about",
  summary: "Who we are",
  body: "## Our story\n\nWe make straps.",
  placement: "help",
  ...overrides,
});

describe("CMS pages", () => {
  it("keeps drafts private, lets admins preview them, and dates the first publish", async () => {
    const { token } = await createAdmin();
    const created = await api().post("/api/pages").set(bearer(token)).send(page());
    expect(created.status).toBe(201);
    expect(created.body.data).toMatchObject({ status: "draft", publishedAt: null });

    expect((await api().get("/api/pages/slug/about")).status).toBe(404);
    expect((await api().get("/api/pages")).body.data).toEqual([]);
    expect((await api().get("/api/pages/slug/about").set(bearer(token))).status).toBe(200);

    const id = created.body.data._id;
    const published = await api().patch(`/api/pages/${id}/status`).set(bearer(token)).send({ status: "published" });
    expect(published.body.data.publishedAt).toEqual(expect.any(String));

    const publicPage = await api().get("/api/pages/slug/ABOUT");
    expect(publicPage.body.data).toMatchObject({ title: "About us", body: "## Our story\n\nWe make straps." });
    const list = await api().get("/api/pages");
    expect(list.body.data).toEqual([expect.objectContaining({ slug: "about", placement: "help" })]);
    expect(list.body.data[0]).not.toHaveProperty("body");

    // Editing keeps the first publish date.
    const edited = await api().put(`/api/pages/${id}`).set(bearer(token)).send({ summary: "Who we really are" });
    expect(edited.body.data.publishedAt).toBe(published.body.data.publishedAt);

    await api().patch(`/api/pages/${id}/status`).set(bearer(token)).send({ status: "archived" });
    expect((await api().get("/api/pages/slug/about")).status).toBe(404);
  });

  it("lists every page for admins who ask for drafts, and refuses a taken address", async () => {
    const { token } = await createAdmin();
    await api().post("/api/pages").set(bearer(token)).send(page({ status: "published" }));
    await api().post("/api/pages").set(bearer(token)).send(page({ slug: "terms", title: "Terms", placement: "policy" }));

    const all = await api().get("/api/pages?includeDrafts=true&status=draft").set(bearer(token));
    expect(all.body.data.map((item) => item.slug)).toEqual(["terms"]);
    // Customers asking for drafts still get published pages only.
    const { token: customer } = await createUser();
    expect((await api().get("/api/pages?includeDrafts=true").set(bearer(customer))).body.data.map((item) => item.slug)).toEqual(["about"]);

    const taken = await api().post("/api/pages").set(bearer(token)).send(page());
    expect(taken.status).toBe(409);
  });

  it.each([
    [{ slug: "Not A Slug" }, "slug"],
    [{ body: "" }, "body"],
    [{ placement: "sidebar" }, "placement"],
    [{ status: "live" }, "status"],
  ])("rejects %j", async (overrides, field) => {
    const { token } = await createAdmin();
    const res = await api().post("/api/pages").set(bearer(token)).send(page(overrides));

    expect(res.status).toBe(400);
    expect(res.body.errors.map((error) => error.field)).toContain(field);
  });
});

describe("blog", () => {
  const post = (overrides = {}) => ({
    title: "Find your lug width",
    slug: "find-your-lug-width",
    excerpt: "One number decides the fit.",
    body: Array.from({ length: 450 }, () => "word").join(" "),
    tags: ["Fitting", "guides", "fitting"],
    status: "published",
    ...overrides,
  });

  it("names the author, tidies tags, works out reading time and lists published posts newest first", async () => {
    const { token } = await createAdmin({ name: "Priya Sharma" });
    const first = await api().post("/api/blog").set(bearer(token)).send(post());
    expect(first.body.data).toMatchObject({ authorName: "Priya Sharma", tags: ["fitting", "guides"], readingMinutes: 2 });

    await BlogPost.updateOne({ _id: first.body.data._id }, { publishedAt: new Date(Date.now() - 86400000) });
    await api().post("/api/blog").set(bearer(token)).send(post({ slug: "leather-care", title: "Leather care", tags: ["care"] }));
    await api().post("/api/blog").set(bearer(token)).send(post({ slug: "draft-post", title: "Draft", status: "draft" }));

    const list = await api().get("/api/blog");
    expect(list.body.data.map((item) => item.slug)).toEqual(["leather-care", "find-your-lug-width"]);
    expect(list.body.meta).toMatchObject({ page: 1, limit: 9, total: 2 });
    expect(list.body.data[0]).not.toHaveProperty("body");

    expect((await api().get("/api/blog?tag=FITTING")).body.data.map((item) => item.slug)).toEqual(["find-your-lug-width"]);
    expect((await api().get("/api/blog/tags")).body.data).toEqual([
      { tag: "care", count: 1 },
      { tag: "fitting", count: 1 },
      { tag: "guides", count: 1 },
    ]);
  });

  it("shows a post with related posts, and hides drafts from customers", async () => {
    const { token } = await createAdmin();
    await api().post("/api/blog").set(bearer(token)).send(post());
    await api().post("/api/blog").set(bearer(token)).send(post({ slug: "second", title: "Second", tags: ["guides"] }));
    await api().post("/api/blog").set(bearer(token)).send(post({ slug: "secret", title: "Secret", status: "draft" }));

    const res = await api().get("/api/blog/slug/find-your-lug-width");
    expect(res.body.data.body).toContain("word");
    expect(res.body.data.related.map((item) => item.slug)).toEqual(["second"]);

    expect((await api().get("/api/blog/slug/secret")).status).toBe(404);
    expect((await api().get("/api/blog/slug/secret").set(bearer(token))).status).toBe(200);
  });

  it("refuses a cover image that is not an image address", async () => {
    const { token } = await createAdmin();
    const res = await api().post("/api/blog").set(bearer(token)).send(post({ coverImage: "javascript:alert(1)" }));

    expect(res.status).toBe(400);
    expect(res.body.errors[0].field).toBe("coverImage");
  });
});

describe("FAQ", () => {
  it("lists active questions by category order, and hides questions on request", async () => {
    const { token } = await createAdmin();
    const add = (fields) => api().post("/api/faqs").set(bearer(token)).send(fields);
    await add({ category: "Payments", question: "Do you take UPI?", answer: "Yes." });
    const hidden = await add({ category: "Orders & delivery", question: "Where is my order?", answer: "In My orders.", sortOrder: 2 });
    await add({ category: "Orders & delivery", question: "How fast is delivery?", answer: "2 to 7 days.", sortOrder: 1 });

    await api().patch(`/api/faqs/${hidden.body.data._id}/status`).set(bearer(token)).send({ isActive: false });

    const res = await api().get("/api/faqs");
    expect(res.body.data.map((faq) => faq.question)).toEqual(["How fast is delivery?", "Do you take UPI?"]);
    expect((await api().get("/api/faqs?includeInactive=true").set(bearer(token))).body.data).toHaveLength(3);
    expect((await add({ category: "Shoes", question: "Do you sell shoes?", answer: "No." })).status).toBe(400);
  });
});

describe("content in the activity log", () => {
  // Entries are written after the response, so an earlier test can still be
  // logging; let it finish, then start from an empty log.
  beforeEach(async () => {
    await new Promise((resolve) => setTimeout(resolve, 200));
    await ActivityLog.deleteMany({});
  });

  it("records publishing in words", async () => {
    const { token } = await createAdmin();
    const created = await api().post("/api/pages").set(bearer(token)).send(page());
    await api().patch(`/api/pages/${created.body.data._id}/status`).set(bearer(token)).send({ status: "published" });
    await api().post("/api/faqs").set(bearer(token)).send({ category: "Payments", question: "Do you take UPI?", answer: "Yes." });

    let entries = [];
    for (let tries = 0; tries < 40 && entries.length < 3; tries += 1) {
      entries = await ActivityLog.find().sort({ createdAt: 1, _id: 1 }).lean();
      await new Promise((resolve) => setTimeout(resolve, 25));
    }
    expect(entries.map((entry) => entry.summary)).toEqual([
      "Created page About us",
      "Published page About us",
      "Created question Do you take UPI?",
    ]);
  });
});
