/**
 * Makes the database indexes match the Mongoose schemas:
 * creates missing indexes and drops ones no longer defined.
 *
 * Run after any index change: npm run db:sync-indexes
 */
require("dotenv").config();

const fs = require("fs");
const path = require("path");
const mongoose = require("mongoose");

const connectDB = require("../src/config/db");

const MODELS_DIR = path.join(__dirname, "../src/models");

const syncIndexes = async () => {
  try {
    await connectDB();

    fs.readdirSync(MODELS_DIR)
      .filter((file) => file.endsWith(".js"))
      .forEach((file) => require(path.join(MODELS_DIR, file)));

    for (const model of Object.values(mongoose.models)) {
      const dropped = await model.syncIndexes();
      const note = dropped.length ? ` (dropped: ${dropped.join(", ")})` : "";
      console.log(`${model.modelName}: indexes in sync${note}`);
    }
  } catch (error) {
    console.error("Index sync failed:", error.message);
    process.exitCode = 1;
  } finally {
    await mongoose.connection.close();
  }
};

syncIndexes();
