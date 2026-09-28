const express = require("express");
const cors = require("cors");
const helmet = require("helmet");

const { globalLimiter } = require("./middleware/rateLimit");
const { errorHandler, notFound } = require("./middleware/error");

const authRoutes = require("./modules/auth/auth.routes");
const userRoutes = require("./modules/users/user.routes");
const categoryRoutes = require("./modules/catalog/category.routes");
const collectionRoutes = require("./modules/catalog/collection.routes");
const materialRoutes = require("./modules/catalog/material.routes");
const colorRoutes = require("./modules/catalog/color.routes");
const productRoutes = require("./modules/catalog/product.routes");
const productVariantRoutes = require("./modules/catalog/productVariant.routes");
const lugWidthRoutes = require("./modules/watches/lugWidth.routes");
const watchBrandRoutes = require("./modules/watches/watchBrand.routes");
const watchSeriesRoutes = require("./modules/watches/watchSeries.routes");
const watchModelRoutes = require("./modules/watches/watchModel.routes");
const watchSizeRoutes = require("./modules/watches/watchSize.routes");
const compatibilityRoutes = require("./modules/compatibility/compatibility.routes");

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

app.get("/api/health", (req, res) => {
  res.status(200).json({
    success: true,
    message: "Watch Strap API is healthy",
    timestamp: new Date().toISOString(),
  });
});

app.use("/api", globalLimiter);

// Auth & users
app.use("/api/auth", authRoutes);
app.use("/api/users", userRoutes);

// Catalog
app.use("/api/categories", categoryRoutes);
app.use("/api/collections", collectionRoutes);
app.use("/api/materials", materialRoutes);
app.use("/api/colors", colorRoutes);
app.use("/api/products", productRoutes);
app.use("/api/product-variants", productVariantRoutes);

// Watches & compatibility
app.use("/api/lug-widths", lugWidthRoutes);
app.use("/api/watch-brands", watchBrandRoutes);
app.use("/api/watch-series", watchSeriesRoutes);
app.use("/api/watch-models", watchModelRoutes);
app.use("/api/watch-sizes", watchSizeRoutes);
app.use("/api/compatibility", compatibilityRoutes);

// Must stay last
app.use(notFound);
app.use(errorHandler);

module.exports = app;
