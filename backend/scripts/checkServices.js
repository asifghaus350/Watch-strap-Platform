/**
 * Checks the outside services named in .env, without sending or changing
 * anything: logs in, asks for a status, and prints one line per service.
 *
 *   npm run check:services
 *
 * Run it after adding or changing an account (SMTP, Redis, Shiprocket,
 * WhatsApp, MSG91, Cloudinary, Google) and before going live. Exits with 1
 * when a service that is set up does not answer correctly.
 */
require("dotenv").config();

const TIMEOUT_MS = 10000;
const results = [];

const record = (name, status, detail) => results.push({ name, status, detail });

const fetchJson = async (url, options = {}) => {
  const response = await fetch(url, { ...options, signal: AbortSignal.timeout(TIMEOUT_MS) });
  const body = await response.json().catch(() => ({}));
  return { ok: response.ok, status: response.status, body };
};

// A refused connection comes as an AggregateError (one per address tried): show the first reason.
const errorText = (error) => {
  const inner = error?.errors?.[0] ?? error;
  return String(inner?.message || inner?.code || error).slice(0, 160);
};

const checks = {
  async MongoDB() {
    if (!process.env.MONGODB_URI) return record("MongoDB", "fail", "MONGODB_URI is missing");
    const mongoose = require("mongoose");
    const connection = await mongoose.createConnection(process.env.MONGODB_URI, { serverSelectionTimeoutMS: TIMEOUT_MS }).asPromise();
    await connection.db.admin().ping();
    record("MongoDB", "ok", `connected to ${connection.name} on ${connection.host}`);
    await connection.close();
  },

  async "Email (SMTP)"() {
    if (!process.env.SMTP_URL) return record("Email (SMTP)", "off", "SMTP_URL not set: production cannot send emails");
    const nodemailer = require("nodemailer");
    await nodemailer.createTransport(process.env.SMTP_URL).verify();
    record("Email (SMTP)", "ok", `server accepted the login; sending as ${process.env.EMAIL_FROM || "(EMAIL_FROM not set: default sender)"}`);
  },

  async Redis() {
    if (!process.env.REDIS_URL) return record("Redis", "off", "REDIS_URL not set: rate limits count in memory (fine for one server)");
    const { createClient } = require("redis");
    const client = createClient({ url: process.env.REDIS_URL, socket: { connectTimeout: TIMEOUT_MS, reconnectStrategy: false } });
    client.on("error", () => {});
    await client.connect();
    const pong = await client.ping();
    await client.quit();
    record("Redis", pong === "PONG" ? "ok" : "fail", `answered ${pong}`);
  },

  async Shiprocket() {
    if (!process.env.SHIPROCKET_EMAIL || !process.env.SHIPROCKET_PASSWORD) return record("Shiprocket", "off", "not set: staff type courier details by hand");
    const api = "https://apiv2.shiprocket.in/v1/external";
    const login = await fetchJson(`${api}/auth/login`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ email: process.env.SHIPROCKET_EMAIL, password: process.env.SHIPROCKET_PASSWORD }),
    });
    if (!login.ok || !login.body.token) return record("Shiprocket", "fail", `login refused: ${login.body.message || login.status}`);
    const pickup = await fetchJson(`${api}/settings/company/pickup`, { headers: { Authorization: `Bearer ${login.body.token}` } });
    const names = (pickup.body?.data?.shipping_address || []).map((address) => address.pickup_location);
    const wanted = process.env.SHIPROCKET_PICKUP_LOCATION || "Primary";
    if (names.length && !names.includes(wanted)) {
      return record("Shiprocket", "fail", `logged in, but no pickup address named "${wanted}" (found: ${names.join(", ")}); set SHIPROCKET_PICKUP_LOCATION`);
    }
    record("Shiprocket", "ok", `logged in; pickup "${wanted}"${names.length ? " found" : " (could not list pickups)"}; webhook token ${process.env.SHIPROCKET_WEBHOOK_TOKEN ? "set" : "NOT set"}`);
  },

  async Razorpay() {
    const { RAZORPAY_KEY_ID: key, RAZORPAY_KEY_SECRET: secret } = process.env;
    if (!key || !secret) return record("Razorpay", "off", "keys not set: development uses the simulated payment page, production has cash on delivery only");
    const { ok, body } = await fetchJson("https://api.razorpay.com/v1/orders?count=1", {
      headers: { Authorization: `Basic ${Buffer.from(`${key}:${secret}`).toString("base64")}` },
    });
    if (!ok) return record("Razorpay", "fail", body?.error?.description || "the keys were refused");
    const mode = key.startsWith("rzp_live_") ? "LIVE keys: real money" : "test keys: no real money";
    record("Razorpay", "ok", `${mode}; webhook secret ${process.env.RAZORPAY_WEBHOOK_SECRET ? "set" : "NOT set (payments whose tab was closed stay pending)"}`);
  },

  async WhatsApp() {
    if (!process.env.WHATSAPP_TOKEN || !process.env.WHATSAPP_PHONE_NUMBER_ID) return record("WhatsApp", "off", "not set: order updates go by email only");
    const version = process.env.WHATSAPP_API_VERSION || "v21.0";
    const { ok, body } = await fetchJson(
      `https://graph.facebook.com/${version}/${process.env.WHATSAPP_PHONE_NUMBER_ID}?fields=display_phone_number,verified_name,quality_rating`,
      { headers: { Authorization: `Bearer ${process.env.WHATSAPP_TOKEN}` } }
    );
    if (!ok) return record("WhatsApp", "fail", body?.error?.message || "the token or phone number id was refused");
    record("WhatsApp", "ok", `${body.verified_name} (${body.display_phone_number}), quality ${body.quality_rating ?? "n/a"}; check the 5 templates are approved in WhatsApp Manager`);
  },

  async "SMS (MSG91)"() {
    if (process.env.SMS_PROVIDER !== "msg91") return record("SMS (MSG91)", "off", "SMS_PROVIDER is not msg91: no order SMS, and production has no mobile sign-in");
    if (!process.env.MSG91_AUTH_KEY) return record("SMS (MSG91)", "fail", "MSG91_AUTH_KEY is missing");
    const missing = ["OTP", "PLACED", "SHIPPED", "DELIVERED", "CANCELLED", "RETURNED"].filter((event) => !process.env[`MSG91_TEMPLATE_${event}`]);
    if (missing.length) return record("SMS (MSG91)", "fail", `no template id for: ${missing.join(", ")} (MSG91_TEMPLATE_<NAME>; OTP is the sign-in code)`);
    record("SMS (MSG91)", "ok", "auth key and 6 template ids set (not checked with MSG91: sign in with your mobile and place one order to test)");
  },

  async Cloudinary() {
    if (!process.env.CLOUDINARY_URL) return record("Cloudinary", "off", "not set: uploads stay on the server's disk");
    const { username: key, password: secret, hostname: cloud } = new URL(process.env.CLOUDINARY_URL);
    const { ok, body } = await fetchJson(`https://api.cloudinary.com/v1_1/${cloud}/usage`, {
      headers: { Authorization: `Basic ${Buffer.from(`${decodeURIComponent(key)}:${decodeURIComponent(secret)}`).toString("base64")}` },
    });
    if (!ok) return record("Cloudinary", "fail", body?.error?.message || "the key was refused");
    record("Cloudinary", "ok", `cloud "${cloud}", plan ${body.plan ?? "?"}, storage used ${body.storage?.usage ?? "?"} bytes`);
  },

  async "Google sign-in"() {
    const id = process.env.GOOGLE_CLIENT_ID;
    if (!id) return record("Google sign-in", "off", "GOOGLE_CLIENT_ID not set: the Google button is hidden");
    record(
      "Google sign-in",
      /\.apps\.googleusercontent\.com$/.test(id) ? "ok" : "fail",
      /\.apps\.googleusercontent\.com$/.test(id) ? "client id looks right; add the storefront address as an authorised origin" : "client id should end in .apps.googleusercontent.com"
    );
  },

  async "Basic settings"() {
    const problems = [];
    if ((process.env.JWT_SECRET || "").length < 32) problems.push("JWT_SECRET shorter than 32 characters");
    const site = process.env.APP_URL || (process.env.CLIENT_URL || "").split(",")[0];
    if (process.env.NODE_ENV === "production" && !/^https:\/\//.test(site || "")) problems.push("APP_URL (or CLIENT_URL) is not https");
    record("Basic settings", problems.length ? "fail" : "ok", problems.join("; ") || `NODE_ENV=${process.env.NODE_ENV || "(not set)"}, links point to ${site || "(not set)"}`);
  },
};

const ICON = { ok: "OK  ", fail: "FAIL", off: "--  " };

(async () => {
  for (const [name, check] of Object.entries(checks)) {
    try {
      await check();
    } catch (error) {
      record(name, "fail", errorText(error));
    }
  }
  const width = Math.max(...results.map((result) => result.name.length));
  for (const { name, status, detail } of results) console.log(`${ICON[status]}  ${name.padEnd(width)}  ${detail}`);
  const failed = results.filter((result) => result.status === "fail").length;
  console.log(failed ? `\n${failed} service(s) need attention.` : "\nEverything that is set up answered correctly.");
  process.exit(failed ? 1 : 0);
})();
