const addressService = require("./address.service");
const { sendSuccess } = require("../../utils/response");

const listAddresses = async (req, res) => {
  const data = await addressService.listAddresses(req.user.userId);
  sendSuccess(res, { message: "Addresses retrieved successfully", data });
};

const getAddress = async (req, res) => {
  const data = await addressService.getAddress(req.user.userId, req.params.id);
  sendSuccess(res, { message: "Address retrieved successfully", data });
};

const createAddress = async (req, res) => {
  const data = await addressService.createAddress(req.user.userId, req.body);
  sendSuccess(res, { status: 201, message: "Address saved", data });
};

const updateAddress = async (req, res) => {
  const data = await addressService.updateAddress(req.user.userId, req.params.id, req.body);
  sendSuccess(res, { message: "Address updated", data });
};

const setDefaultAddress = async (req, res) => {
  const data = await addressService.setDefaultAddress(req.user.userId, req.params.id);
  sendSuccess(res, { message: "Default address updated", data });
};

const deleteAddress = async (req, res) => {
  await addressService.deleteAddress(req.user.userId, req.params.id);
  sendSuccess(res, { message: "Address deleted" });
};

module.exports = {
  listAddresses,
  getAddress,
  createAddress,
  updateAddress,
  setDefaultAddress,
  deleteAddress,
};
