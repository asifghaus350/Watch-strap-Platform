const AppError = require("../../errors/AppError");
const validate = require("../../middleware/validate");
const { staffOnly, optionalAuth, wantsInactive } = require("../../middleware/auth");
const { sendSuccess } = require("../../utils/response");
const { idParam, statusRules } = require("../../utils/validators");

/**
 * Shared get-by-id / update / status logic for the watch hierarchy
 * (brand → series → model → size) and lug widths.
 *
 * @param {object} options
 * @param {import("mongoose").Model} options.Model
 * @param {string} options.label                 e.g. "Watch series"
 * @param {object} [options.parent]              { field, Model, label } of the level above
 * @param {string[]} options.uniqueKey           fields that must be unique together,
 *                                               e.g. ["brandId", "slug"]
 * @param {Function} [options.beforeUpdate]      async (doc, data) => void, extra rules
 * @param {Function} options.updateRules         validation chains for PUT (partial)
 */
const createWatchCrud = ({ Model, label, parent, uniqueKey, beforeUpdate, updateRules }) => {
  const findOrThrow = async (id, { includeInactive = false } = {}) => {
    const query = { _id: id };
    if (!includeInactive) query.isActive = true;

    const doc = await Model.findOne(query);
    if (!doc) throw new AppError(`${label} not found`, 404);

    return doc;
  };

  const assertActiveParent = async (parentId) => {
    if (!(await parent.Model.exists({ _id: parentId, isActive: true }))) {
      throw new AppError(`${parent.label} not found`, 404);
    }
  };

  const assertUnique = async (doc, data) => {
    const changed = uniqueKey.some(
      (field) => data[field] !== undefined && String(data[field]) !== String(doc[field])
    );
    if (!changed) return;

    const key = {};
    for (const field of uniqueKey) {
      key[field] = data[field] !== undefined ? data[field] : doc[field];
    }

    if (await Model.exists({ ...key, _id: { $ne: doc._id } })) {
      throw new AppError(`${label} with the same ${uniqueKey.join(" and ")} already exists`, 409);
    }
  };

  const service = {
    getById: findOrThrow,

    async update(id, data) {
      const doc = await findOrThrow(id, { includeInactive: true });

      if (parent && data[parent.field] && String(data[parent.field]) !== String(doc[parent.field])) {
        await assertActiveParent(data[parent.field]);
      }

      await assertUnique(doc, data);

      if (beforeUpdate) {
        await beforeUpdate(doc, data);
      }

      Object.assign(doc, data);
      return doc.save();
    },

    async setStatus(id, isActive) {
      const doc = await findOrThrow(id, { includeInactive: true });
      doc.isActive = isActive;
      return doc.save();
    },
  };

  const controller = {
    async getById(req, res) {
      const data = await service.getById(req.params.id, {
        includeInactive: wantsInactive(req),
      });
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

  /** Adds GET /:id, PUT /:id and PATCH /:id/status to a router. */
  const mount = (router) => {
    router.get("/:id", optionalAuth, validate([idParam()]), controller.getById);
    router.put("/:id", staffOnly("catalog"), validate([idParam(), ...updateRules]), controller.update);
    router.patch("/:id/status", staffOnly("catalog"), validate(statusRules), controller.setStatus);
  };

  return { service, controller, mount };
};

module.exports = createWatchCrud;
