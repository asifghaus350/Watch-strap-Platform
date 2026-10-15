const express = require("express");

const AppError = require("../../errors/AppError");
const { CASE_INSENSITIVE } = require("../../utils/collation");
const validate = require("../../middleware/validate");
const { staffOnly } = require("../../middleware/auth");
const { sendSuccess } = require("../../utils/response");
const { idParam, statusRules } = require("../../utils/validators");

const parseBoolean = (value) => {
  if (value === "true") return true;
  if (value === "false") return false;
  return undefined;
};

/**
 * Builds service, controller and router for a simple catalog reference
 * resource (category, collection, material, color). They share the same
 * rules: unique name + slug, sortOrder, isActive, deactivate instead of delete.
 *
 * @param {object} options
 * @param {import("mongoose").Model} options.Model
 * @param {string} options.label        Human name, e.g. "Category"
 * @param {Function} options.rules      (partial:boolean) => validation chains
 * @param {object} [options.filters]    query key -> "boolean" | "string"
 */
const createReferenceCrud = ({ Model, label, rules, filters = {} }) => {
  const notFound = () => new AppError(`${label} not found`, 404);

  const assertUnique = async ({ name, slug }, excludeId) => {
    const conditions = [];
    if (name) conditions.push({ name });
    if (slug) conditions.push({ slug });
    if (conditions.length === 0) return;

    const query = { $or: conditions };
    if (excludeId) query._id = { $ne: excludeId };

    if (await Model.exists(query).collation(CASE_INSENSITIVE)) {
      throw new AppError(
        `${label} with the same name or slug already exists`,
        409
      );
    }
  };

  const findOrThrow = async (id) => {
    const doc = await Model.findById(id);
    if (!doc) throw notFound();
    return doc;
  };

  const service = {
    async create(data) {
      await assertUnique(data);
      return Model.create(data);
    },

    async list(query) {
      return Model.find(query).sort({ sortOrder: 1, createdAt: -1 });
    },

    getById: findOrThrow,

    async update(id, data) {
      const doc = await findOrThrow(id);
      await assertUnique(data, id);
      Object.assign(doc, data);
      return doc.save();
    },

    async setStatus(id, isActive) {
      const doc = await findOrThrow(id);
      doc.isActive = isActive;
      return doc.save();
    },
  };

  const buildQuery = (reqQuery) => {
    const query = {};

    for (const [key, type] of Object.entries({ ...filters, isActive: "boolean" })) {
      const raw = reqQuery[key];
      if (raw === undefined) continue;

      const value = type === "boolean" ? parseBoolean(raw) : String(raw);
      if (value !== undefined) query[key] = value;
    }

    return query;
  };

  const controller = {
    async create(req, res) {
      const data = await service.create(req.body);
      sendSuccess(res, { status: 201, message: `${label} created successfully`, data });
    },

    async list(req, res) {
      const data = await service.list(buildQuery(req.query));
      sendSuccess(res, { message: `${label} list retrieved successfully`, data });
    },

    async getById(req, res) {
      const data = await service.getById(req.params.id);
      sendSuccess(res, { message: `${label} retrieved successfully`, data });
    },

    async update(req, res) {
      const data = await service.update(req.params.id, req.body);
      sendSuccess(res, { message: `${label} updated successfully`, data });
    },

    async setStatus(req, res) {
      const data = await service.setStatus(req.params.id, req.body.isActive);
      const state = req.body.isActive ? "activated" : "deactivated";
      sendSuccess(res, { message: `${label} ${state} successfully`, data });
    },
  };

  const router = express.Router();

  router.get("/", controller.list);
  router.get("/:id", validate([idParam()]), controller.getById);
  router.post("/", staffOnly("catalog"), validate(rules(false)), controller.create);
  router.put("/:id", staffOnly("catalog"), validate([idParam(), ...rules(true)]), controller.update);
  router.patch("/:id/status", staffOnly("catalog"), validate(statusRules), controller.setStatus);

  return { service, controller, router };
};

module.exports = createReferenceCrud;
