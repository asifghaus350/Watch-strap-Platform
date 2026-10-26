const ProductVariant = require("../../models/ProductVariant");
const Product = require("../../models/Product");
const AppError = require("../../errors/AppError");
const variantService = require("../catalog/productVariant.service");
const inventoryService = require("./inventory.service");

/**
 * Bulk update from a CSV file (admin dashboard, item 4). The file is the
 * one Inventory's "Download CSV" gives (or any sheet with a SKU column):
 * edit Stock, Low-stock alert at, Price (INR), Was price (INR) or Active,
 * upload it, check the preview, then apply. An empty cell leaves that
 * value as it is; columns we do not change (Product, Colour…) are ignored.
 * Nothing is applied while any row has a problem.
 */
const MAX_ROWS = 2000;

// Header names we read (the export's, and short ones a person might type).
const COLUMNS = {
  sku: ["sku"],
  stock: ["stock", "qty", "quantity"],
  lowStockThreshold: ["low-stock alert at", "low stock alert at", "low stock", "alert at"],
  price: ["price (inr)", "price"],
  compareAtPrice: ["was price (inr)", "was price", "mrp (inr)", "mrp", "compare at price"],
  active: ["active", "on sale"],
};

/** RFC 4180 CSV: quoted cells, doubled quotes, commas and line breaks inside quotes, CRLF or LF. */
const parseCsv = (text) => {
  const rows = [];
  let row = [];
  let cell = "";
  let quoted = false;
  const source = text.replace(/^﻿/, "");
  for (let i = 0; i < source.length; i += 1) {
    const char = source[i];
    if (quoted) {
      if (char === '"' && source[i + 1] === '"') {
        cell += '"';
        i += 1;
      } else if (char === '"') quoted = false;
      else cell += char;
    } else if (char === '"') quoted = true;
    else if (char === ",") {
      row.push(cell);
      cell = "";
    } else if (char === "\n" || char === "\r") {
      if (char === "\r" && source[i + 1] === "\n") i += 1;
      row.push(cell);
      rows.push(row);
      row = [];
      cell = "";
    } else cell += char;
  }
  if (cell !== "" || row.length) {
    row.push(cell);
    rows.push(row);
  }
  // Our export prefixes cells that start like a formula with ' (utils/csv.js).
  return rows.filter((cells) => cells.some((value) => value.trim() !== "")).map((cells) => cells.map((value) => value.trim().replace(/^'(?=[=+\-@])/, "")));
};

const toPaise = (value) => {
  const clean = value.replace(/[₹,\s]/g, "").replace(/^rs\.?/i, "");
  if (!/^\d+(\.\d{1,2})?$/.test(clean)) return null;
  return Math.round(Number(clean) * 100);
};
const toWhole = (value) => (/^\d+$/.test(value) ? Number(value) : null);
const YES = ["yes", "y", "true", "1", "on"];
const NO = ["no", "n", "false", "0", "off"];

const rupees = (paise) => (paise === null || paise === undefined ? "—" : `₹${(paise / 100).toLocaleString("en-IN", { maximumFractionDigits: 2 })}`);
const LABELS = { stock: "Stock", lowStockThreshold: "Low-stock alert at", price: "Price", compareAtPrice: "Was price", isActive: "Active" };
const shown = (field, value) =>
  field === "price" || field === "compareAtPrice" ? rupees(value) : field === "isActive" ? (value ? "yes" : "no") : String(value);

/**
 * Reads the file and works out every change, without saving anything.
 * @returns {{ rows: Array<{ line, sku, product, changes, error }>, summary }}
 */
const preview = async (csvText) => {
  const table = parseCsv(String(csvText || ""));
  if (table.length < 2) throw new AppError("The file has no rows under its header line", 400);
  if (table.length - 1 > MAX_ROWS) throw new AppError(`Up to ${MAX_ROWS} rows at a time; split the file`, 400);

  const header = table[0].map((name) => name.toLowerCase());
  const at = Object.fromEntries(Object.entries(COLUMNS).map(([key, names]) => [key, header.findIndex((name) => names.includes(name))]));
  if (at.sku < 0) throw new AppError("The file needs a SKU column (download the inventory CSV to start from)", 400);
  if (Object.entries(at).every(([key, index]) => key === "sku" || index < 0)) {
    throw new AppError("Nothing to update: add a Stock, Low-stock alert at, Price (INR), Was price (INR) or Active column", 400);
  }

  const skus = table.slice(1).map((cells) => (cells[at.sku] || "").toUpperCase());
  const variants = await ProductVariant.find({ sku: { $in: skus.filter(Boolean) } })
    .select("productId productKind sku stock lowStockThreshold price compareAtPrice isActive")
    .lean();
  const bySku = new Map(variants.map((variant) => [variant.sku, variant]));
  const products = await Product.find({ _id: { $in: variants.map((variant) => variant.productId) } }).select("name condition").lean();
  const productOf = new Map(products.map((product) => [String(product._id), product]));
  const seen = new Set();

  const rows = table.slice(1).map((cells, index) => {
    const line = index + 2;
    const sku = skus[index];
    const read = (key) => (at[key] >= 0 ? (cells[at[key]] ?? "") : "");
    const result = { line, sku, product: null, changes: [], error: null };
    const fail = (message) => ({ ...result, error: message });

    if (!sku) return fail("No SKU");
    if (seen.has(sku)) return fail("This SKU is in the file twice");
    seen.add(sku);
    const variant = bySku.get(sku);
    if (!variant) return fail("No product has this SKU");
    const product = productOf.get(String(variant.productId));
    result.product = product?.name ?? "";
    const next = {};

    const stock = read("stock");
    if (stock !== "") {
      if (toWhole(stock) === null) return fail(`Stock "${stock}" is not a whole number`);
      if (product?.condition === "vintage" && toWhole(stock) > 1) return fail("A vintage watch is one piece: stock 0 or 1");
      next.stock = toWhole(stock);
    }
    const level = read("lowStockThreshold");
    if (level !== "") {
      if (toWhole(level) === null) return fail(`Low-stock alert "${level}" is not a whole number`);
      next.lowStockThreshold = toWhole(level);
    }
    const price = read("price");
    if (price !== "") {
      if (!toPaise(price)) return fail(`Price "${price}" is not an amount in rupees`);
      next.price = toPaise(price);
    }
    const was = read("compareAtPrice");
    if (was !== "") {
      if (toPaise(was) === null) return fail(`Was price "${was}" is not an amount in rupees`);
      // 0 clears the was price.
      next.compareAtPrice = toPaise(was) || null;
    }
    const active = read("active").toLowerCase();
    if (active !== "") {
      if (!YES.includes(active) && !NO.includes(active)) return fail(`Active "${active}" should be yes or no`);
      next.isActive = YES.includes(active);
    }

    const finalPrice = next.price ?? variant.price;
    const finalWas = next.compareAtPrice !== undefined ? next.compareAtPrice : variant.compareAtPrice;
    if (finalWas && finalWas <= finalPrice) return fail(`The was price (${rupees(finalWas)}) must be above the price (${rupees(finalPrice)})`);

    for (const [field, value] of Object.entries(next)) {
      const before = variant[field] ?? null;
      if (value !== before) result.changes.push({ field, label: LABELS[field], from: shown(field, before), to: shown(field, value), value });
    }
    result.variantId = variant._id;
    result.kind = variant.productKind === "watch" ? "watch" : "strap";
    result.stockNow = variant.stock;
    return result;
  });

  const summary = {
    rows: rows.length,
    changed: rows.filter((row) => !row.error && row.changes.length).length,
    unchanged: rows.filter((row) => !row.error && !row.changes.length).length,
    problems: rows.filter((row) => row.error).length,
  };
  return { rows, summary };
};

/** What the screen shows: no internal ids or raw values. */
const forScreen = ({ rows, summary }) => ({
  summary,
  rows: rows.map(({ line, sku, product, changes, error }) => ({
    line,
    sku,
    product,
    error,
    changes: changes.map(({ field, label, from, to }) => ({ field, label, from, to })),
  })),
});

/** Saves every change of a file that has no problems. Stock moves go in the ledger as "CSV bulk update". */
const apply = async (csvText, { performedBy }) => {
  const result = await preview(csvText);
  if (result.summary.problems) {
    throw new AppError(`Fix the ${result.summary.problems} row(s) with problems first; nothing was changed`, 400);
  }

  let updated = 0;
  for (const row of result.rows.filter((item) => item.changes.length)) {
    const value = (field) => row.changes.find((change) => change.field === field)?.value;
    const fields = {};
    for (const field of ["price", "compareAtPrice", "lowStockThreshold"]) {
      if (row.changes.some((change) => change.field === field)) fields[field] = value(field);
    }
    if (Object.keys(fields).length) await variantService.updateProductVariant(row.variantId, fields, { performedBy, kind: row.kind });

    const stock = value("stock");
    if (stock !== undefined) {
      const current = (await ProductVariant.findById(row.variantId).select("stock").lean()).stock;
      if (stock !== current) {
        await inventoryService.adjustStock({ variantId: row.variantId, change: stock - current, reason: "CSV bulk update", performedBy });
      }
    }
    const active = value("isActive");
    if (active !== undefined) await variantService.setProductVariantStatus(row.variantId, active, { kind: row.kind });
    updated += 1;
  }
  return { ...forScreen(result), updated, label: `${updated} variant(s) from a CSV file` };
};

module.exports = { parseCsv, preview: async (csvText) => forScreen(await preview(csvText)), apply, MAX_ROWS };
