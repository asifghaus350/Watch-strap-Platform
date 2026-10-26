const Counter = require("../../models/Counter");
const CreditNote = require("../../models/CreditNote");
const Order = require("../../models/Order");
const AppError = require("../../errors/AppError");
const { SHIPPING_SAC, financialYear, invoiceFor, renderInvoicePdf, share, taxLine } = require("./invoice.service");

/**
 * GST credit notes (E51) for completed return requests with a refund. The
 * order's invoice is issued first if it was not yet; the note's lines are
 * the returned units' part of the invoice lines (a whole return also takes
 * back delivery), then the refund is shared over them in proportion, so
 * the note adds up to exactly what was refunded.
 */
const PREFIX = "CN";

// No lastUsedAt: like invoice counters, these must never expire.
const nextCreditNoteNumber = async (date = new Date()) => {
  const fy = financialYear(date);
  const bump = () => Counter.findOneAndUpdate({ _id: `credit-note-${fy}` }, { $inc: { seq: 1 } }, { upsert: true, returnDocument: "after" }).lean();
  let counter;
  try {
    counter = await bump();
  } catch (error) {
    if (error.code !== 11000) throw error;
    counter = await bump();
  }
  return `${PREFIX}/${fy}/${String(counter.seq).padStart(5, "0")}`;
};

/**
 * The note's lines: which invoice lines come back, and how many units of
 * each. A whole return takes back every unit still out (units of earlier
 * partial returns had their own notes) and the delivery charge.
 */
const returnedLines = (invoice, request, order) => {
  const sold = invoice.lines.filter((line) => line.gross > 0);
  const delivery = sold.filter((line) => line.hsn === SHIPPING_SAC && !line.sku);
  const items = request.wholeOrder
    ? order.items
        .filter((item) => !item.isGift && item.quantity - (item.returnedQuantity || 0) > 0)
        .map((item) => ({ sku: item.sku, quantity: item.quantity - (item.returnedQuantity || 0) }))
    : request.items;
  const used = new Set();
  const goods = items
    .map((item) => {
      // Lines are matched by SKU; the same SKU twice (rare) takes the next unused line.
      const index = sold.findIndex((line, at) => line.sku === item.sku && !used.has(at));
      if (index === -1) return null;
      used.add(index);
      return { line: sold[index], quantity: Math.min(item.quantity, sold[index].quantity) };
    })
    .filter(Boolean);
  return request.wholeOrder ? [...goods, ...delivery.map((line) => ({ line, quantity: line.quantity }))] : goods;
};

const buildCreditNote = (invoice, request, order) => {
  const parts = returnedLines(invoice, request, order);
  if (!parts.length) throw new AppError("The returned items are not on the invoice", 500);
  const grosses = share(
    request.refundAmount,
    parts.map(({ line, quantity }) => Math.round((line.gross * quantity) / line.quantity))
  );
  const lines = parts.map(({ line, quantity }, index) => ({
    description: line.description,
    sku: line.sku,
    hsn: line.hsn,
    quantity,
    serialNumbers: quantity === line.quantity ? line.serialNumbers || [] : [],
    rate: line.rate,
    gross: grosses[index],
    ...taxLine(grosses[index], line.rate, invoice.intraState),
  }));
  const sum = (key) => lines.reduce((total, line) => total + line[key], 0);
  return {
    seller: invoice.seller,
    buyer: invoice.buyer,
    intraState: invoice.intraState,
    lines,
    totals: { taxable: sum("taxable"), cgst: sum("cgst"), sgst: sum("sgst"), igst: sum("igst"), total: sum("gross") },
  };
};

/** The return's credit note, issued the first time it is needed. */
const creditNoteFor = async (request) => {
  const existing = await CreditNote.findOne({ returnId: request._id, number: { $exists: true } }).lean();
  if (existing) return existing;
  if (request.status !== "completed" || !(request.refundAmount > 0)) {
    throw new AppError("A credit note is made once the return is complete with a refund", 400);
  }
  const order = await Order.findById(request.orderId).lean();
  if (!order) throw new AppError("Order not found", 404);
  const invoice = await invoiceFor(order);
  const content = buildCreditNote(invoice, request, order);

  // Claimed first, like invoices, so two requests at once cannot both take a number.
  const claim = await CreditNote.collection.updateOne(
    { returnId: request._id },
    { $setOnInsert: { returnId: request._id, orderId: order._id, claimedAt: new Date() } },
    { upsert: true }
  );
  if (!claim.upsertedCount) {
    for (let attempt = 0; attempt < 20; attempt += 1) {
      const issued = await CreditNote.findOne({ returnId: request._id, number: { $exists: true } }).lean();
      if (issued) return issued;
      await new Promise((resolve) => setTimeout(resolve, 100));
    }
    throw new AppError("The credit note is being issued. Please try again in a moment.", 409);
  }
  try {
    const number = await nextCreditNoteNumber();
    return await CreditNote.findOneAndUpdate(
      { returnId: request._id },
      {
        $set: {
          returnNumber: request.returnNumber,
          orderNumber: order.orderNumber,
          invoiceNumber: invoice.number,
          number,
          issuedAt: new Date(),
          ...content,
        },
      },
      { returnDocument: "after", runValidators: true }
    ).lean();
  } catch (error) {
    await CreditNote.deleteOne({ returnId: request._id, number: { $exists: false } });
    throw error;
  }
};

/** Issues it right after a return completes; a failure only waits for the next download. */
const issueQuietly = async (request) => {
  try {
    if (request.refundAmount > 0) await creditNoteFor(request);
  } catch (error) {
    console.error(`[credit notes] ${request.returnNumber}: ${error.message}`);
  }
};

const renderCreditNotePdf = (note) => renderInvoicePdf(note, { creditNote: true });

module.exports = { creditNoteFor, issueQuietly, renderCreditNotePdf, buildCreditNote, nextCreditNoteNumber };
