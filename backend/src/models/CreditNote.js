const mongoose = require("mongoose");

/**
 * A GST credit note (E51): issued once for a completed return request with
 * a refund, against the order's tax invoice, and never changed. Lines and
 * tax are worked out like the invoice's (prices include GST), from the
 * invoice's own rates, so they match what was charged. Amounts in paise.
 */
const lineSchema = new mongoose.Schema(
  {
    description: { type: String, required: true },
    sku: { type: String, default: "" },
    hsn: { type: String, default: "" },
    quantity: { type: Number, required: true },
    serialNumbers: { type: [String], default: [] },
    rate: { type: Number, required: true },
    gross: { type: Number, required: true },
    taxable: { type: Number, required: true },
    cgst: { type: Number, default: 0 },
    sgst: { type: Number, default: 0 },
    igst: { type: Number, default: 0 },
  },
  { _id: false }
);

const creditNoteSchema = new mongoose.Schema(
  {
    returnId: { type: mongoose.Schema.Types.ObjectId, ref: "ReturnRequest", required: true, unique: true },
    returnNumber: { type: String },
    orderId: { type: mongoose.Schema.Types.ObjectId, ref: "Order", required: true },
    orderNumber: { type: String },
    invoiceNumber: { type: String },
    // CN/26-27/00001: numbered from 1 in each financial year, set right after the return is claimed.
    number: { type: String },
    issuedAt: { type: Date },
    seller: { legalName: String, gstin: String, address: String, state: String },
    buyer: { name: String, phone: String, address: String, state: String },
    intraState: { type: Boolean },
    lines: { type: [lineSchema], default: [] },
    totals: { taxable: Number, cgst: Number, sgst: Number, igst: Number, total: Number },
  },
  { timestamps: true }
);

creditNoteSchema.index({ number: 1 }, { unique: true, partialFilterExpression: { number: { $type: "string" } } });
creditNoteSchema.index({ orderId: 1 });

module.exports = mongoose.model("CreditNote", creditNoteSchema);
