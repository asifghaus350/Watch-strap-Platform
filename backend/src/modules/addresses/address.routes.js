const express = require("express");

const addressController = require("./address.controller");
const { createAddressRules, updateAddressRules, addressIdRules } = require("./address.validator");
const validate = require("../../middleware/validate");
const { authenticate } = require("../../middleware/auth");

const router = express.Router();

// Every route works on the logged-in customer's own addresses.
router.use(authenticate);

// GET /api/addresses — default first, then newest
router.get("/", addressController.listAddresses);

// POST /api/addresses — the first address becomes the default
router.post("/", validate(createAddressRules), addressController.createAddress);

// GET /api/addresses/:id
router.get("/:id", validate(addressIdRules), addressController.getAddress);

// PUT /api/addresses/:id (partial body)
router.put("/:id", validate(updateAddressRules), addressController.updateAddress);

// PATCH /api/addresses/:id/default
router.patch("/:id/default", validate(addressIdRules), addressController.setDefaultAddress);

// DELETE /api/addresses/:id — the newest remaining address becomes default
router.delete("/:id", validate(addressIdRules), addressController.deleteAddress);

module.exports = router;
