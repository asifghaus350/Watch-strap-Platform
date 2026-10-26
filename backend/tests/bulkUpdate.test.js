const { db, api, bearer, createAdmin, createUser } = require("./helpers");
const { seedShop } = require("./shopFixtures");
const ProductVariant = require("../src/models/ProductVariant");
const Product = require("../src/models/Product");
const InventoryTransaction = require("../src/models/InventoryTransaction");
const ActivityLog = require("../src/models/ActivityLog");
const { parseCsv } = require("../src/modules/inventory/bulkUpdate.service");

beforeAll(db.connect);
afterEach(db.clear);
afterAll(db.disconnect);

const preview = (token, csv) => api().post("/api/inventory/bulk-update/preview").set(bearer(token)).send({ csv });
const apply = (token, csv) => api().post("/api/inventory/bulk-update").set(bearer(token)).send({ csv });

describe("bulk update from a CSV file", () => {
  it("reads quoted cells, doubled quotes, line breaks inside quotes, a BOM and the export's formula guard", () => {
    expect(parseCsv('﻿SKU,Product\r\nCT-TAN,"Tan, ""classic""\nstrap"\r\n\r\nX,\'-5\n')).toEqual([
      ["SKU", "Product"],
      ["CT-TAN", 'Tan, "classic"\nstrap'],
      ["X", "-5"],
    ]);
  });

  it("previews the inventory CSV the admin edited, then applies it with stock moves in the ledger", async () => {
    const { tan, black } = await seedShop();
    const { token } = await createAdmin();
    // The export's own columns: Product, Colour… are ignored; empty cells change nothing.
    const csv = [
      "SKU,Product,Colour,Size or lug width,Stock,Low-stock alert at,Stock state,Price (INR),Was price (INR),Active",
      "ct-tan,Classic Tan,,20mm,12,3,in stock,1099.00,1499,yes",
      "CT-BLK,Classic Tan,,20mm,,,,,,no",
    ].join("\r\n");

    const shown = await preview(token, csv);
    expect(shown.status).toBe(200);
    expect(shown.body.data.summary).toEqual({ rows: 2, changed: 2, unchanged: 0, problems: 0 });
    expect(shown.body.data.rows[0]).toMatchObject({
      line: 2,
      sku: "CT-TAN",
      product: "Classic Tan",
      error: null,
      changes: [
        { field: "stock", from: "5", to: "12" },
        { field: "lowStockThreshold", from: "5", to: "3" },
        { field: "price", from: "₹999", to: "₹1,099" },
        { field: "compareAtPrice", from: "—", to: "₹1,499" },
      ],
    });
    expect(shown.body.data.rows[1].changes).toEqual([{ field: "isActive", label: "Active", from: "yes", to: "no" }]);
    // A preview saves nothing.
    expect((await ProductVariant.findById(tan._id).lean()).stock).toBe(5);

    const done = await apply(token, csv);
    expect(done.status).toBe(200);
    expect(done.body.data.updated).toBe(2);
    expect(await ProductVariant.findById(tan._id).lean()).toMatchObject({ stock: 12, lowStockThreshold: 3, price: 109900, compareAtPrice: 149900 });
    expect((await ProductVariant.findById(black._id).lean()).isActive).toBe(false);
    expect(await InventoryTransaction.findOne({ variantId: tan._id }).lean()).toMatchObject({ quantity: 7, newStock: 12, reason: "CSV bulk update" });
    // The product's "from" price follows.
    expect((await Product.findById(tan.productId).lean()).minPrice).toBe(109900);

    await new Promise((resolve) => setTimeout(resolve, 50));
    const logs = await ActivityLog.find({ action: "inventory.bulk_update" }).lean();
    expect(logs.map((log) => log.summary)).toEqual(["Updated 2 variant(s) from a CSV file"]);
  });

  it("lists every problem and changes nothing while one is left", async () => {
    const { tan } = await seedShop();
    const { token } = await createAdmin();
    const csv = [
      "sku,stock,price,mrp,active",
      "CT-TAN,abc,,,",
      "NOPE-1,1,,,",
      "CT-BLK,,1500,1400,",
      "CT-BLK,1,,,",
      ",1,,,",
      "CT-TAN,,,,maybe",
    ].join("\n");

    const shown = (await preview(token, csv)).body.data;
    expect(shown.rows.map((row) => row.error)).toEqual([
      'Stock "abc" is not a whole number',
      "No product has this SKU",
      "The was price (₹1,400) must be above the price (₹1,500)",
      "This SKU is in the file twice",
      "No SKU",
      "This SKU is in the file twice",
    ]);
    const refused = await apply(token, csv);
    expect(refused.status).toBe(400);
    expect(refused.body.message).toBe("Fix the 6 row(s) with problems first; nothing was changed");
    expect((await ProductVariant.findById(tan._id).lean()).stock).toBe(5);

    expect((await preview(token, "Product,Colour\nTan,Brown")).body.message).toBe("The file needs a SKU column (download the inventory CSV to start from)");
    expect((await preview(token, "SKU,Product\nCT-TAN,Tan")).body.message).toMatch(/^Nothing to update/);
  });

  it("keeps a vintage watch to one piece, and is for inventory staff only", async () => {
    const { black } = await seedShop();
    await Product.updateOne({ _id: black.productId }, { kind: "watch", condition: "vintage" });
    await ProductVariant.updateOne({ _id: black._id }, { productKind: "watch" });
    const { token } = await createAdmin();
    expect((await preview(token, "SKU,Stock\nCT-BLK,2")).body.data.rows[0].error).toBe("A vintage watch is one piece: stock 0 or 1");

    const customer = await createUser();
    expect((await preview(customer.token, "SKU,Stock\nCT-BLK,1")).status).toBe(403);
    const support = await createUser({ role: "support" });
    expect((await apply(support.token, "SKU,Stock\nCT-BLK,1")).status).toBe(403);
  });
});
