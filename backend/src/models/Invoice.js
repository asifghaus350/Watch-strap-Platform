const mongoose = require("mongoose");

/**
 * The GST tax invoice of an order (M11 Part 4), issued once (the first time
 * it is asked for after the order is confirmed) and never changed: seller
 * details, rates and HSN codes are copied in, so later settings changes do
 * not rewrite an issued invoice. Amounts in paise; prices include GST.
 */
const lineSchema = new mongoose.Schema(
  {
    description: { type: String, required: true },
    sku: { type: String, default: "" },
    hsn: { type: String, default: "" },
    quantity: { type: Number, required: true },
    serialNumbers: { type: [String], default: [] },
    rate: { type: Number, required: true }, // GST %
    gross: { type: Number, required: true }, // what the customer paid for the line, GST included
    taxable: { type: Number, required: true },
    cgst: { type: Number, default: 0 },
    sgst: { type: Number, default: 0 },
    igst: { type: Number, default: 0 },
  },
  { _id: false }
);

const invoiceSchema = new mongoose.Schema(
  {
    orderId: { type: mongoose.Schema.Types.ObjectId, ref: "Order", required: true, unique: true },
    orderNumber: { type: String },
    // WSC/26-27/00001: numbered from 1 in each financial year (April to March).
    // Set right after the order is claimed (see invoice.service), so unique only when present.
    number: { type: String },
    issuedAt: { type: Date },
    seller: {
      legalName: String,
      gstin: String,
      address: String,
      state: String,
    },
    buyer: {
      name: String,
      phone: String,
      address: String,
      state: String,
    },
    // Delivery in the seller's state: CGST + SGST; elsewhere: IGST.
    intraState: { type: Boolean, required: true },
    lines: { type: [lineSchema], default: [] },
    totals: {
      taxable: Number,
      cgst: Number,
      sgst: Number,
      igst: Number,
      total: Number,
    },
  },
  { timestamps: true }
);

invoiceSchema.index({ number: 1 }, { unique: true, partialFilterExpression: { number: { $type: "string" } } });

module.exports = mongoose.model("Invoice", invoiceSchema);
