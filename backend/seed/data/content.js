/**
 * Demo pages, blog posts and FAQs. Bodies use the storefront's light
 * formatting: "## " and "### " headings, "- " and "1. " lists, **bold**,
 * *italic* and [links](/path). {freeShipping} and {shippingFee} are filled
 * in from store settings when a page is shown.
 *
 * The policy pages are sample text for a demo store. A real store must
 * have its own reviewed by someone qualified.
 */

const pages = [
  {
    title: "About us",
    slug: "about",
    placement: "help",
    sortOrder: 1,
    summary: "Why we started making straps that are listed by exact fit.",
    body: `Watch Strap Co. began with a simple annoyance: buying a strap online and finding it did not fit. Lug widths were missing, smartwatch bands were listed as "universal", and returns took weeks.

## What we do differently

- Every strap is listed with its exact lug width and fitting.
- [Find My Strap](/find-my-strap) only shows straps made for your watch, down to the case size.
- Smartwatch bands are matched to each model, so an Apple Watch band never shows up for a Seiko.

## Made for daily wear

We work with leather, suede, sailcloth, FKM rubber and nylon, and choose each for how it handles Indian weather: heat, humidity and the monsoon.

Questions? Read the [FAQ](/faq) or write to us. We reply within one business day.`,
  },
  {
    title: "Strap fitting guide",
    slug: "strap-fitting-guide",
    placement: "help",
    sortOrder: 2,
    summary: "How to find your lug width and choose the right strap length.",
    body: `Two numbers decide whether a strap fits: the **lug width** and the **strap length**.

## Lug width

The lug width is the gap between the lugs, the small arms that hold the strap. It is usually 18, 20 or 22 mm.

1. Look on the back of the case or between the lugs: many watches have it engraved.
2. Check the manual or the maker's website for your model.
3. Or measure the gap with a ruler, in millimetres.

The easiest way is [Find My Strap](/find-my-strap): pick your brand, series and model and we work it out.

## Strap length

Our standard straps come in two pieces, usually 120 mm and 75 mm, which fit wrists from about 150 to 200 mm. Each product lists the wrist range it fits.

## Smartwatches

Apple Watch, Pixel Watch and Garmin QuickFit bands use their own connectors. Choose your exact model and case size: a 41 mm band does not fit a 45 mm watch.`,
  },
  {
    title: "Leather and suede care",
    slug: "leather-care",
    placement: "help",
    sortOrder: 3,
    summary: "Keep a leather strap looking good through Indian summers and monsoons.",
    body: `Leather is skin, and it lasts longest when it can breathe.

## Every day

- Take the watch off before washing your hands or showering.
- Wipe the strap with a soft dry cloth at the end of a sweaty day.
- Let it dry flat, away from direct sun and heaters.

## In the monsoon

Switch to a rubber, sailcloth or nylon strap on rainy days. If leather gets wet, pat it dry and let it rest overnight before wearing it again.

## Suede

Brush suede gently with a soft brush to lift the nap. Never use water on a stain; a suede eraser works better.

*Tip:* rotating two straps doubles the life of each.`,
  },
  {
    title: "Shipping and delivery",
    slug: "shipping",
    placement: "policy",
    sortOrder: 1,
    summary: "Where we deliver, how long it takes and what it costs.",
    body: `We deliver across India to every PIN code our courier partners serve.

## Charges

- **Free delivery** on orders of {freeShipping} or more, after discounts.
- Below that, delivery costs {shippingFee}.

## Times

Orders are packed within 1 to 2 business days. Metro cities usually receive them in 2 to 4 days, other places in 4 to 7 days.

## Tracking

Once your order ships, its tracking details appear in [My orders](/account/orders).

## Cash on delivery

Cash on delivery is available on orders up to {codLimit}. Please keep the exact amount ready, or pay the courier by UPI. Larger orders, such as most watches, are paid online when you order.

## Watches

Every watch travels in a sealed, padded parcel, and the courier asks for a signature on delivery. Please open it on camera if you can: it makes any claim about transit damage quick to settle.`,
  },
  {
    title: "Returns and refunds",
    slug: "returns",
    placement: "policy",
    sortOrder: 2,
    summary: "How to return a strap or a watch, and when you get your money back.",
    body: `If a strap or a watch is not right for you, here is how returns work.

## Straps

- Ask within **{returnDaysStrap}** of delivery.
- The strap must be unworn, with its tags and packaging.
- Straps damaged by use are not returnable, but a defect is always covered by our 1 year warranty.

## New watches

- Ask within **{returnDaysWatch}** of delivery.
- The watch must be unworn and unsized, with its protective films, tags, box, manuals and warranty card, and the warranty card must not be filled in or stamped.
- A fault after that is handled under the brand's warranty: see [Warranty](/pages/warranty).

## Vintage watches

- Each vintage piece is one of a kind and described in detail, flaws included, with its condition report and photos.
- You can return it within **{returnHoursVintage}** of delivery only if it is not as described.
- Please tell us what differs, with photos; the piece must come back as it arrived.

## How to return

1. Write to us with your order number.
2. We arrange a pickup or share the address to send it to.
3. Once it reaches us, we check it within 2 business days.

## Refunds

Online payments are refunded to the original method within 5 to 7 business days. Cash on delivery orders are refunded by bank transfer or UPI.`,
  },
  {
    title: "Warranty",
    slug: "warranty",
    placement: "policy",
    sortOrder: 3,
    summary: "What is covered on straps, new watches and vintage watches, and how to claim.",
    body: `Every strap and every watch we sell is covered. What the cover is depends on what you bought.

## Straps

Our straps carry a **1 year warranty** from delivery against defects in stitching, buckles, spring bars and materials. Normal wear, such as creasing, fading or scratches on the buckle, is not a defect.

## New watches

New watches come with the **official brand warranty**, for the period printed on the warranty card (shown on each watch page). We are an authorised dealer, so the card is filled in and stamped when your watch ships. Brand service centres handle repairs under it; we help you reach the nearest one.

## Vintage watches

Vintage pieces are checked by our watchmaker before sale. Each one carries **our own warranty on the movement** for the months shown on its page. It does not cover water resistance, the crystal, the strap or wear described in the condition report.

## How to claim

1. Write to us from [Contact us](/contact) with your order number and a short description, with photos or a video if you can.
2. We reply within 1 business day with the next step: a repair, a replacement or the service centre to visit.
3. If a part is no longer made, we offer a fair alternative or a refund.

The warranty does not cover accidental damage, water damage beyond the stated resistance, or work done by anyone other than us or the brand's service centre.`,
  },
  {
    title: "Privacy policy",
    slug: "privacy",
    placement: "policy",
    sortOrder: 4,
    summary: "What we collect, why, and what you can ask us to do with it.",
    body: `We collect only what we need to run your orders.

## What we keep

- Your name, email and password (stored as a secure hash, never readable).
- Delivery addresses and phone numbers you save.
- Your orders, reviews and wishlist.

## What we never do

We do not sell your data, and we do not share it except with the courier who delivers your order.

## Your choices

You can update your details in [My account](/account) at any time, or write to us to close your account.`,
  },
  {
    title: "Terms of use",
    slug: "terms",
    placement: "policy",
    sortOrder: 5,
    summary: "The rules for using this store.",
    body: `By using this store you agree to these terms.

## Orders

An order is accepted when we confirm it. We may cancel an order if an item sells out or a price was shown in error; any payment is then refunded in full. A vintage watch is held for you for a few minutes at checkout; if the hold ends before you pay, another shopper may buy it.

## Prices

Prices are in Indian rupees and include GST. Offers and coupons apply as described at checkout.

## Reviews

Reviews must be about the product and written by the person who bought it. We remove reviews that advertise, insult or share personal details.`,
  },
  {
    title: "Apple Watch band guide",
    slug: "apple-watch-band-guide",
    placement: "guide",
    sortOrder: 1,
    summary: "Which band fits which Apple Watch case size.",
    body: `Apple Watch bands fit by case size, not by lug width. The connector slides into the case, so a band made for one size group will not lock into the other.

## The two size groups

- **Smaller cases** (40mm, 41mm and 42mm Series 10) share one band size.
- **Larger cases** (44mm, 45mm, 46mm and the 49mm Ultra) share the other.

## Finding yours

The case size is engraved on the back of the watch, next to the sensors. You can also check it in the Watch app on your iPhone.

Then open [Find My Strap](/watches/apple), pick your model and size, and we show only the bands that lock into it.`,
  },
  {
    title: "Seiko strap guide",
    slug: "seiko-strap-guide",
    placement: "guide",
    sortOrder: 2,
    summary: "Lug widths of popular Seiko models, and what to check before you order.",
    body: `Most Seiko watches take a standard strap with spring bars, so any strap with the right lug width fits.

## Common lug widths

- **Presage Cocktail Time (40.5mm):** 20mm.
- **Seiko 5 Sports (42.5mm):** 22mm.
- **Prospex Turtle (45mm):** 22mm.

These are the widths in our demo catalogue. Always measure your own watch: the gap between the lugs, in millimetres.

## Before you order

- Curved end links on a bracelet do not move to a strap; the strap uses the watch's spring bars instead.
- Thick dive watches look best with a sturdy rubber or leather strap.

See every strap that fits on the [Seiko page](/watches/seiko), or read [how to find your lug width](/blog/find-your-lug-width).`,
  },
];

const posts = [
  {
    title: "How to find your watch's lug width in two minutes",
    slug: "find-your-lug-width",
    excerpt: "The one number that decides whether a strap fits, and three ways to find it without tools.",
    tags: ["fitting", "guides"],
    daysAgo: 21,
    body: `Most strap problems come down to one number: the **lug width**.

## Check the case back

Turn the watch over. Many makers engrave the lug width next to the model number, often as "20" or "L 20".

## Search the model number

The model number is usually on the case back too. Search it with the words "lug width" and you will find it within a minute.

## Let us do it

[Find My Strap](/find-my-strap) knows the lug width of every watch in our catalogue. Pick the brand, series and model and you only see straps that fit.

If your watch is not listed, choose **By lug width** and measure the gap between the lugs in millimetres.`,
  },
  {
    title: "Leather, rubber or nylon: choosing a strap for Indian weather",
    slug: "strap-materials-for-indian-weather",
    excerpt: "Which material to wear in the heat, the monsoon and the air-conditioned office.",
    tags: ["materials", "guides"],
    daysAgo: 12,
    body: `There is no single best strap material; there is a best one for the day.

## Summer

**Nylon and sailcloth** breathe well and dry fast. A single-pass nylon strap keeps the watch off your skin and is easy to wash.

## Monsoon

**FKM rubber** shrugs off rain and sweat. It is the strap for weekend treks and wet commutes.

## Office and evenings

**Full-grain leather** is still the classic. Keep it for air-conditioned days and rotate it with a second strap so it can rest.

## Our pick

One leather strap for the office and one rubber or nylon strap for everything else covers almost every day of the year.`,
  },
  {
    title: "Five ways to make a leather strap last for years",
    slug: "make-leather-straps-last",
    excerpt: "Simple habits that keep leather supple and stop it from cracking.",
    tags: ["care", "leather"],
    daysAgo: 4,
    body: `A good leather strap gets better with age, if you let it.

1. **Take it off to wash your hands.** Water and soap are leather's worst enemies.
2. **Let it breathe.** Do not wear the same strap every day in summer.
3. **Wipe it at night.** A soft dry cloth removes sweat before it soaks in.
4. **Keep it out of the sun.** Heat dries leather and fades the colour.
5. **Swap for the rain.** A rubber strap for monsoon days saves your leather.

Read our full [leather and suede care guide](/pages/leather-care) for more.`,
  },
];

const faqs = [
  { category: "Orders & delivery", question: "How long does delivery take?", answer: "We pack orders within 1 to 2 business days. Metro cities usually receive them in 2 to 4 days, other places in 4 to 7 days." },
  { category: "Orders & delivery", question: "Is delivery free?", answer: "Delivery is free on orders of {freeShipping} or more after discounts. Below that it costs {shippingFee}." },
  { category: "Orders & delivery", question: "Can I cancel my order?", answer: "Yes, until it is packed. Open the order in [My orders](/account/orders) and choose **Cancel order**." },
  { category: "Fit & sizing", question: "How do I know which strap fits my watch?", answer: "Use [Find My Strap](/find-my-strap): pick your watch and you only see straps that fit it. You can also search by lug width." },
  { category: "Fit & sizing", question: "What is lug width?", answer: "The gap between the lugs that hold the strap, in millimetres. Our [fitting guide](/pages/strap-fitting-guide) shows how to find it." },
  { category: "Fit & sizing", question: "Do your straps fit Apple Watch?", answer: "Our Apple Watch bands do, in the size you choose. Standard straps need an adapter, so pick an Apple Watch band instead." },
  { category: "Payments", question: "Which payment methods do you accept?", answer: "Cash on delivery on every order, and online payment by UPI, card or net banking." },
  { category: "Payments", question: "Can I use a coupon and an offer together?", answer: "Yes. Automatic offers apply first and one coupon can then be applied to what is left." },
  { category: "Returns & warranty", question: "What is your return policy?", answer: "You can return an unworn strap within 7 days of delivery. See [returns and refunds](/pages/returns)." },
  { category: "Returns & warranty", question: "What does the warranty cover?", answer: "Every strap has a 1 year warranty against defects in material and stitching." },
  { category: "Strap care", question: "Can I wear a leather strap in the rain?", answer: "Better not. If it gets wet, pat it dry and let it rest overnight. For rainy days, a rubber or nylon strap is ideal." },
  { category: "Account", question: "Do I need an account to order?", answer: "You can fill your cart as a guest. To check out, sign in or create an account; your cart comes with you." },
].map((faq, index) => ({ ...faq, sortOrder: index }));

module.exports = { pages, posts, faqs };
