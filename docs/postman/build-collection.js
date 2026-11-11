/**
 * Builds the Postman collection from the definitions below.
 *
 * Regenerate after changing endpoints:
 *   node docs/postman/build-collection.js
 *
 * Example responses come from examples.json (see record-examples.js), and
 * the environment file only sets baseUrl, so the tokens the requests save
 * into collection variables are never shadowed.
 *
 * Works with the seed data (npm run seed): slugs such as "apple" and
 * "cocktail-time" come from backend/seed/data.
 */
const fs = require("fs");
const path = require("path");

const OUTPUT = path.join(__dirname, "Watch-Strap-Platform.postman_collection.json");
const ENVIRONMENT = path.join(__dirname, "Watch-Strap-Platform.postman_environment.json");
const EXAMPLES = path.join(__dirname, "examples.json");

const VARIABLES = [
  ["baseUrl", "http://localhost:5000"],
  ["adminToken", ""],
  ["customerToken", ""],
  ["customerId", ""],
  ["otpPhone", ""],
  ["otpCode", ""],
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
  ["addressId", ""],
  ["checkoutKey", ""],
  ["orderId", ""],
  ["mockOrderId", ""],
  ["guestCheckoutKey", ""],
  ["guestOrderId", ""],
  ["guestOrderNumber", ""],
  ["guestToken", ""],
  ["supportToken", ""],
  ["watchMakerId", ""],
  ["rebornWatchId", ""],
  ["rebornVariantId", ""],
  ["vintageWatchId", ""],
  ["promoTileId", ""],
  ["guestRequestNumber", ""],
  ["guestRequestKey", ""],
  ["newsletterId", ""],
  ["paymentId", ""],
  ["providerOrderId", ""],
  ["couponId", ""],
  ["reviewId", ""],
  ["returnId", ""],
  ["staffUserId", ""],
  ["promotionId", ""],
  ["galleryPhotoId", ""],
  ["supportRequestId", ""],
  ["subscriberId", ""],
  ["savedWatchId", ""],
  ["stockAlertId", ""],
  ["bundleSlug", "desk-to-weekend"],
  ["setProduct1", ""],
  ["setProduct2", ""],
  ["setVariant1", ""],
  ["setVariant2", ""],
  ["adminBundleId", ""],
  ["pageId", ""],
  ["postId", ""],
  ["faqId", ""],
];

const statusIs = (...codes) =>
  `pm.test("status is ${codes.join(" or ")}", () => pm.expect([${codes.join(", ")}]).to.include(pm.response.code));`;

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
    headers = [],
    statusTest = okTest,
    prerequest = [],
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
                {
                  key: "token",
                  value: { customer: "{{customerToken}}", guest: "{{guestToken}}", support: "{{supportToken}}" }[auth] ?? "{{adminToken}}",
                  type: "string",
                },
              ],
            },
      header: headers.map(([key, value]) => ({ key, value })),
      ...(description ? { description } : {}),
    },
    event: [
      ...(prerequest.length ? [{ listen: "prerequest", script: { type: "text/javascript", exec: prerequest } }] : []),
      { listen: "test", script: { type: "text/javascript", exec: [statusTest, ...tests] } },
    ],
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
      request("Two-step sign-in: status (staff)", "GET", "/api/auth/2fa", {
        description: "Staff accounts can turn on a 6-digit code from an authenticator app (POST /api/auth/2fa/setup, then /enable with the first code). With it on, sign-in answers { twoFactorRequired, challenge } and POST /api/auth/login/2fa gives the session.",
      }),
      request("Two-step sign-in: expired challenge", "POST", "/api/auth/login/2fa", {
        auth: "none",
        body: { challenge: "not-a-challenge", code: "123456" },
        statusTest: statusIs(401),
      }),
      request("Register customer", "POST", "/api/auth/register", {
        auth: "none",
        body: {
          name: "New Customer",
          email: "new.customer.{{$timestamp}}@example.com",
          password: "Password123",
        },
      }),
      request("Ask for a mobile sign-in code", "POST", "/api/auth/otp/request", {
        auth: "none",
        body: { phone: "{{otpPhone}}" },
        description:
          "Sends a 6-digit code to a 10-digit Indian mobile number (+91, spaces and a leading 0 are accepted). " +
          "No SMS provider is connected yet: in development the code is printed in the API terminal and returned as devCode. " +
          "One code per number every 30 seconds, five an hour. A fresh number is picked on every run.",
        prerequest: ['pm.collectionVariables.set("otpPhone", "9" + String(Date.now()).slice(-9));'],
        tests: [save("otpCode", "pm.response.json().data.devCode")],
      }),
      request("Sign in with the mobile code", "POST", "/api/auth/otp/verify", {
        auth: "none",
        body: { phone: "{{otpPhone}}", code: "{{otpCode}}", name: "Mobile Customer" },
        description:
          "Signs in the account with this number, or creates a customer account for a new number (201). " +
          "Without a name, a new number gets 200 with { needsName: true } and the code stays valid. " +
          "Five wrong codes lock the code.",
        statusTest: statusIs(201),
      }),
      request("Forgot password", "POST", "/api/auth/forgot-password", {
        auth: "none",
        body: { email: "asha@example.com" },
        description:
          "Emails a 30-minute reset link; the answer is the same for unknown emails. In development no email is sent: the link is printed in the API terminal and returned as devUrl. One link a minute, five an hour.",
      }),
      request("Reset password with a used or wrong link", "POST", "/api/auth/reset-password", {
        auth: "none",
        body: { token: "0000000000000000000000000000000000000000000000000000000000000000", password: "NewPassword123" },
        statusTest: statusIs(400),
        description: "With the token from the emailed link it sets the password, signs in (returns user and token) and ends every other session.",
      }),
      request("Verify email with a used or wrong link", "POST", "/api/auth/verify-email", {
        auth: "none",
        body: { token: "0000000000000000000000000000000000000000000000000000000000000000" },
        statusTest: statusIs(400),
        description: "The link emailed after sign-up or an email change. Valid for 24 hours, once.",
      }),
      request("Send the verification link again", "POST", "/api/auth/verify-email/resend", {
        auth: "customer",
        description: "Already verified accounts get 200 with alreadyVerified. Otherwise one link a minute.",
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
      request("Google sign-in: is it on?", "GET", "/api/auth/google/config", {
        auth: "none",
        description: "{ enabled, clientId }. On when GOOGLE_CLIENT_ID is set; the storefront then shows Google's button.",
      }),
      request("Google sign-in with a bad token", "POST", "/api/auth/google", {
        auth: "none",
        body: { credential: "not-a-real-google-id-token" },
        statusTest: statusIs(401, 503),
        description:
          "credential is the ID token from Google's button. The account is found by Google id, then linked by email, or created. 503 when Google sign-in is not set up.",
      }),
      request("Close account: wrong password", "DELETE", "/api/auth/account", {
        auth: "customer",
        body: { password: "not-my-password" },
        statusTest: statusIs(400),
        description:
          "Customer item 7: with the right password (or, for an account without one, a sign-in from the last 15 minutes) the account is closed: personal details deleted, orders and invoices kept, every session ended. 409 while an order is on its way or a return is open; 403 for staff.",
      }),
      request("Logout", "POST", "/api/auth/logout", {
        auth: "customer",
        description: "This token stops working on the server at once. POST /api/auth/logout-all ends every session of the account.",
      }),
      request("Log the customer in after logout", "POST", "/api/auth/login", {
        auth: "none",
        body: { email: "asha@example.com", password: "Customer@123" },
        description: "Logout revoked the old token, so later requests need a new one.",
        tests: [save("customerToken", "pm.response.json().data.token")],
      }),
    ]),

    folder("Users (admin)", [
      request("List users", "GET", "/api/users", {
        query: [["search", "asha"], ["role", "customer"]],
        description: "Each user comes with orderCount, totalSpent and lastOrderAt.",
      }),
      request("Create staff account", "POST", "/api/users", {
        body: { name: "New Staff", email: "staff.{{$timestamp}}@watchstrap.local", password: "Staff@12345", role: "admin" },
        tests: [save("staffUserId", "pm.response.json().data.user._id")],
      }),
      request("Close an account: a staff account", "POST", "/api/users/{{staffUserId}}/close", {
        statusTest: statusIs(403),
        description:
          "Owner only: closes a customer's account when they ask for it (privacy). Personal details are deleted, orders and invoices kept, the customer is emailed, and the activity log keeps who did it. 403 for a staff account (change its role first), 409 while an order is on its way or a return is open, 400 when already closed.",
      }),
      request("Rename user", "PUT", "/api/users/{{customerId}}", {
        body: { name: "Asha Rao" },
        description: "Only name and role can change. An admin cannot remove their own admin role.",
      }),
      request("Orders of a customer", "GET", "/api/orders", { query: [["userId", "{{customerId}}"]] }),
      request("Get user", "GET", "/api/users/{{customerId}}"),
      request("Deactivate user", "PATCH", "/api/users/{{customerId}}/status", {
        body: { isActive: false },
        description: "Their tokens stop working immediately.",
      }),
      request("Activate user", "PATCH", "/api/users/{{customerId}}/status", {
        body: { isActive: true },
      }),
      request("Log the customer in again", "POST", "/api/auth/login", {
        auth: "none",
        body: { email: "asha@example.com", password: "Customer@123" },
        description: "Deactivation ended the customer's old sessions, so later folders need a fresh token.",
        tests: [save("customerToken", "pm.response.json().data.token")],
      }),
    ]),

    folder(
      "Catalog",
      [
        request("List categories", "GET", "/api/categories", {
          auth: "none",
          // A strap-type category: every product needs one.
          tests: [save("categoryId", 'pm.response.json().data.find((c) => c.type === "strapType")._id')],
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
        // An in-stock variant, so the cart and checkout requests can buy it.
        tests: [
          save(
            "variantId",
            "(pm.response.json().data.variants.find((v) => v.stock > 1) || pm.response.json().data.variants[0])._id"
          ),
        ],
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

    folder(
      "Customer account",
      [
        request("List addresses", "GET", "/api/addresses", {
          auth: "customer",
          tests: [save("addressId", "pm.response.json().data[0]._id")],
        }),
        request("Add address", "POST", "/api/addresses", {
          auth: "customer",
          body: {
            fullName: "Asha Rao",
            phone: "+91 98765 43210",
            addressLine1: "3rd Floor, Prestige Tech Park",
            city: "Bengaluru",
            state: "Karnataka",
            postalCode: "560 103",
          },
          description: "Phone and PIN are normalised (+91 and spaces removed). The first address becomes the default.",
        }),
        request("Update address (partial)", "PUT", "/api/addresses/{{addressId}}", {
          auth: "customer",
          body: { addressLine2: "Opposite the metro station" },
        }),
        request("Make address default", "PATCH", "/api/addresses/{{addressId}}/default", { auth: "customer" }),
        request("Save to wishlist", "POST", "/api/wishlist/{{productId}}", {
          auth: "customer",
          description: "Saving an already saved product returns 200 instead of 201.",
        }),
        request("Get wishlist", "GET", "/api/wishlist", { auth: "customer" }),
        request("Remove from wishlist", "DELETE", "/api/wishlist/{{productId}}", { auth: "customer" }),
        request("Price a guest cart (no login)", "POST", "/api/cart/preview", {
          auth: "none",
          body: { items: [{ variantId: "{{variantId}}", quantity: 1 }] },
        }),
        request("Empty the cart", "DELETE", "/api/cart", { auth: "customer" }),
        request("Add to cart", "POST", "/api/cart/items", {
          auth: "customer",
          body: { variantId: "{{variantId}}", quantity: 1 },
        }),
        request("Change quantity", "PUT", "/api/cart/items/{{variantId}}", {
          auth: "customer",
          body: { quantity: 2 },
          statusTest: statusIs(200, 409),
          description: "409 when fewer than 2 are in stock.",
        }),
        request("Get cart", "GET", "/api/cart", { auth: "customer" }),
        request("Merge guest cart after login", "POST", "/api/cart/merge", {
          auth: "customer",
          body: { items: [{ variantId: "{{variantId}}", quantity: 1 }] },
          description: "Quantities are capped at what is in stock; unavailable items are skipped.",
        }),
        request("Cart reminders off: wrong link", "POST", "/api/cart/reminders/off", {
          auth: "none",
          body: { userId: "000000000000000000000000", key: "00000000000000000000000000000000" },
          statusTest: statusIs(400),
          description:
            "E50: the link in the cart reminder email ({ userId, key }, the key an HMAC of the id). A signed-in customer whose cart has not changed for Store settings' cartReminderHours (6) gets one email; any change to the cart allows one more. Also PUT /api/auth/profile { cartReminders }.",
        }),
      ],
      "Logged-in customer (Asha from the seed data). Every id is checked against its owner: another customer's id is a 404."
    ),

    folder(
      "Checkout & orders",
      [
        request("Quote checkout", "POST", "/api/orders/quote", {
          auth: "customer",
          body: {},
          tests: ['pm.collectionVariables.set("checkoutKey", `pm-checkout-${Date.now()}`);'],
          description: "The cart priced exactly as the order will be charged. Also sets a fresh Idempotency-Key.",
        }),
        request("Try a coupon", "POST", "/api/coupons/validate", {
          auth: "customer",
          body: { code: "FLAT200" },
          statusTest: statusIs(200, 400),
          description: "FLAT200 needs a subtotal of ₹1,499. A 400 explains why a code cannot be used.",
        }),
        request("Place COD order", "POST", "/api/orders", {
          auth: "customer",
          headers: [["Idempotency-Key", "{{checkoutKey}}"]],
          body: { addressId: "{{addressId}}", paymentMethod: "cod", notes: "Please call before delivery", whatsappUpdates: true },
          tests: [save("orderId", "pm.response.json().data._id")],
          description:
            "Stock is taken, the cart emptied and a pending COD payment created, all at once. whatsappUpdates: true sends order updates on WhatsApp to the delivery phone (printed in the API terminal in development).",
        }),
        request("Retry the same checkout", "POST", "/api/orders", {
          auth: "customer",
          headers: [["Idempotency-Key", "{{checkoutKey}}"]],
          body: { addressId: "{{addressId}}", paymentMethod: "cod" },
          statusTest: 'pm.test("same order, not a new one", () => pm.response.to.have.status(200));',
          description: "Same Idempotency-Key → returns the first order with 200 instead of placing another.",
        }),
        request("Packing slip before confirmation", "GET", "/api/orders/{{orderId}}/packing-slip", {
          statusTest: statusIs(400),
          description: "Staff who pack orders (fulfilment area): a PDF with what goes in the box, the address and what the courier collects. A pending order has nothing to pack yet; once confirmed this answers application/pdf.",
        }),
        request("Invoice before confirmation", "GET", "/api/orders/{{orderId}}/invoice", {
          auth: "customer",
          statusTest: statusIs(400),
          description: "M11 Part 4: the GST invoice PDF is issued once the order is confirmed (or paid online). After that this answers application/pdf.",
        }),
        request("Hold vintage pieces at checkout", "POST", "/api/orders/hold", {
          auth: "customer",
          body: {},
          description: "M11 Part 4: holds the vintage pieces in the cart for vintageHoldMinutes (15). Guests send { items: [{ variantId }], holdKey }. → { minutes, holds, reserved }; nothing to hold for straps and new watches.",
        }),
        request("Release my holds", "DELETE", "/api/orders/hold", { auth: "customer", description: "Leaving checkout ends this shopper's holds." }),
        request("My orders", "GET", "/api/orders", { auth: "customer" }),
        request("Order detail", "GET", "/api/orders/{{orderId}}", {
          auth: "customer",
          description: "Includes the status timeline, the payment and actions (canCancel, canPay).",
        }),
        request("Stop WhatsApp updates for an order", "PATCH", "/api/orders/{{orderId}}/whatsapp", {
          auth: "customer",
          body: { enabled: false },
          description: "{ enabled: true } turns them back on, to the delivery phone. order.whatsappUpdates lists what was sent.",
        }),
        request("WhatsApp updates for new orders (profile)", "PUT", "/api/auth/profile", {
          auth: "customer",
          body: { whatsappUpdates: true },
          description: "The customer's preference; it pre-ticks the box at checkout.",
        }),
        request("Cancel my order", "PATCH", "/api/orders/{{orderId}}/cancel", {
          auth: "customer",
          body: { reason: "Ordered the wrong size" },
          description: "Allowed while pending or confirmed. Stock and any coupon use are given back.",
        }),
        request("Add to cart again", "POST", "/api/cart/items", {
          auth: "customer",
          body: { variantId: "{{variantId}}", quantity: 1 },
        }),
        request("Place online (mock) order", "POST", "/api/orders", {
          auth: "customer",
          body: { addressId: "{{addressId}}", paymentMethod: "mock" },
          tests: [save("mockOrderId", "pm.response.json().data._id")],
        }),
      ],
      "Checkout, the customer's orders and cancellation."
    ),

    folder(
      "Payments",
      [
        request("Start payment", "POST", "/api/payments/create", {
          auth: "customer",
          body: { orderId: "{{mockOrderId}}" },
          tests: [
            save("paymentId", "pm.response.json().data.paymentId"),
            save("providerOrderId", "pm.response.json().data.providerOrderId"),
          ],
        }),
        request("Verify: payment fails", "POST", "/api/payments/verify", {
          auth: "customer",
          body: { paymentId: "{{paymentId}}", providerOrderId: "{{providerOrderId}}", outcome: "failure" },
          description: "The order stays pending with paymentStatus failed; the customer can try again.",
        }),
        request("Start another attempt", "POST", "/api/payments/create", {
          auth: "customer",
          body: { orderId: "{{mockOrderId}}" },
          tests: [save("providerOrderId", "pm.response.json().data.providerOrderId")],
        }),
        request("Verify: payment succeeds", "POST", "/api/payments/verify", {
          auth: "customer",
          body: { paymentId: "{{paymentId}}", providerOrderId: "{{providerOrderId}}", outcome: "success" },
          description: "Payment → paid, order → confirmed. Verifying again changes nothing.",
        }),
        request("Get payment", "GET", "/api/payments/{{paymentId}}", { auth: "customer" }),
        request("Razorpay webhook: bad signature", "POST", "/api/payments/razorpay-webhook", {
          auth: "none",
          headers: [["X-Razorpay-Signature", "not-a-signature"]],
          body: { event: "payment.captured", payload: { payment: { entity: { id: "pay_x", order_id: "order_x", amount: 100 } } } },
          statusTest: statusIs(400),
          description: "Razorpay's webhook (D42). Only a body signed with RAZORPAY_WEBHOOK_SECRET is accepted; payment.captured and order.paid then confirm the order.",
        }),
      ],
      "Online payment: Razorpay when its keys are set (create gives keyId and a Razorpay order; verify takes gatewayPaymentId and signature), otherwise this simulated gateway with the same create → pay → verify steps. No real money moves in either test mode."
    ),

    folder(
      "Guest checkout & track order",
      [
        request("Guest quote", "POST", "/api/orders/guest/quote", {
          auth: "none",
          body: { items: [{ variantId: "{{variantId}}", quantity: 1 }] },
          tests: ['pm.collectionVariables.set("guestCheckoutKey", `pm-guest-${Date.now()}`);'],
          description:
            "The browser cart priced for a visitor who is not signed in. Add email to check per-customer coupon and offer limits early. Also sets a fresh Idempotency-Key.",
        }),
        request("Place a guest order", "POST", "/api/orders/guest", {
          auth: "none",
          headers: [["Idempotency-Key", "{{guestCheckoutKey}}"]],
          body: {
            items: [{ variantId: "{{variantId}}", quantity: 1 }],
            email: "meera@example.com",
            fullName: "Meera Iyer",
            phone: "9845012345",
            addressLine1: "4 Lake View Road",
            city: "Chennai",
            state: "Tamil Nadu",
            postalCode: "600017",
            paymentMethod: "cod",
          },
          tests: [
            save("guestOrderId", "pm.response.json().data.order._id"),
            save("guestOrderNumber", "pm.response.json().data.order.orderNumber"),
            save("guestToken", "pm.response.json().data.guestToken"),
          ],
          description:
            "No account: the order belongs to a guest user made for it, and guestToken (30 days) opens only this order and its payment. Signup offers never apply; per-customer limits count orders placed with the same email.",
        }),
        request("Guest: open the order", "GET", "/api/orders/{{guestOrderId}}", {
          auth: "guest",
          description: "The guest token works for /api/orders and /api/payments (pay online, cancel, WhatsApp updates).",
        }),
        request("Guest token cannot open the rest", "GET", "/api/addresses", {
          auth: "guest",
          statusTest: statusIs(403),
        }),
        request("Track an order", "POST", "/api/orders/track", {
          auth: "none",
          body: { orderNumber: "{{guestOrderNumber}}", contact: "meera@example.com" },
          description:
            "Anyone with the order number and the email or mobile number used for it (guest or account). No street address or payment ids in the answer.",
        }),
        request("Track: wrong contact", "POST", "/api/orders/track", {
          auth: "none",
          body: { orderNumber: "{{guestOrderNumber}}", contact: "someone@example.com" },
          statusTest: statusIs(404),
          description: "Same 404 as an unknown order number, so the endpoint does not confirm which numbers exist.",
        }),
      ],
      "Checking out without an account (D44), and finding an order by its number."
    ),

    folder(
      "Watch Reborn (admin)",
      [
        request("Watch brands", "GET", "/api/watch-makers", {
          tests: [save("watchMakerId", "pm.response.json().data.find((maker) => maker.slug === 'casio')._id")],
          description: "Brands of Watch Reborn (M11). isAuthorised: the store is an authorised dealer (new watches); the others are sold as vintage only.",
        }),
        request("Watches (admin list)", "GET", "/api/reborn/admin/watches", {
          query: [["condition", "vintage"]],
          tests: [save("vintageWatchId", "pm.response.json().data[0]._id")],
          description: "condition=new|vintage, makerId, search (name or reference), isActive, page, limit. Each row has fromPrice, stock and variantCount.",
        }),
        request("Add a new watch", "POST", "/api/reborn/admin/watches", {
          body: {
            name: "Casio Postman Edition {{$timestamp}}",
            slug: "casio-postman-edition-{{$timestamp}}",
            description: "Added from Postman.",
            images: ["https://placehold.co/800x800/png?text=Casio"],
            condition: "new",
            watch: { makerId: "{{watchMakerId}}", gender: "unisex", movement: "quartz", displayType: "digital", caseSizeMm: 38, strapMaterial: "resin", functions: ["alarm"], warrantyMonths: 24 },
          },
          tests: [save("rebornWatchId", "pm.response.json().data._id")],
          description: "A product of kind watch with its specifications in watch. It never appears in the strap shop, search or Find My Strap.",
        }),
        request("Add a dial colour", "POST", "/api/reborn/admin/watches/{{rebornWatchId}}/variants", {
          body: { sku: "PM-{{$timestamp}}", dialColour: "black", price: 249500, compareAtPrice: 279500, stock: 5 },
          tests: [save("rebornVariantId", "pm.response.json().data.variants[0]._id")],
          description: "Paise. compareAtPrice is the MRP. Opening stock goes through the inventory ledger.",
        }),
        request("Restock a dial colour", "PUT", "/api/reborn/admin/variants/{{rebornVariantId}}", {
          body: { stock: 8 },
          description: "The difference goes into the ledger as an adjustment.",
        }),
        request("Vintage: one piece only", "POST", "/api/reborn/admin/watches/{{vintageWatchId}}/variants", {
          body: { sku: "PM-VIN-{{$timestamp}}", price: 1000000, stock: 1 },
          statusTest: statusIs(400),
          description: "A vintage watch has exactly one variant with stock 0 or 1.",
        }),
      ],
      "Watch Reborn back office (M11 Part 1): brands, watches and their variants. Catalogue staff (admin, operations)."
    ),

    folder(
      "Watch Reborn (storefront)",
      [
        request("Watch Reborn home", "GET", "/api/reborn/home", {
          auth: "none",
          description: "Counts of new and vintage watches, brands with watches on sale, new arrivals, best sellers, vintage picks and the home promo tiles.",
        }),
        request("New watches with filters", "GET", "/api/reborn/watches", {
          auth: "none",
          query: [["condition", "new"], ["brand", "titan,casio"], ["price", "2000-5000,5000-10000"], ["sort", "price_asc"], ["limit", "12"]],
          description: "Every filter takes a comma list (any value matches). meta.facets lists each filter's options with how many watches ticking it would give. Filters: condition, brand, price, gender, occasion, strapMaterial, strapColour, discount (one threshold), function, collection, dialColour, dialShape, dialSize, movement, displayType, decade, grade, boxAndPapers; plus search, inStock, sort (featured, newest, best_selling, top_rated, price_asc, price_desc, discount), page, limit (max 48).",
        }),
        request("Vintage watches", "GET", "/api/reborn/watches", {
          auth: "none",
          query: [["condition", "vintage"], ["grade", "excellent,very-good"]],
          description: "A sold piece is listed as sold (badge Sold) for 30 days after the sale, after the ones on sale.",
        }),
        request("One watch", "GET", "/api/reborn/watches/titan-neo-splash-blue", {
          auth: "none",
          description: "The watch page: brand, specifications, active dial colours, straps that fit (straps.items, straps.link), recommended, alsoBought { watches, straps } from real orders, boughtThisWeek (5 or more, else null).",
        }),
        request("Delivery estimate by PIN", "GET", "/api/delivery/estimate", {
          auth: "none",
          query: [["pin", "560001"]],
          description: "Dispatch day and delivery window from the store's rules: before 2 pm India time it leaves the same working day; metro 2-3, rest of India 3-5, remote 5-8 working days.",
        }),
        request("Watch brands (storefront)", "GET", "/api/reborn/brands", { auth: "none", description: "Brands with watches on sale and their new and vintage counts." }),
        request("One brand", "GET", "/api/reborn/brands/casio", { auth: "none" }),
        request("Live promo tiles", "GET", "/api/promo-tiles", { auth: "none", query: [["placement", "reborn-new"]], description: "Switched on and inside their dates. placement: reborn-home, reborn-new, reborn-vintage." }),
        request("Add a promo tile", "POST", "/api/promo-tiles/admin", {
          body: { title: "Casio week", text: "G-Shock and Edifice.", link: "/reborn/brand/casio", linkLabel: "Shop Casio", placement: "reborn-new", position: 0, tone: "dark" },
          tests: [save("promoTileId", "pm.response.json().data._id")],
          description: "Catalogue staff. link: a path on this site or https.",
        }),
        request("Edit a promo tile", "PUT", "/api/promo-tiles/admin/{{promoTileId}}", { body: { position: 4, tone: "light" } }),
        request("Delete a promo tile", "DELETE", "/api/promo-tiles/admin/{{promoTileId}}"),
      ],
      "Watch Reborn storefront (M11 Part 2): listings with filter counts, home, brand pages; and promo tiles."
    ),

    folder(
      "Staff roles",
      [
        request("Login as support staff", "POST", "/api/auth/login", {
          auth: "none",
          body: { email: "support@watchstrap.local", password: "Staff@12345" },
          tests: [save("supportToken", "pm.response.json().data.token")],
          description: "Seeded support staff. ops@watchstrap.local (same password) is operations staff.",
        }),
        request("Support: look customers up", "GET", "/api/users", {
          auth: "support",
          query: [["search", "asha"]],
          description: "The customers area is open to support (read only).",
        }),
        request("Support: every order", "GET", "/api/orders", { auth: "support", query: [["limit", "5"]] }),
        request("Support: store settings are admin only", "PUT", "/api/settings", {
          auth: "support",
          body: { storeName: "Not allowed" },
          statusTest: statusIs(403),
        }),
        request("List staff", "GET", "/api/users", {
          query: [["role", "staff"]],
          description: "role=staff lists admin, operations and support accounts; role=guest lists guest checkouts.",
        }),
      ],
      "Operations and support staff (D45): each role reaches only its areas of the API. See the access table in docs/API.md."
    ),

    folder(
      "Orders (admin)",
      [
        request("All orders", "GET", "/api/orders", { query: [["limit", "20"]] }),
        request("Filter orders", "GET", "/api/orders", {
          query: [["status", "confirmed"], ["paymentMethod", "mock"]],
          description: "meta.statusCounts gives the number of orders per status for the other filters.",
        }),
        request("Search, date range and sort", "GET", "/api/orders", {
          query: [["search", "asha"], ["from", "2026-09-01"], ["to", "2026-12-31"], ["sort", "total_desc"]],
          description: "search matches an order number or a customer's name or email. Dates are Indian days.",
        }),
        request("Order detail (admin)", "GET", "/api/orders/{{mockOrderId}}", {
          description: "actions.nextStatuses lists the steps allowed from here.",
        }),
        request("Skip a step → 400", "PATCH", "/api/orders/{{mockOrderId}}/status", {
          body: { status: "delivered" },
          statusTest: 'pm.test("status is 400", () => pm.response.to.have.status(400));',
        }),
        request("Mark processing", "PATCH", "/api/orders/{{mockOrderId}}/status", { body: { status: "processing" } }),
        request("Mark shipped", "PATCH", "/api/orders/{{mockOrderId}}/status", {
          body: {
            status: "shipped",
            shipment: { courier: "Delhivery", awb: "1234567890", trackingUrl: "https://www.delhivery.com/track/package/1234567890" },
          },
          description: "The courier and tracking number go with the step (D43), so the customer's shipped email and WhatsApp carry them.",
        }),
        request("Correct the courier details", "PATCH", "/api/orders/{{mockOrderId}}/shipment", {
          body: { courier: "Delhivery Surface", awb: "1234567890" },
          description: "Type in or correct the parcel at any time after confirming. POST /api/orders/:id/shipment/book books it with Shiprocket instead (when set up).",
        }),
        request("Courier webhook: wrong token", "POST", "/api/shipping/courier-updates", {
          auth: "none",
          headers: [["x-api-key", "not-the-token"]],
          body: { awb: "1234567890", current_status: "DELIVERED" },
          statusTest: statusIs(401),
          description: "Shiprocket's tracking webhook. With x-api-key = SHIPROCKET_WEBHOOK_TOKEN, DELIVERED marks the order delivered by itself.",
        }),
        request("Mark delivered", "PATCH", "/api/orders/{{mockOrderId}}/status", { body: { status: "delivered" } }),
        request("Send a WhatsApp update again", "POST", "/api/orders/{{mockOrderId}}/whatsapp/shipped/resend", {
          statusTest: statusIs(200, 400, 404),
          description:
            "Only a failed or skipped update can be sent again (400 when it already went out or updates are off, 404 when it was never due).",
        }),
        request("Send an email update again", "POST", "/api/orders/{{mockOrderId}}/updates/email/shipped/resend", {
          statusTest: statusIs(200, 400, 404),
          description: "Any channel: whatsapp, email or sms. order.orderUpdates lists every update with its channel and outcome.",
        }),
        request("Customer reviews the delivered strap", "POST", "/api/reviews", {
          auth: "customer",
          body: {
            orderId: "{{mockOrderId}}",
            variantId: "{{variantId}}",
            rating: 5,
            title: "Perfect fit",
            content: "Soft leather, neat stitching and it fits my watch perfectly.",
          },
          tests: [save("reviewId", "pm.response.json().data._id")],
          description: "Only the buyer of a delivered order can review, once per item. Live at once with Store settings autoPublishReviews (the default); otherwise it waits for moderation.",
        }),
        request("Customer asks for a return", "POST", "/api/orders/{{mockOrderId}}/returns", {
          auth: "customer",
          body: { items: [{ index: 0, quantity: 1 }], reason: "does_not_fit", details: "Too short for my wrist" },
          tests: [save("returnId", "pm.response.json().data._id")],
          description:
            "Customer item 6: items of a delivered order still inside their return window (order.returnable lists them, with index and left). One open request per order; PATCH /api/orders/:id/returns/:returnId/cancel withdraws it before the team answers.",
        }),
        request("Return requests", "GET", "/api/returns", {
          query: [["status", "requested"]],
          description: "Staff (orders area). meta.statusCounts gives the count per status.",
        }),
        request("Return request detail", "GET", "/api/returns/{{returnId}}", {
          description: "With the order and completion: { wholeOrder, refund (suggested, paise), maxRefund, byRazorpay }.",
        }),
        request("Approve the return", "PATCH", "/api/returns/{{returnId}}/approve", {
          body: { message: "Our courier picks it up on Monday. Pack it with the box." },
          description: "The message is emailed to the customer. PATCH /api/returns/:id/reject needs a message too.",
        }),
        request("Reject without a reason", "PATCH", "/api/returns/{{returnId}}/reject", {
          body: {},
          statusTest: statusIs(400),
        }),
        request("Mark returned", "PATCH", "/api/orders/{{mockOrderId}}/status", {
          body: { status: "returned", note: "Strap too short" },
          description: "Stock goes back and the payment is marked refunded. An open return request of the order is closed as completed.",
        }),
        request("Credit note of the return", "GET", "/api/returns/{{returnId}}/credit-note", {
          statusTest: statusIs(200, 400),
          description:
            "E51: the GST credit note PDF (CN/YY-YY/NNNNN) of a completed return with a refund, against the order's invoice; issued when the return completes or on first download. The customer gets it from GET /api/orders/:id/returns/:returnId/credit-note. 400 while the return is open or had no refund.",
        }),
        request("Buy again", "POST", "/api/orders/{{mockOrderId}}/buy-again", {
          auth: "customer",
          description:
            "E49: the order's items back in the cart → { cart, added: [{ name, quantity, short }], skipped: [{ name, reason }] }. Free gifts and vintage pieces are left out; sold-out or switched-off items are skipped; quantities are capped at the stock. 403 for a guest order link.",
        }),
        request("Complete a closed return", "PATCH", "/api/returns/{{returnId}}/complete", {
          body: { note: "Refunded by UPI" },
          statusTest: statusIs(400),
          description:
            "Operations (fulfilment area), once the parcel is back: { refundAmount? (paise), note? }. Every unit back → the order is returned with its full refund; some → those units go back into stock and refundAmount is refunded (Razorpay or by hand) and kept on order.refundedAmount. This request was already closed by Mark returned.",
        }),
      ],
      "Lifecycle: pending → confirmed → processing → shipped → delivered → returned, with cancelled possible until shipped."
    ),

    folder(
      "Dashboard & reports (admin)",
      [
        request("Dashboard", "GET", "/api/admin/dashboard", {
          description: "Today, last 7 and 30 days, revenue per day, best sellers, low stock and orders waiting on the store.",
        }),
        request("Sales report (last 30 days)", "GET", "/api/admin/reports/sales"),
        request("Sales report for a period", "GET", "/api/admin/reports/sales", {
          query: [["from", "2026-09-01"], ["to", "2026-09-30"]],
          description: "Dates are Indian calendar days, both included, up to 366 days.",
        }),
        request("Sales report as CSV", "GET", "/api/admin/reports/sales", {
          query: [["format", "csv"]],
          tests: ['pm.test("is a CSV file", () => pm.expect(pm.response.headers.get("Content-Type")).to.include("text/csv"));'],
        }),
        request("Customers CSV", "GET", "/api/admin/exports/customers", {
          query: [["role", "customer"]],
          description: "The same filters as the customers list (search, role, isActive). Each download is noted in the activity log.",
          tests: ['pm.test("is a CSV file", () => pm.expect(pm.response.headers.get("Content-Type")).to.include("text/csv"));'],
        }),
        request("Inventory CSV (out of stock)", "GET", "/api/admin/exports/inventory", {
          query: [["outOfStock", "true"]],
          description: "Filters: search, lowStock, outOfStock. Lowest stock first.",
          tests: ['pm.test("is a CSV file", () => pm.expect(pm.response.headers.get("Content-Type")).to.include("text/csv"));'],
        }),
        request("Newsletter subscribers CSV", "GET", "/api/admin/exports/subscribers", {
          query: [["status", "subscribed"]],
          tests: ['pm.test("is a CSV file", () => pm.expect(pm.response.headers.get("Content-Type")).to.include("text/csv"));'],
        }),
        request("Promotion usage CSV", "GET", "/api/admin/exports/promotion-usage", {
          query: [["from", "2026-09-01"], ["to", "2026-10-31"]],
          description: "One row per offer an order used in the period (Indian days); promotionId narrows to one offer.",
          tests: ['pm.test("is a CSV file", () => pm.expect(pm.response.headers.get("Content-Type")).to.include("text/csv"));'],
        }),
      ],
      "Sales count cash-on-delivery orders when placed and online orders once paid; cancelled and returned orders are left out."
    ),

    folder(
      "Reviews",
      [
        request("Moderation queue", "GET", "/api/reviews", { query: [["status", "pending"]] }),
        request("Approve review", "PATCH", "/api/reviews/{{reviewId}}/status", {
          body: { status: "approved" },
          description: "The product's ratingAvg and ratingCount are recalculated from approved reviews.",
        }),
        request("Product reviews (public)", "GET", "/api/products/{{productId}}/reviews", {
          auth: "none",
          query: [["sort", "newest"]],
          description: "Approved reviews with the summary: average, count and how many of each star.",
        }),
        request("Review highlights (homepage)", "GET", "/api/reviews/highlights", {
          auth: "none",
          query: [["limit", "3"]],
          description: "Store-wide rating from approved reviews and the latest 4 and 5 star reviews.",
        }),
        request("My reviews", "GET", "/api/reviews/mine", { auth: "customer" }),
        request("Edit my review", "PUT", "/api/reviews/{{reviewId}}", {
          auth: "customer",
          body: { rating: 4, content: "Still great after a month, the leather has softened nicely." },
          description: "An edited review stays live with autoPublishReviews (unless staff rejected or hid it); otherwise it goes back to moderation.",
        }),
        request("Hide review", "PATCH", "/api/reviews/{{reviewId}}/status", {
          body: { status: "hidden", note: "Shown again once re-approved" },
        }),
        request("Upload review photos", "POST", "/api/uploads/reviews", {
          auth: "customer",
          formData: [{ key: "images", type: "file", src: [] }],
          statusTest:
            'pm.test("uploaded, or rejected because no file was attached", () => pm.expect([201, 400]).to.include(pm.response.code));',
          description: "Up to 3 jpg, png or webp photos for a review; use the returned urls in images.",
        }),
      ],
      "Verified reviews: written by the buyer after delivery, live at once (autoPublishReviews, the default) or after an admin approves them."
    ),

    folder("Inventory (admin)", [
      request("Low stock", "GET", "/api/inventory", { query: [["lowStock", "true"]] }),
      request("Search inventory", "GET", "/api/inventory", { query: [["search", "HFL"]] }),
      request("Restock", "POST", "/api/inventory/adjust", {
        body: { variantId: "{{variantId}}", change: 10, type: "restock", reason: "Supplier delivery" },
      }),
      request("Correct a count", "POST", "/api/inventory/adjust", {
        body: { variantId: "{{variantId}}", change: -1, reason: "Damaged in storage" },
      }),
      request("Stock history", "GET", "/api/inventory/{{variantId}}/history"),
      request("Bulk update from a CSV: preview", "POST", "/api/inventory/bulk-update/preview", {
        body: { csv: "SKU,Low-stock alert at,Active\nPWL-41-BLACK,5,yes\n" },
        description:
          "The inventory CSV export is the template: edit Stock, Low-stock alert at, Price (INR), Was price (INR) or Active and send its text. The preview saves nothing; POST /api/inventory/bulk-update applies a file with no problems.",
      }),
    ]),

    folder("Coupons (admin)", [
      request("List coupons", "GET", "/api/coupons"),
      request("Create coupon", "POST", "/api/coupons", {
        body: {
          code: "PM{{$timestamp}}",
          description: "Postman test coupon",
          discountType: "percentage",
          discountValue: 20,
          maximumDiscount: 40000,
          minimumOrderValue: 150000,
          usageLimit: 50,
          perUserLimit: 1,
        },
        tests: [save("couponId", "pm.response.json().data._id")],
        description: "percentage: discountValue is a percent. fixed: discountValue is paise.",
      }),
      request("Update coupon (partial)", "PUT", "/api/coupons/{{couponId}}", { body: { usageLimit: 100 } }),
      request("Deactivate coupon", "PATCH", "/api/coupons/{{couponId}}/status", { body: { isActive: false } }),
    ]),

    folder(
      "Promotions",
      [
        request("Live promotions", "GET", "/api/promotions/live", {
          auth: "none",
          description: "Offers running now, for product pages and the cart. Internal names are left out.",
        }),
        request("Create promotion (second strap off)", "POST", "/api/promotions", {
          body: {
            name: "Postman pair deal {{$timestamp}}",
            title: "Buy 2 straps, get 15% off the second",
            type: "second_item_discount",
            percentOff: 15,
            priority: 50,
          },
          tests: [save("promotionId", "pm.response.json().data._id")],
          description:
            "Types: second_item_discount (percentOff), buy_x_get_y (buyQuantity, getQuantity, percentOff = 100 for free), " +
            "bundle (bundleSize, bundlePrice in paise), signup (percentOff, maxDiscount), free_shipping, free_gift (giftVariantId). " +
            "Optional: minSubtotal (paise), scope { categoryIds, collectionIds, productIds }, startAt, endAt, priority.",
        }),
        request("Reject a promotion missing its settings", "POST", "/api/promotions", {
          body: { name: "Broken", title: "Broken", type: "bundle", bundleSize: 3 },
          statusTest: statusIs(400),
        }),
        request("List promotions (with usage)", "GET", "/api/promotions", {
          query: [
            ["state", "live"],
            ["limit", "20"],
          ],
        }),
        request("Get promotion", "GET", "/api/promotions/{{promotionId}}"),
        request("Update promotion (partial)", "PUT", "/api/promotions/{{promotionId}}", { body: { percentOff: 20 } }),
        request("Customer cannot manage promotions", "GET", "/api/promotions", {
          auth: "customer",
          statusTest: statusIs(403),
        }),
        request("Turn promotion off", "PATCH", "/api/promotions/{{promotionId}}/status", { body: { isActive: false } }),
      ],
      "Automatic offers, applied before the coupon. The cart and checkout show them in summary.promotions."
    ),

    folder(
      "Content (pages, blog, FAQ)",
      [
        request("Published pages", "GET", "/api/pages", { auth: "none" }),
        request("Page by address", "GET", "/api/pages/slug/shipping", { auth: "none" }),
        request("Create page (draft)", "POST", "/api/pages", {
          body: {
            title: "Gift wrapping {{$timestamp}}",
            slug: "gift-wrapping-{{$timestamp}}",
            summary: "How we wrap gifts",
            body: "## Gift wrapping\n\nAdd a **note** at checkout and we wrap the strap for free.",
            placement: "help",
          },
          tests: [save("pageId", "pm.response.json().data._id")],
          description: "Body formatting: ## headings, - lists, 1. steps, **bold**, *italic*, [text](/path). status starts as draft.",
        }),
        request("Draft is hidden from the public", "GET", "/api/pages/slug/gift-wrapping-missing", { auth: "none", statusTest: statusIs(404) }),
        request("Publish page", "PATCH", "/api/pages/{{pageId}}/status", { body: { status: "published" } }),
        request("Update page (partial)", "PUT", "/api/pages/{{pageId}}", { body: { summary: "Free gift wrapping on request" } }),
        request("Archive page", "PATCH", "/api/pages/{{pageId}}/status", { body: { status: "archived" } }),
        request("Blog posts", "GET", "/api/blog", { auth: "none", query: [["limit", "9"]] }),
        request("Blog tags", "GET", "/api/blog/tags", { auth: "none" }),
        request("Blog post by address", "GET", "/api/blog/slug/find-your-lug-width", { auth: "none" }),
        request("Create blog post", "POST", "/api/blog", {
          body: {
            title: "Postman post {{$timestamp}}",
            slug: "postman-post-{{$timestamp}}",
            excerpt: "Written from Postman.",
            body: "A short post about straps.",
            tags: ["news"],
            status: "draft",
          },
          tests: [save("postId", "pm.response.json().data._id")],
        }),
        request("Update blog post", "PUT", "/api/blog/{{postId}}", { body: { excerpt: "Edited from Postman." } }),
        request("Questions (FAQ)", "GET", "/api/faqs", { auth: "none" }),
        request("Add question", "POST", "/api/faqs", {
          body: { category: "Orders & delivery", question: "Do you gift wrap {{$timestamp}}?", answer: "Yes, on request.", isActive: false },
          tests: [save("faqId", "pm.response.json().data._id")],
          description: "category is one of: Orders & delivery, Fit & sizing, Payments, Returns & warranty, Strap care, Account.",
        }),
        request("Hide question", "PATCH", "/api/faqs/{{faqId}}/status", { body: { isActive: false } }),
        request("Customer cannot write pages", "POST", "/api/pages", {
          auth: "customer",
          body: { title: "x", slug: "x", body: "x" },
          statusTest: statusIs(403),
        }),
      ],
      "CMS pages, the journal and the FAQ. Public reads show published content only; admins add ?includeDrafts=true (pages, blog) or ?includeInactive=true (FAQ)."
    ),

    folder(
      "Store settings & activity",
      [
        request("Get store settings", "GET", "/api/settings", {
          auth: "none",
          tests: ['pm.test("has eleven homepage sections", () => pm.expect(pm.response.json().data.homepageSections).to.have.lengthOf(11));'],
        }),
        request("Update store settings (partial)", "PUT", "/api/settings", {
          body: { supportHours: "We reply within 1 business day", announcement: { isVisible: true } },
          description:
            "Partial update. Money is paise (freeShippingThreshold, shippingFee). Nested groups (announcement, social) merge field by field.",
        }),
        request("Reject an invalid setting", "PUT", "/api/settings", {
          body: { shippingFee: -100, supportEmail: "not-an-email" },
          statusTest: statusIs(400),
        }),
        request("Customer cannot change settings", "PUT", "/api/settings", {
          auth: "customer",
          body: { storeName: "Mine" },
          statusTest: statusIs(403),
        }),
        request("Activity log", "GET", "/api/admin/activity", {
          query: [
            ["limit", "20"],
            ["page", "1"],
          ],
          tests: ['pm.test("lists recent admin changes", () => pm.expect(pm.response.json().meta.total).to.be.above(0));'],
          description: "Filters: actorId, entityType, entityId, search (in the summary), from and to (Indian days).",
        }),
        request("Activity for orders", "GET", "/api/admin/activity", {
          query: [
            ["entityType", "order"],
            ["search", "WS-"],
          ],
        }),
      ],
      "Run after the other folders: these change store settings, which feed checkout prices."
    ),

    folder("Community: gallery, support, newsletter", [
      request("Gallery (public)", "GET", "/api/gallery", { auth: "none", query: [["limit", "12"]], description: "Approved customer photos, newest first." }),
      request("Straps I can tag", "GET", "/api/gallery/my-straps", { auth: "customer", description: "Straps from the customer's delivered orders." }),
      request("Share a gallery photo", "POST", "/api/gallery", {
        auth: "customer",
        body: { image: "{{baseUrl}}/uploads/2026/10/demo.png", caption: "Looks great on my Seiko", watchName: "Seiko Presage" },
        description: "image must be an uploaded image (POST /api/uploads/gallery returns its url). Waits for approval; at most 5 waiting per customer.",
        tests: [save("galleryPhotoId", "pm.response.json().data._id")],
      }),
      request("My gallery photos", "GET", "/api/gallery/mine", { auth: "customer" }),
      request("Gallery moderation queue", "GET", "/api/gallery/manage", { query: [["status", "pending"]] }),
      request("Approve a gallery photo", "PATCH", "/api/gallery/{{galleryPhotoId}}/status", { body: { status: "approved" } }),
      request("Remove my gallery photo", "DELETE", "/api/gallery/{{galleryPhotoId}}", { auth: "customer" }),
      request("Contact form (guest)", "POST", "/api/support", {
        auth: "none",
        body: { name: "Kavya Menon", email: "kavya@example.com", topic: "product", subject: "Do you make 19mm straps?", message: "I have an older watch with 19mm lugs." },
        tests: [
          save("guestRequestNumber", "pm.response.json().data.requestNumber"),
          save("guestRequestKey", "pm.response.json().data.followPath.split('key=')[1]"),
        ],
        description:
          "A guest must leave an email or a mobile number. Returns the request number (SR-YYMMDD-NNNN) and followPath, the guest's private link to the conversation (also emailed).",
      }),
      request("Guest: open my request", "GET", "/api/support/requests/{{guestRequestNumber}}", {
        auth: "none",
        query: [["key", "{{guestRequestKey}}"]],
        description: "The key comes from the private link. A wrong key is the same 404 as an unknown number.",
      }),
      request("Guest: write again", "POST", "/api/support/requests/{{guestRequestNumber}}/replies", {
        auth: "none",
        body: { key: "{{guestRequestKey}}", message: "Also, do you have them in brown?" },
        statusTest: statusIs(201),
      }),
      request("Contact form (customer)", "POST", "/api/support", {
        auth: "customer",
        body: { topic: "fit", subject: "Will a 20mm strap fit?", message: "My watch has 20mm lugs. Which straps fit it?" },
        description: "Name, email and phone come from the account. orderId may name one of the customer's own orders.",
        tests: [save("supportRequestId", "pm.response.json().data._id")],
      }),
      request("My requests", "GET", "/api/support/mine", { auth: "customer" }),
      request("Support inbox (admin)", "GET", "/api/support", {
        query: [["waiting", "true"]],
        description: "waiting=true: the customer wrote last and it is not resolved. meta.waiting counts them.",
      }),
      request("Support request (admin)", "GET", "/api/support/{{supportRequestId}}"),
      request("Reply as staff", "POST", "/api/support/{{supportRequestId}}/replies", {
        body: { message: "Yes, every 20mm strap in the shop fits it.", status: "resolved" },
        description: "Without status, an open request moves to in_progress.",
      }),
      request("My request with the reply", "GET", "/api/support/mine/{{supportRequestId}}", { auth: "customer" }),
      request("Write again (reopens)", "POST", "/api/support/mine/{{supportRequestId}}/replies", {
        auth: "customer",
        body: { message: "Thanks! I will order the Heritage strap." },
      }),
      request("Set request status (admin)", "PATCH", "/api/support/{{supportRequestId}}/status", { body: { status: "resolved" } }),
      request("Subscribe to the newsletter", "POST", "/api/newsletter/subscribe", {
        auth: "none",
        body: { email: "reader.{{$timestamp}}@example.com", source: "footer" },
        statusTest: statusIs(200, 201),
        description: "201 for a new subscriber, 200 when already subscribed or signing up again.",
      }),
      request("Subscribers (admin)", "GET", "/api/newsletter/subscribers", {
        query: [["status", "subscribed"]],
        tests: [save("subscriberId", "pm.response.json().data[0]._id")],
      }),
      request("Unsubscribe a subscriber (admin)", "PATCH", "/api/newsletter/subscribers/{{subscriberId}}/status", { body: { status: "unsubscribed" } }),
      request("Subscribe again (admin)", "PATCH", "/api/newsletter/subscribers/{{subscriberId}}/status", { body: { status: "subscribed" } }),
      request("Newsletter draft (admin)", "POST", "/api/newsletters", {
        body: { subject: "New straps for the festive season", body: "## Festive edit\n\nFree delivery over {freeShipping}. [See the straps](/shop)" },
        tests: [save("newsletterId", "pm.response.json().data._id")],
        description: "Light text format, like pages. {freeShipping} and {shippingFee} are filled in when sent.",
      }),
      request("Newsletters (admin)", "GET", "/api/newsletters", { description: "Newest first; meta.subscribers is how many would get one." }),
      request("Send me a test (admin)", "POST", "/api/newsletters/{{newsletterId}}/test", {
        body: {},
        description: "To the admin's own email unless { email } is given. Subject starts with [Test].",
      }),
      request("Send to every subscriber (admin)", "POST", "/api/newsletters/{{newsletterId}}/send", {
        statusTest: statusIs(200, 400),
        description: "Once only (409 the second time). The emails go out in the background, each with the reader's own unsubscribe link; status moves to sent.",
      }),
      request("Unsubscribe link with an unknown token", "POST", "/api/newsletter/unsubscribe", {
        auth: "none",
        body: { token: "000000000000000000000000000000000000000000000000" },
        statusTest: statusIs(404),
        description: "The real token is only in the email link; it is never listed by the API.",
      }),
    ]),

    folder("Shopping extras", [
      request("Search suggestions", "GET", "/api/search/suggest", {
        auth: "none",
        query: [["q", "presage"]],
        description: "While typing (2 to 60 characters): watches (brand, series, model; accents ignored), lug widths, strap types and straps. Every word must match.",
      }),
      request("Products by id (recently viewed)", "GET", "/api/products", {
        auth: "none",
        query: [["ids", "{{productId}}"], ["limit", "12"]],
        description: "Up to 24 ids, comma-separated. The storefront keeps the ids of recently viewed straps in the browser.",
      }),
      request("Save a watch to My Watches", "POST", "/api/my-watches", {
        auth: "customer",
        body: { nickname: "Daily", brand: "seiko", series: "presage", model: "cocktail-time", size: "40.5mm" },
        statusTest: statusIs(201, 409),
        description: "A brand (and as far down as known) or, for a watch we do not list, just lugWidth. Up to 10 per customer; 409 if already saved.",
        tests: [save("savedWatchId", "pm.response.json().data._id")],
      }),
      request("My Watches", "GET", "/api/my-watches", {
        auth: "customer",
        description: "Each watch with its label, lug width and the Find My Strap query (finder).",
        tests: ['if (!pm.collectionVariables.get("savedWatchId")) { pm.collectionVariables.set("savedWatchId", pm.response.json().data[0]._id); }'],
      }),
      request("Does a strap fit my watches?", "GET", "/api/my-watches/fits", {
        auth: "customer",
        query: [["variantId", "{{variantId}}"]],
        description: "fits: true, false, or null when the lug width is not known.",
      }),
      request("Rename a saved watch", "PATCH", "/api/my-watches/{{savedWatchId}}", { auth: "customer", body: { nickname: "Weekend" } }),
      request("Remove a saved watch", "DELETE", "/api/my-watches/{{savedWatchId}}", { auth: "customer" }),
      request("Ask for a back-in-stock email", "POST", "/api/stock-alerts", {
        auth: "customer",
        body: { variantId: "{{variantId}}" },
        statusTest: statusIs(200, 201, 400),
        description:
          "Only for a sold-out variant (400 This strap is in stock... otherwise). Guests send email; a signed-in customer's comes from the account. One email per alert, sent when stock goes from 0 to more.",
        tests: ['if (pm.response.code < 300) { pm.collectionVariables.set("stockAlertId", pm.response.json().data._id); }'],
      }),
      request("My back-in-stock alerts", "GET", "/api/stock-alerts/mine", {
        auth: "customer",
        description: "Waiting and sent alerts with the strap and whether it is in stock now.",
        tests: ['const waiting = pm.response.json().data.find((alert) => alert.status === "waiting"); if (waiting && !pm.collectionVariables.get("stockAlertId")) { pm.collectionVariables.set("stockAlertId", waiting._id); }'],
      }),
      request("Stop waiting for a strap", "DELETE", "/api/stock-alerts/{{stockAlertId}}", {
        auth: "customer",
        statusTest: statusIs(200, 404),
        description: "404 when the alert was already sent or removed.",
      }),
    ]),

    folder(
      "Strap sets",
      [
        request("Live sets", "GET", "/api/bundles", {
          auth: "none",
          description: "Each set with its straps, price (paise), separately (cheapest strap of each) and saving.",
          tests: ['if (pm.response.json().data[0]) { pm.collectionVariables.set("bundleSlug", pm.response.json().data[0].slug); }'],
        }),
        request("Sets with a strap (product page)", "GET", "/api/bundles", {
          auth: "none",
          query: [["productId", "{{productId}}"]],
        }),
        request("One set with sizes and colours", "GET", "/api/bundles/slug/{{bundleSlug}}", {
          auth: "none",
          description: "products[] are full product details with their active variants, to pick a size and colour for each strap.",
          tests: [
            "const products = pm.response.json().data.products;",
            "const pick = (product) => (product.variants.find((variant) => variant.stock > 0) || product.variants[0])._id;",
            'pm.collectionVariables.set("setProduct1", products[0]._id);',
            'pm.collectionVariables.set("setProduct2", products[1]._id);',
            'pm.collectionVariables.set("setVariant1", pick(products[0]));',
            'pm.collectionVariables.set("setVariant2", pick(products[1]));',
          ],
        }),
        request("Add a set to the cart", "POST", "/api/cart/items/bulk", {
          auth: "customer",
          body: { items: [{ variantId: "{{setVariant1}}", quantity: 1 }, { variantId: "{{setVariant2}}", quantity: 1 }] },
          statusTest: statusIs(201, 409),
          description:
            "All or nothing: every strap is checked first (409 names the strap that cannot be bought). The set price shows in summary.promotions with type \"set\".",
        }),
        request("Create set", "POST", "/api/bundles", {
          body: {
            name: "Postman set {{$timestamp}}",
            slug: "postman-set-{{$timestamp}}",
            productIds: ["{{setProduct1}}", "{{setProduct2}}"],
            price: 100000,
            isActive: false,
          },
          tests: [save("adminBundleId", "pm.response.json().data._id")],
          description: "2 to 4 different straps; price in paise, below buying them separately. Optional: description, image, startAt, endAt, sortOrder.",
        }),
        request("Reject a set priced above its straps", "POST", "/api/bundles", {
          body: { name: "Too dear", slug: "too-dear-{{$timestamp}}", productIds: ["{{setProduct1}}", "{{setProduct2}}"], price: 100000000 },
          statusTest: statusIs(400),
        }),
        request("List sets (admin, with sales)", "GET", "/api/bundles/all", {
          query: [["limit", "20"]],
          description: "state: live, scheduled, ended or off. usage counts orders that were not cancelled.",
        }),
        request("Get set", "GET", "/api/bundles/{{adminBundleId}}"),
        request("Update set (partial)", "PUT", "/api/bundles/{{adminBundleId}}", { body: { price: 90000 } }),
        request("Turn set off", "PATCH", "/api/bundles/{{adminBundleId}}/status", { body: { isActive: false } }),
        request("Customer cannot manage sets", "GET", "/api/bundles/all", { auth: "customer", statusTest: statusIs(403) }),
        request("Delete set", "DELETE", "/api/bundles/{{adminBundleId}}", {
          description: "Orders keep the set's name and saving.",
        }),
      ],
      "A few straps sold together for one price. The cart applies a set like a promotion (type set): only the best discount wins."
    ),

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

// Attach the recorded example response to each request.
const examples = fs.existsSync(EXAMPLES) ? JSON.parse(fs.readFileSync(EXAMPLES, "utf8")) : {};
let withExample = 0;
const attachExamples = (items) => {
  for (const item of items) {
    if (item.item) {
      attachExamples(item.item);
      continue;
    }
    const example = examples[item.name];
    if (!example) continue;
    item.response = [
      {
        name: `${example.code} ${example.status}`,
        originalRequest: item.request,
        status: example.status,
        code: example.code,
        _postman_previewlanguage: example.language,
        header: [{ key: "Content-Type", value: example.contentType }],
        body: example.body,
      },
    ];
    withExample += 1;
  }
};
attachExamples(collection.item);

const environment = {
  name: "Watch Strap Platform (local)",
  values: [{ key: "baseUrl", value: "http://localhost:5000", type: "default", enabled: true }],
  _postman_variable_scope: "environment",
};

fs.writeFileSync(OUTPUT, `${JSON.stringify(collection, null, 2)}\n`);
fs.writeFileSync(ENVIRONMENT, `${JSON.stringify(environment, null, 2)}\n`);
console.log(
  `Wrote ${path.relative(process.cwd(), OUTPUT)} (${withExample} example responses) and ${path.relative(process.cwd(), ENVIRONMENT)}`
);
