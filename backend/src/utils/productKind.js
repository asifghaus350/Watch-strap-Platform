/**
 * Keeps straps and watches apart (M11). Products and variants saved before
 * watches existed have no kind, so a strap is "anything that is not a
 * watch", never `kind: "strap"`.
 */
const STRAPS = Object.freeze({ kind: { $ne: "watch" } });
const WATCHES = Object.freeze({ kind: "watch" });

/** The same, for variants (their copied `productKind`). */
const STRAP_VARIANTS = Object.freeze({ productKind: { $ne: "watch" } });
const WATCH_VARIANTS = Object.freeze({ productKind: "watch" });

const isWatch = (product) => product?.kind === "watch";

module.exports = { STRAPS, WATCHES, STRAP_VARIANTS, WATCH_VARIANTS, isWatch };
