const CmsPage = require("../../models/CmsPage");
const BlogPost = require("../../models/BlogPost");
const Faq = require("../../models/Faq");
const User = require("../../models/User");
const AppError = require("../../errors/AppError");
const { escapeRegex } = require("../../utils/regex");
const { FAQ_CATEGORIES } = require("../../constants/enums");

const searchFilter = (search, fields) =>
  search ? { $or: fields.map((field) => ({ [field]: { $regex: escapeRegex(search), $options: "i" } })) } : {};

/** Sets publishedAt the first time something is published. */
const withPublishDate = (doc, status) => {
  if (status) doc.status = status;
  if (doc.status === "published" && !doc.publishedAt) doc.publishedAt = new Date();
  return doc;
};

/* ---------- Pages ---------- */

const PAGE_LIST_FIELDS = "title slug summary placement sortOrder status publishedAt updatedAt";

/**
 * Published pages for the footer and sitemap. Admins asking for drafts get
 * every page, optionally filtered.
 */
const listPages = ({ includeDrafts = false, status, search } = {}) => {
  const filter = includeDrafts ? { ...(status ? { status } : {}), ...searchFilter(search, ["title", "slug"]) } : { status: "published" };
  return CmsPage.find(filter).select(PAGE_LIST_FIELDS).sort({ placement: 1, sortOrder: 1, title: 1 }).lean();
};

/** A page by its address. Drafts and archived pages are visible to admins only (preview). */
const getPageBySlug = async (slug, { preview = false } = {}) => {
  const page = await CmsPage.findOne({ slug, ...(preview ? {} : { status: "published" }) }).lean();
  if (!page) throw new AppError("Page not found", 404);
  return page;
};

const getPage = async (id) => {
  const page = await CmsPage.findById(id).lean();
  if (!page) throw new AppError("Page not found", 404);
  return page;
};

const createPage = async (data, adminId) =>
  (await CmsPage.create(withPublishDate({ ...data, updatedBy: adminId }))).toObject();

const updatePage = async (id, data, adminId) => {
  const page = await CmsPage.findById(id);
  if (!page) throw new AppError("Page not found", 404);
  page.set({ ...data, updatedBy: adminId });
  withPublishDate(page);
  await page.save();
  return page.toObject();
};

const setPageStatus = (id, status, adminId) => updatePage(id, { status }, adminId);

/* ---------- Blog ---------- */

const POST_LIST_FIELDS = "title slug excerpt seoDescription coverImage tags status publishedAt authorName readingMinutes updatedAt";

/** Posts readers can see: published, and not scheduled for later. */
const livePosts = (now = new Date()) => ({ status: "published", publishedAt: { $lte: now } });

/** Admins see when a published post is still waiting for its date. */
const withSchedule = (post, now = new Date()) => ({ ...post, scheduled: post.status === "published" && post.publishedAt > now });

/**
 * Published posts, newest first. Admins asking for drafts get every post,
 * newest change first.
 */
const listPosts = async ({ includeDrafts = false, status, tag, search, page = 1, limit = 9 } = {}) => {
  const filter = {
    ...(includeDrafts ? (status ? { status } : {}) : livePosts()),
    ...(tag ? { tags: tag } : {}),
    ...searchFilter(search, ["title", "excerpt"]),
  };
  const sort = includeDrafts ? { updatedAt: -1 } : { publishedAt: -1, _id: -1 };

  const [items, total] = await Promise.all([
    BlogPost.find(filter).select(POST_LIST_FIELDS).sort(sort).skip((page - 1) * limit).limit(limit).lean(),
    BlogPost.countDocuments(filter),
  ]);
  return { items: includeDrafts ? items.map((item) => withSchedule(item)) : items, meta: { page, limit, total, totalPages: Math.ceil(total / limit) } };
};

/** Tags of published posts with how many posts each has, most used first. */
const listTags = () =>
  BlogPost.aggregate([
    { $match: livePosts() },
    { $unwind: "$tags" },
    { $group: { _id: "$tags", count: { $sum: 1 } } },
    { $sort: { count: -1, _id: 1 } },
    { $project: { _id: 0, tag: "$_id", count: 1 } },
  ]);

/** A post by its address, with up to 3 related published posts (shared tags first). */
const getPostBySlug = async (slug, { preview = false } = {}) => {
  const post = await BlogPost.findOne({ slug, ...(preview ? {} : livePosts()) }).lean();
  if (!post) throw new AppError("Post not found", 404);

  const others = { ...livePosts(), _id: { $ne: post._id } };
  let related = post.tags.length
    ? await BlogPost.find({ ...others, tags: { $in: post.tags } }).select(POST_LIST_FIELDS).sort({ publishedAt: -1 }).limit(3).lean()
    : [];
  if (related.length < 3) {
    const more = await BlogPost.find({ ...others, _id: { $nin: [post._id, ...related.map((item) => item._id)] } })
      .select(POST_LIST_FIELDS)
      .sort({ publishedAt: -1 })
      .limit(3 - related.length)
      .lean();
    related = [...related, ...more];
  }
  return { ...post, related };
};

const getPost = async (id) => {
  const post = await BlogPost.findById(id).lean();
  if (!post) throw new AppError("Post not found", 404);
  return withSchedule(post);
};

const uniqueTags = (tags) => (tags ? [...new Set(tags.map((tag) => tag.trim().toLowerCase()).filter(Boolean))] : tags);

const createPost = async (data, adminId) => {
  const author = await User.findById(adminId).select("name").lean();
  const post = await BlogPost.create(
    withPublishDate({ ...data, tags: uniqueTags(data.tags) ?? [], authorId: adminId, authorName: data.authorName || author?.name })
  );
  return withSchedule(post.toObject());
};

const updatePost = async (id, data) => {
  const post = await BlogPost.findById(id);
  if (!post) throw new AppError("Post not found", 404);
  post.set({ ...data, ...(data.tags ? { tags: uniqueTags(data.tags) } : {}) });
  withPublishDate(post);
  await post.save();
  return withSchedule(post.toObject());
};

const setPostStatus = (id, status) => updatePost(id, { status });

/* ---------- FAQ ---------- */

/** Questions in category order, then by sortOrder. Admins can include hidden ones. */
const listFaqs = async ({ includeInactive = false, category, search } = {}) => {
  const filter = {
    ...(includeInactive ? {} : { isActive: true }),
    ...(category ? { category } : {}),
    ...searchFilter(search, ["question", "answer"]),
  };
  const faqs = await Faq.find(filter).sort({ sortOrder: 1, createdAt: 1 }).lean();
  return faqs.sort((a, b) => FAQ_CATEGORIES.indexOf(a.category) - FAQ_CATEGORIES.indexOf(b.category));
};

const findFaq = async (id) => {
  const faq = await Faq.findById(id);
  if (!faq) throw new AppError("Question not found", 404);
  return faq;
};

const createFaq = async (data) => (await Faq.create(data)).toObject();

const updateFaq = async (id, data) => {
  const faq = await findFaq(id);
  faq.set(data);
  await faq.save();
  return faq.toObject();
};

const setFaqStatus = (id, isActive) => updateFaq(id, { isActive });

module.exports = {
  livePosts,
  listPages,
  getPageBySlug,
  getPage,
  createPage,
  updatePage,
  setPageStatus,
  listPosts,
  listTags,
  getPostBySlug,
  getPost,
  createPost,
  updatePost,
  setPostStatus,
  listFaqs,
  createFaq,
  updateFaq,
  setFaqStatus,
};
