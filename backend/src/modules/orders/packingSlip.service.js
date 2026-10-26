const PDFDocument = require("pdfkit");

const Order = require("../../models/Order");
const AppError = require("../../errors/AppError");
const { getSettings } = require("../settings/settings.service");
const { formatRupees } = require("../../utils/money");

/**
 * The packing slip (admin dashboard, item 3): one A4 page for whoever packs
 * the parcel. What goes in the box (a tick box per line, SKU, quantity,
 * watch serial numbers, free gifts), where it goes, the customer's
 * delivery note and, for cash on delivery, how much the courier collects.
 * No prices per line: the slip may travel inside the parcel.
 *
 * Standard PDF fonts have no rupee sign, so amounts read "Rs." like the invoice.
 */
const PACKABLE = ["confirmed", "processing", "shipped", "delivered"];

const indiaDay = (date) => new Date(date).toLocaleDateString("en-IN", { day: "numeric", month: "short", year: "numeric", timeZone: "Asia/Kolkata" });
const rupees = (paise) => formatRupees(paise).replace("₹", "Rs. ");

const renderSlip = (order, settings) =>
  new Promise((resolve, reject) => {
    const doc = new PDFDocument({ size: "A4", margin: 40, info: { Title: `Packing slip ${order.orderNumber}`, Author: settings.storeName } });
    const chunks = [];
    doc.on("data", (chunk) => chunks.push(chunk));
    doc.on("end", () => resolve(Buffer.concat(chunks)));
    doc.on("error", reject);

    const left = 40;
    const width = doc.page.width - 80;
    const ink = "#1f1b16";
    const muted = "#6e665b";
    const rule = "#d9d1c4";
    const address = order.shippingAddress || {};

    // Store and title
    doc.fillColor(ink).font("Helvetica-Bold").fontSize(16).text(settings.storeName, left, 40);
    doc.font("Helvetica").fontSize(9).fillColor(muted).text(settings.supportEmail || "", { width: 300 });
    doc.font("Helvetica-Bold").fontSize(14).fillColor(ink).text("PACKING SLIP", left, 40, { width, align: "right" });
    doc.font("Helvetica").fontSize(9).text(`Order ${order.orderNumber}`, left, 60, { width, align: "right" });
    doc.text(`Placed ${indiaDay(order.createdAt)}`, { width, align: "right" });

    // Ship to, and what the courier collects
    let y = 100;
    doc.moveTo(left, y).lineTo(left + width, y).strokeColor(rule).stroke();
    y += 12;
    doc.font("Helvetica-Bold").fontSize(9).fillColor(muted).text("SHIP TO", left, y);
    doc.font("Helvetica-Bold").fontSize(11).fillColor(ink).text(address.fullName || "", left, y + 13, { width: 280 });
    doc.font("Helvetica").fontSize(10);
    for (const line of [
      address.addressLine1,
      address.addressLine2,
      [address.city, address.state].filter(Boolean).join(", "),
      [address.postalCode, address.country].filter(Boolean).join(", "),
      address.phone ? `Mobile ${address.phone}` : null,
    ].filter(Boolean)) {
      doc.text(line, { width: 280 });
    }
    const addressBottom = doc.y;

    const cod = order.paymentMethod === "cod" && order.paymentStatus !== "paid";
    const boxX = left + 300;
    const boxWidth = width - 300;
    doc.roundedRect(boxX, y, boxWidth, 62, 6).lineWidth(cod ? 1.5 : 1).strokeColor(cod ? ink : rule).stroke();
    doc.font("Helvetica-Bold").fontSize(9).fillColor(muted).text("PAYMENT", boxX + 12, y + 10);
    doc.fillColor(ink).fontSize(cod ? 14 : 11).text(cod ? `Collect ${rupees(order.total)}` : "Paid online", boxX + 12, y + 24, { width: boxWidth - 24 });
    doc.font("Helvetica").fontSize(9).fillColor(muted).text(cod ? "Cash on delivery" : "Nothing to collect", boxX + 12, y + 44, { width: boxWidth - 24 });

    // Items
    y = Math.max(addressBottom, y + 62) + 24;
    const columns = { tick: left, item: left + 22, sku: left + width - 170, qty: left + width - 40 };
    doc.font("Helvetica-Bold").fontSize(9).fillColor(muted);
    doc.text("ITEM", columns.item, y);
    doc.text("SKU", columns.sku, y);
    doc.text("QTY", columns.qty, y, { width: 40, align: "right" });
    y += 14;
    doc.moveTo(left, y).lineTo(left + width, y).strokeColor(rule).stroke();
    y += 8;

    for (const item of order.items) {
      doc.rect(columns.tick, y + 1, 10, 10).lineWidth(1).strokeColor(ink).stroke();
      doc.font("Helvetica-Bold").fontSize(10).fillColor(ink).text(item.productName, columns.item, y, { width: columns.sku - columns.item - 12 });
      const details = [item.variantName, item.isGift ? "Free gift" : null, item.kind === "watch" ? (item.condition === "vintage" ? "Vintage watch" : "Watch") : null]
        .filter(Boolean)
        .join(" · ");
      if (details) doc.font("Helvetica").fontSize(9).fillColor(muted).text(details, columns.item, doc.y, { width: columns.sku - columns.item - 12 });
      if (item.kind === "watch") {
        const serials = item.serialNumbers?.length ? item.serialNumbers.join(", ") : "not entered yet";
        doc.font("Helvetica").fontSize(9).fillColor(item.serialNumbers?.length ? ink : "#b3261e").text(`Serial: ${serials}`, columns.item, doc.y, { width: columns.sku - columns.item - 12 });
      }
      const bottom = doc.y;
      doc.font("Helvetica").fontSize(10).fillColor(ink).text(item.sku, columns.sku, y, { width: 120 });
      doc.font("Helvetica-Bold").text(String(item.quantity), columns.qty, y, { width: 40, align: "right" });
      y = Math.max(bottom, y + 14) + 10;
      doc.moveTo(left, y - 5).lineTo(left + width, y - 5).strokeColor("#eee7dc").stroke();
    }

    const units = order.items.reduce((sum, item) => sum + item.quantity, 0);
    doc.font("Helvetica-Bold").fontSize(10).fillColor(ink).text(`${units} ${units === 1 ? "item" : "items"} in this parcel`, left, y + 4);
    y = doc.y + 16;

    if (order.notes) {
      doc.font("Helvetica-Bold").fontSize(9).fillColor(muted).text("CUSTOMER NOTE", left, y);
      doc.font("Helvetica").fontSize(10).fillColor(ink).text(order.notes, left, doc.y + 3, { width });
      y = doc.y + 16;
    }
    if (order.shipment?.courier || order.shipment?.awb) {
      doc.font("Helvetica-Bold").fontSize(9).fillColor(muted).text("COURIER", left, y);
      doc.font("Helvetica").fontSize(10).fillColor(ink).text([order.shipment.courier, order.shipment.awb ? `AWB ${order.shipment.awb}` : null].filter(Boolean).join(" · "), left, doc.y + 3);
      y = doc.y + 16;
    }

    // Sign-off
    y = Math.max(y + 10, doc.y + 20);
    doc.font("Helvetica").fontSize(9).fillColor(muted);
    doc.text("Packed by ______________________", left, y);
    doc.text("Checked by ______________________", left + width / 2, y);
    doc.end();
  });

/** The slip of one order (staff with the fulfilment area). */
const packingSlipPdf = async (orderId) => {
  const order = await Order.findById(orderId).lean();
  if (!order) throw new AppError("Order not found", 404);
  if (!PACKABLE.includes(order.orderStatus)) {
    throw new AppError(order.orderStatus === "pending" ? "The order is not confirmed yet: there is nothing to pack" : `The order is ${order.orderStatus}: there is nothing to pack`, 400);
  }
  return { order, pdf: await renderSlip(order, await getSettings()) };
};

module.exports = { packingSlipPdf, PACKABLE };
