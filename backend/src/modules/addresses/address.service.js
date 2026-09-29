const Address = require("../../models/Address");
const AppError = require("../../errors/AppError");
const { maxAddressesPerUser } = require("../../config/commerce");

const SORT = { isDefault: -1, createdAt: -1 };

/**
 * Addresses are always looked up together with their owner, so one
 * customer can never read or change another's (a foreign id is a 404).
 */
const findOwned = async (userId, addressId) => {
  const address = await Address.findOne({ _id: addressId, userId });
  if (!address) throw new AppError("Address not found", 404);
  return address;
};

const clearOtherDefaults = (userId, keepId) =>
  Address.updateMany({ userId, _id: { $ne: keepId }, isDefault: true }, { isDefault: false });

/** Makes the most recently added remaining address the default. */
const promoteNewest = async (userId) => {
  const newest = await Address.findOne({ userId }).sort({ createdAt: -1 });
  if (newest && !newest.isDefault) {
    newest.isDefault = true;
    await newest.save();
  }
};

const listAddresses = (userId) => Address.find({ userId }).sort(SORT);

const getAddress = (userId, addressId) => findOwned(userId, addressId);

/** The first address becomes the default automatically. */
const createAddress = async (userId, data) => {
  const count = await Address.countDocuments({ userId });

  if (count >= maxAddressesPerUser) {
    throw new AppError(`You can save up to ${maxAddressesPerUser} addresses`, 400);
  }

  const address = await Address.create({
    ...data,
    userId,
    isDefault: count === 0 || data.isDefault === true,
  });

  if (address.isDefault) await clearOtherDefaults(userId, address._id);

  return address;
};

const updateAddress = async (userId, addressId, data) => {
  const address = await findOwned(userId, addressId);
  const wasDefault = address.isDefault;

  Object.assign(address, data);
  await address.save();

  if (address.isDefault) await clearOtherDefaults(userId, address._id);
  if (wasDefault && !address.isDefault) await promoteOther(userId, address._id);

  return address;
};

/** Unsetting the default hands it to the newest other address, if any. */
const promoteOther = async (userId, excludeId) => {
  const other = await Address.findOne({ userId, _id: { $ne: excludeId } }).sort({ createdAt: -1 });

  if (!other) {
    // The only address stays the default.
    await Address.updateOne({ _id: excludeId }, { isDefault: true });
    return;
  }

  other.isDefault = true;
  await other.save();
};

const setDefaultAddress = async (userId, addressId) => {
  const address = await findOwned(userId, addressId);

  if (!address.isDefault) {
    address.isDefault = true;
    await address.save();
    await clearOtherDefaults(userId, address._id);
  }

  return address;
};

/**
 * Addresses are removed for real: orders keep their own copy of the
 * delivery address, so history does not depend on this record.
 */
const deleteAddress = async (userId, addressId) => {
  const address = await findOwned(userId, addressId);
  await address.deleteOne();

  if (address.isDefault) await promoteNewest(userId);
};

module.exports = {
  listAddresses,
  getAddress,
  createAddress,
  updateAddress,
  setDefaultAddress,
  deleteAddress,
};
