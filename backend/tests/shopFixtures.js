const { api, bearer, createUser, createAdmin } = require("./helpers");
const Category = require("../src/models/Category");
const LugWidth = require("../src/models/LugWidth");
const Product = require("../src/models/Product");
const ProductVariant = require("../src/models/ProductVariant");
const Coupon = require("../src/models/Coupon");
const Address = require("../src/models/Address");

/** Two straps: tan ₹999 (5 in stock) and black ₹1,499 (20 in stock). */
const seedShop = async () => {
  const category = await Category.create({ name: "Leather", slug: "leather", type: "strapType" });
  const lug20 = await LugWidth.create({ value: 20, unit: "mm", label: "20mm" });
  const product = await Product.create({
    name: "Classic Tan",
    slug: "classic-tan",
    description: "Leather strap",
    categoryIds: [category._id],
    images: ["https://example.com/tan.jpg"],
    minPrice: 99900,
  });
  const [tan, black] = await ProductVariant.create([
    { productId: product._id, sku: "CT-TAN", price: 99900, stock: 5, lugWidthId: lug20._id, strapLength: "120/75 mm" },
    { productId: product._id, sku: "CT-BLK", price: 149900, stock: 20, lugWidthId: lug20._id },
  ]);
  return { product, tan, black };
};

const coupon = (fields = {}) =>
  Coupon.create({ code: "SAVE10", discountType: "percentage", discountValue: 10, ...fields });

/** A customer with a saved address and the given cart lines. */
const shopper = async (lines = []) => {
  const { user, token } = await createUser();
  const address = await Address.create({
    userId: user._id,
    fullName: "Asha Rao",
    phone: "9876543210",
    addressLine1: "12 MG Road",
    city: "Bengaluru",
    state: "Karnataka",
    postalCode: "560001",
    isDefault: true,
  });

  for (const [variant, quantity] of lines) {
    await api().post("/api/cart/items").set(bearer(token)).send({ variantId: variant._id, quantity });
  }

  const placeOrder = (body = {}, key) => {
    const req = api().post("/api/orders").set(bearer(token));
    if (key) req.set("Idempotency-Key", key);
    return req.send({ addressId: address._id, paymentMethod: "cod", ...body });
  };

  return { user, token, address, placeOrder };
};

const admin = async () => {
  const { token } = await createAdmin();
  const setStatus = (orderId, status, note) =>
    api().patch(`/api/orders/${orderId}/status`).set(bearer(token)).send({ status, note });
  return { token, setStatus };
};

const stockOf = async (variant) => (await ProductVariant.findById(variant._id).lean()).stock;

module.exports = { seedShop, coupon, shopper, admin, stockOf };
