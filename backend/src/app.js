const express = require("express");
const cors = require("cors");
const helmet = require("helmet");

const authRoutes = require("./routes/authRoutes");
const userRoutes = require("./routes/userRoutes");

const categoryRoutes = require("./routes/categoryRoutes");
const collectionRoutes = require("./routes/collectionRoutes");
const materialRoutes = require("./routes/materialRoutes");
const colorRoutes = require("./routes/colorRoutes");
const productRoutes = require("./routes/productRoutes");
const productVariantRoutes = require("./routes/productVariantRoutes");

const errorMiddleware = require("./middleware/errorMiddleware");

const watchBrandRoutes = require("./routes/watchBrandRoutes");

const watchModelRoutes = require("./routes/watchModelRoutes");

const compatibilityRoutes = require("./routes/compatibilityRoutes");

const lugWidthRoutes = require("./routes/lugWidthRoutes");

const app = express();

app.use(helmet());

app.use(
  cors({
    origin: process.env.CLIENT_URL || "http://localhost:5173",
    credentials: true,
  })
);

app.use(express.json({ limit: "1mb" }));
app.use(express.urlencoded({ extended: true, limit: "1mb" }));

app.get("/", (req, res) => {
  res.status(200).json({
    success: true,
    message: "Watch Strap E-Commerce Platform API is running",
  });
});

app.get("/api/health", (req, res) => {
  res.status(200).json({
    success: true,
    message: "Watch Strap API is healthy",
    timestamp: new Date().toISOString(),
  });
});

// Authentication routes
app.use("/api/auth", authRoutes);

// User management routes
app.use("/api/users", userRoutes);

// Catalog routes
app.use("/api/categories", categoryRoutes);
app.use("/api/collections", collectionRoutes);
app.use("/api/materials", materialRoutes);
app.use("/api/colors", colorRoutes);
app.use("/api/products", productRoutes);
app.use("/api/product-variants", productVariantRoutes);
app.use("/api/watch-brands", watchBrandRoutes);
app.use("/api/watch-models", watchModelRoutes);
app.use("/api/compatibility", compatibilityRoutes);
app.use("/api/lug-widths", lugWidthRoutes);

// Centralized error handling
app.use(errorMiddleware);

// Watch Brand routes
app.use("/api/watch-brands", watchBrandRoutes);

module.exports = app;