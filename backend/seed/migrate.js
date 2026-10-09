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

migrate();
