const PDFDocument = require("pdfkit");

const Invoice = require("../../models/Invoice");
const Counter = require("../../models/Counter");
const Coupon = require("../../models/Coupon");
const Promotion = require("../../models/Promotion");
const AppError = require("../../errors/AppError");
const { getSettings } = require("../settings/settings.service");

/**
 * GST tax invoices (M11 Part 4). Prices include GST, so each line's tax is
 * worked back from what was paid: taxable = paid × 100 / (100 + rate).
 * Order discounts (offers and the coupon) are shared over the lines in
 * proportion to their value; delivery is its own line (SAC 996812, 18%).
 */

const SHIPPING_SAC = "996812";
const SHIPPING_RATE = 18;
const INVOICE_PREFIX = "WSC";
// An invoice is issued once the order is confirmed (or paid online).
const ISSUABLE = ["confirmed", "processing", "shipped", "delivered", "returned"];

/** "26-27" for any date from 1 April 2026 to 31 March 2027, in India time. */
const financialYear = (date = new Date()) => {
  const india = new Date(date.getTime() + 5.5 * 60 * 60 * 1000);
  const year = india.getUTCFullYear();
  const start = india.getUTCMonth() >= 3 ? year : year - 1;
  return `${String(start).slice(2)}-${String(start + 1).slice(2)}`;
};

// No lastUsedAt: invoice counters must never expire (daily order counters do).
const nextInvoiceNumber = async (date = new Date()) => {
  const fy = financialYear(date);
  const bump = () => Counter.findOneAndUpdate({ _id: `invoice-${fy}` }, { $inc: { seq: 1 } }, { upsert: true, returnDocument: "after" }).lean();
  let counter;
  try {
    counter = await bump();
  } catch (error) {
    if (error.code !== 11000) throw error;
    counter = await bump();
  }
  return `${INVOICE_PREFIX}/${fy}/${String(counter.seq).padStart(5, "0")}`;
};

/** Shares `amount` over `weights` in proportion, in whole paise, adding up exactly. */
const share = (amount, weights) => {
  const total = weights.reduce((sum, weight) => sum + weight, 0);
  if (!amount || !total) return weights.map(() => 0);
  let left = amount;
  return weights.map((weight, index) => {
    if (index === weights.length - 1) return left;
    const part = Math.round((amount * weight) / total);
    left -= part;
    return part;
  });
};

/** One line's tax, worked back from the GST-inclusive amount. */
const taxLine = (gross, rate, intraState) => {
  const taxable = Math.round((gross * 100) / (100 + rate));
  const tax = gross - taxable;
  if (!intraState) return { taxable, cgst: 0, sgst: 0, igst: tax };
  const cgst = Math.floor(tax / 2);
  return { taxable, cgst, sgst: tax - cgst, igst: 0 };
};

const sameState = (a, b) => Boolean(a && b) && a.trim().toLowerCase() === b.trim().toLowerCase();

const forKind = (appliesTo = "straps", item) => appliesTo === "both" || (appliesTo === "watches") === (item.kind === "watch");

/**
 * Each line's share of the order's discounts: every offer and the coupon is
 * shared only over the lines it was for (straps, watches or both, M11), in
 * proportion to their value. `appliesTo` maps "coupon" and offer ids to
 * what they were for; missing means straps (sets are straps).
 */
const discountShares = (order, sold, appliesTo = {}) => {
  const parts = [
    ...(order.promotions || []).filter((promotion) => promotion.discount > 0).map((promotion) => [promotion.discount, appliesTo[String(promotion.promotionId)]]),
    ...(order.discount > 0 ? [[order.discount, appliesTo.coupon]] : []),
  ];
  // Older orders without the offer list: one share over everything.
  const listed = parts.reduce((sum, [amount]) => sum + amount, 0);
  const rest = (order.promotionDiscount || 0) + (order.discount || 0) - listed;
  if (rest > 0) parts.push([rest, "both"]);

  const totals = sold.map(() => 0);
  for (const [amount, kind] of parts) {
    let eligible = sold.map((item) => (forKind(kind, item) ? item.lineTotal : 0));
    if (!eligible.some(Boolean)) eligible = sold.map((item) => item.lineTotal);
    share(amount, eligible).forEach((part, index) => {
      totals[index] += part;
    });
  }
  return totals;
};

/** The invoice's content for an order and the current settings. */
const buildInvoice = (order, settings, appliesTo = {}) => {
  const address = order.shippingAddress || {};
  const intraState = sameState(settings.sellerState, address.state);
  const sold = order.items.filter((item) => !item.isGift && item.lineTotal > 0);
  const discounts = discountShares(order, sold, appliesTo);

  const lines = sold.map((item, index) => {
    const watch = item.kind === "watch";
    const rate = watch ? settings.gstRateWatch : settings.gstRateStrap;
    const gross = item.lineTotal - discounts[index];
    return {
      description: [item.productName, item.variantName].filter(Boolean).join(" · "),
      sku: item.sku,
      hsn: watch ? settings.hsnWatch : settings.hsnStrap,
      quantity: item.quantity,
      serialNumbers: item.serialNumbers || [],
      rate,
      gross,
      ...taxLine(gross, rate, intraState),
    };
  });
  // A free gift is listed at ₹0 so the parcel matches the invoice.
  for (const item of order.items.filter((entry) => entry.isGift || entry.lineTotal === 0)) {
    lines.push({ description: `${item.productName} (free gift)`, sku: item.sku, hsn: item.kind === "watch" ? settings.hsnWatch : settings.hsnStrap, quantity: item.quantity, serialNumbers: [], rate: 0, gross: 0, taxable: 0, cgst: 0, sgst: 0, igst: 0 });
  }
  if (order.shippingFee > 0) {
    lines.push({ description: "Delivery", sku: "", hsn: SHIPPING_SAC, quantity: 1, serialNumbers: [], rate: SHIPPING_RATE, gross: order.shippingFee, ...taxLine(order.shippingFee, SHIPPING_RATE, intraState) });
  }

  const sum = (key) => lines.reduce((total, line) => total + line[key], 0);
  return {
    seller: { legalName: settings.legalName || settings.storeName, gstin: settings.gstin, address: settings.sellerAddress, state: settings.sellerState },
    buyer: {
      name: address.fullName,
      phone: address.phone,
      address: [address.addressLine1, address.addressLine2, `${address.city}, ${address.state} ${address.postalCode}`].filter(Boolean).join(", "),
      state: address.state,
    },
    intraState,
    lines,
    totals: { taxable: sum("taxable"), cgst: sum("cgst"), sgst: sum("sgst"), igst: sum("igst"), total: sum("gross") },
  };
};

/** What each of the order's offers and its coupon were for, as buildInvoice wants it. */
const appliesToOf = async (order) => {
  const ids = (order.promotions || []).filter((promotion) => promotion.type !== "set").map((promotion) => promotion.promotionId);
  const [promotions, coupon] = await Promise.all([
    ids.length ? Promotion.find({ _id: { $in: ids } }).select("appliesTo").lean() : [],
    order.couponCode ? Coupon.findOne({ code: order.couponCode }).select("appliesTo").lean() : null,
  ]);
  return { ...Object.fromEntries(promotions.map((promotion) => [String(promotion._id), promotion.appliesTo || "straps"])), coupon: coupon?.appliesTo || "straps" };
};

/** The order's invoice, issued the first time it is asked for. */
const invoiceFor = async (order) => {
  const existing = await Invoice.findOne({ orderId: order._id, number: { $exists: true } }).lean();
  if (existing) return existing;
  if (order.orderStatus === "cancelled") throw new AppError("A cancelled order has no invoice", 400);
  if (!ISSUABLE.includes(order.orderStatus) && order.paymentStatus !== "paid") {
    throw new AppError("The invoice is ready once your order is confirmed", 400);
  }

  const content = buildInvoice(order, await getSettings(), await appliesToOf(order));
  if (content.totals.total !== order.total) throw new AppError("The invoice does not add up to the order total", 500);

  // Claim the order first, so two requests at once cannot both take a
  // number (which would leave a gap in the series): only the winner numbers it.
  const claim = await Invoice.collection.updateOne({ orderId: order._id }, { $setOnInsert: { orderId: order._id, claimedAt: new Date() } }, { upsert: true });
  if (!claim.upsertedCount) {
    for (let attempt = 0; attempt < 20; attempt += 1) {
      const issued = await Invoice.findOne({ orderId: order._id, number: { $exists: true } }).lean();
      if (issued) return issued;
      await new Promise((resolve) => setTimeout(resolve, 100));
    }
    throw new AppError("The invoice is being issued. Please try again in a moment.", 409);
  }
  try {
    const number = await nextInvoiceNumber();
    return await Invoice.findOneAndUpdate(
      { orderId: order._id },
      { $set: { orderNumber: order.orderNumber, number, issuedAt: new Date(), ...content } },
      { returnDocument: "after", runValidators: true }
    ).lean();
  } catch (error) {
    await Invoice.deleteOne({ orderId: order._id, number: { $exists: false } });
    throw error;
  }
};

const money = (paise) => `Rs. ${(paise / 100).toLocaleString("en-IN", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
const indiaDay = (date) => new Date(date).toLocaleDateString("en-IN", { day: "numeric", month: "short", year: "numeric", timeZone: "Asia/Kolkata" });

/**
 * The invoice as an A4 PDF (a Buffer). Standard fonts: amounts read "Rs."
 * `creditNote`: the same layout for a credit note (E51), which names the
 * invoice and the return it is against.
 */
const renderInvoicePdf = (invoice, { creditNote = false } = {}) =>
  new Promise((resolve, reject) => {
    const kind = creditNote ? "Credit note" : "Invoice";
    const doc = new PDFDocument({ size: "A4", margin: 40, info: { Title: `${kind} ${invoice.number}`, Author: invoice.seller.legalName } });
    const chunks = [];
    doc.on("data", (chunk) => chunks.push(chunk));
    doc.on("end", () => resolve(Buffer.concat(chunks)));
    doc.on("error", reject);

    const left = 40;
    const width = doc.page.width - 80;
    const ink = "#1f1b16";
    const muted = "#6e665b";

    // Seller and title
    doc.fillColor(ink).font("Helvetica-Bold").fontSize(16).text(invoice.seller.legalName, left, 40);
    doc.font("Helvetica").fontSize(9).fillColor(muted);
    if (invoice.seller.address) doc.text(invoice.seller.address, { width: 300 });
    doc.text(invoice.seller.gstin ? `GSTIN ${invoice.seller.gstin}` : "GSTIN: not registered", { width: 300 });
    if (invoice.seller.state) doc.text(`State: ${invoice.seller.state}`);

    doc.font("Helvetica-Bold").fontSize(14).fillColor(ink).text(creditNote ? "CREDIT NOTE" : "TAX INVOICE", left, 40, { width, align: "right" });
    doc.font("Helvetica").fontSize(9).fillColor(ink);
    doc.text(`${kind} ${invoice.number}`, left, 60, { width, align: "right" });
    doc.text(`Date ${indiaDay(invoice.issuedAt)}`, { width, align: "right" });
    if (creditNote) doc.text(`Against invoice ${invoice.invoiceNumber} · Return ${invoice.returnNumber}`, { width, align: "right" });
    doc.text(`Order ${invoice.orderNumber}`, { width, align: "right" });
    doc.text(`Place of supply: ${invoice.buyer.state || "—"}`, { width, align: "right" });

    // Buyer
    let y = 130;
    doc.moveTo(left, y).lineTo(left + width, y).strokeColor("#d9d1c4").stroke();
    y += 10;
    doc.font("Helvetica-Bold").fontSize(9).fillColor(muted).text("BILL AND SHIP TO", left, y);
    doc.font("Helvetica").fontSize(10).fillColor(ink).text(invoice.buyer.name || "", left, y + 13);
    doc.fontSize(9).text(invoice.buyer.address || "", left, doc.y, { width: 320 });
    if (invoice.buyer.phone) doc.text(`Phone ${invoice.buyer.phone}`);

    // Lines
    const tax = invoice.intraState ? ["CGST", "SGST"] : ["IGST"];
    // Widths add up to the page's 515 points.
    const columns = [
      ["Item", invoice.intraState ? 165 : 190],
      ["HSN", 40],
      ["Qty", 28],
      ["Taxable", invoice.intraState ? 72 : 75],
      ["GST", 32],
      ...tax.map((label) => [label, invoice.intraState ? 58 : 75]),
      ["Amount", invoice.intraState ? 62 : 75],
    ];
    y = Math.max(doc.y, 200) + 18;
    const header = () => {
      doc.rect(left, y, width, 20).fill("#f1ece3");
      let x = left + 6;
      doc.font("Helvetica-Bold").fontSize(8).fillColor(ink);
      for (const [label, w] of columns) {
        doc.text(label, x, y + 6, { width: w - 6, align: label === "Item" ? "left" : "right" });
        x += w;
      }
      y += 26;
    };
    header();

    doc.font("Helvetica").fontSize(8.5);
    invoice.lines.forEach((line, index) => {
      const description = [line.description, line.sku ? `SKU ${line.sku}` : null, line.serialNumbers?.length ? `Serial ${line.serialNumbers.join(", ")}` : null]
        .filter(Boolean)
        .join("\n");
      const height = Math.max(doc.heightOfString(description, { width: columns[0][1] - 6 }), 10) + 8;
      if (y + height > doc.page.height - 140) {
        doc.addPage();
        y = 40;
        header();
        doc.font("Helvetica").fontSize(8.5);
      }
      const cells = [
        description,
        line.hsn,
        String(line.quantity),
        money(line.taxable),
        `${line.rate}%`,
        ...(invoice.intraState ? [money(line.cgst), money(line.sgst)] : [money(line.igst)]),
        money(line.gross),
      ];
      let x = left + 6;
      cells.forEach((cell, column) => {
        doc.fillColor(column === 0 ? ink : ink).text(cell, x, y, { width: columns[column][1] - 6, align: column === 0 ? "left" : "right" });
        x += columns[column][1];
      });
      y += height;
      if (index < invoice.lines.length - 1) doc.moveTo(left, y - 4).lineTo(left + width, y - 4).strokeColor("#eee7dc").stroke();
    });

    // Totals
    y += 6;
    doc.moveTo(left, y).lineTo(left + width, y).strokeColor("#d9d1c4").stroke();
    y += 10;
    const totals = [
      ["Taxable value", invoice.totals.taxable],
      ...(invoice.intraState ? [["CGST", invoice.totals.cgst], ["SGST", invoice.totals.sgst]] : [["IGST", invoice.totals.igst]]),
    ];
    doc.font("Helvetica").fontSize(9).fillColor(ink);
    for (const [label, amount] of totals) {
      doc.text(label, left + width - 220, y, { width: 120 });
      doc.text(money(amount), left + width - 100, y, { width: 100, align: "right" });
      y += 14;
    }
    doc.font("Helvetica-Bold").fontSize(11).text(creditNote ? "Credited (GST included)" : "Total (GST included)", left + width - 220, y + 4, { width: 140 });
    doc.text(money(invoice.totals.total), left + width - 100, y + 4, { width: 100, align: "right" });

    // Notes
    doc.font("Helvetica").fontSize(8).fillColor(muted);
    const notes = creditNote
      ? [`For goods returned against invoice ${invoice.invoiceNumber}. Amounts include GST. This is a computer-generated credit note and needs no signature.`]
      : ["Prices include GST. This is a computer-generated invoice and needs no signature."];
    if (!creditNote && invoice.lines.some((line) => line.serialNumbers?.length)) {
      notes.push("Keep this invoice: it is the proof of purchase for the watch warranty, with the serial number above.");
    }
    doc.text(notes.join("\n"), left, doc.page.height - 90, { width });

    doc.end();
  });

module.exports = { SHIPPING_SAC, discountShares, buildInvoice, invoiceFor, renderInvoicePdf, financialYear, nextInvoiceNumber, taxLine, share, ISSUABLE };
