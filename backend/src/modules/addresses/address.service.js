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

/**
 * Makes one address the default. The database allows a single default per
 * customer, so the others are cleared first; if another request made a
 * different default in between, clear again and retry (the last one wins).
 */
const makeDefault = async (userId, addressId) => {
  for (let attempt = 0; attempt < 3; attempt += 1) {
    await clearOtherDefaults(userId, addressId);
    try {
      await Address.updateOne({ _id: addressId, userId }, { $set: { isDefault: true } });
      return;
    } catch (error) {
      if (error.code !== 11000) throw error;
    }
  }
  throw new AppError("Your default address changed at the same moment. Please try again.", 409);
};

/** Gives the default to this address unless another one already has it. */
const defaultIfNone = async (userId, addressId) => {
  try {
    await Address.updateOne({ _id: addressId, userId }, { $set: { isDefault: true } });
  } catch (error) {
    // Another address became the default meanwhile: that is fine.
    if (error.code !== 11000) throw error;
  }
};

/** Makes the most recently added remaining address the default. */
const promoteNewest = async (userId) => {
  const newest = await Address.findOne({ userId }).sort({ createdAt: -1 });
  if (newest && !newest.isDefault) await defaultIfNone(userId, newest._id);
};

const listAddresses = (userId) => Address.find({ userId }).sort(SORT);

const getAddress = (userId, addressId) => findOwned(userId, addressId);

/** The first address becomes the default automatically. */
const createAddress = async (userId, data) => {
  const count = await Address.countDocuments({ userId });

  if (count >= maxAddressesPerUser) {
    throw new AppError(`You can save up to ${maxAddressesPerUser} addresses`, 400);
  }

  const address = await Address.create({ ...data, userId, isDefault: false });

  if (data.isDefault === true) await makeDefault(userId, address._id);
  else if (count === 0) await defaultIfNone(userId, address._id);

  return findOwned(userId, address._id);
};

const updateAddress = async (userId, addressId, data) => {
  const address = await findOwned(userId, addressId);
  const wasDefault = address.isDefault;
  const { isDefault, ...fields } = data;

  Object.assign(address, fields);
  await address.save();

  if (isDefault === true && !wasDefault) await makeDefault(userId, address._id);
  if (isDefault === false && wasDefault) {
    await Address.updateOne({ _id: address._id }, { $set: { isDefault: false } });
    await promoteOther(userId, address._id);
  }

  return findOwned(userId, address._id);
};

/** Unsetting the default hands it to the newest other address, if any. */
const promoteOther = async (userId, excludeId) => {
  const other = await Address.findOne({ userId, _id: { $ne: excludeId } }).sort({ createdAt: -1 });
  // With no other address, the only one stays the default.
  await defaultIfNone(userId, other ? other._id : excludeId);
};

const setDefaultAddress = async (userId, addressId) => {
  const address = await findOwned(userId, addressId);
  if (!address.isDefault) await makeDefault(userId, address._id);
  return findOwned(userId, address._id);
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
