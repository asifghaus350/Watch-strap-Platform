/**
 * Sends WhatsApp messages through the WhatsApp Business Cloud API (Meta).
 *
 * - With WHATSAPP_TOKEN and WHATSAPP_PHONE_NUMBER_ID set, template messages
 *   are really sent. Messages a business starts must use templates approved
 *   in WhatsApp Manager; their names and texts are in templates.js.
 * - Without them, in development and tests nothing is sent: the message is
 *   kept in `outbox` (the last 20) and, in development, printed in the API
 *   terminal, like the dev email and SMS code.
 * - In production without them, nothing is sent and the order goes on
 *   normally (status "skipped"): order updates must never block an order.
 */
const isDevelopment = () => ["development", "test"].includes(process.env.NODE_ENV);

const isConfigured = () => Boolean(process.env.WHATSAPP_TOKEN && process.env.WHATSAPP_PHONE_NUMBER_ID);

/** Can the store send (or, in development, show) WhatsApp updates? */
const canSendWhatsApp = () => isConfigured() || isDevelopment();

const outbox = [];

const API_TIMEOUT_MS = 10000;

/**
 * @param {{ to: string, template: string, params: string[], text: string }} message
 *   `to` is a 10-digit Indian mobile number; `text` is the message as the
 *   customer reads it (kept in the log and printed in development).
 * @returns {Promise<{ status: "sent" | "logged" | "skipped", providerMessageId?: string }>}
 * @throws when the provider refuses the message or cannot be reached
 */
const sendTemplate = async ({ to, template, params, text }) => {
  if (isConfigured()) {
    const version = process.env.WHATSAPP_API_VERSION || "v21.0";
    const response = await fetch(`https://graph.facebook.com/${version}/${process.env.WHATSAPP_PHONE_NUMBER_ID}/messages`, {
      method: "POST",
      headers: { Authorization: `Bearer ${process.env.WHATSAPP_TOKEN}`, "Content-Type": "application/json" },
      body: JSON.stringify({
        messaging_product: "whatsapp",
        to: `91${to}`,
        type: "template",
        template: {
          name: template,
          language: { code: process.env.WHATSAPP_TEMPLATE_LANGUAGE || "en" },
          components: [{ type: "body", parameters: params.map((value) => ({ type: "text", text: value })) }],
        },
      }),
      signal: AbortSignal.timeout(API_TIMEOUT_MS),
    });
    const body = await response.json().catch(() => ({}));
    if (!response.ok) throw new Error(body?.error?.message || `WhatsApp answered ${response.status}`);
    return { status: "sent", providerMessageId: body?.messages?.[0]?.id ?? null };
  }

  if (isDevelopment()) {
    outbox.push({ to, template, params, text, at: new Date() });
    if (outbox.length > 20) outbox.shift();
    if (process.env.NODE_ENV === "development") {
      console.log(`[whatsapp] To +91 ${to} (${template}): ${text} (development only, no message sent)`);
    }
    return { status: "logged" };
  }

  return { status: "skipped" };
};

module.exports = { sendTemplate, canSendWhatsApp, isConfigured, outbox };
