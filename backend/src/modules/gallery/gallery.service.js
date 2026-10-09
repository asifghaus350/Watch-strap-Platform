const GalleryPhoto = require("../../models/GalleryPhoto");
const Order = require("../../models/Order");
const Product = require("../../models/Product");
const AppError = require("../../errors/AppError");
const { publicName } = require("../reviews/review.service");

// Photos a customer can have waiting for moderation at once.
const MAX_PENDING = 5;

const productSummary = (product) => (product?.isActive ? { _id: product._id, name: product.name, slug: product.slug } : null);

/** The straps a customer has received, to tag a photo with. */
const myStraps = async (userId) => {
  const ids = await Order.distinct("items.productId", { userId, orderStatus: "delivered" });
  return Product.find({ _id: { $in: ids }, isActive: true }).select("name slug").sort({ name: 1 }).lean();
};

const submitPhoto = async (userId, { image, caption = "", watchName = "", productId = null }) => {
  if (productId) {
    const bought = await myStraps(userId);
    if (!bought.some((product) => String(product._id) === String(productId))) {
      throw new AppError("Choose a strap from your delivered orders", 400);
    }
  }

  const pending = await GalleryPhoto.countDocuments({ userId, status: "pending" });
  if (pending >= MAX_PENDING) {
    throw new AppError(`You have ${MAX_PENDING} photos waiting for approval. Please wait until we have looked at them.`, 429);
  }

  const photo = await GalleryPhoto.create({ userId, image, caption, watchName, productId: productId || null });
  return photo.toObject();
};

/** Approved photos, newest first; optionally those of one strap. */
const listPublic = async ({ productId, page = 1, limit = 12 }) => {
  const filter = { status: "approved", ...(productId ? { productId } : {}) };
  const [photos, total] = await Promise.all([
    GalleryPhoto.find(filter)
      .sort({ createdAt: -1, _id: -1 })
      .skip((page - 1) * limit)
      .limit(limit)
      .select("image caption watchName productId userId createdAt")
      .populate([
        { path: "userId", select: "name" },
        { path: "productId", select: "name slug isActive" },
      ])
      .lean(),
    GalleryPhoto.countDocuments(filter),
  ]);

  return {
    items: photos.map(({ userId: author, productId: product, ...photo }) => ({
      ...photo,
      author: publicName(author?.name),
      product: productSummary(product),
    })),
    meta: { page, limit, total, totalPages: Math.ceil(total / limit) },
  };
};

const listMine = async (userId) => {
  const photos = await GalleryPhoto.find({ userId })
    .sort({ createdAt: -1 })
    .select("-moderatedBy -userId")
    .populate({ path: "productId", select: "name slug isActive" })
    .lean();
  return photos.map(({ productId: product, ...photo }) => ({ ...photo, product: productSummary(product) }));
};

/** A customer removes their own photo, whatever its status. */
const deleteMine = async (userId, photoId) => {
  const photo = await GalleryPhoto.findOneAndDelete({ _id: photoId, userId });
  if (!photo) throw new AppError("Photo not found", 404);
  return { _id: photo._id };
};

/** The moderation queue: oldest pending first, otherwise newest first. */
const listForAdmin = async ({ status, page = 1, limit = 20 }) => {
  const filter = status ? { status } : {};
  const [items, total, pending] = await Promise.all([
    GalleryPhoto.find(filter)
      .sort(status === "pending" ? { createdAt: 1 } : { createdAt: -1 })
      .skip((page - 1) * limit)
      .limit(limit)
      .populate([
        { path: "userId", select: "name email phone" },
        { path: "productId", select: "name slug" },
        { path: "moderatedBy", select: "name" },
      ])
      .lean(),
    GalleryPhoto.countDocuments(filter),
    GalleryPhoto.countDocuments({ status: "pending" }),
  ]);
  return { items, meta: { page, limit, total, totalPages: Math.ceil(total / limit), pending } };
};

const setStatus = async (photoId, { status, note }, adminId) => {
  const photo = await GalleryPhoto.findById(photoId);
  if (!photo) throw new AppError("Photo not found", 404);

  photo.status = status;
  photo.moderationNote = status === "rejected" ? note || null : null;
  photo.moderatedBy = adminId;
  photo.moderatedAt = new Date();
  await photo.save();
  return photo.toObject();
};

module.exports = { MAX_PENDING, myStraps, submitPhoto, listPublic, listMine, deleteMine, listForAdmin, setStatus };
