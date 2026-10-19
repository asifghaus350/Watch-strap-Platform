/**
 * Watch Reborn demo data (M11). Illustrative only: names, references and
 * prices are made up for local development, not the brands' catalogues.
 * Prices are in rupees here; the seeder converts them to paise.
 */
const makers = [
  { name: "Titan", slug: "titan", isAuthorised: true, countryOfOrigin: "India", description: "India's best-known watchmaker: dress, everyday and automatic watches." },
  { name: "Fastrack", slug: "fastrack", isAuthorised: true, countryOfOrigin: "India", description: "Bold, young everyday watches." },
  { name: "Sonata", slug: "sonata", isAuthorised: true, countryOfOrigin: "India", description: "Dependable watches at everyday prices." },
  { name: "Casio", slug: "casio", isAuthorised: true, countryOfOrigin: "Japan", description: "Digital classics, G-Shock toughness and Edifice chronographs." },
  { name: "Timex", slug: "timex", isAuthorised: true, countryOfOrigin: "USA", description: "American heritage field and dress watches." },
  // Vintage only: the store sells pre-owned pieces of these, not new ones.
  { name: "Seiko", slug: "seiko", isAuthorised: false, countryOfOrigin: "Japan", description: "Pre-owned Seiko automatics from the 1970s and 1980s." },
  { name: "HMT", slug: "hmt", isAuthorised: false, countryOfOrigin: "India", description: "Hand-wound classics from India's original watch factory." },
  { name: "Citizen", slug: "citizen", isAuthorised: false, countryOfOrigin: "Japan", description: "Pre-owned Citizen automatics and quartz pieces." },
].map((maker, index) => ({ ...maker, sortOrder: index + 1 }));

// name, maker, reference, gender, movement, display, case mm, strap, lug mm, price, MRP (or null), dial colours, extras
const newWatches = [
  ["Titan Karishma Green Dial", "titan", "1774SM05", "men", "quartz", "analog", 40, "metal", 20, 3100, 3445, ["green", "silver"], { occasions: ["formal", "casual"], functions: ["date"], collectionName: "Karishma", flags: { bestSellerOverride: true } }],
  ["Titan Neo Splash Blue", "titan", "1730KM01", "men", "quartz", "analog", 42, "metal", 22, 5495, 5995, ["blue", "black"], { occasions: ["casual", "sports"], functions: ["day-date"], collectionName: "Neo", waterResistanceM: 100 }],
  ["Titan Raga Rose Gold", "titan", "2656WM01", "women", "quartz", "analog", 25, "metal", 12, 4495, null, ["rose-gold", "champagne"], { occasions: ["party", "wedding"], collectionName: "Raga", dialShape: "round", flags: { isFeatured: true } }],
  ["Titan Edge Ultra Slim", "titan", "1595SL01", "men", "quartz", "analog", 40, "leather", 20, 12995, 13995, ["black", "white"], { occasions: ["formal"], collectionName: "Edge", caseThicknessMm: 4.4 }],
  ["Titan Skeletal Automatic", "titan", "90110KL01", "men", "automatic", "analog", 43, "leather", 22, 15820, 21095, ["blue", "green"], { occasions: ["formal", "party"], collectionName: "Automatics", glass: "sapphire", flags: { isNewArrival: true } }],
  ["Titan Stellar Moon Phase", "titan", "1870KM02", "men", "quartz", "analog", 43, "metal", 22, 10495, null, ["blue"], { functions: ["moon-phase", "day-date"], collectionName: "Stellar", flags: { isNewArrival: true } }],
  ["Fastrack Vyb Maverick Brown", "fastrack", "FV60027", "women", "quartz", "analog", 34, "metal", 16, 1895, 2705, ["brown", "black"], { occasions: ["casual"], collectionName: "Vyb", dialShape: "square" }],
  ["Fastrack Bold Chrono Black", "fastrack", "3287NM01", "men", "quartz", "analog", 45, "silicone", 22, 2995, 3995, ["black", "blue"], { functions: ["chronograph"], occasions: ["sports"], waterResistanceM: 50 }],
  ["Fastrack Stunners Rectangle", "fastrack", "6240SM02", "women", "quartz", "analog", 28, "metal", 14, 2395, null, ["white", "rose-gold"], { dialShape: "rectangle", occasions: ["party"] }],
  ["Fastrack Revoltt Smart X1", "fastrack", "38110PP02", "unisex", "smart", "digital", 46, "silicone", 22, 2399, 3499, ["black"], { functions: ["smart", "alarm"], dialShape: "square", warrantyMonths: 12 }],
  ["Fastrack Tees Street Grey", "fastrack", "38037PP04", "men", "quartz", "analog-digital", 44, "silicone", 22, 1695, 1995, ["grey", "black"], { functions: ["alarm", "stopwatch"], occasions: ["sports"] }],
  ["Fastrack Minimal Ivory", "fastrack", "6219SL01", "women", "quartz", "analog", 32, "leather", 16, 1595, null, ["white"], { occasions: ["casual"] }],
  ["Sonata Poze Black Dial", "sonata", "77085PP02", "men", "quartz", "analog", 41, "metal", 20, 1445, 2075, ["black", "silver"], { occasions: ["formal", "casual"], collectionName: "Poze", flags: { bestSellerOverride: true } }],
  ["Sonata Poze Blue Dial", "sonata", "77111SM01", "men", "quartz", "analog", 42, "metal", 22, 1295, 1850, ["blue"], { collectionName: "Poze" }],
  ["Sonata Splash Digital", "sonata", "77074PP01", "unisex", "quartz", "digital", 40, "resin", 20, 1095, null, ["black", "grey"], { functions: ["alarm", "stopwatch"], occasions: ["sports"], caseMaterial: "resin" }],
  ["Sonata Gold Edge Women", "sonata", "8170YM01", "women", "quartz", "analog", 28, "metal", 14, 2195, 2495, ["champagne", "gold"], { occasions: ["wedding", "party"], caseMaterial: "gold-plated" }],
  ["Sonata Volt Multifunction", "sonata", "77104KL01", "men", "quartz", "analog", 44, "leather", 22, 1995, null, ["brown", "black"], { functions: ["multifunction", "day-date"] }],
  ["Sonata Everyday Steel", "sonata", "7987SM02", "men", "quartz", "analog", 38, "metal", 18, 1199, null, ["white", "black"], { occasions: ["casual"] }],
  ["Casio Vintage A168 Silver", "casio", "A168WA-1", "unisex", "quartz", "digital", 36, "metal", 18, 3995, null, ["silver"], { functions: ["alarm", "stopwatch"], dialShape: "rectangle", caseMaterial: "resin", flags: { bestSellerOverride: true } }],
  ["Casio G-Shock GA-2100 Octagon", "casio", "GA-2100-1A1", "men", "quartz", "analog-digital", 45, "resin", 24, 9995, 10995, ["black", "green", "blue"], { functions: ["alarm", "stopwatch", "gmt"], waterResistanceM: 200, caseMaterial: "resin", occasions: ["sports"], flags: { isFeatured: true } }],
  ["Casio Edifice Chronograph Steel", "casio", "EFR-526D-1A", "men", "quartz", "analog", 43, "metal", 22, 11495, null, ["black", "blue"], { functions: ["chronograph", "date"], waterResistanceM: 100, collectionName: "Edifice" }],
  ["Casio Enticer Ladies Pearl", "casio", "LTP-2083D", "women", "quartz", "analog", 30, "metal", 14, 3495, 3995, ["mother-of-pearl", "rose-gold"], { occasions: ["formal", "party"], collectionName: "Enticer" }],
  ["Casio Youth Duro Diver", "casio", "MDV-107-1A", "men", "quartz", "analog", 44, "resin", 22, 6495, null, ["black", "blue"], { functions: ["date"], waterResistanceM: 200, occasions: ["sports"] }],
  ["Casio Pro Trek Solar", "casio", "PRW-3500-1", "men", "solar", "digital", 52, "resin", 24, 24995, 27995, ["black"], { functions: ["alarm", "stopwatch", "gmt"], waterResistanceM: 200, flags: { isNewArrival: true } }],
  ["Timex Weekender Field Khaki", "timex", "TW2R42500", "unisex", "quartz", "analog", 38, "nylon", 20, 4495, 4995, ["black", "white"], { occasions: ["casual"], collectionName: "Weekender", flags: { bestSellerOverride: true } }],
  ["Timex Marlin Hand-Wound", "timex", "TW2R47900", "men", "hand-wound", "analog", 34, "leather", 18, 18995, null, ["silver", "black"], { occasions: ["formal"], collectionName: "Marlin", glass: "acrylic" }],
  ["Timex Expedition Scout", "timex", "TW4B12500", "men", "quartz", "analog", 40, "leather", 20, 5495, 5995, ["black", "green"], { functions: ["date"], occasions: ["casual", "sports"], collectionName: "Expedition" }],
  ["Timex Waterbury Classic Chrono", "timex", "TW2R71700", "men", "quartz", "analog", 42, "leather", 20, 14495, 15995, ["white", "blue"], { functions: ["chronograph", "date"], collectionName: "Waterbury" }],
  ["Timex Easy Reader Women", "timex", "TW2R62400", "women", "quartz", "analog", 30, "leather", 14, 3995, null, ["white"], { functions: ["date"], collectionName: "Easy Reader" }],
  ["Timex Q Reissue Diver", "timex", "TW2V18100", "men", "quartz", "analog", 38, "metal", 18, 16995, null, ["blue", "black"], { functions: ["day-date"], waterResistanceM: 50, glass: "acrylic", flags: { isNewArrival: true, isFeatured: true } }],
];

// name, maker, year/decade, grade, movement, case mm, strap, lug mm, price, dial, report, box and papers, extras
const vintageWatches = [
  ["1978 Seiko 5 Automatic Blue", "seiko", 1978, "very-good", "automatic", 37, "metal", 18, 18500, "blue", "Light marks on the bracelet and case back. Dial and hands clean, lume faded evenly. Day-date wheels change at midnight.", "box", { accuracy: "+8 s/day", serviceHistory: "Serviced September 2026 by our watchmaker", functions: ["day-date"] }],
  ["1984 Seiko Quartz Dress Gold", "seiko", 1984, "excellent", "quartz", 34, "leather", 18, 14000, "champagne", "Gold-plated case with no brassing. New battery and a new leather strap (original buckle).", "both", { accuracy: "+0.5 s/day", functions: ["date"] }],
  ["1970s HMT Janata Hand-Wound", "hmt", null, "good", "hand-wound", 35, "leather", 18, 6500, "white", "Honest wear: hairline scratches on the crystal and case sides, a small mark at 4 o'clock on the dial (photographed).", "none", { decade: "1970s", accuracy: "+20 s/day", originalParts: "Original dial, hands and crown; crystal replaced", serviceHistory: "Cleaned and oiled October 2026" }],
  ["1982 HMT Pilot Black Dial", "hmt", 1982, "very-good", "hand-wound", 35, "leather", 18, 9500, "black", "Crisp black dial with cream lume, minor case scratches.", "none", { accuracy: "+12 s/day" }],
  ["1990s HMT Kohinoor Classic", "hmt", null, "fair", "hand-wound", 33, "leather", 16, 4200, "silver", "Visible wear on the case edges, crown replaced with a matching part, runs well. Priced for its condition.", "none", { decade: "1990s", originalParts: "Crown replaced", accuracy: "+30 s/day" }],
  ["1979 Citizen Eagle 7 Automatic", "citizen", 1979, "excellent", "automatic", 36, "metal", 18, 22500, "green", "Rare green dial in excellent order; bracelet stretch is minimal.", "box", { accuracy: "+6 s/day", functions: ["day-date"], serviceHistory: "Serviced August 2026" }],
  ["1989 Citizen Quartz Two-Tone", "citizen", 1989, "mint", "quartz", 35, "metal", 18, 16500, "white", "As new: kept in its box for most of its life, protective sticker on the case back.", "both", { accuracy: "+0.3 s/day", functions: ["date"] }],
  ["1995 Titan Exacta Silver", "titan", 1995, "good", "quartz", 34, "metal", 18, 3200, "silver", "Everyday wear on the bracelet, clean dial, new battery.", "papers", { functions: ["date"] }],
];

// Promotional tiles (Part 2): our own words, no brand artwork.
const promoTiles = [
  { title: "Authorised dealer", text: "Every new watch comes with the official brand warranty and a GST invoice.", link: "/reborn/new", linkLabel: "Shop new watches", placement: "reborn-home", position: 0, tone: "dark" },
  { title: "Every flaw photographed", text: "Vintage pieces checked by our watchmaker, graded honestly, one of each.", link: "/reborn/vintage", linkLabel: "See vintage", placement: "reborn-home", position: 1, tone: "light" },
  { title: "Automatics, wound by your wrist", text: "No battery, ever. Mechanical watches from Titan and more.", link: "/reborn/new?movement=automatic", linkLabel: "Shop automatics", placement: "reborn-new", position: 4, tone: "dark" },
  { title: "Hand-wound HMT classics", text: "India's own factory watches, serviced and ready to wear.", link: "/reborn/brand/hmt", linkLabel: "See HMT pieces", placement: "reborn-vintage", position: 4, tone: "light" },
];

module.exports = { makers, newWatches, vintageWatches, promoTiles };
