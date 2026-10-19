const Product = require("../../models/Product");
const ProductVariant = require("../../models/ProductVariant");
const Category = require("../../models/Category");
const CmsPage = require("../../models/CmsPage");
const BlogPost = require("../../models/BlogPost");
const Bundle = require("../../models/Bundle");
const WatchBrand = require("../../models/WatchBrand");
const WatchSeries = require("../../models/WatchSeries");
const WatchModel = require("../../models/WatchModel");
const WatchMaker = require("../../models/WatchMaker");
const { appUrl } = require("../email/mailer");
const { livePosts } = require("../content/content.service");
const { STRAPS, WATCHES } = require("../../utils/productKind");

/**
 * sitemap.xml and robots.txt for search engines (C37). Addresses use the
 * storefront's address (APP_URL, else the first CLIENT_URL); the storefront
 * host forwards /sitemap.xml and /robots.txt to the API.
 */

// The storefront's own pages that are always there.
const FIXED = ["/", "/shop", "/find-my-strap", "/watches", "/lug-width-guide", "/sets", "/reborn", "/reborn/watches", "/reborn/new", "/reborn/vintage", "/blog", "/faq", "/gallery", "/contact"];

const escapeXml = (text) => String(text).replace(/[<>&'"]/g, (char) => ({ "<": "&lt;", ">": "&gt;", "&": "&amp;", "'": "&apos;", '"': "&quot;" })[char]);

const day = (date) => (date ? new Date(date).toISOString().slice(0, 10) : null);

/** Every public address, with the day it last changed when known. */
const sitemapEntries = async () => {
  const now = new Date();
  const [products, categories, pages, posts, sets, brands, series, models, makerIds] = await Promise.all([
    Product.find({ isActive: true, minPrice: { $ne: null }, ...STRAPS }).select("slug updatedAt").lean(),
    Category.find({ isActive: true }).select("slug").lean(),
    CmsPage.find({ status: "published" }).select("slug updatedAt").lean(),
    BlogPost.find(livePosts(now)).select("slug updatedAt").lean(),
    Bundle.find({ isActive: true, $and: [{ $or: [{ startAt: null }, { startAt: { $lte: now } }] }, { $or: [{ endAt: null }, { endAt: { $gt: now } }] }] }).select("slug updatedAt").lean(),
    WatchBrand.find({ isActive: true }).select("slug").lean(),
    WatchSeries.find({ isActive: true }).select("slug brandId").lean(),
    WatchModel.find({ isActive: true }).select("slug seriesId").lean(),
    // Watch Reborn brand pages (M11): brands with a watch on sale.
    Product.distinct("watch.makerId", { ...WATCHES, isActive: true }),
  ]);
  // Watch pages (M11 Part 3): active watches with an active dial colour, of an active brand.
  const watchIds = await ProductVariant.distinct("productId", { productKind: "watch", isActive: true });
  const watches = await Product.find({ _id: { $in: watchIds }, ...WATCHES, isActive: true }).select("slug updatedAt watch.makerId").lean();
  const makers = await WatchMaker.find({ _id: { $in: makerIds }, isActive: true }).select("slug").sort({ sortOrder: 1 }).lean();

  const brandSlug = new Map(brands.map((brand) => [String(brand._id), brand.slug]));
  const seriesPath = new Map(
    series.filter((item) => brandSlug.has(String(item.brandId))).map((item) => [String(item._id), `${brandSlug.get(String(item.brandId))}/${item.slug}`])
  );

  return [
    ...FIXED.map((path) => ({ path })),
    ...categories.map((category) => ({ path: `/shop?category=${category.slug}` })),
    ...products.map((product) => ({ path: `/products/${product.slug}`, lastmod: day(product.updatedAt) })),
    ...brands.map((brand) => ({ path: `/watches/${brand.slug}` })),
    ...[...seriesPath.values()].map((path) => ({ path: `/watches/${path}` })),
    ...models.filter((model) => seriesPath.has(String(model.seriesId))).map((model) => ({ path: `/watches/${seriesPath.get(String(model.seriesId))}/${model.slug}` })),
    ...sets.map((set) => ({ path: `/sets/${set.slug}`, lastmod: day(set.updatedAt) })),
    ...makers.map((maker) => ({ path: `/reborn/brand/${maker.slug}` })),
    ...watches
      .filter((watch) => makers.some((maker) => String(maker._id) === String(watch.watch.makerId)))
      .map((watch) => ({ path: `/reborn/watch/${watch.slug}`, lastmod: day(watch.updatedAt) })),
    ...pages.map((page) => ({ path: `/pages/${page.slug}`, lastmod: day(page.updatedAt) })),
    ...posts.map((post) => ({ path: `/blog/${post.slug}`, lastmod: day(post.updatedAt) })),
  ];
};

const sitemapXml = async () => {
  const entries = await sitemapEntries();
  const urls = entries
    .map(({ path, lastmod }) => `  <url><loc>${escapeXml(appUrl(path))}</loc>${lastmod ? `<lastmod>${lastmod}</lastmod>` : ""}</url>`)
    .join("\n");
  return `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${urls}\n</urlset>\n`;
};

/** Private and personal pages are kept out of search results. */
const robotsTxt = () =>
  [
    "User-agent: *",
    "Disallow: /admin",
    "Disallow: /account",
    "Disallow: /cart",
    "Disallow: /checkout",
    "Disallow: /order/",
    "Disallow: /support/",
    "Disallow: /compare",
    "Disallow: /reset-password",
    "Disallow: /verify-email",
    "Disallow: /newsletter/unsubscribe",
    "",
    `Sitemap: ${appUrl("/sitemap.xml")}`,
    "",
  ].join("\n");

module.exports = { sitemapEntries, sitemapXml, robotsTxt };
