const mongoose = require("mongoose");

const ActivityLog = require("../../models/ActivityLog");
const User = require("../../models/User");
const ProductVariant = require("../../models/ProductVariant");
const { escapeRegex } = require("../../utils/regex");
const { istDayStart, addDays } = require("../../utils/indiaTime");

/**
 * Admin write routes that are recorded, by mount path. Each entry names
 * the record type and how it reads in a sentence. `routes` limits an entry
 * to some of the router's paths; `nested` maps a child route to the type it
 * creates (POST /watch-brands/:id/series creates a series).
 */
const RESOURCES = {
  "/api/products": { type: "product", noun: "product" },
  "/api/product-variants": { type: "variant", noun: "variant" },
  "/api/categories": { type: "category", noun: "category" },
  "/api/collections": { type: "collection", noun: "collection" },
  "/api/materials": { type: "material", noun: "material" },
  "/api/colors": { type: "color", noun: "colour" },
  "/api/lug-widths": { type: "lugWidth", noun: "lug width" },
  "/api/watch-brands": { type: "watchBrand", noun: "watch brand", nested: { "/:id/series": ["watchSeries", "watch series"] } },
  "/api/watch-series": { type: "watchSeries", noun: "watch series" },
  "/api/watch-models": { type: "watchModel", noun: "watch model", nested: { "/:id/sizes": ["watchSize", "watch size"] } },
  "/api/watch-sizes": { type: "watchSize", noun: "watch size" },
  "/api/compatibility": { type: "compatibilityMapping", noun: "compatibility mapping" },
  "/api/coupons": { type: "coupon", noun: "coupon", skip: ["/validate"] },
  "/api/promotions": { type: "promotion", noun: "promotion" },
  "/api/bundles": { type: "bundle", noun: "set", hardDelete: true },
  // Watch Reborn (M11).
  "/api/watch-makers": { type: "watchMaker", noun: "watch brand" },
  "/api/reborn": {
    type: "watch",
    noun: "watch",
    routes: ["/admin/watches", "/admin/watches/:id", "/admin/watches/:id/status", "/admin/watches/:id/variants", "/admin/variants/:id", "/admin/variants/:id/status"],
  },
  "/api/promo-tiles": { type: "promoTile", noun: "promo tile", routes: ["/admin", "/admin/:id", "/admin/:id/status"], hardDelete: true },
  "/api/pages": { type: "page", noun: "page" },
  "/api/blog": { type: "blogPost", noun: "blog post" },
  "/api/faqs": { type: "faq", noun: "question" },
  "/api/orders": { type: "order", noun: "order", routes: ["/:id/status", "/:id/cancel", "/:id/shipment", "/:id/shipment/book", "/:id/serials"] },
  "/api/inventory": { type: "inventory", noun: "stock", skip: ["/bulk-update/preview"] },
  "/api/reviews": { type: "review", noun: "review", routes: ["/:id/status"] },
  "/api/gallery": { type: "galleryPhoto", noun: "gallery photo", routes: ["/:id/status"] },
  "/api/returns": { type: "returnRequest", noun: "return request", routes: ["/:id/approve", "/:id/reject", "/:id/complete"] },
  "/api/support": { type: "supportRequest", noun: "support request", routes: ["/:id/replies", "/:id/status"] },
  "/api/newsletter": { type: "subscriber", noun: "subscriber", routes: ["/subscribers/:id/status"] },
  "/api/newsletters": { type: "newsletter", noun: "newsletter", routes: ["/", "/:id", "/:id/send"], hardDelete: true },
  "/api/users": { type: "user", noun: "account" },
  "/api/settings": { type: "settings", noun: "store settings" },
  "/api/uploads": { type: "upload", noun: "images", routes: ["/"] },
  "/api/auth": {
    type: "account",
    noun: "own account",
    routes: ["/profile", "/change-password", "/logout-all", "/2fa/enable", "/2fa/disable", "/2fa/recovery-codes"],
  },
};

// "export" entries are written by recordExport, not from RESOURCES.
const ENTITY_TYPES = [
  ...new Set([...Object.values(RESOURCES).flatMap((r) => [r.type, ...Object.values(r.nested || {}).map(([t]) => t)]), "export"]),
];

const WRITE_METHODS = new Set(["POST", "PUT", "PATCH", "DELETE"]);

const GALLERY_VERBS = { approved: "Approved", rejected: "Rejected", pending: "Reopened" };

const REVIEW_VERBS = { approved: "Published", rejected: "Rejected", hidden: "Hid", pending: "Reopened" };

/** The record a response is about, and a short name for it. */
const recordOf = (data) => {
  const record = data?.user ?? data;
  if (!record || typeof record !== "object" || Array.isArray(record)) return { id: null, label: "" };
  const label = record.orderNumber ?? record.sku ?? record.code ?? record.email ?? record.name ?? record.label ?? record.title ?? record.question ?? record.subject ?? "";
  return { id: record._id ?? null, label: String(label) };
};

const signed = (value) => (value > 0 ? `+${value}` : String(value));

/**
 * Turns a finished admin request into a log entry, or null when the
 * request is not one we record. `seen` is what the route looked like when
 * it answered: { baseUrl, routePath, params, method, body (request), data (response) }.
 */
const describe = async (seen) => {
  const resource = RESOURCES[seen.baseUrl];
  if (!resource || !WRITE_METHODS.has(seen.method)) return null;
  if (resource.routes && !resource.routes.includes(seen.routePath)) return null;
  if (resource.skip?.includes(seen.routePath)) return null;

  const [type, noun] = resource.nested?.[seen.routePath] ?? [resource.type, resource.noun];
  const { id, label } = recordOf(seen.data);
  const entityId = id ?? seen.params.id ?? null;
  const name = label ? `${noun} ${label}` : noun;
  const sent = seen.body || {};
  let action;
  let summary;
  let details;

  if (type === "account") {
    const ACCOUNT_ACTIONS = {
      "/change-password": ["account.change_password", "Changed their password"],
      "/logout-all": ["account.logout_all", "Signed out on every device"],
      "/2fa/enable": ["account.two_factor_on", "Turned on two-step sign-in"],
      "/2fa/disable": ["account.two_factor_off", "Turned off two-step sign-in"],
      "/2fa/recovery-codes": ["account.recovery_codes", "Made new recovery codes"],
    };
    [action, summary] = ACCOUNT_ACTIONS[seen.routePath] ?? ["account.update_profile", "Updated their profile"];
  } else if (type === "upload") {
    action = "upload.create";
    summary = `Uploaded ${Array.isArray(seen.data) ? seen.data.length : 0} image(s)`;
  } else if (type === "inventory" && seen.routePath === "/bulk-update") {
    action = "inventory.bulk_update";
    summary = `Updated ${seen.data?.updated ?? 0} variant(s) from a CSV file`;
    details = { rows: seen.data?.summary?.rows ?? 0 };
  } else if (type === "galleryPhoto") {
    action = `galleryPhoto.${sent.status}`;
    summary = `${GALLERY_VERBS[sent.status] ?? "Updated"} a gallery photo`;
    details = { status: sent.status };
  } else if (type === "supportRequest") {
    const number = seen.data?.requestNumber ?? "";
    if (seen.routePath === "/:id/replies") {
      action = "supportRequest.reply";
      summary = `Replied to support request ${number}`;
    } else {
      action = `supportRequest.${sent.status}`;
      summary = `Moved support request ${number} to ${String(sent.status).replace("_", " ")}`;
    }
    details = sent.status ? { status: sent.status } : undefined;
    return { action, type, entityId: seen.data?._id ?? seen.params.id ?? null, label: number, summary, details };
  } else if (type === "returnRequest") {
    const number = seen.data?.returnNumber ?? "";
    const verb = seen.routePath.split("/").pop();
    action = `returnRequest.${verb}`;
    summary = {
      approve: `Approved return ${number}`,
      reject: `Rejected return ${number}`,
      complete: `Completed return ${number} (order ${seen.data?.orderNumber ?? ""}), refund ${seen.data?.refundAmount ? `Rs. ${seen.data.refundAmount / 100}` : "none"}`,
    }[verb];
    return { action, type, entityId: seen.data?._id ?? seen.params.id ?? null, label: number, summary };
  } else if (type === "user" && seen.routePath === "/:id/close") {
    // The name is gone from the account, so the entry keeps it (customer item 7).
    const closed = seen.data?.closedName ?? "";
    return { action: "user.close", type, entityId: seen.params.id ?? null, label: closed, summary: `Closed the account of ${closed} at their request` };
  } else if (type === "subscriber") {
    action = `subscriber.${sent.status}`;
    summary = `${sent.status === "unsubscribed" ? "Unsubscribed" : "Subscribed again"} ${seen.data?.email ?? "a subscriber"}`;
    details = { status: sent.status };
  } else if (type === "watch" && /variant/.test(seen.routePath)) {
    // Variant routes answer with the whole watch.
    action = seen.routePath === "/admin/watches/:id/variants" ? "watch.variant_create" : "watch.variant_update";
    summary = `${action === "watch.variant_create" ? "Added a variant to" : "Updated a variant of"} ${name}`;
    details = sent.isActive !== undefined ? { isActive: sent.isActive } : { fields: Object.keys(sent) };
  } else if (type === "newsletter" && seen.routePath === "/:id/send") {
    action = "newsletter.send";
    summary = `Sent newsletter "${label}" to ${seen.data?.recipientCount ?? 0} subscribers`;
  } else if (type === "inventory") {
    const variant = seen.data?.variantId ? await ProductVariant.findById(seen.data.variantId).select("sku").lean() : null;
    action = "inventory.adjust";
    summary = `Changed stock of ${variant?.sku ?? "a variant"} by ${signed(seen.data?.quantity ?? sent.change)} (${sent.reason})`;
    details = { change: sent.change, previousStock: seen.data?.previousStock, newStock: seen.data?.newStock };
    return { action, type, entityId: seen.data?.variantId ?? null, label: variant?.sku ?? "", summary, details };
  } else if (seen.method === "POST" && seen.routePath?.endsWith("/bulk")) {
    const created = seen.data?.createdCount ?? (Array.isArray(seen.data) ? seen.data.length : undefined);
    action = `${type}.bulk_create`;
    summary = `Created ${created ?? "several"} ${noun}s at once`;
  } else if (seen.method === "POST") {
    action = `${type}.create`;
    summary = `Created ${name}`;
  } else if (seen.method === "PUT") {
    action = `${type}.update`;
    // Only the names of the changed fields, never their values.
    const fields = seen.changedFields ?? Object.keys(sent);
    summary = type === "settings" ? (fields.length ? "Updated store settings" : "Saved store settings (no changes)") : `Updated ${name}`;
    details = { fields };
  } else if (seen.method === "DELETE" && resource.hardDelete) {
    action = `${type}.delete`;
    summary = `Deleted ${name}`;
  } else if (seen.method === "DELETE") {
    action = `${type}.deactivate`;
    summary = `Deactivated ${name}`;
  } else if (seen.routePath === "/:id/cancel") {
    action = "order.cancel";
    summary = `Cancelled order ${label}`;
  } else if (seen.routePath === "/:id/serials") {
    action = "order.serials";
    summary = `Saved the watch serial numbers of order ${label}`;
  } else if (seen.routePath === "/:id/shipment" || seen.routePath === "/:id/shipment/book") {
    const parcel = seen.data?.shipment;
    action = seen.routePath === "/:id/shipment/book" ? "order.book_courier" : "order.shipment";
    summary = `${action === "order.book_courier" ? "Booked the courier for" : "Saved courier details of"} order ${label}${parcel?.awb ? ` (${[parcel.courier, parcel.awb].filter(Boolean).join(", ")})` : ""}`;
  } else if (type === "order") {
    action = "order.status";
    summary = `Moved order ${label} to ${sent.status}`;
    details = { status: sent.status };
  } else if (type === "review") {
    action = `review.${sent.status}`;
    summary = `${REVIEW_VERBS[sent.status] ?? "Updated"} a review`;
    details = { status: sent.status };
  } else if (["draft", "published", "archived"].includes(sent.status)) {
    action = `${type}.${sent.status}`;
    summary = sent.status === "draft" ? `Moved ${name} to draft` : `${sent.status === "published" ? "Published" : "Archived"} ${name}`;
    details = { status: sent.status };
  } else if (typeof sent.isActive === "boolean") {
    action = `${type}.${sent.isActive ? "activate" : "deactivate"}`;
    summary = `${sent.isActive ? "Activated" : "Deactivated"} ${name}`;
  } else {
    action = `${type}.update`;
    summary = `Updated ${name}`;
  }

  return { action, type, entityId, label, summary, details };
};

/** Writes the entry for a finished admin request. Failures are logged, never thrown. */
const record = async (seen) => {
  try {
    const entry = await describe(seen);
    if (!entry) return;

    const actor = await User.findById(seen.userId).select("name email").lean();
    await ActivityLog.create({
      actorId: seen.userId,
      actorName: actor?.name,
      actorEmail: actor?.email,
      action: entry.action,
      entityType: entry.type,
      entityId: mongoose.isValidObjectId(entry.entityId) ? entry.entityId : null,
      entityLabel: entry.label,
      summary: entry.summary.slice(0, 300),
      details: entry.details,
    });
  } catch (error) {
    console.error("Could not write the activity log:", error.message);
  }
};

/**
 * A CSV download. Exports carry customer details, so who took which file
 * (and with which filters) is kept. Failures are logged, never thrown.
 */
const recordExport = async (userId, { name, label, count, filters }) => {
  try {
    const actor = await User.findById(userId).select("name email").lean();
    await ActivityLog.create({
      actorId: userId,
      actorName: actor?.name,
      actorEmail: actor?.email,
      action: `export.${name}`,
      entityType: "export",
      entityLabel: label,
      summary: `Downloaded ${label} (${count} ${count === 1 ? "row" : "rows"})`,
      details: Object.fromEntries(Object.entries(filters || {}).filter(([, value]) => value !== undefined && value !== "")),
    });
  } catch (error) {
    console.error("Could not write the activity log:", error.message);
  }
};

/**
 * Activity, newest first. Days are Indian calendar days, both included.
 */
const listActivity = async ({ actorId, entityType, entityId, search, from, to, page = 1, limit = 20 }) => {
  const filter = {};
  if (actorId) filter.actorId = actorId;
  if (entityType) filter.entityType = entityType;
  if (entityId) filter.entityId = entityId;
  if (search) filter.summary = { $regex: escapeRegex(search), $options: "i" };
  if (from || to) {
    filter.createdAt = {};
    if (from) filter.createdAt.$gte = istDayStart(from);
    if (to) filter.createdAt.$lt = istDayStart(addDays(to, 1));
  }

  const [items, total] = await Promise.all([
    ActivityLog.find(filter)
      .sort({ createdAt: -1, _id: -1 })
      .skip((page - 1) * limit)
      .limit(limit)
      .lean(),
    ActivityLog.countDocuments(filter),
  ]);

  return { items, meta: { page, limit, total, totalPages: Math.ceil(total / limit) } };
};

module.exports = {
  ENTITY_TYPES,
  recordExport,
  describe,
  record,
  listActivity,
};
