const fs = require("fs");
const path = require("path");
const mongoose = require("mongoose");
const { watchSummary } = require("./watchSummary");
const { strapDescription, watchDescription } = require("./productDescriptions");

const User = require("../src/models/User");
const Category = require("../src/models/Category");
const Collection = require("../src/models/Collection");
const Material = require("../src/models/Material");
const Color = require("../src/models/Color");
const LugWidth = require("../src/models/LugWidth");
const Product = require("../src/models/Product");
const ProductVariant = require("../src/models/ProductVariant");
const WatchBrand = require("../src/models/WatchBrand");
const WatchSeries = require("../src/models/WatchSeries");
const WatchModel = require("../src/models/WatchModel");
const WatchSize = require("../src/models/WatchSize");
const CompatibilityMapping = require("../src/models/CompatibilityMapping");
const Address = require("../src/models/Address");
const Cart = require("../src/models/Cart");
const Coupon = require("../src/models/Coupon");
const Order = require("../src/models/Order");
const InventoryTransaction = require("../src/models/InventoryTransaction");
const checkoutService = require("../src/modules/orders/checkout.service");
const orderService = require("../src/modules/orders/order.service");
const { settleOrderUpdates } = require("../src/modules/notifications/orderUpdates.service");
const paymentService = require("../src/modules/payments/payment.service");
const { nextOrderNumber } = require("../src/modules/orders/orderNumber");
const reviewService = require("../src/modules/reviews/review.service");
const Review = require("../src/models/Review");
const Promotion = require("../src/models/Promotion");
const Bundle = require("../src/models/Bundle");
const CmsPage = require("../src/models/CmsPage");
const BlogPost = require("../src/models/BlogPost");
const Faq = require("../src/models/Faq");
const GalleryPhoto = require("../src/models/GalleryPhoto");
const SupportRequest = require("../src/models/SupportRequest");
const Subscriber = require("../src/models/Subscriber");
const StockAlert = require("../src/models/StockAlert");
const supportService = require("../src/modules/support/support.service");
const content = require("./data/content");
const reborn = require("./data/rebornWatches");
const WatchMaker = require("../src/models/WatchMaker");
const PromoTile = require("../src/models/PromoTile");
const { DIAL_COLOURS } = require("../src/constants/watches");
const { refreshDerivedPricing } = require("../src/modules/catalog/product.service");
const { rupeesToPaise } = require("../src/utils/money");

const catalog = require("./data/catalog");
const { watchBrands } = require("./data/watches");
const { standardFamilies, proprietaryFamilies, garminStandardFits } = require("./data/products");

const bySlug = (docs) => new Map(docs.map((doc) => [doc.slug, doc]));

const slugify = (text) =>
  text
    .toLowerCase()
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-|-$/g, "");

/** Placeholder image in the strap's colour until real photos are uploaded. */
const placeholderImage = (text, hexCode = "#444444") =>
  `https://placehold.co/800x800/${hexCode.replace("#", "")}/FFFFFF/png?text=${encodeURIComponent(text)}`;

/**
 * Deterministic "random" stock so every seed produces the same data:
 * roughly one variant in seven is out of stock.
 */
const stockFor = (index) => (index % 7 === 3 ? 0 : 3 + ((index * 5) % 18));

/**
 * Empties every collection the app has a model for. All model files are
 * loaded first, so a model the seed itself never uses (store settings,
 * the activity log) is wiped too.
 */
const clearDatabase = async () => {
  const modelsDir = path.join(__dirname, "../src/models");
  for (const file of fs.readdirSync(modelsDir).filter((name) => name.endsWith(".js"))) {
    require(path.join(modelsDir, file));
  }
  await Promise.all(
    Object.values(mongoose.models).map((model) => model.deleteMany({}))
  );
};

const seedWatches = async (lugWidthByValue) => {
  const watch = { brands: new Map(), sizes: 0 };

  for (const brandData of watchBrands) {
    const { series: seriesList, ...brandFields } = brandData;
    const brand = await WatchBrand.create(brandFields);
    const brandEntry = { doc: brand, series: new Map() };
    watch.brands.set(brand.slug, brandEntry);

    for (const { models, ...seriesFields } of seriesList) {
      const series = await WatchSeries.create({ ...seriesFields, brandId: brand._id });
      const seriesEntry = { doc: series, models: new Map() };
      brandEntry.series.set(series.slug, seriesEntry);

      for (const { sizes, ...modelFields } of models) {
        const model = await WatchModel.create({ ...modelFields, seriesId: series._id });
        const modelEntry = { doc: model, sizes: new Map() };
        seriesEntry.models.set(model.slug, modelEntry);

        for (const size of sizes) {
          const [label, lugWidthValue] = Array.isArray(size) ? size : [size, null];
          const sizeDoc = await WatchSize.create({
            modelId: model._id,
            label,
            lugWidthId: lugWidthValue ? lugWidthByValue.get(lugWidthValue)._id : null,
          });
          modelEntry.sizes.set(label, sizeDoc);
          watch.sizes += 1;
        }
      }
    }
  }

  return watch;
};

/** Resolves [series, model, size?] slugs under a brand to a mapping key. */
const mappingKey = (watch, brandSlug, [seriesSlug, modelSlug, sizeLabel]) => {
  const brand = watch.brands.get(brandSlug);
  const series = brand.series.get(seriesSlug);
  const model = series.models.get(modelSlug);
  const size = sizeLabel ? model.sizes.get(sizeLabel) : null;

  return {
    watchBrandId: brand.doc._id,
    watchSeriesId: series.doc._id,
    watchModelId: model.doc._id,
    watchSizeId: size ? size._id : null,
  };
};

const productFields = (family, ref, extraCategory) => ({
  name: family.name,
  slug: slugify(family.name),
  description: strapDescription({ slug: slugify(family.name), name: family.name }, ref.materials.get(family.material).name),
  shortDescription: `${ref.materials.get(family.material).name} strap`,
  categoryIds: [ref.categories.get(family.category)._id, extraCategory]
    .filter(Boolean)
    .map((category) => category._id || category),
  collectionIds: (family.collections || []).map((slug) => ref.collections.get(slug)._id),
  images: family.colors.map((slug) =>
    placeholderImage(`${family.name} ${ref.colors.get(slug).name}`, ref.colors.get(slug).hexCode)
  ),
  careInstructions: "Wipe clean with a soft dry cloth. Keep away from prolonged moisture.",
  warranty: "1 year",
  soldCount: family.soldCount || 0,
  // Ratings come only from approved reviews (seeded below), never typed in.
  ...(family.flags || {}),
});

const pricing = (family) => {
  const price = rupeesToPaise(family.price);
  return {
    price,
    compareAtPrice: family.onSale ? Math.round((price * 1.25) / 100) * 100 : null,
  };
};

const seedCoupons = () =>
  Coupon.create(
    catalog.coupons().map((coupon) => ({
      ...coupon,
      discountValue: coupon.discountType === "fixed" ? rupeesToPaise(coupon.discountValue) : coupon.discountValue,
      minimumOrderValue: rupeesToPaise(coupon.minimumOrderValue || 0),
      maximumDiscount: coupon.maximumDiscount ? rupeesToPaise(coupon.maximumDiscount) : null,
    }))
  );

/**
 * Places the demo orders through the real checkout and lifecycle, then
 * backdates them so order history looks lived-in.
 */
const seedOrders = async (users) => {
  const byEmail = new Map(users.map((user) => [user.email, user]));
  const admin = users.find((user) => user.role === "admin");
  const adminActor = { userId: String(admin._id), role: "admin" };

  const addressIds = new Map();
  for (const [email, address] of Object.entries(catalog.addresses)) {
    const saved = await Address.create({ ...address, userId: byEmail.get(email)._id, isDefault: true });
    addressIds.set(email, saved._id);
  }

  // A stable pick list: in-stock standard variants, by SKU.
  const variants = await ProductVariant.find({ fitting: "standard", stock: { $gte: 3 }, isActive: true, productKind: { $ne: "watch" } })
    .sort({ sku: 1 })
    .select("_id")
    .lean();

  for (const plan of catalog.orders) {
    const customer = byEmail.get(plan.customer);
    const userId = String(customer._id);

    await Cart.findOneAndUpdate(
      { userId },
      { $set: { items: plan.items.map(([index, quantity]) => ({ variantId: variants[index]._id, quantity })) } },
      { upsert: true }
    );

    const { order } = await checkoutService.placeOrder(userId, {
      addressId: addressIds.get(plan.customer),
      paymentMethod: plan.paymentMethod,
      couponCode: plan.couponCode,
    });

    if (plan.pay) {
      const attempt = await paymentService.createPayment(userId, order._id);
      await paymentService.verifyPayment(userId, {
        paymentId: attempt.paymentId,
        providerOrderId: attempt.providerOrderId,
        outcome: "success",
      });
    }

    for (const status of plan.steps) {
      await orderService.changeStatus(order._id, { status }, adminActor);
    }

    // Spread the order's history over the days since it was placed.
    const placedAt = Date.now() - plan.daysAgo * 24 * 60 * 60 * 1000;
    const saved = await Order.findById(order._id).lean();
    const history = saved.statusHistory.map((event, index) => ({
      ...event,
      at: new Date(Math.min(Date.now(), placedAt + index * 20 * 60 * 60 * 1000)),
    }));
    await Order.collection.updateOne(
      { _id: order._id },
      {
        $set: {
          createdAt: new Date(placedAt),
          statusHistory: history,
          orderNumber: plan.daysAgo ? await nextOrderNumber(new Date(placedAt)) : saved.orderNumber,
        },
      }
    );
  }

  // Background order updates queued by the steps above (none go out: no one opted in yet).
  await settleOrderUpdates();

  // Asha asked for WhatsApp updates: her checkout pre-ticks the box, and her
  // latest open order sends one when the admin moves it on.
  const asha = byEmail.get("asha@example.com");
  await User.updateOne({ _id: asha._id }, { $set: { whatsappUpdates: true } });
  const open = await Order.findOne({ userId: asha._id, orderStatus: { $in: ["pending", "confirmed", "processing", "shipped"] } }).sort({ createdAt: -1 });
  if (open) {
    open.whatsapp = { phone: open.shippingAddress.phone, optedInAt: open.createdAt };
    await open.save();
  }

  return catalog.orders.length;
};

/**
 * Verified reviews for the items of the delivered demo orders, written a
 * few days after delivery, then moderated through the real service so the
 * products' ratings are calculated, not typed in.
 */
/**
 * Community demo data: gallery photos (two approved, one waiting), support
 * requests (one answered, one new from a guest) and newsletter subscribers.
 */
const seedCommunity = async (users) => {
  const admin = users.find((user) => user.role === "admin");
  const [asha, rahul] = users.filter((user) => user.role === "customer");
  const DAY_MS = 24 * 60 * 60 * 1000;
  const day = (daysAgo) => new Date(Date.now() - daysAgo * DAY_MS);

  const boughtBy = async (user) => {
    const ids = await Order.distinct("items.productId", { userId: user._id, orderStatus: "delivered" });
    return Product.find({ _id: { $in: ids } }).select("name").sort({ name: 1 }).lean();
  };
  const [ashaStraps, rahulStraps] = await Promise.all([boughtBy(asha), boughtBy(rahul)]);

  const photos = await GalleryPhoto.create([
    {
      userId: asha._id,
      productId: ashaStraps[0]?._id ?? null,
      image: placeholderImage("Customer photo: on a field watch", "#5B3A29"),
      caption: "Swapped the metal bracelet for this and never looked back.",
      watchName: "Titan Neo Classic",
      status: "approved",
      moderatedBy: admin._id,
      moderatedAt: day(6),
      createdAt: day(7),
    },
    {
      userId: rahul._id,
      productId: rahulStraps[0]?._id ?? null,
      image: placeholderImage("Customer photo: on a dive watch", "#1F2A44"),
      caption: "Monsoon tested. Still looks new.",
      watchName: "Casio Edifice",
      status: "approved",
      moderatedBy: admin._id,
      moderatedAt: day(3),
      createdAt: day(4),
    },
    {
      userId: rahul._id,
      image: placeholderImage("Customer photo: weekend look", "#3E5641"),
      caption: "Weekend look.",
      watchName: "Seiko 5 Sports",
      createdAt: day(1),
    },
  ]);

  const answered = await SupportRequest.create({
    requestNumber: await supportService.nextRequestNumber(day(5)),
    userId: asha._id,
    name: asha.name,
    email: asha.email,
    topic: "fit",
    subject: "Will a 20mm strap fit my Titan?",
    status: "in_progress",
    messages: [
      { from: "customer", authorId: asha._id, body: "My watch says 20mm between the lugs. Is the Heritage strap a good fit?", createdAt: day(5) },
      { from: "staff", authorId: admin._id, body: "Yes, any 20mm strap fits. The Heritage comes with quick-release pins, so no tools are needed.", createdAt: day(4) },
    ],
    lastMessageAt: day(4),
    lastMessageFrom: "staff",
    createdAt: day(5),
  });
  const guest = await SupportRequest.create({
    requestNumber: await supportService.nextRequestNumber(day(0)),
    name: "Kavya Menon",
    email: "kavya@example.com",
    topic: "product",
    subject: "Do you make 19mm straps?",
    messages: [{ from: "customer", body: "I have an older watch with 19mm lugs. Do you have anything that fits?", createdAt: day(0) }],
    lastMessageAt: day(0),
  });

  const subscribers = await Subscriber.create([
    { email: asha.email, source: "homepage", subscribedAt: day(20) },
    { email: "kavya@example.com", source: "footer", subscribedAt: day(2) },
    { email: "old.reader@example.com", source: "homepage", status: "unsubscribed", subscribedAt: day(60), unsubscribedAt: day(10) },
  ]);

  // Asha waits for a sold-out strap (back-in-stock alert).
  const soldOut = await ProductVariant.findOne({ stock: 0, isActive: true, productKind: { $ne: "watch" } }).sort({ sku: 1 }).lean();
  const alerts = soldOut ? await StockAlert.create([{ variantId: soldOut._id, productId: soldOut.productId, userId: asha._id, email: asha.email }]) : [];

  return { galleryPhotos: photos.length, supportRequests: [answered, guest].length, subscribers: subscribers.length, stockAlerts: alerts.length };
};

const seedReviews = async (users) => {
  const admin = users.find((user) => user.role === "admin");
  const delivered = await Order.find({ orderStatus: "delivered" }).sort({ createdAt: 1 }).lean();
  const items = delivered.flatMap((order) => order.items.map((item) => ({ order, item })));

  let created = 0;
  for (const [index, { order, item }] of items.entries()) {
    const plan = catalog.reviews[index];
    if (!plan) break;

    const review = await reviewService.createReview(String(order.userId), {
      orderId: order._id,
      variantId: item.variantId,
      rating: plan.rating,
      title: plan.title,
      content: plan.content,
    });

    const writtenAt = new Date(Math.min(Date.now(), order.createdAt.getTime() + 5 * 24 * 60 * 60 * 1000));
    await Review.collection.updateOne({ _id: review._id }, { $set: { createdAt: writtenAt, updatedAt: writtenAt } });

    // Reviews may go live on their own (autoPublishReviews); the demo keeps one waiting for the admin.
    const status = plan.status || "approved";
    if (status === "pending") {
      await Review.collection.updateOne({ _id: review._id }, { $set: { status: "pending" } });
      await reviewService.refreshProductRating(review.productId);
    } else if (review.status !== status) {
      await reviewService.setReviewStatus(review._id, { status, note: plan.note }, admin._id);
    }
    created += 1;
  }

  return created;
};

/**
 * Wipes the database and fills it with demo data.
 * Returns counts so the CLI (and tests) can report what was created.
 */
/**
 * Demo promotions, created after the demo orders so those keep the totals
 * they were placed with. Two are live, one is scheduled and one is off,
 * so the admin list shows every state.
 */
const seedPromotions = async (ref) => {
  const DAY_MS = 24 * 60 * 60 * 1000;
  const gift = await ProductVariant.findOne({ sku: /^PNL-/, stock: { $gte: 3 }, isActive: true }).sort({ sku: 1 }).lean();

  const promotions = await Promotion.create([
    {
      name: "Pair deal",
      title: "Buy 2 straps, get 20% off the second",
      description: "On any two straps. The cheaper one gets the discount.",
      type: "second_item_discount",
      percentOff: 20,
      priority: 10,
    },
    {
      name: "Nylon 3 for 2",
      title: "Buy 2 nylon straps, get 1 free",
      type: "buy_x_get_y",
      buyQuantity: 2,
      getQuantity: 1,
      percentOff: 100,
      priority: 5,
      scope: { categoryIds: [ref.categories.get("nylon")._id] },
    },
    gift && {
      name: "Gift over 4,999",
      title: "Free Petite Nylon Loop on orders over ₹4,999",
      type: "free_gift",
      giftVariantId: gift._id,
      minSubtotal: 499900,
      priority: 10,
    },
    {
      name: "Diwali free delivery",
      title: "Free delivery for Diwali",
      type: "free_shipping",
      startAt: new Date(Date.now() + 10 * DAY_MS),
      endAt: new Date(Date.now() + 20 * DAY_MS),
    },
    {
      name: "First order welcome",
      title: "10% off your first order",
      type: "signup",
      percentOff: 10,
      maxDiscount: 30000,
      // Off by default: the WELCOME10 coupon does the same job.
      isActive: false,
    },
  ].filter(Boolean));

  return promotions.length;
};

/**
 * Demo sets: two straps each, priced about 15% below buying them
 * separately (rounded down to whole hundreds of rupees).
 */
const seedBundles = async (users) => {
  const admin = users.find((user) => user.role === "admin");
  const sets = [
    {
      name: "Desk to Weekend",
      slug: "desk-to-weekend",
      description: "A full-grain leather strap for the office and a sailcloth strap for the weekend. Pick a size and colour for each.",
      products: ["Heritage Full-Grain Leather", "Regatta Sailcloth"],
    },
    {
      name: "Monsoon Duo",
      slug: "monsoon-duo",
      description: "Rain-ready straps: FKM rubber for the downpour and a quick-drying nylon for every day.",
      products: ["Diver FKM Rubber", "NATO Stripe Nylon"],
    },
  ];

  const created = [];
  for (const [index, set] of sets.entries()) {
    const products = await Promise.all(set.products.map((name) => Product.findOne({ name }).select("minPrice").lean()));
    if (products.some((product) => !product?.minPrice)) continue;
    const separately = products.reduce((sum, product) => sum + product.minPrice, 0);
    created.push(
      await Bundle.create({
        name: set.name,
        slug: set.slug,
        description: set.description,
        productIds: products.map((product) => product._id),
        price: Math.floor((separately * 0.85) / 10000) * 10000,
        sortOrder: index,
        createdBy: admin._id,
      })
    );
  }
  return created.length;
};

/** Published demo pages, blog posts (by the admin) and FAQs. */
const seedContent = async (users) => {
  const DAY_MS = 24 * 60 * 60 * 1000;
  const admin = users.find((user) => user.role === "admin");
  const now = Date.now();

  await CmsPage.create(content.pages.map((page) => ({ ...page, status: "published", publishedAt: new Date(now - 30 * DAY_MS) })));
  for (const { daysAgo, ...post } of content.posts) {
    await BlogPost.create({
      ...post,
      status: "published",
      publishedAt: new Date(now - daysAgo * DAY_MS),
      authorId: admin._id,
      authorName: "The Watch Strap Co. team",
    });
  }
  await Faq.create(content.faqs);

  return { pages: content.pages.length, posts: content.posts.length, faqs: content.faqs.length };
};

const dialHex = new Map(DIAL_COLOURS.map((colour) => [colour.value, colour.hex]));
const dialLabel = new Map(DIAL_COLOURS.map((colour) => [colour.value, colour.label]));

const rupees = (amount) => (amount ? Math.round(amount * 100) : null);

/**
 * Watch Reborn (M11): makers, new watches with a variant per dial colour,
 * and single-piece vintage watches. Returns the product ids, so their
 * prices are worked out and their opening stock goes in the ledger with
 * everything else.
 */
const seedRebornWatches = async (lugWidthByValue) => {
  const makers = bySlug(await WatchMaker.create(reborn.makers));
  const productIds = [];
  let variants = 0;

  for (const [index, [name, makerSlug, reference, gender, movement, displayType, caseSizeMm, strapMaterial, lug, price, mrp, dials, extra]] of reborn.newWatches.entries()) {
    const maker = makers.get(makerSlug);
    const { flags = {}, ...specs } = extra;
    const product = await Product.create({
      kind: "watch",
      condition: "new",
      name,
      slug: slugify(name),
      description: watchDescription({ condition: "new", watch: { caseSizeMm, movement, strapMaterial, warrantyMonths: 24, caseMaterial: "stainless-steel", ...specs } }, maker.name),
      shortDescription: watchSummary({ condition: "new", watch: { caseSizeMm, movement, strapMaterial } }),
      categoryIds: [],
      images: dials.map((dial) => placeholderImage(`${name} ${dialLabel.get(dial)} dial`, dialHex.get(dial))),
      soldCount: flags.bestSellerOverride ? 24 + index : index % 5,
      ...flags,
      watch: {
        makerId: maker._id,
        referenceNumber: reference,
        gender,
        movement,
        displayType,
        caseSizeMm,
        strapMaterial,
        lugWidthId: lugWidthByValue.get(lug)?._id ?? null,
        warrantyMonths: 24,
        countryOfOrigin: maker.countryOfOrigin,
        manufacturer: `${maker.name} (demo manufacturer address)`,
        strapColour: strapMaterial === "metal" ? "Silver" : "Black",
        ...specs,
      },
    });
    productIds.push(product._id);

    for (const [dialIndex, dial] of dials.entries()) {
      await ProductVariant.create({
        productId: product._id,
        productKind: "watch",
        sku: `${reference.replace(/[^A-Z0-9]/gi, "")}-${dial.toUpperCase().replace(/[^A-Z]/g, "").slice(0, 4)}`,
        dialColour: dial,
        price: rupees(price) + dialIndex * 10000,
        compareAtPrice: mrp ? rupees(mrp) + dialIndex * 10000 : null,
        stock: (index + dialIndex) % 9 === 4 ? 0 : (index % 3 === 0 && dialIndex === 0 ? 1 : 2 + ((index * 3 + dialIndex) % 9)),
        lowStockThreshold: 2,
        images: [placeholderImage(`${name} ${dialLabel.get(dial)} dial`, dialHex.get(dial))],
      });
      variants += 1;
    }
  }

  for (const [index, [name, makerSlug, year, grade, movement, caseSizeMm, strapMaterial, lug, price, dial, report, boxAndPapers, extra]] of reborn.vintageWatches.entries()) {
    const maker = makers.get(makerSlug);
    const { decade = null, functions = [], ...vintage } = extra;
    const product = await Product.create({
      kind: "watch",
      condition: "vintage",
      name,
      slug: slugify(name),
      description: watchDescription({ condition: "vintage", watch: { caseSizeMm, movement, vintage: { year, decade } } }, maker.name),
      shortDescription: watchSummary({ condition: "vintage", watch: { caseSizeMm, movement, vintage: { year, decade } } }),
      categoryIds: [],
      images: [placeholderImage(`${name}`, dialHex.get(dial)), placeholderImage(`${name} case back`, "#55504A")],
      isNewArrival: index < 3,
      watch: {
        makerId: maker._id,
        gender: "men",
        movement,
        displayType: "analog",
        functions,
        caseSizeMm,
        strapMaterial,
        lugWidthId: lugWidthByValue.get(lug)?._id ?? null,
        warrantyMonths: 6,
        countryOfOrigin: maker.countryOfOrigin,
        vintage: {
          year,
          decade,
          grade,
          conditionReport: report,
          boxAndPapers,
          flawPhotos: grade === "good" || grade === "fair" ? [{ url: placeholderImage(`${name} flaw close-up`, "#8A8178"), caption: "The mark described in the report" }] : [],
          authenticatedBy: "Watch Strap Co. watchmaker (demo)",
          certificateNumber: `WR-V${String(index + 1).padStart(4, "0")}`,
          ...vintage,
        },
      },
    });
    productIds.push(product._id);
    // One piece: sold out for the last one, to show "Sold".
    await ProductVariant.create({
      productId: product._id,
      productKind: "watch",
      sku: `VIN-${String(index + 1).padStart(3, "0")}-${makerSlug.toUpperCase()}`,
      dialColour: dial,
      price: rupees(price),
      stock: index === reborn.vintageWatches.length - 1 ? 0 : 1,
      lowStockThreshold: 0,
    });
    variants += 1;
  }

  const promoTiles = await PromoTile.create(reborn.promoTiles);

  return { makers: makers.size, productIds, variants, newWatches: reborn.newWatches.length, vintageWatches: reborn.vintageWatches.length, promoTiles: promoTiles.length };
};

const seedDatabase = async () => {
  await clearDatabase();
  await Promise.all(Object.values(mongoose.models).map((model) => model.syncIndexes()));

  // Demo accounts start with a confirmed email.
  const users = await User.create(catalog.users.map((user) => ({ ...user, emailVerifiedAt: new Date() })));
  // Demo accounts joined before their demo orders were placed.
  await User.collection.updateMany({}, { $set: { createdAt: new Date(Date.now() - 120 * 24 * 60 * 60 * 1000) } });
  const lugWidths = await LugWidth.create(catalog.lugWidths);
  const ref = {
    materials: bySlug(await Material.create(catalog.materials)),
    colors: bySlug(await Color.create(catalog.colors)),
    categories: bySlug(await Category.create(catalog.categories)),
    collections: bySlug(await Collection.create(catalog.collections)),
  };
  const lugWidthByValue = new Map(lugWidths.map((width) => [width.value, width]));

  const watch = await seedWatches(lugWidthByValue);

  let variantIndex = 0;
  let variantCount = 0;
  let mappingCount = 0;
  const productIds = [];

  const createVariant = (product, fields) => {
    variantIndex += 1;
    variantCount += 1;
    return ProductVariant.create({ productId: product._id, stock: stockFor(variantIndex), ...fields });
  };

  for (const family of standardFamilies) {
    const extraCategory = family.garmin ? ref.categories.get("garmin-watch-straps") : null;
    const product = await Product.create(productFields(family, ref, extraCategory));
    productIds.push(product._id);

    for (const colorSlug of family.colors) {
      for (const width of family.widths) {
        const color = ref.colors.get(colorSlug);
        const variant = await createVariant(product, {
          sku: `${family.code}-${width}-${colorSlug.toUpperCase()}`,
          ...pricing(family),
          materialId: ref.materials.get(family.material)._id,
          colorId: color._id,
          lugWidthId: lugWidthByValue.get(width)._id,
          fitting: "standard",
          strapLength: "120/75 mm",
          wristSizeMin: 150,
          wristSizeMax: 200,
          closureType: "Pin buckle",
          images: [placeholderImage(`${family.name} ${color.name} ${width}mm`, color.hexCode)],
        });

        // Standard 22mm straps also fit Garmin watches with spring-bar pins.
        if (family.garmin && width === 22) {
          for (const fit of garminStandardFits) {
            await CompatibilityMapping.create({ variantId: variant._id, ...mappingKey(watch, "garmin", fit) });
            mappingCount += 1;
          }
        }
      }
    }
  }

  for (const family of proprietaryFamilies) {
    const product = await Product.create(
      productFields(family, ref, ref.categories.get(family.device))
    );
    productIds.push(product._id);

    for (const colorSlug of family.colors) {
      for (const group of family.groups) {
        const color = ref.colors.get(colorSlug);
        const variant = await createVariant(product, {
          sku: `${family.code}-${group.label}-${colorSlug.toUpperCase()}`,
          ...pricing(family),
          materialId: ref.materials.get(family.material)._id,
          colorId: color._id,
          fitting: "proprietary",
          optionLabel: group.option,
          closureType: "Connector",
          images: [placeholderImage(`${family.name} ${color.name} ${group.label}`, color.hexCode)],
        });

        for (const fit of group.fits) {
          await CompatibilityMapping.create({
            variantId: variant._id,
            ...mappingKey(watch, family.brand, fit),
          });
          mappingCount += 1;
        }
      }
    }
  }

  const watches = await seedRebornWatches(lugWidthByValue);

  for (const productId of [...productIds, ...watches.productIds]) {
    await refreshDerivedPricing(productId);
  }

  // Products not flagged as new get an older creation date, so the
  // 30-day "new arrival" window does not mark the whole catalog as new.
  // The raw driver is used because Mongoose treats createdAt as immutable.
  const allFamilies = [...standardFamilies, ...proprietaryFamilies];
  for (const [index, productId] of productIds.entries()) {
    if (allFamilies[index].flags?.isNewArrival) continue;

    const ageInDays = 60 + index * 9;
    await Product.collection.updateOne(
      { _id: productId },
      { $set: { createdAt: new Date(Date.now() - ageInDays * 24 * 60 * 60 * 1000) } }
    );
  }

  // Watches not flagged as new are older too, a few days apart, so "Newest" has an order.
  for (const [index, productId] of watches.productIds.entries()) {
    const watchProduct = await Product.findById(productId).select("isNewArrival").lean();
    const ageInDays = watchProduct.isNewArrival ? index % 5 : 45 + index * 3;
    await Product.collection.updateOne({ _id: productId }, { $set: { createdAt: new Date(Date.now() - ageInDays * 24 * 60 * 60 * 1000) } });
  }

  // Opening stock in the ledger, as if each variant had been restocked once.
  const stocked = await ProductVariant.find({ stock: { $gt: 0 } }).select("stock").lean();
  await InventoryTransaction.insertMany(
    stocked.map((variant) => ({
      variantId: variant._id,
      type: "restock",
      quantity: variant.stock,
      previousStock: 0,
      newStock: variant.stock,
      reason: "Opening stock",
      performedBy: users.find((user) => user.role === "admin")._id,
    }))
  );

  // The sold vintage piece: in stock three weeks ago, sold five days ago, so
  // the listing shows it as "Sold" (for 30 days after the sale).
  const soldPiece = await ProductVariant.findOne({ productKind: "watch", stock: 0, sku: /^VIN-/ }).select("_id").lean();
  if (soldPiece) {
    const daysAgo = (days) => new Date(Date.now() - days * 24 * 60 * 60 * 1000);
    const admin = users.find((user) => user.role === "admin")._id;
    await InventoryTransaction.collection.insertMany([
      { variantId: soldPiece._id, type: "restock", quantity: 1, previousStock: 0, newStock: 1, reason: "Opening stock", performedBy: admin, referenceId: null, createdAt: daysAgo(21), updatedAt: daysAgo(21) },
      { variantId: soldPiece._id, type: "sale", quantity: -1, previousStock: 1, newStock: 0, reason: "Sold in the shop (demo)", performedBy: admin, referenceId: null, createdAt: daysAgo(5), updatedAt: daysAgo(5) },
    ]);
  }

  const coupons = await seedCoupons();
  const orderCount = await seedOrders(users);
  const reviewCount = await seedReviews(users);
  const promotionCount = await seedPromotions(ref);
  const bundleCount = await seedBundles(users);
  const contentCounts = await seedContent(users);
  const communityCounts = await seedCommunity(users);

  return {
    users: users.length,
    coupons: coupons.length,
    couponCodes: coupons.map((coupon) => coupon.code),
    orders: orderCount,
    reviews: reviewCount,
    promotions: promotionCount,
    bundles: bundleCount,
    ...contentCounts,
    ...communityCounts,
    watchBrands: watch.brands.size,
    watchSizes: watch.sizes,
    products: productIds.length,
    watchMakers: watches.makers,
    newWatches: watches.newWatches,
    vintageWatches: watches.vintageWatches,
    watchVariants: watches.variants,
    promoTiles: watches.promoTiles,
    variants: variantCount,
    mappings: mappingCount,
    credentials: catalog.users.map(({ email, password, role }) => ({ email, password, role })),
  };
};

module.exports = { seedDatabase };
