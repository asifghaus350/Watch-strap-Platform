const mongoose = require("mongoose");

const productVariantSchema = new mongoose.Schema(
  {
    productId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Product",
      required: true,
    },

    sku: {
      type: String,
      required: true,
      trim: true,
      uppercase: true,
      unique: true,
    },

    price: {
      type: Number,
      required: true,
      min: 0,
    },

    compareAtPrice: {
      type: Number,
      min: 0,
    },

    materialId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Material",
    },

    colorId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Color",
    },

    lugWidthId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "LugWidth",
      required: true,
    },

    strapLength: {
      type: String,
      trim: true,
    },

    wristSize: {
      type: String,
      trim: true,
    },

    closureType: {
      type: String,
      trim: true,
    },

    thickness: {
      type: Number,
      min: 0,
    },

    images: [
      {
        type: String,
        trim: true,
      },
    ],

    stock: {
      type: Number,
      default: 0,
      min: 0,
      validate: {
        validator: Number.isInteger,
        message: "Stock must be an integer.",
      },
    },

    isActive: {
      type: Boolean,
      default: true,
    },
  },
  {
    timestamps: true,
  }
);

productVariantSchema.index({ productId: 1, isActive: 1 });

productVariantSchema.index({
  lugWidthId: 1,
  materialId: 1,
  colorId: 1,
});

module.exports = mongoose.model("ProductVariant", productVariantSchema);
