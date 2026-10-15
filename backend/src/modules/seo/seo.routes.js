const express = require("express");

const seoService = require("./seo.service");

const router = express.Router();

// GET /sitemap.xml — every public page, for search engines (refreshed hourly by caches)
router.get("/sitemap.xml", async (req, res) => {
  res.type("application/xml").set("Cache-Control", "public, max-age=3600").send(await seoService.sitemapXml());
});

// GET /robots.txt — keeps private pages out of search results and points to the sitemap
router.get("/robots.txt", (req, res) => {
  res.type("text/plain").set("Cache-Control", "public, max-age=3600").send(seoService.robotsTxt());
});

module.exports = router;
