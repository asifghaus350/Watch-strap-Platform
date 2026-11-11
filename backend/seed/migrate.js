/**
 * One-off data migrations. Each step is idempotent, so running the script
 * again is safe.
 *
 * Run: npm run db:migrate
 */
require("dotenv").config();

const mongoose = require("mongoose");

const connectDB = require("../src/config/db");

const migrations = [
  {
    name: "Rename products.isNew to products.isNewArrival",
    async up(db) {
      const result = await db
        .collection("products")
        .updateMany({ isNew: { $exists: true } }, { $rename: { isNew: "isNewArrival" } });
      return `${result.modifiedCount} product(s) updated`;
    },
  },
  {
    name: "Add tokenVersion to users",
    async up(db) {
      const result = await db
        .collection("users")
        .updateMany({ tokenVersion: { $exists: false } }, { $set: { tokenVersion: 0 } });
      return `${result.modifiedCount} user(s) updated`;
    },
  },
  {
    name: "Give every newsletter subscriber an unsubscribe token",
    async up(db) {
      const crypto = require("crypto");
      const missing = await db.collection("subscribers").find({ unsubscribeToken: { $exists: false } }).project({ _id: 1 }).toArray();
      for (const { _id } of missing) {
        await db.collection("subscribers").updateOne({ _id }, { $set: { unsubscribeToken: crypto.randomBytes(24).toString("hex") } });
      }
      return `${missing.length} subscriber(s) updated`;
    },
  },
  {
    // 2026-10-20: policies for watches (returns, warranty, COD limit). Pages an
    // admin has edited since the seed are left alone; the new text is in seed/data/content.js.
    name: "Policy pages for watches",
    async up(db) {
      const { pages } = require("./data/content");
      const pagesCollection = db.collection("cmspages");
      const now = new Date();
      const done = [];
      for (const slug of ["shipping", "returns", "warranty", "privacy", "terms"]) {
        const page = pages.find((item) => item.slug === slug);
        const current = await pagesCollection.findOne({ slug });
        if (!current) {
          await pagesCollection.insertOne({ ...page, status: "published", publishedAt: now, createdAt: now, updatedAt: now });
          done.push(`${slug} added`);
        } else if (current.updatedAt - current.createdAt < 1000 && (current.body !== page.body || current.sortOrder !== page.sortOrder)) {
          await pagesCollection.updateOne(
            { _id: current._id },
            { $set: { body: page.body, summary: page.summary, sortOrder: page.sortOrder, updatedAt: now, createdAt: now } }
          );
          done.push(`${slug} updated`);
        }
      }
      return done.length ? done.join(", ") : "nothing to change";
    },
  },
  {
    // 2026-10-27: the demo watches' summary repeated the brand and "Men's watch"
    // shown just above it. Only the seed's own lines are replaced; a summary an
    // admin wrote is left alone.
    name: "Demo watch summaries",
    async up(db) {
      const { watchSummary, OLD_DEMO_LINE } = require("./watchSummary");
      const watches = await db.collection("products").find({ kind: "watch", shortDescription: OLD_DEMO_LINE }).toArray();
      for (const product of watches) {
        await db.collection("products").updateOne({ _id: product._id }, { $set: { shortDescription: watchSummary(product) } });
      }
      return `${watches.length} watch(es) updated`;
    },
  },
  {
    // 2026-11-11: product pages showed "Demo product created by the seed
    // script". Only descriptions that still hold that line are replaced; one
    // an admin wrote is left alone.
    name: "Product descriptions without the demo line",
    async up(db) {
      const { DEMO_LINE, strapDescription, watchDescription } = require("./productDescriptions");
      const products = await db.collection("products").find({ description: DEMO_LINE }).toArray();
      const makers = new Map((await db.collection("watchmakers").find().toArray()).map((maker) => [String(maker._id), maker.name]));
      const materials = new Map((await db.collection("materials").find().toArray()).map((material) => [String(material._id), material.name]));
      const now = new Date();
      for (const product of products) {
        let description;
        if (product.kind === "watch") {
          description = watchDescription(product, makers.get(String(product.watch?.makerId)));
        } else {
          const variant = await db.collection("productvariants").findOne({ productId: product._id, materialId: { $ne: null } });
          description = strapDescription(product, materials.get(String(variant?.materialId)));
        }
        await db.collection("products").updateOne({ _id: product._id }, { $set: { description, updatedAt: now } });
      }
      return `${products.length} product(s) updated`;
    },
  },
];

const migrate = async () => {
  try {
    await connectDB();
    const { db } = mongoose.connection;

    for (const migration of migrations) {
      const summary = await migration.up(db);
      console.log(`${migration.name}: ${summary}`);
    }
  } catch (error) {
    console.error("Migration failed:", error.message);
    process.exitCode = 1;
  } finally {
    await mongoose.connection.close();
  }
};

if (require.main === module) migrate();

module.exports = { migrations };
