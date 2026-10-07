const express = require("express");

const contentService = require("./content.service");
const rules = require("./content.validator");
const validate = require("../../middleware/validate");
const { adminOnly, optionalAuth } = require("../../middleware/auth");
const { sendSuccess } = require("../../utils/response");

const isAdmin = (req) => req.user?.role === "admin";
/** ?includeDrafts=true from an admin: list drafts and archived content too. */
const wantsDrafts = (req) => req.query.includeDrafts === "true" && isAdmin(req);
const text = (req, name) => (typeof req.query[name] === "string" && req.query[name].trim() ? req.query[name].trim() : undefined);

/* ---------- /api/pages ---------- */

const pages = express.Router();

// GET /api/pages — published pages (footer links); admins: ?includeDrafts=true&status=&search=
pages.get("/", optionalAuth, validate(rules.listRules), async (req, res) => {
  const data = await contentService.listPages({ includeDrafts: wantsDrafts(req), status: text(req, "status"), search: text(req, "search") });
  sendSuccess(res, { message: "Pages retrieved", data });
});

// GET /api/pages/slug/:slug — a published page; admins also see drafts (preview)
pages.get("/slug/:slug", optionalAuth, validate(rules.slugRules), async (req, res) => {
  const data = await contentService.getPageBySlug(req.params.slug, { preview: isAdmin(req) });
  sendSuccess(res, { message: "Page retrieved", data });
});

pages.get("/:id", adminOnly, validate(rules.idRules), async (req, res) => {
  sendSuccess(res, { message: "Page retrieved", data: await contentService.getPage(req.params.id) });
});

pages.post("/", adminOnly, validate(rules.createPageRules), async (req, res) => {
  const data = await contentService.createPage(req.body, req.user.userId);
  sendSuccess(res, { status: 201, message: `Page ${data.title} created`, data });
});

pages.put("/:id", adminOnly, validate(rules.updatePageRules), async (req, res) => {
  const data = await contentService.updatePage(req.params.id, req.body, req.user.userId);
  sendSuccess(res, { message: `Page ${data.title} saved`, data });
});

// PATCH /api/pages/:id/status — { status: draft | published | archived }
pages.patch("/:id/status", adminOnly, validate(rules.cmsStatusRules), async (req, res) => {
  const data = await contentService.setPageStatus(req.params.id, req.body.status, req.user.userId);
  sendSuccess(res, { message: `Page ${data.title} is now ${data.status}`, data });
});

/* ---------- /api/blog ---------- */

const blog = express.Router();

// GET /api/blog?tag=&search=&page=&limit= — published posts, newest first (9 per page)
blog.get("/", optionalAuth, validate(rules.listRules), async (req, res) => {
  const { items, meta } = await contentService.listPosts({
    includeDrafts: wantsDrafts(req),
    status: text(req, "status"),
    tag: text(req, "tag")?.toLowerCase(),
    search: text(req, "search"),
    page: Number(req.query.page) || 1,
    limit: Number(req.query.limit) || 9,
  });
  sendSuccess(res, { message: "Posts retrieved", data: items, meta });
});

// GET /api/blog/tags — tags of published posts with counts
blog.get("/tags", async (req, res) => {
  sendSuccess(res, { message: "Tags retrieved", data: await contentService.listTags() });
});

// GET /api/blog/slug/:slug — a published post with related posts; admins also see drafts
blog.get("/slug/:slug", optionalAuth, validate(rules.slugRules), async (req, res) => {
  const data = await contentService.getPostBySlug(req.params.slug, { preview: isAdmin(req) });
  sendSuccess(res, { message: "Post retrieved", data });
});

blog.get("/:id", adminOnly, validate(rules.idRules), async (req, res) => {
  sendSuccess(res, { message: "Post retrieved", data: await contentService.getPost(req.params.id) });
});

blog.post("/", adminOnly, validate(rules.createPostRules), async (req, res) => {
  const data = await contentService.createPost(req.body, req.user.userId);
  sendSuccess(res, { status: 201, message: `Post ${data.title} created`, data });
});

blog.put("/:id", adminOnly, validate(rules.updatePostRules), async (req, res) => {
  const data = await contentService.updatePost(req.params.id, req.body);
  sendSuccess(res, { message: `Post ${data.title} saved`, data });
});

blog.patch("/:id/status", adminOnly, validate(rules.cmsStatusRules), async (req, res) => {
  const data = await contentService.setPostStatus(req.params.id, req.body.status);
  sendSuccess(res, { message: `Post ${data.title} is now ${data.status}`, data });
});

/* ---------- /api/faqs ---------- */

const faqs = express.Router();

// GET /api/faqs?category=&search= — active questions in category order; admins: ?includeInactive=true
faqs.get("/", optionalAuth, validate(rules.listRules), async (req, res) => {
  const data = await contentService.listFaqs({
    includeInactive: req.query.includeInactive === "true" && isAdmin(req),
    category: text(req, "category"),
    search: text(req, "search"),
  });
  sendSuccess(res, { message: "Questions retrieved", data });
});

faqs.post("/", adminOnly, validate(rules.createFaqRules), async (req, res) => {
  const data = await contentService.createFaq(req.body);
  sendSuccess(res, { status: 201, message: "Question added", data });
});

faqs.put("/:id", adminOnly, validate(rules.updateFaqRules), async (req, res) => {
  sendSuccess(res, { message: "Question saved", data: await contentService.updateFaq(req.params.id, req.body) });
});

// PATCH /api/faqs/:id/status — { isActive }
faqs.patch("/:id/status", adminOnly, validate(rules.faqStatusRules), async (req, res) => {
  const data = await contentService.setFaqStatus(req.params.id, req.body.isActive);
  sendSuccess(res, { message: data.isActive ? "Question shown" : "Question hidden", data });
});

module.exports = { pages, blog, faqs };
