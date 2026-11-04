/**
 * Fills the local database with demo data.
 *
 * WARNING: deletes every existing record first. Refuses to run unless
 * NODE_ENV is "development", so it cannot wipe a staging or production DB.
 * When the database already has products, it asks you to type its name
 * first (skip with `npm run seed -- --yes`). The photos you uploaded are
 * saved before the wipe and put back afterwards (seed/localPhotos.js).
 *
 * Run: npm run seed
 */
require("dotenv").config();

const readline = require("readline/promises");
const mongoose = require("mongoose");

const connectDB = require("../src/config/db");
const Product = require("../src/models/Product");
const { seedDatabase } = require("./seedDatabase");
const { FILE, keepsPhotos, savePhotos, restorePhotos } = require("./localPhotos");

/** Asks before wiping a database that holds products, when someone is at the keyboard. */
const confirmed = async (name) => {
  if (process.argv.includes("--yes") || !keepsPhotos(name) || !process.stdin.isTTY) return true;
  if (!(await Product.exists({}))) return true;
  const ask = readline.createInterface({ input: process.stdin, output: process.stdout });
  const answer = await ask.question(
    `\nThis deletes EVERYTHING in "${name}" (products, orders, customers, settings) and puts demo data in.\n` +
      `Your uploaded product photos are kept. Type the database name to go on: `
  );
  ask.close();
  return answer.trim() === name;
};

const run = async () => {
  if ((process.env.NODE_ENV || "").toLowerCase() !== "development") {
    console.error(
      `Refusing to seed: NODE_ENV is "${process.env.NODE_ENV || ""}". ` +
        "The seed deletes all data, so it only runs with NODE_ENV=development."
    );
    process.exitCode = 1;
    return;
  }

  try {
    await connectDB();
    const name = mongoose.connection.name;
    if (!(await confirmed(name))) {
      console.log("Nothing changed: the seed was stopped.");
      return;
    }

    const keep = keepsPhotos(name);
    if (keep) console.log(`Saved the photos of ${await savePhotos()} product(s) to ${FILE}`);
    console.log(`Seeding ${name} (all existing data will be replaced)...`);

    const summary = await seedDatabase();
    if (keep) console.log(`Put your photos back on ${await restorePhotos()} product(s).`);

    console.log(
      `Created ${summary.users} users, ${summary.watchBrands} watch brands, ` +
        `${summary.watchSizes} watch sizes, ${summary.products} products, ` +
        `${summary.variants} variants, ${summary.mappings} compatibility mappings, ` +
        `${summary.watchMakers} Watch Reborn brands with ${summary.newWatches} new and ${summary.vintageWatches} vintage watches and ${summary.promoTiles} promo tiles, ` +
        `${summary.coupons} coupons, ${summary.promotions} promotions, ${summary.bundles} sets, ${summary.orders} orders, ${summary.reviews} reviews, ` +
        `${summary.pages} pages, ${summary.posts} blog posts, ${summary.faqs} FAQs, ` +
        `${summary.galleryPhotos} gallery photos, ${summary.supportRequests} support requests and ${summary.subscribers} subscribers.`
    );
    console.log(`Coupons to try at checkout: ${summary.couponCodes.join(", ")}`);
    console.log("\nDemo logins (local development only):");
    for (const { role, email, password } of summary.credentials) {
      console.log(`  ${role.padEnd(8)} ${email}  /  ${password}`);
    }
  } catch (error) {
    console.error("Seed failed:", error.message);
    process.exitCode = 1;
  } finally {
    await mongoose.connection.close();
  }
};

run();
