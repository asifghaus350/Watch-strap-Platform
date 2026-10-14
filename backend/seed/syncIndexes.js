/**
 * Makes the database indexes match the Mongoose schemas:
 * creates missing indexes and drops ones no longer defined.
 *
 * Run after any index change: npm run db:sync-indexes
 * It first repairs data that would break a unique index (see dataRepair.js).
 */
require("dotenv").config();

const fs = require("fs");
const path = require("path");
const mongoose = require("mongoose");

const connectDB = require("../src/config/db");
const { repairData } = require("./dataRepair");

const MODELS_DIR = path.join(__dirname, "../src/models");

const syncIndexes = async () => {
  try {
    await connectDB();

    fs.readdirSync(MODELS_DIR)
      .filter((file) => file.endsWith(".js"))
      .forEach((file) => require(path.join(MODELS_DIR, file)));

    // Data from before the unique rules (C31) would stop the new indexes.
    const repaired = await repairData();
    console.log(
      `Repaired: ${repaired.defaultAddresses} customers with several default addresses, ` +
        `${repaired.carts} carts with a strap twice, ${repaired.wishlists} wishlists with a product twice, ` +
        `${repaired.promotionUses} promotion use counts.`
    );
    if (repaired.duplicateNames.length) {
      console.error("These names are used more than once (ignoring upper and lower case). Rename one of each in the admin panel, then run this again:");
      for (const { model, name, count } of repaired.duplicateNames) console.error(`  ${model}: "${name}" (${count} times)`);
      process.exitCode = 1;
      return;
    }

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
