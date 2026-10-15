const { body, param, query } = require("express-validator");

const { CMS_STATUSES, PAGE_PLACEMENTS, FAQ_CATEGORIES } = require("../../constants/enums");
const { field, idParam, slugField, booleanField, statusRules } = require("../../utils/validators");

const text = (name, label, partial, max, min = 1) =>
  field(name, partial, `${label} is required`)
    .isString()
    .withMessage(`${label} must be text`)
    .bail()
    .trim()
    .isLength({ min, max })
    .withMessage(`${label} must be ${min}–${max} characters`);

const optionalText = (name, label, max) =>
  body(name)
    .optional({ values: "null" })
    .isString()
    .withMessage(`${label} must be text`)
    .bail()
    .trim()
    .isLength({ max })
    .withMessage(`${label} can be up to ${max} characters`);

const statusField = () =>
  body("status")
    .optional()
    .isIn(CMS_STATUSES)
    .withMessage(`status must be one of: ${CMS_STATUSES.join(", ")}`);

const orderField = () =>
  body("sortOrder").optional().isInt({ min: 0, max: 1000 }).withMessage("sortOrder must be 0–1000").toInt();

const slugParam = () =>
  param("slug").isString().trim().toLowerCase().matches(/^[a-z0-9]+(?:-[a-z0-9]+)*$/).withMessage("Invalid address");

const pageRules = (partial) => [
  text("title", "Title", partial, 120),
  slugField(partial),
  optionalText("summary", "Summary", 200),
  optionalText("seoDescription", "Search description", 160),
  imageUrl("shareImage"),
  text("body", "Page text", partial, 20000),
  statusField(),
  body("placement").optional().isIn(PAGE_PLACEMENTS).withMessage(`placement must be one of: ${PAGE_PLACEMENTS.join(", ")}`),
  orderField(),
];

const imageUrl = (name = "coverImage") =>
  body(name)
    .optional({ values: "null" })
    .isString()
    .bail()
    .trim()
    .custom((value) => value === "" || /^(https?:\/\/|\/uploads\/)\S+$/.test(value))
    .withMessage(`${name} must be an image address`)
    .customSanitizer((value) => value || null);

const postRules = (partial) => [
  text("title", "Title", partial, 140),
  slugField(partial),
  optionalText("excerpt", "Excerpt", 300),
  optionalText("seoDescription", "Search description", 160),
  text("body", "Post text", partial, 30000),
  imageUrl(),
  // A date in the future schedules a published post.
  body("publishedAt").optional({ values: "null" }).isISO8601().withMessage("publishedAt must be a date").toDate(),
  body("tags").optional().isArray({ max: 8 }).withMessage("Add up to 8 tags"),
  body("tags.*")
    .isString()
    .bail()
    .trim()
    .matches(/^[A-Za-z0-9][A-Za-z0-9 -]{0,29}$/)
    .withMessage("Tags are 1–30 letters, numbers, spaces or hyphens"),
  optionalText("authorName", "Author name", 80),
  statusField(),
];

const faqRules = (partial) => [
  text("question", "Question", partial, 200, 5),
  text("answer", "Answer", partial, 3000, 2),
  field("category", partial, "Category is required")
    .isIn(FAQ_CATEGORIES)
    .withMessage(`category must be one of: ${FAQ_CATEGORIES.join(", ")}`),
  orderField(),
  booleanField("isActive"),
];

const cmsStatusRules = [
  idParam(),
  body("status")
    .exists()
    .withMessage("status is required")
    .bail()
    .isIn(CMS_STATUSES)
    .withMessage(`status must be one of: ${CMS_STATUSES.join(", ")}`),
];

const listRules = [
  query("status").optional().isIn(CMS_STATUSES).withMessage(`status must be one of: ${CMS_STATUSES.join(", ")}`),
  query("search").optional().isString().isLength({ max: 80 }).withMessage("search can be up to 80 characters"),
  query("tag").optional().isString().isLength({ max: 30 }).withMessage("tag can be up to 30 characters"),
  query("category").optional().isIn(FAQ_CATEGORIES).withMessage("Unknown FAQ category"),
  query("page").optional().isInt({ min: 1 }).withMessage("page must be a positive integer"),
  query("limit").optional().isInt({ min: 1, max: 30 }).withMessage("limit must be between 1 and 30"),
];

module.exports = {
  createPageRules: pageRules(false),
  updatePageRules: [idParam(), ...pageRules(true)],
  createPostRules: postRules(false),
  updatePostRules: [idParam(), ...postRules(true)],
  createFaqRules: faqRules(false),
  updateFaqRules: [idParam(), ...faqRules(true)],
  faqStatusRules: statusRules,
  cmsStatusRules,
  idRules: [idParam()],
  slugRules: [slugParam()],
  listRules,
};
