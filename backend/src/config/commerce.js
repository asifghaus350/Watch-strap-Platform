/**
 * Commerce rules in one place (all money in paise). These move to
 * StoreSettings when the admin settings screen is built.
 */
const commerceConfig = {
  // Orders at or above this subtotal ship free: ₹1,999.
  freeShippingThreshold: 199900,

  // Flat delivery charge below the threshold: ₹99.
  shippingFee: 9900,

  // Most units of one variant a customer can buy at once.
  maxQuantityPerItem: 10,

  // Most different variants in one cart.
  maxCartItems: 30,

  maxAddressesPerUser: 10,

  maxWishlistItems: 100,

  // Photos a customer can attach to one review.
  maxReviewImages: 3,
};

module.exports = commerceConfig;
