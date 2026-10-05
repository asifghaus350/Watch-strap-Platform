/**
 * Fixed commerce limits. Rules an admin can change (shipping threshold and
 * fee, new-arrival days) live in store settings; their defaults are in
 * config/storeDefaults.js.
 */
const commerceConfig = {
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
