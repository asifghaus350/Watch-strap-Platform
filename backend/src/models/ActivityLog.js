const mongoose = require("mongoose");

/**
 * One change an admin made in the back office: who, what, to which record
 * and when. Written by the activity-log middleware after a successful
 * write request, and never edited.
 *
 * `details` holds only safe, small facts (a new status, a stock change,
 * the names of the fields that were changed). Field values from request
 * bodies are never stored, so passwords and tokens cannot end up here.
 */
const activityLogSchema = new mongoose.Schema(
  {
    actorId: { type: mongoose.Schema.Types.ObjectId, ref: "User", required: true },
    // Copied at the time, so the log still reads well if the account changes.
    actorName: { type: String, trim: true },
    actorEmail: { type: String, trim: true },

    // "<entityType>.<verb>", e.g. "order.status", "product.update"
    action: { type: String, required: true, trim: true },
    entityType: { type: String, required: true, trim: true },
    entityId: { type: mongoose.Schema.Types.ObjectId, default: null },
    entityLabel: { type: String, trim: true, default: "" },

    summary: { type: String, required: true, trim: true, maxlength: 300 },
    details: { type: mongoose.Schema.Types.Mixed, default: undefined },
  },
  { timestamps: { createdAt: true, updatedAt: false } }
);

// The activity screen: newest first, optionally for one record or one admin.
// Newest first, and MongoDB deletes entries after a year (retention).
activityLogSchema.index({ createdAt: -1 }, { expireAfterSeconds: 365 * 24 * 60 * 60 });
activityLogSchema.index({ entityType: 1, entityId: 1, createdAt: -1 });
activityLogSchema.index({ actorId: 1, createdAt: -1 });

module.exports = mongoose.model("ActivityLog", activityLogSchema);
