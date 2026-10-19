/**
 * Fills the local database with demo data.
 *
 * WARNING: deletes every existing record first. Refuses to run unless
 * NODE_ENV is "development", so it cannot wipe a staging or production DB.
 *
 * Run: npm run seed
 */
require("dotenv").config();

const mongoose = require("mongoose");

const connectDB = require("../src/config/db");
const { seedDatabase } = require("./seedDatabase");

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
    console.log(`Seeding ${mongoose.connection.name} (all existing data will be replaced)...`);

    const summary = await seedDatabase();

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
