const express = require("express");
const mongoose = require("mongoose");
const cors = require("cors");
const helmet = require("helmet");

const uploadConfig = require("./config/uploads");
const { globalLimiter } = require("./middleware/rateLimit");
const { errorHandler, notFound } = require("./middleware/error");
const { isAllowedOrigin } = require("./config/cors");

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
const uploadRoutes = require("./modules/uploads/upload.routes");
const addressRoutes = require("./modules/addresses/address.routes");
const cartRoutes = require("./modules/cart/cart.routes");
const wishlistRoutes = require("./modules/wishlist/wishlist.routes");
const couponRoutes = require("./modules/coupons/coupon.routes");
const orderRoutes = require("./modules/orders/order.routes");
const shippingRoutes = require("./modules/shipping/shipping.routes");
const deliveryRoutes = require("./modules/shipping/delivery.routes");
const rebornRoutes = require("./modules/reborn/watch.routes");
const watchMakerRoutes = require("./modules/reborn/watchMaker.routes");
const promoTileRoutes = require("./modules/reborn/promoTile.routes");
const paymentRoutes = require("./modules/payments/payment.routes");
const inventoryRoutes = require("./modules/inventory/inventory.routes");
const adminRoutes = require("./modules/admin/admin.routes");
const reviewRoutes = require("./modules/reviews/review.routes");
const newsletterRoutes = require("./modules/newsletter/newsletter.routes");
const newsletterCampaignRoutes = require("./modules/newsletter/campaign.routes");
const galleryRoutes = require("./modules/gallery/gallery.routes");
const supportRoutes = require("./modules/support/support.routes");
const { router: returnRoutes } = require("./modules/returns/return.routes");
const myWatchesRoutes = require("./modules/myWatches/myWatches.routes");
const searchRoutes = require("./modules/search/search.routes");
const stockAlertRoutes = require("./modules/stockAlerts/stockAlerts.routes");
const settingsRoutes = require("./modules/settings/settings.routes");
const promotionRoutes = require("./modules/promotions/promotion.routes");
const bundleRoutes = require("./modules/bundles/bundle.routes");
const seoRoutes = require("./modules/seo/seo.routes");
const contentRoutes = require("./modules/content/content.routes");
const activityLog = require("./middleware/activityLog");

const app = express();

/**
 * Behind a host's proxy (Render), the visitor's address arrives in
 * X-Forwarded-For. Trusting one hop lets rate limits count real visitors
 * (not the proxy) and req.protocol read https. Production trusts one hop by
 * default; TRUST_PROXY overrides it (a number of hops, or "false").
 */
const trustProxy = (value = process.env.TRUST_PROXY, env = process.env.NODE_ENV) => {
  if (value === undefined || value === "") return env === "production" ? 1 : false;
  if (value === "false") return false;
  if (value === "true") return true;
  return /^\d+$/.test(value) ? Number(value) : value;
};
app.set("trust proxy", trustProxy());

app.use(helmet());
app.use(
  cors({
    origin: (origin, callback) => callback(null, isAllowedOrigin(origin)),
    credentials: true,
    // CSV downloads: the file name and the number of rows.
    exposedHeaders: ["Content-Disposition", "X-Row-Count"],
  })
);
app.use(
  express.json({
    limit: "1mb",
    // Razorpay signs the exact bytes it sends (payments webhook).
    verify: (req, res, buffer) => {
      if (req.originalUrl.startsWith("/api/payments/razorpay-webhook")) req.rawBody = buffer.toString("utf8");
    },
  })
);
app.use(express.urlencoded({ extended: true, limit: "1mb" }));

// /sitemap.xml and /robots.txt (outside /api: search engines ask for them at the root)
app.use(seoRoutes);

// Kept light for uptime pings (UptimeRobot every 5 minutes): no database
// query, only the connection's state. 503 while the database is away, so the
// monitor emails the owner.
app.get("/api/health", (req, res) => {
  const databaseUp = mongoose.connection.readyState === 1;
  res.status(databaseUp ? 200 : 503).json({
    success: databaseUp,
    message: databaseUp ? "Watch Strap API is healthy" : "Watch Strap API cannot reach the database",
    database: databaseUp ? "up" : "down",
    uptimeSeconds: Math.round(process.uptime()),
    timestamp: new Date().toISOString(),
  });
});

// Uploaded images. Helmet's default Cross-Origin-Resource-Policy
// (same-origin) would stop the frontend, served from another origin, from
// showing them, so it is relaxed for these static files only.
app.use(
  uploadConfig.publicPath,
  express.static(uploadConfig.dir, {
    fallthrough: false,
    index: false,
    maxAge: "30d",
    immutable: true, // file names are random and never reused
    setHeaders: (res) => {
      res.setHeader("Cross-Origin-Resource-Policy", "cross-origin");
    },
  })
);

app.use("/api", globalLimiter);

// Records admin changes for the activity log (after the response is sent).
app.use("/api", activityLog);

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

// Customer account
app.use("/api/addresses", addressRoutes);
app.use("/api/cart", cartRoutes);
app.use("/api/wishlist", wishlistRoutes);

// Checkout & orders
app.use("/api/coupons", couponRoutes);
app.use("/api/promotions", promotionRoutes);
app.use("/api/bundles", bundleRoutes);
app.use("/api/orders", orderRoutes);
app.use("/api/shipping", shippingRoutes);
app.use("/api/delivery", deliveryRoutes);
app.use("/api/reborn", rebornRoutes);
app.use("/api/watch-makers", watchMakerRoutes);
app.use("/api/promo-tiles", promoTileRoutes);
app.use("/api/payments", paymentRoutes);
app.use("/api/inventory", inventoryRoutes);
app.use("/api/reviews", reviewRoutes);
app.use("/api/newsletter", newsletterRoutes);
app.use("/api/newsletters", newsletterCampaignRoutes);
app.use("/api/gallery", galleryRoutes);
app.use("/api/support", supportRoutes);
app.use("/api/returns", returnRoutes);
app.use("/api/my-watches", myWatchesRoutes);
app.use("/api/search", searchRoutes);
app.use("/api/stock-alerts", stockAlertRoutes);

// Content: pages, blog and FAQ
app.use("/api/pages", contentRoutes.pages);
app.use("/api/blog", contentRoutes.blog);
app.use("/api/faqs", contentRoutes.faqs);

// Store settings and admin back office
app.use("/api/settings", settingsRoutes);
app.use("/api/admin", adminRoutes);

// Uploads
app.use("/api/uploads", uploadRoutes);

// Must stay last
app.use(notFound);
app.use(errorHandler);

module.exports = app;
module.exports.trustProxy = trustProxy;
