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
  },
  {
    versionKey: false,
  }
);

module.exports = mongoose.model("Counter", counterSchema);
