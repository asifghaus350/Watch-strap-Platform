const crypto = require("crypto");

const AppError = require("../../errors/AppError");

/**
 * Razorpay (D42), through its REST API (no SDK), on when
 * RAZORPAY_KEY_ID and RAZORPAY_KEY_SECRET are set. Test keys
 * (rzp_test_...) take no real money, so the whole flow can be tried
 * before going live; live keys change nothing in the code.
 *
 * - createGatewayOrder: an order on Razorpay for the amount to pay
 * - checkPayment: the browser's signature, then the payment itself
 *   (right order, right amount), captured if it is only authorised
 * - refund: the whole payment back, on cancellation or return
 * - webhookSignatureValid: Razorpay's webhook, signed with
 *   RAZORPAY_WEBHOOK_SECRET (payments finished after the tab was closed)
 *
 * Tests mock `fetch`.
 */
const API = "https://api.razorpay.com/v1";
const TIMEOUT_MS = 15000;

const isConfigured = () => Boolean(process.env.RAZORPAY_KEY_ID && process.env.RAZORPAY_KEY_SECRET);

const keyId = () => process.env.RAZORPAY_KEY_ID;

const call = async (method, path, body) => {
  const auth = Buffer.from(`${process.env.RAZORPAY_KEY_ID}:${process.env.RAZORPAY_KEY_SECRET}`).toString("base64");
  let response;
  try {
    response = await fetch(`${API}${path}`, {
      method,
      headers: { Authorization: `Basic ${auth}`, "Content-Type": "application/json" },
      body: body ? JSON.stringify(body) : undefined,
      signal: AbortSignal.timeout(TIMEOUT_MS),
    });
  } catch {
    throw new AppError("The payment service could not be reached. Please try again.", 502);
  }
  const data = await response.json().catch(() => ({}));
  if (!response.ok) {
    throw new AppError(data?.error?.description || `The payment service answered ${response.status}`, 502);
  }
  return data;
};

/** Same length and same bytes, compared in constant time. */
const sameHex = (expected, given) => {
  if (typeof given !== "string" || given.length !== expected.length) return false;
  return crypto.timingSafeEqual(Buffer.from(expected), Buffer.from(given));
};

const hmac = (secret, text) => crypto.createHmac("sha256", secret).update(text).digest("hex");

/** @returns {Promise<string>} Razorpay's order id ("order_...") */
const createGatewayOrder = async ({ amount, receipt, notes }) => {
  const order = await call("POST", "/orders", { amount, currency: "INR", receipt, notes });
  return order.id;
};

/**
 * Confirms a payment the checkout reported as successful.
 * @returns {Promise<string>} the payment id ("pay_...")
 */
const checkPayment = async ({ gatewayOrderId, gatewayPaymentId, signature, amount }) => {
  if (!gatewayPaymentId || !sameHex(hmac(process.env.RAZORPAY_KEY_SECRET, `${gatewayOrderId}|${gatewayPaymentId}`), signature)) {
    throw new AppError("We could not confirm this payment. If money was taken, it will be refunded.", 400);
  }
  const payment = await call("GET", `/payments/${encodeURIComponent(gatewayPaymentId)}`);
  if (payment.order_id !== gatewayOrderId || payment.amount !== amount) {
    throw new AppError("This payment does not match the order.", 400);
  }
  if (payment.status === "authorized") {
    await call("POST", `/payments/${encodeURIComponent(gatewayPaymentId)}/capture`, { amount, currency: "INR" });
  } else if (payment.status !== "captured") {
    throw new AppError("The payment did not go through. Nothing was charged.", 400);
  }
  return gatewayPaymentId;
};

/** @returns {Promise<string>} the refund id ("rfnd_...") */
const refund = async ({ gatewayPaymentId, amount, note }) => {
  const result = await call("POST", `/payments/${encodeURIComponent(gatewayPaymentId)}/refund`, { amount, notes: { reason: note } });
  return result.id;
};

const webhookSignatureValid = (rawBody, signature) =>
  Boolean(process.env.RAZORPAY_WEBHOOK_SECRET && rawBody) && sameHex(hmac(process.env.RAZORPAY_WEBHOOK_SECRET, rawBody), signature);

/**
 * How online payment works on this server: "razorpay", "demo" (the
 * simulated page, development and tests only) or null (production
 * without keys: online payment is off).
 */
const onlineMode = () => (isConfigured() ? "razorpay" : process.env.NODE_ENV === "production" ? null : "demo");

module.exports = { isConfigured, keyId, onlineMode, createGatewayOrder, checkPayment, refund, webhookSignatureValid, hmac };
