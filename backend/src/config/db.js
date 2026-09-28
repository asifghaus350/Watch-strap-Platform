const mongoose = require("mongoose");

/**
 * Connects to MongoDB using MONGODB_URI. Throws on failure so the caller
 * decides how to exit.
 */
const connectDB = async (uri = process.env.MONGODB_URI) => {
  const connection = await mongoose.connect(uri);

  if (process.env.NODE_ENV !== "test") {
    console.log(`MongoDB connected: ${connection.connection.host}`);
  }

  return connection;
};

module.exports = connectDB;
