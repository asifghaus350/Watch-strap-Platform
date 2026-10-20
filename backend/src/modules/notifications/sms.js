/**
 * Order updates by SMS (D43), for customers who did not ask for WhatsApp.
 *
 * - With SMS_PROVIDER=msg91, MSG91_AUTH_KEY and a DLT-approved MSG91 flow
 *   template per event (MSG91_TEMPLATE_PLACED, _SHIPPED, _DELIVERED,
 *   _CANCELLED, _RETURNED), messages are really sent. The template's
 *   variables ##var1##, ##var2##… get the same values as the WhatsApp
 *   template of that event (templates.js).
 * - Without a provider nothing is sent, in development too (the email and
 *   WhatsApp updates already show every event there); tests turn it on
 *   with SMS_PROVIDER=test, which keeps messages in `outbox`.
 */
const outbox = [];

const API_TIMEOUT_MS = 10000;

const templateId = (event) => process.env[`MSG91_TEMPLATE_${event.toUpperCase()}`];

/** Is an SMS provider set up for order updates? */
const canSendOrderSms = () =>
  process.env.SMS_PROVIDER === "test" || (process.env.SMS_PROVIDER === "msg91" && Boolean(process.env.MSG91_AUTH_KEY));

/**
 * @param {{ to: string, event: string, params: string[], text: string }} message
 * @returns {Promise<{ status: "sent" | "logged" | "skipped", providerMessageId?: string }>}
 * @throws when the provider refuses the message or cannot be reached
 */
const sendOrderSms = async ({ to, event, params, text }) => {
  if (process.env.SMS_PROVIDER === "test") {
    outbox.push({ to, event, params, text, at: new Date() });
    if (outbox.length > 20) outbox.shift();
    return { status: "logged" };
  }
  if (!canSendOrderSms() || !templateId(event)) return { status: "skipped" };

  return sendMsg91Flow(templateId(event), to, params);
};

/**
 * One SMS through an MSG91 flow template; `params` fill ##var1##, ##var2##…
 * @throws when MSG91 refuses the message or cannot be reached
 */
const sendMsg91Flow = async (template, to, params) => {
  const variables = Object.fromEntries(params.map((value, index) => [`var${index + 1}`, value]));
  const response = await fetch("https://control.msg91.com/api/v5/flow", {
    method: "POST",
    headers: { authkey: process.env.MSG91_AUTH_KEY, "Content-Type": "application/json", accept: "application/json" },
    body: JSON.stringify({ template_id: template, short_url: "0", recipients: [{ mobiles: `91${to}`, ...variables }] }),
    signal: AbortSignal.timeout(API_TIMEOUT_MS),
  });
  const body = await response.json().catch(() => ({}));
  if (!response.ok || body.type === "error") throw new Error(body?.message || `MSG91 answered ${response.status}`);
  return { status: "sent", providerMessageId: body.request_id ?? body.message ?? null };
};

module.exports = { canSendOrderSms, sendOrderSms, sendMsg91Flow, outbox };
