const mongoose = require("mongoose");

/**
 * Named sequences, incremented atomically. Used for readable order numbers
 * (one counter per day, e.g. _id "order-260930").
 */
const counterSchema = new mongoose.Schema(
  {
    _id: {
      type: String,
      required: true,
    },

    seq: {
      type: Number,
      default: 0,
    },

    // Set on every increment. Daily counters ("order-261015") are never used
    // again after their day, so MongoDB deletes them 30 days later.
    lastUsedAt: {
      type: Date,
    },
  },
  {
    versionKey: false,
  }
);

counterSchema.index({ lastUsedAt: 1 }, { expireAfterSeconds: 30 * 24 * 60 * 60 });

module.exports = mongoose.model("Counter", counterSchema);
