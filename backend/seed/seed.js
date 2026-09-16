require("dotenv").config();

const connectDB = require("../src/config/db");
const User = require("../src/models/User");

const seedAdmin = async () => {
  try {
    await connectDB();

    const adminEmail = "admin@watchstrap.local";
    const adminPassword = "Admin@12345";

    const existingAdmin = await User.findOne({
      email: adminEmail,
    });

    if (existingAdmin) {
      if (existingAdmin.role !== "admin") {
        existingAdmin.role = "admin";
        await existingAdmin.save();

        console.log("Existing user promoted to admin successfully.");
      } else {
        console.log("Admin user already exists. No changes made.");
      }

      return;
    }

    await User.create({
      name: "Watch Strap Admin",
      email: adminEmail,
      password: adminPassword,
      role: "admin",
      isActive: true,
    });

    console.log("Admin user created successfully.");
    console.log(`Email: ${adminEmail}`);
    console.log(`Password: ${adminPassword}`);
  } catch (error) {
    console.error("Admin seed failed:", error.message);
    process.exitCode = 1;
  } finally {
    const mongoose = require("mongoose");

    if (mongoose.connection.readyState !== 0) {
      await mongoose.connection.close();
      console.log("MongoDB connection closed.");
    }
  }
};

seedAdmin();