/**
 * Saves the photos you uploaded (product and variant) to seed/local/photos.json,
 * so `npm run seed` can put them back. The seed also does this by itself
 * before it wipes; run this after adding photos if you want a copy right away.
 *
 * Run: npm run photos:save
 */
require("dotenv").config({ quiet: true });

const mongoose = require("mongoose");

const connectDB = require("../src/config/db");
const { FILE, savePhotos } = require("../seed/localPhotos");

(async () => {
  try {
    await connectDB();
    console.log(`Saved the photos of ${await savePhotos()} product(s) from ${mongoose.connection.name} to ${FILE}`);
  } catch (error) {
    console.error("Could not save the photos:", error.message);
    process.exitCode = 1;
  } finally {
    await mongoose.connection.close();
  }
})();
