require("dotenv").config();

const validateEnv = require("./config/env");
const connectDB = require("./config/db");

const startServer = async () => {
  try {
    validateEnv();
    await connectDB();

    // Required after env validation so modules can read configuration safely.
    const app = require("./app");
    const PORT = process.env.PORT || 5000;

    app.listen(PORT, () => {
      console.log(`Server running on http://localhost:${PORT}`);
    });
  } catch (error) {
    console.error("Failed to start server:", error.message);
    process.exit(1);
  }
};

startServer();
