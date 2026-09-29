/**
 * Builds the Postman collection from the definitions below.
 *
 * Regenerate after changing endpoints:
 *   node docs/postman/build-collection.js
 *
 * Works with the seed data (npm run seed): slugs such as "apple" and
 * "cocktail-time" come from backend/seed/data.
 */
const fs = require("fs");
const path = require("path");

const OUTPUT = path.join(__dirname, "Watch-Strap-Platform.postman_collection.json");

const VARIABLES = [
  ["baseUrl", "http://localhost:5000"],
  ["adminToken", ""],
  ["customerToken", ""],
  ["customerId", ""],
  ["categoryId", ""],
  ["productId", ""],
  ["productSlug", ""],
  ["variantId", ""],
  ["proprietaryVariantId", ""],
  ["brandId", ""],
  ["seriesId", ""],
  ["modelId", ""],
  ["sizeId", ""],
  ["lugWidthId", ""],
  ["mappingId", ""],
];

/** Test script lines that save a value from the response into a variable. */
const save = (variable, expression) =>
  `if (pm.response.code < 300) { pm.collectionVariables.set("${variable}", ${expression}); }`;

const okTest = 'pm.test("status is 2xx", () => pm.response.to.be.success);';

const request = (name, method, urlPath, options = {}) => {
  const {
    auth = "admin",
    body,
    query = [],
    tests = [],
    description,
    formData,
    statusTest = okTest,
  } = options;

  const url = {
    raw: `{{baseUrl}}${urlPath}${query.length ? `?${query.map(([k, v]) => `${k}=${v}`).join("&")}` : ""}`,
    host: ["{{baseUrl}}"],
    path: urlPath.split("/").filter(Boolean),
    ...(query.length ? { query: query.map(([key, value]) => ({ key, value })) } : {}),
  };

  const item = {
    name,
    request: {
      method,
      url,
      auth:
        auth === "none"
          ? { type: "noauth" }
          : {
              type: "bearer",
              bearer: [
                { key: "token", value: auth === "customer" ? "{{customerToken}}" : "{{adminToken}}", type: "string" },
              ],
            },
      header: [],
      ...(description ? { description } : {}),
    },
    event: [{ listen: "test", script: { type: "text/javascript", exec: [statusTest, ...tests] } }],
  };

  if (body) {
    item.request.header.push({ key: "Content-Type", value: "application/json" });
    item.request.body = { mode: "raw", raw: JSON.stringify(body, null, 2), options: { raw: { language: "json" } } };
  }

  if (formData) {
    item.request.body = { mode: "formdata", formdata: formData };
  }

  return item;
};

const folder = (name, items, description) => ({ name, ...(description ? { description } : {}), item: items });

const collection = {
  info: {
    name: "Watch Strap Platform API",
    schema: "https://schema.getpostman.com/json/collection/v2.1.0/collection.json",
    description:
      "API for the Watch Strap Platform.\n\n" +
      "1. Start the backend and run `npm run seed`.\n" +
      "2. Run **Auth → Login as admin** and **Login as customer**: tokens are saved automatically.\n" +
      "3. Run folders top to bottom: list requests save the ids later requests use.\n\n" +
      "Prices in request bodies are integer paise (₹2,499 = 249900). Prices in query strings are rupees.",
  },
  variable: VARIABLES.map(([key, value]) => ({ key, value })),
  item: [
    folder("Health", [request("Health check", "GET", "/api/health", { auth: "none" })]),

    folder("Auth", [
      request("Login as admin", "POST", "/api/auth/login", {
        auth: "none",
        body: { email: "admin@watchstrap.local", password: "Admin@12345" },
        tests: [save("adminToken", "pm.response.json().data.token")],
      }),
      request("Login as customer", "POST", "/api/auth/login", {
        auth: "none",
        body: { email: "asha@example.com", password: "Customer@123" },
        tests: [
          save("customerToken", "pm.response.json().data.token"),
          save("customerId", "pm.response.json().data.user._id"),
        ],
      }),
      request("Register customer", "POST", "/api/auth/register", {
        auth: "none",
        body: {
          name: "New Customer",
          email: "new.customer.{{$timestamp}}@example.com",
          password: "Password123",
        },
      }),
      request("Get profile", "GET", "/api/auth/profile", { auth: "customer" }),
      request("Update profile", "PUT", "/api/auth/profile", {
        auth: "customer",
        body: { name: "Asha R." },
      }),
      request("Change password", "PUT", "/api/auth/change-password", {
        auth: "customer",
        body: { currentPassword: "Customer@123", newPassword: "Customer@456" },
        description: "Logs out every other session and returns a new token.",
        tests: [save("customerToken", "pm.response.json().data.token")],
      }),
      request("Change password back", "PUT", "/api/auth/change-password", {
        auth: "customer",
        body: { currentPassword: "Customer@456", newPassword: "Customer@123" },
        description: "Restores the demo password so the collection can run again.",
        tests: [save("customerToken", "pm.response.json().data.token")],
      }),
      request("Logout", "POST", "/api/auth/logout", { auth: "customer" }),
    ]),

    folder("Users (admin)", [
      request("Get user", "GET", "/api/users/{{customerId}}"),
      request("Deactivate user", "PATCH", "/api/users/{{customerId}}/status", {
        body: { isActive: false },
        description: "Their tokens stop working immediately.",
      }),
      request("Activate user", "PATCH", "/api/users/{{customerId}}/status", {
        body: { isActive: true },
      }),
    ]),

    folder(
      "Catalog",
      [
        request("List categories", "GET", "/api/categories", {
          auth: "none",
          tests: [save("categoryId", "pm.response.json().data[0]._id")],
        }),
        request("List strap-type categories", "GET", "/api/categories", {
          auth: "none",
          query: [["type", "strapType"]],
        }),
        request("Get category", "GET", "/api/categories/{{categoryId}}", { auth: "none" }),
        request("Create category", "POST", "/api/categories", {
          body: {
            name: "Metal Straps {{$timestamp}}",
            slug: "metal-{{$timestamp}}",
            type: "strapType",
            sortOrder: 6,
          },
        }),
        request("Update category (partial)", "PUT", "/api/categories/{{categoryId}}", {
          body: { description: "Hand-finished leather straps" },
        }),
        request("Deactivate category", "PATCH", "/api/categories/{{categoryId}}/status", {
          body: { isActive: false },
        }),
        request("Activate category", "PATCH", "/api/categories/{{categoryId}}/status", {
          body: { isActive: true },
        }),
        request("List collections", "GET", "/api/collections", { auth: "none" }),
        request("List materials", "GET", "/api/materials", { auth: "none" }),
        request("List colors", "GET", "/api/colors", { auth: "none" }),
        request("List lug widths", "GET", "/api/lug-widths", {
          auth: "none",
          tests: [save("lugWidthId", 'pm.response.json().data.find((w) => w.value === 20)._id')],
        }),
      ],
      "Categories, collections, materials and colors share the same routes: GET, GET /:id, POST, PUT /:id, PATCH /:id/status."
    ),

    folder("Products", [
      request("List products", "GET", "/api/products", {
        auth: "none",
        tests: [
          save("productId", "pm.response.json().data[0]._id"),
          save("productSlug", "pm.response.json().data[0].slug"),
        ],
      }),
      request("Search products", "GET", "/api/products", {
        auth: "none",
        query: [["search", "leather"]],
      }),
      request("Filter and sort", "GET", "/api/products", {
        auth: "none",
        query: [
          ["material", "full-grain-leather"],
          ["lugWidth", "20mm"],
          ["maxPrice", "2600"],
          ["inStock", "true"],
          ["sort", "price_asc"],
          ["limit", "12"],
        ],
      }),
      request("On sale", "GET", "/api/products", { auth: "none", query: [["onSale", "true"]] }),
      request("Best sellers", "GET", "/api/products", {
        auth: "none",
        query: [["sort", "best_selling"], ["limit", "4"]],
      }),
      request("Admin: include inactive", "GET", "/api/products", { query: [["includeInactive", "true"]] }),
      request("Get product by slug", "GET", "/api/products/slug/{{productSlug}}", {
        auth: "none",
        tests: [save("variantId", "pm.response.json().data.variants[0]._id")],
      }),
      request("Get product by id", "GET", "/api/products/{{productId}}", { auth: "none" }),
      request("Create product", "POST", "/api/products", {
        body: {
          name: "Racing Leather {{$timestamp}}",
          slug: "racing-leather-{{$timestamp}}",
          description: "Perforated racing strap",
          categoryIds: ["{{categoryId}}"],
          images: ["https://placehold.co/800x800/png?text=Racing+Leather"],
          isNewArrival: true,
        },
        description: "categoryIds must include a strapType category.",
      }),
      request("Update product (partial)", "PUT", "/api/products/{{productId}}", {
        body: { isFeatured: true },
      }),
      request("Deactivate product", "PATCH", "/api/products/{{productId}}/status", {
        body: { isActive: false },
      }),
      request("Activate product", "PATCH", "/api/products/{{productId}}/status", {
        body: { isActive: true },
      }),
    ]),

    folder("Product variants", [
      request("List variants of product", "GET", "/api/product-variants", {
        auth: "none",
        query: [["productId", "{{productId}}"]],
      }),
      request("Get variant", "GET", "/api/product-variants/{{variantId}}", { auth: "none" }),
      request("Get variant by SKU", "GET", "/api/product-variants/sku/HFL-20-TAN", {
        auth: "none",
      }),
      request("Create standard variant", "POST", "/api/product-variants", {
        body: {
          productId: "{{productId}}",
          sku: "DEMO-{{$timestamp}}",
          price: 249900,
          compareAtPrice: 299900,
          lugWidthId: "{{lugWidthId}}",
          stock: 10,
        },
        description: "Uses the 20mm lugWidthId saved by Catalog → List lug widths. price is in paise.",
      }),
      request("Create proprietary variant", "POST", "/api/product-variants", {
        body: {
          productId: "{{productId}}",
          sku: "DEMO-APPLE-{{$timestamp}}",
          price: 349900,
          fitting: "proprietary",
          stock: 5,
        },
        description: "Proprietary straps need no lug width; they match only through mappings.",
        tests: [save("proprietaryVariantId", "pm.response.json().data._id")],
      }),
      request("Update variant (partial)", "PUT", "/api/product-variants/{{variantId}}", {
        body: { stock: 25 },
      }),
      request("End a sale", "PUT", "/api/product-variants/{{variantId}}", {
        body: { compareAtPrice: null },
      }),
      request("Deactivate variant", "PATCH", "/api/product-variants/{{variantId}}/status", {
        body: { isActive: false },
      }),
      request("Activate variant", "PATCH", "/api/product-variants/{{variantId}}/status", {
        body: { isActive: true },
      }),
    ]),

    folder("Watches", [
      request("List watch brands", "GET", "/api/watch-brands", {
        auth: "none",
        tests: [save("brandId", 'pm.response.json().data.find((b) => b.slug === "apple")._id')],
      }),
      request("Get watch brand", "GET", "/api/watch-brands/{{brandId}}", { auth: "none" }),
      request("Series of brand", "GET", "/api/watch-brands/{{brandId}}/series", {
        auth: "none",
        tests: [save("seriesId", "pm.response.json().data[0]._id")],
      }),
      request("Models of series", "GET", "/api/watch-series/{{seriesId}}/models", {
        auth: "none",
        tests: [save("modelId", "pm.response.json().data[0]._id")],
      }),
      request("Sizes of model", "GET", "/api/watch-models/{{modelId}}/sizes", {
        auth: "none",
        tests: [save("sizeId", "pm.response.json().data[0]._id")],
      }),
      request("Create watch brand", "POST", "/api/watch-brands", {
        body: { name: "Tissot {{$timestamp}}", slug: "tissot-{{$timestamp}}", type: "traditional" },
        description: "compatibilityMode defaults from type: smart → explicit, traditional → lugWidth.",
      }),
      request("Update watch brand (partial)", "PUT", "/api/watch-brands/{{brandId}}", {
        body: { logo: "https://placehold.co/200x200/png?text=Apple" },
      }),
      request("Create series", "POST", "/api/watch-brands/{{brandId}}/series", {
        body: { name: "Apple Watch Series {{$timestamp}}", slug: "series-{{$timestamp}}" },
      }),
      request("Create model", "POST", "/api/watch-models", {
        body: { seriesId: "{{seriesId}}", name: "Series 9 Edition {{$timestamp}}", slug: "edition-{{$timestamp}}" },
      }),
      request("Create size", "POST", "/api/watch-models/{{modelId}}/sizes", {
        body: { label: "{{$timestamp}}mm" },
      }),
      request("Update size (partial)", "PUT", "/api/watch-sizes/{{sizeId}}", {
        body: { dimensions: "41 x 35 x 10.7 mm" },
      }),
      request("Admin: brands incl. inactive", "GET", "/api/watch-brands", {
        query: [["includeInactive", "true"]],
      }),
    ]),

    folder(
      "Find My Strap",
      [
        request("Apple Watch Series 9 45mm", "GET", "/api/compatibility/search", {
          auth: "none",
          query: [["brand", "apple"], ["series", "series-9"], ["model", "series-9"], ["size", "45mm"]],
        }),
        request("Seiko Cocktail Time", "GET", "/api/compatibility/search", {
          auth: "none",
          query: [["brand", "seiko"], ["series", "presage"], ["model", "cocktail-time"], ["size", "40.5mm"]],
        }),
        request("Samsung Galaxy Watch6 (smart, by lug width)", "GET", "/api/compatibility/search", {
          auth: "none",
          query: [["brand", "samsung"], ["series", "galaxy-watch"], ["model", "galaxy-watch6"], ["size", "44mm"]],
        }),
        request("Garmin Venu 3 (model level)", "GET", "/api/compatibility/search", {
          auth: "none",
          query: [["brand", "garmin"], ["series", "venu"], ["model", "venu-3"]],
        }),
        request("By lug width with preferences", "GET", "/api/compatibility/search", {
          auth: "none",
          query: [["lugWidth", "22mm"], ["material", "suede"], ["maxPrice", "2500"], ["inStock", "true"]],
        }),
        request("No match → suggestions", "GET", "/api/compatibility/search", {
          auth: "none",
          query: [["lugWidth", "21mm"]],
          description: "No 21mm straps exist, so nearby in-stock widths come back in data.suggestions.",
        }),
        request("Variant fits list", "GET", "/api/product-variants/{{variantId}}/compatibility", {
          auth: "none",
        }),
      ],
      "Public. Traditional brands match by lug width; Apple, Google and Garmin match by explicit mappings."
    ),

    folder("Compatibility mappings (admin)", [
      request("List mappings", "GET", "/api/compatibility/mappings", {
        query: [["watchBrandId", "{{brandId}}"], ["limit", "10"]],
        tests: [save("mappingId", "pm.response.json().data[0]._id")],
      }),
      request("Get mapping", "GET", "/api/compatibility/mappings/{{mappingId}}"),
      request("Create mapping", "POST", "/api/compatibility/mappings", {
        body: {
          variantId: "{{proprietaryVariantId}}",
          watchBrandId: "{{brandId}}",
          watchSeriesId: "{{seriesId}}",
          watchModelId: "{{modelId}}",
        },
        description: "Needs a brand with compatibilityMode explicit. Omit levels to widen the mapping.",
      }),
      request("Create mappings in bulk", "POST", "/api/compatibility/mappings/bulk", {
        body: {
          mappings: [
            { variantId: "{{proprietaryVariantId}}", watchBrandId: "{{brandId}}", watchSeriesId: "{{seriesId}}" },
            { variantId: "{{proprietaryVariantId}}", watchBrandId: "{{brandId}}" },
          ],
        },
        description: "Existing mappings are skipped. One invalid entry rejects the whole request.",
      }),
      request("Widen mapping to all sizes", "PUT", "/api/compatibility/mappings/{{mappingId}}", {
        body: { watchSizeId: null },
      }),
      request("Deactivate mapping", "DELETE", "/api/compatibility/mappings/{{mappingId}}"),
    ]),

    folder("Uploads (admin)", [
      request("Upload images", "POST", "/api/uploads", {
        formData: [{ key: "images", type: "file", src: [] }],
        // Automated runs attach no file, so 400 is accepted there.
        statusTest:
          'pm.test("uploaded, or rejected because no file was attached", () => pm.expect([201, 400]).to.include(pm.response.code));',
        description:
          "Choose 1–10 jpg, png or webp files (max 5 MB each) in the Body tab. " +
          "Use the returned url values in a product's or variant's images.",
      }),
    ]),
  ],
};

fs.writeFileSync(OUTPUT, `${JSON.stringify(collection, null, 2)}\n`);
console.log(`Wrote ${path.relative(process.cwd(), OUTPUT)}`);
