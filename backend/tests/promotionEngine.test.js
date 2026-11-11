const { evaluate, afterCoupon } = require("../src/modules/promotions/promotion.engine");

const line = (unitPrice, quantity = 1, extra = {}) => ({
  productId: extra.productId ?? `p${unitPrice}`,
  categoryIds: extra.categoryIds ?? ["leather"],
  collectionIds: extra.collectionIds ?? [],
  unitPrice,
  quantity,
});

let next = 0;
const promo = (fields) => ({ _id: `promo${(next += 1)}`, title: fields.type, priority: 10, minSubtotal: 0, scope: {}, ...fields });
const guest = { signedIn: false, isFirstOrder: false };
const run = (lines, promotions, context = guest, giftAvailable) => evaluate({ lines, promotions, context, giftAvailable });

describe("promotion engine", () => {
  it("second item: the cheaper strap of each pair gets the discount", () => {
    const result = run([line(300000), line(200000), line(100000)], [promo({ type: "second_item_discount", percentOff: 50 })]);

    // Pairs (dearest first): 3000 + 2000 → 50% off 2000. The odd 1000 is left alone.
    expect(result.discount).toBe(100000);
    expect(result.applied).toEqual([expect.objectContaining({ type: "second_item_discount", discount: 100000 })]);
  });

  it("buy X get Y: the cheapest units in each full group are discounted (free by default)", () => {
    const offer = promo({ type: "buy_x_get_y", buyQuantity: 2, getQuantity: 1, percentOff: 100 });

    expect(run([line(150000, 3)], [offer]).discount).toBe(150000);
    expect(run([line(300000), line(200000), line(100000), line(90000)], [offer]).discount).toBe(100000);
    expect(run([line(150000, 2)], [offer]).discount).toBe(0);
  });

  it("set: every complete set (one strap of each product) costs the set price", () => {
    const set = promo({ type: "set", title: "Weekend set", setPrice: 300000, scope: { productIds: ["a", "b"] }, productNames: { a: "Leather", b: "Sailcloth" } });
    const lines = [line(200000, 2, { productId: "a" }), line(180000, 1, { productId: "b" }), line(150000, 1, { productId: "b" }), line(90000, 1, { productId: "c" })];

    // Sets dearest first: 2000 + 1800 → 3000 saves 800; 2000 + 1500 → 3000 saves 500.
    expect(run(lines, [set]).discount).toBe(130000);
    expect(run(lines, [set]).applied).toEqual([expect.objectContaining({ type: "set", title: "Weekend set", discount: 130000 })]);

    const half = run([line(200000, 1, { productId: "a" })], [set]);
    expect(half.discount).toBe(0);
    expect(half.hints).toEqual([expect.objectContaining({ message: "Add Sailcloth to get: Weekend set" })]);
    expect(run([line(90000, 1, { productId: "c" })], [set]).hints).toEqual([]);
  });

  it("bundle: every full group costs the bundle price", () => {
    const offer = promo({ type: "bundle", bundleSize: 3, bundlePrice: 499900 });

    expect(run([line(249900, 3)], [offer]).discount).toBe(749700 - 499900);
    // A group that already costs less than the bundle price gets nothing.
    expect(run([line(129900, 3)], [offer]).discount).toBe(0);
  });

  it("signup: only a signed-in customer's first order, capped, rounded down to rupees", () => {
    const offer = promo({ type: "signup", percentOff: 15, maxDiscount: 30000 });

    expect(run([line(129950)], [offer], { signedIn: true, isFirstOrder: true }).discount).toBe(19400);
    expect(run([line(500000)], [offer], { signedIn: true, isFirstOrder: true }).discount).toBe(30000);
    expect(run([line(500000)], [offer], { signedIn: true, isFirstOrder: false }).discount).toBe(0);
    expect(run([line(500000)], [offer], guest).discount).toBe(0);
  });

  it("applies only the best discount, never two on the same straps", () => {
    const small = promo({ type: "second_item_discount", percentOff: 10, priority: 1 });
    const big = promo({ type: "buy_x_get_y", buyQuantity: 1, getQuantity: 1, percentOff: 50, priority: 5 });
    const result = run([line(200000, 2)], [small, big]);

    expect(result.discount).toBe(100000);
    expect(result.applied.map((item) => item.promotionId)).toEqual([big._id]);
  });

  it("adds free shipping and a gift on top of the discount", () => {
    const result = run(
      [line(300000), line(300000)],
      [
        promo({ type: "second_item_discount", percentOff: 20 }),
        promo({ type: "free_shipping", minSubtotal: 500000 }),
        promo({ type: "free_gift", giftVariantId: "giftA", minSubtotal: 500000 }),
      ]
    );

    expect(result.discount).toBe(60000);
    expect(result.freeShipping).toMatchObject({ type: "free_shipping" });
    expect(result.gift).toMatchObject({ variantId: "giftA" });
    expect(result.applied.map((item) => item.type)).toEqual(["second_item_discount", "free_shipping", "free_gift"]);
  });

  it("skips a gift that cannot be given and takes the next one by priority", () => {
    const result = run(
      [line(300000)],
      [
        promo({ type: "free_gift", giftVariantId: "soldOut", priority: 1 }),
        promo({ type: "free_gift", giftVariantId: "inStock", priority: 2 }),
      ],
      guest,
      (id) => id === "inStock"
    );

    expect(result.gift.variantId).toBe("inStock");
  });

  it("counts only straps in the offer's scope, and its minimum is on those straps", () => {
    const nylonOnly = promo({ type: "second_item_discount", percentOff: 50, scope: { categoryIds: ["nylon"] }, minSubtotal: 200000 });
    const lines = [line(400000), line(120000, 1, { categoryIds: ["nylon"] }), line(110000, 1, { categoryIds: ["nylon"] })];

    expect(run(lines, [nylonOnly]).discount).toBe(55000);
    expect(run(lines.slice(0, 2), [nylonOnly]).discount).toBe(0);
  });

  it("nudges the customer when an offer is close", () => {
    const pair = promo({ type: "second_item_discount", percentOff: 20, title: "Second strap 20% off" });
    const ship = promo({ type: "free_shipping", minSubtotal: 300000, title: "Free delivery on rubber straps" });

    const { hints } = run([line(250000)], [pair, ship]);
    expect(hints.map((hint) => hint.message)).toEqual([
      "Add 1 more strap to get: Second strap 20% off",
      "Add ₹500 more to get: Free delivery on rubber straps",
    ]);
    expect(run([], [pair]).hints).toEqual([]);
  });

  it("says the amount still missing is in straps when a watch is in the cart too", () => {
    const ship = promo({ type: "free_shipping", minSubtotal: 300000, title: "Free delivery" });
    const watch = { ...line(900000), kind: "watch" };

    expect(run([line(250000), watch], [ship]).hints[0].message).toBe("Add ₹500 more of straps to get: Free delivery");
    expect(run([line(250000)], [ship]).hints[0].message).toBe("Add ₹500 more to get: Free delivery");
  });

  it("checks the gift and free-shipping minimums on what is paid after the discount offer", () => {
    // Store example: two straps 2,499 + 2,599 = 5,098; the set costs 4,300.
    const set = promo({ type: "set", title: "Desk to Weekend", setPrice: 430000, scope: { productIds: ["a", "b"] } });
    const gift = promo({ type: "free_gift", title: "Free loop over 4,999", giftVariantId: "loop", minSubtotal: 499900 });
    const ship = promo({ type: "free_shipping", title: "Free delivery over 4,999", minSubtotal: 499900 });
    const lines = [line(249900, 1, { productId: "a" }), line(259900, 1, { productId: "b" })];

    const result = run(lines, [set, gift, ship]);
    expect(result.discount).toBe(79800);
    expect(result.gift).toBeNull();
    expect(result.freeShipping).toBeNull();
    expect(result.hints.map((hint) => hint.message)).toEqual([
      "Add ₹699 more to get: Free loop over 4,999",
      "Add ₹699 more to get: Free delivery over 4,999",
    ]);

    // Without the set, 5,098 is paid and the gift comes.
    expect(run(lines, [gift]).gift).toMatchObject({ variantId: "loop" });
    expect(run(lines, [gift]).thresholds.gift).toEqual({ minSubtotal: 499900, amount: 509800 });
  });

  it("counts only the discount that falls on the gift's own straps", () => {
    const nylonDeal = promo({ type: "second_item_discount", percentOff: 50, scope: { categoryIds: ["nylon"] } });
    const leatherGift = promo({ type: "free_gift", giftVariantId: "g", minSubtotal: 400000, scope: { categoryIds: ["leather"] } });
    const lines = [line(400000), line(120000, 1, { categoryIds: ["nylon"] }), line(110000, 1, { categoryIds: ["nylon"] })];

    const result = run(lines, [nylonDeal, leatherGift]);
    expect(result.discount).toBe(55000);
    expect(result.gift).toMatchObject({ variantId: "g" });
    expect(result.thresholds.gift.amount).toBe(400000);
  });

  it("drops the gift or free shipping when a coupon takes the order under the minimum", () => {
    const gift = promo({ type: "free_gift", title: "Free loop", giftVariantId: "loop", minSubtotal: 500000 });
    const ship = promo({ type: "free_shipping", title: "Free delivery", minSubtotal: 300000 });
    const result = run([line(550000)], [gift, ship]);

    // 5,500 - 10% coupon (550) = 4,950: under 5,000 for the gift, still over 3,000 for delivery.
    const after = afterCoupon(result, { couponDiscount: 55000, afterPromotions: 550000 });
    expect(after.gift).toBeNull();
    expect(after.freeShipping).toMatchObject({ type: "free_shipping" });
    expect(after.dropped).toEqual([String(gift._id)]);
    expect(after.applied.map((item) => item.type)).toEqual(["free_shipping"]);
    expect(after.hints[0].message).toBe("Add ₹50 more to get: Free loop");

    // A small coupon keeps both.
    const small = afterCoupon(result, { couponDiscount: 20000, afterPromotions: 550000 });
    expect(small.gift).toMatchObject({ variantId: "loop" });
    expect(small.dropped).toEqual([]);
    expect(afterCoupon(result, { couponDiscount: 0, afterPromotions: 550000 })).toMatchObject({ gift: result.gift, dropped: [] });
  });
});
