const AppError = require("../../errors/AppError");

/**
 * Shiprocket (D43): books a parcel for an order and gets its tracking
 * number (AWB) from the courier Shiprocket picks.
 *
 * Set SHIPROCKET_EMAIL and SHIPROCKET_PASSWORD (an API user made under
 * Settings → API in Shiprocket) and SHIPROCKET_PICKUP_LOCATION (the pickup
 * address's nickname there). Without them the store works as before: staff
 * type the courier and tracking number by hand.
 *
 * Parcel size and weight come from SHIPROCKET_PARCEL ("length,breadth,height
 * in cm,weight in kg", default "20,12,4,0.2": a boxed strap or two).
 */
const API = "https://apiv2.shiprocket.in/v1/external";
const API_TIMEOUT_MS = 15000;
// Shiprocket's tokens last 10 days; a fresh one is fetched after 9.
const TOKEN_LIFE_MS = 9 * 24 * 60 * 60 * 1000;

const isConfigured = () => Boolean(process.env.SHIPROCKET_EMAIL && process.env.SHIPROCKET_PASSWORD);

let cached = { token: null, until: 0 };

/** Tests start from no token. */
const forgetToken = () => {
  cached = { token: null, until: 0 };
};

const call = async (path, { method = "GET", body, token } = {}) => {
  let response;
  try {
    response = await fetch(`${API}${path}`, {
      method,
      headers: { "Content-Type": "application/json", ...(token ? { Authorization: `Bearer ${token}` } : {}) },
      body: body ? JSON.stringify(body) : undefined,
      signal: AbortSignal.timeout(API_TIMEOUT_MS),
    });
  } catch {
    throw new AppError("Shiprocket could not be reached. Try again, or enter the courier details by hand.", 502);
  }
  const data = await response.json().catch(() => ({}));
  if (!response.ok) {
    const reason = data?.message || Object.values(data?.errors || {}).flat()[0] || `Shiprocket answered ${response.status}`;
    throw new AppError(`Shiprocket: ${reason}`, response.status === 401 ? 502 : 400);
  }
  return data;
};

const getToken = async () => {
  if (cached.token && Date.now() < cached.until) return cached.token;
  const data = await call("/auth/login", { method: "POST", body: { email: process.env.SHIPROCKET_EMAIL, password: process.env.SHIPROCKET_PASSWORD } });
  if (!data.token) throw new AppError("Shiprocket did not accept the store's API login", 502);
  cached = { token: data.token, until: Date.now() + TOKEN_LIFE_MS };
  return cached.token;
};

const parcel = () => {
  const [length, breadth, height, weight] = (process.env.SHIPROCKET_PARCEL || "20,12,4,0.2").split(",").map(Number);
  return { length, breadth, height, weight };
};

const rupees = (paise) => Math.round(paise) / 100;

/** "2026-10-15 14:05" in Indian time, as Shiprocket wants the order date. */
const orderDate = (date) =>
  new Date(new Date(date).getTime() + 5.5 * 60 * 60 * 1000).toISOString().slice(0, 16).replace("T", " ");

/** Shiprocket's "create order" body for one of our orders. */
const orderBody = (order, email) => {
  const address = order.shippingAddress;
  const [firstName, ...rest] = address.fullName.trim().split(/\s+/);
  return {
    order_id: order.orderNumber,
    order_date: orderDate(order.createdAt),
    pickup_location: process.env.SHIPROCKET_PICKUP_LOCATION || "Primary",
    billing_customer_name: firstName,
    billing_last_name: rest.join(" "),
    billing_address: address.addressLine1,
    billing_address_2: address.addressLine2 || "",
    billing_city: address.city,
    billing_pincode: address.postalCode,
    billing_state: address.state,
    billing_country: "India",
    billing_email: email || "",
    billing_phone: address.phone,
    shipping_is_billing: true,
    order_items: order.items.map((item) => ({
      name: item.variantName ? `${item.productName} (${item.variantName})` : item.productName,
      sku: item.sku,
      units: item.quantity,
      selling_price: rupees(item.unitPrice),
    })),
    payment_method: order.paymentMethod === "cod" ? "COD" : "Prepaid",
    shipping_charges: rupees(order.shippingFee),
    total_discount: rupees((order.discount || 0) + (order.promotionDiscount || 0)),
    sub_total: rupees(order.subtotal),
    ...parcel(),
  };
};

/**
 * Books the parcel: creates the order in Shiprocket, then asks for a courier
 * and its tracking number.
 * @returns {Promise<{ shiprocketOrderId, shiprocketShipmentId, courier, awb, trackingUrl }>}
 */
const bookShipment = async (order, email) => {
  const token = await getToken();
  const created = await call("/orders/create/adhoc", { method: "POST", body: orderBody(order, email), token });
  if (!created.shipment_id) throw new AppError(`Shiprocket: ${created.message || "the order was not created"}`, 400);

  const assigned = await call("/courier/assign/awb", { method: "POST", body: { shipment_id: created.shipment_id }, token });
  const awb = assigned?.response?.data?.awb_code;
  if (!awb) {
    throw new AppError(`Shiprocket: ${assigned?.message || "no courier could take this parcel"}. The order is in Shiprocket; assign a courier there and enter the tracking number here.`, 400);
  }
  return {
    shiprocketOrderId: String(created.order_id),
    shiprocketShipmentId: String(created.shipment_id),
    courier: assigned.response.data.courier_name || null,
    awb: String(awb),
    trackingUrl: `https://shiprocket.co/tracking/${encodeURIComponent(awb)}`,
  };
};

module.exports = { isConfigured, bookShipment, orderBody, forgetToken };
