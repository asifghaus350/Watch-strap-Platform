/**
 * Watch Reborn (M11): the fixed values of a watch's specifications. The
 * listing filters (Part 2) are built from these, so each value has a label.
 * Keep frontend/src/utils/watches.js in step.
 */
const options = (pairs) => Object.freeze(pairs.map(([value, label]) => Object.freeze({ value, label })));
const values = (list) => Object.freeze(list.map((item) => item.value));

// What a product is: every existing product is a strap.
const PRODUCT_KINDS = Object.freeze(["strap", "watch"]);
const WATCH_CONDITIONS = options([
  ["new", "New"],
  ["vintage", "Vintage"],
]);

const WATCH_GENDERS = options([
  ["men", "Men"],
  ["women", "Women"],
  ["unisex", "Unisex"],
]);

const WATCH_OCCASIONS = options([
  ["casual", "Casual"],
  ["formal", "Formal"],
  ["party", "Party"],
  ["sports", "Sports"],
  ["wedding", "Wedding"],
]);

const WATCH_MOVEMENTS = options([
  ["quartz", "Quartz"],
  ["automatic", "Automatic"],
  ["hand-wound", "Hand-wound"],
  ["solar", "Solar"],
  ["kinetic", "Kinetic"],
  ["smart", "Smart"],
]);

const WATCH_DISPLAY_TYPES = options([
  ["analog", "Analog"],
  ["digital", "Digital"],
  ["analog-digital", "Analog-digital"],
]);

const WATCH_FUNCTIONS = options([
  ["date", "Date"],
  ["day-date", "Day and date"],
  ["chronograph", "Chronograph"],
  ["multifunction", "Multifunction"],
  ["moon-phase", "Moon phase"],
  ["gmt", "GMT / dual time"],
  ["alarm", "Alarm"],
  ["stopwatch", "Stopwatch"],
  ["smart", "Smart features"],
]);

const WATCH_DIAL_SHAPES = options([
  ["round", "Round"],
  ["square", "Square"],
  ["rectangle", "Rectangle"],
  ["tonneau", "Tonneau"],
  ["oval", "Oval"],
]);

const WATCH_CASE_MATERIALS = options([
  ["stainless-steel", "Stainless steel"],
  ["brass", "Brass"],
  ["titanium", "Titanium"],
  ["alloy", "Alloy"],
  ["resin", "Resin"],
  ["ceramic", "Ceramic"],
  ["gold-plated", "Gold plated"],
]);

const WATCH_GLASS = options([
  ["mineral", "Mineral"],
  ["sapphire", "Sapphire"],
  ["acrylic", "Acrylic"],
]);

const WATCH_STRAP_MATERIALS = options([
  ["leather", "Leather"],
  ["metal", "Metal"],
  ["silicone", "Silicone"],
  ["resin", "Resin"],
  ["nylon", "Nylon"],
  ["ceramic", "Ceramic"],
]);

// Dial colours: the swatches on a watch page. Separate from the strap
// colour list, so "Silver" or "Rose gold" never show up as strap colours.
const DIAL_COLOURS = Object.freeze(
  [
    ["black", "Black", "#1C1C1C"],
    ["white", "White", "#F4F2EC"],
    ["silver", "Silver", "#C9CCD1"],
    ["grey", "Grey", "#7D7D7D"],
    ["blue", "Blue", "#2F5FA0"],
    ["green", "Green", "#355E45"],
    ["champagne", "Champagne", "#D9C49A"],
    ["gold", "Gold", "#C9A43B"],
    ["rose-gold", "Rose gold", "#C98E7A"],
    ["brown", "Brown", "#6B4226"],
    ["red", "Red", "#9B2C2C"],
    ["mother-of-pearl", "Mother of pearl", "#EDE6E1"],
  ].map(([value, label, hex]) => Object.freeze({ value, label, hex }))
);

// Vintage condition grades, each with the meaning shown to customers.
const VINTAGE_GRADES = Object.freeze(
  [
    ["mint", "Mint", "As new: no visible wear, fully original."],
    ["excellent", "Excellent", "Light signs of use seen only up close; runs to specification."],
    ["very-good", "Very good", "Light marks on case or bracelet; dial and hands clean."],
    ["good", "Good", "Visible wear consistent with age; every flaw photographed."],
    ["fair", "Fair", "Clear wear or replaced parts; priced for it, every flaw photographed."],
  ].map(([value, label, meaning]) => Object.freeze({ value, label, meaning }))
);

const BOX_AND_PAPERS = options([
  ["none", "Watch only"],
  ["box", "Box only"],
  ["papers", "Papers only"],
  ["both", "Box and papers"],
]);

// Where promotional tiles appear (Part 2): the Watch Reborn home and listings.
const PROMO_TILE_PLACEMENTS = options([
  ["reborn-home", "Watch Reborn home"],
  ["reborn-all", "All watches"],
  ["reborn-new", "New watches"],
  ["reborn-vintage", "Vintage"],
]);

module.exports = {
  PRODUCT_KINDS,
  PROMO_TILE_PLACEMENTS,
  WATCH_CONDITIONS,
  WATCH_GENDERS,
  WATCH_OCCASIONS,
  WATCH_MOVEMENTS,
  WATCH_DISPLAY_TYPES,
  WATCH_FUNCTIONS,
  WATCH_DIAL_SHAPES,
  WATCH_CASE_MATERIALS,
  WATCH_GLASS,
  WATCH_STRAP_MATERIALS,
  DIAL_COLOURS,
  VINTAGE_GRADES,
  BOX_AND_PAPERS,
  values,
};
