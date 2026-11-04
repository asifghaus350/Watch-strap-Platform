/**
 * npm run setup:live
 *
 * Copies the shop from this laptop's database into an EMPTY live database
 * (MongoDB Atlas) and uploads its photos to Cloudinary. See seed/liveSetup.js
 * for what is and is not copied, and docs/DEPLOYMENT.md step 9.
 *
 * The live addresses are given only for this one command, so nothing else
 * (seed, migrate) can touch the live database by mistake:
 *
 *   PowerShell:
 *   $env:LIVE_MONGODB_URI="mongodb+srv://..."; $env:LIVE_CLOUDINARY_URL="cloudinary://..."; npm run setup:live
 *
 * It asks for the owner's name, email and password, then for the live
 * database's name to confirm. Without a terminal (or with -- --yes), it reads
 * LIVE_OWNER_NAME, LIVE_OWNER_EMAIL and LIVE_OWNER_PASSWORD instead.
 */
require("dotenv").config({ quiet: true });

const fs = require("fs");
const path = require("path");
const readline = require("readline");
const mongoose = require("mongoose");

const uploadConfig = require("../src/config/uploads");
const { setupLive } = require("../seed/liveSetup");

const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const MIN_PASSWORD = 10;

const ask = (question, { hidden = false } = {}) =>
  new Promise((resolve) => {
    const rl = readline.createInterface({ input: process.stdin, output: process.stdout, terminal: true });
    if (hidden) {
      // Shows a * for each typed character instead of the password.
      rl._writeToOutput = (text) => {
        if (text.includes(question)) rl.output.write(text);
        else if (/[\r\n]/.test(text)) rl.output.write("\n");
        else rl.output.write("*".repeat(text.length));
      };
    }
    rl.question(question, (answer) => {
      rl.close();
      resolve(answer.trim());
    });
  });

const databaseOf = (uri) => {
  const match = /^mongodb(?:\+srv)?:\/\/(?:[^@/]+@)?([^/?]+)\/([^?]*)/.exec(uri || "");
  return match ? { host: match[1], name: match[2] } : null;
};

const ownerDetails = async (interactive) => {
  if (!interactive) {
    return { name: process.env.LIVE_OWNER_NAME, email: process.env.LIVE_OWNER_EMAIL, password: process.env.LIVE_OWNER_PASSWORD };
  }
  console.log("\nThe owner account for the live shop (the demo accounts are not copied):");
  const name = await ask("  Your name: ");
  const email = (await ask("  Your email: ")).toLowerCase();
  const password = await ask(`  Password (at least ${MIN_PASSWORD} characters): `, { hidden: true });
  const again = await ask("  Password again: ", { hidden: true });
  if (password !== again) throw new Error("The two passwords are different");
  return { name, email, password };
};

const run = async () => {
  const sourceUri = process.env.MONGODB_URI;
  const targetUri = process.env.LIVE_MONGODB_URI;
  const cloudinaryUrl = process.env.LIVE_CLOUDINARY_URL;
  const source = databaseOf(sourceUri);
  const target = databaseOf(targetUri);

  if (!targetUri) throw new Error('Set LIVE_MONGODB_URI to the Atlas address for this command, e.g. $env:LIVE_MONGODB_URI="mongodb+srv://..."; npm run setup:live');
  if (!target?.name) throw new Error("LIVE_MONGODB_URI must end with the database name, e.g. ...mongodb.net/watch_strap_live?retryWrites=true");
  if (!source?.name) throw new Error("MONGODB_URI in backend/.env (the laptop's database) is not set");
  if (source.host === target.host && source.name === target.name) throw new Error("LIVE_MONGODB_URI is the laptop's own database");
  if (/_(e2e|check)$/.test(target.name)) throw new Error(`"${target.name}" is a test database name`);
  if (!cloudinaryUrl) throw new Error('Set LIVE_CLOUDINARY_URL too (cloudinary://<key>:<secret>@<cloud>), so the photos go to Cloudinary');

  // Only this process uploads to Cloudinary; parse it now so a typo stops here.
  process.env.CLOUDINARY_URL = cloudinaryUrl;
  const cloudinary = require("../src/modules/uploads/cloudinaryStorage");
  cloudinary.parseCloudinaryUrl();

  const interactive = process.stdin.isTTY && !process.argv.includes("--yes");
  console.log(`From (this laptop): ${source.name} on ${source.host}`);
  console.log(`To   (live):        ${target.name} on ${target.host}`);

  const owner = await ownerDetails(interactive);
  if (!owner.name) throw new Error("Give the owner's name");
  if (!EMAIL.test(owner.email || "")) throw new Error("Give a valid owner email");
  if ((owner.password || "").length < MIN_PASSWORD) throw new Error(`The owner password needs at least ${MIN_PASSWORD} characters`);

  if (interactive) {
    const typed = await ask(`\nType the live database name (${target.name}) to start: `);
    if (typed !== target.name) throw new Error("Stopped: the name did not match. Nothing was changed.");
  }

  const sourceConnection = await mongoose.createConnection(sourceUri).asPromise();
  await mongoose.connect(targetUri);
  try {
    let count = 0;
    const uploadFile = async (uploadPath) => {
      const buffer = await fs.promises.readFile(path.join(uploadConfig.dir, ...uploadPath.split("/")));
      const { url } = await cloudinary.save(buffer, { ext: "webp", mime: "image/webp" });
      count += 1;
      if (count % 10 === 0) console.log(`  ${count} photos uploaded...`);
      return url;
    };

    console.log("\nUploading the photos first (nothing is written until every photo is up), then copying...");
    const report = await setupLive({ sourceDb: sourceConnection.db, owner, uploadFile, log: (line) => console.log(`  ${line}`) });

    console.log(`\nDone. The live database "${report.database}" is ready.`);
    console.log(`  Owner: ${report.owner} (sign in at <storefront>/admin, then turn on two-step sign-in)`);
    console.log(`  Photos uploaded to Cloudinary: ${report.photosUploaded}`);
    console.log(`  Variants with opening stock: ${report.openingStock}`);
    if (report.photosMissing.length) {
      console.log(`\n  ${report.photosMissing.length} photo(s) were left out because the file is missing from backend/uploads:`);
      report.photosMissing.forEach((url) => console.log(`    ${url}`));
    }
    if (report.productsWithoutPhotos.length) {
      console.log(`\n  ${report.productsWithoutPhotos.length} product(s) still show demo pictures. Add photos in the live admin, or hide them:`);
      report.productsWithoutPhotos.forEach((name) => console.log(`    ${name}`));
    }
    if (report.leftovers.length) {
      console.log("\n  Settings or pages still mention laptop or demo addresses. Change them in the live admin:");
      report.leftovers.forEach((text) => console.log(`    ${text}`));
    }
    console.log("\nClose this terminal now, so the next command uses the laptop's database again.");
  } finally {
    await sourceConnection.close();
    await mongoose.disconnect();
  }
};

run().catch(async (error) => {
  console.error(`\nsetup:live stopped: ${error.message}`);
  console.error("A photo upload problem leaves the live database untouched: fix it and run again. If it stopped while copying, delete the live database in Atlas (Browse Collections, drop the database) first.");
  await mongoose.disconnect().catch(() => {});
  process.exitCode = 1;
});
