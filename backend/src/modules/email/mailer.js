const nodemailer = require("nodemailer");

const AppError = require("../../errors/AppError");

/**
 * Sends the store's emails (password reset, email verification).
 *
 * - With SMTP_URL set (for example smtps://user:pass@smtp.example.com:465,
 *   or a provider such as Brevo, Mailgun or Amazon SES over SMTP), emails
 *   are really sent, from EMAIL_FROM.
 * - Without it, in development and tests nothing is sent: the email is kept
 *   in `outbox` (the last 20) and, in development, printed in the API
 *   terminal, so every flow can be tried locally.
 * - In production without SMTP_URL, sending is refused with a clear 503.
 */
const isDevelopment = () => ["development", "test"].includes(process.env.NODE_ENV);

const canSendEmail = () => Boolean(process.env.SMTP_URL) || isDevelopment();

const outbox = [];
let transport = null;
let transportUrl = null;

const getTransport = () => {
  // Rebuilt if SMTP_URL changes (tests switch it).
  if (!transport || transportUrl !== process.env.SMTP_URL) {
    transport = nodemailer.createTransport(process.env.SMTP_URL);
    transportUrl = process.env.SMTP_URL;
  }
  return transport;
};

/** The storefront address that links in emails point to. */
const appUrl = (path = "/") => {
  const base = (process.env.APP_URL || (process.env.CLIENT_URL || "http://localhost:5173").split(",")[0]).trim().replace(/\/+$/, "");
  return `${base}${path}`;
};

/**
 * @param {{ to: string, subject: string, text: string, html?: string, headers?: object }} email
 * @returns {Promise<{ sent: boolean }>} sent is false when the email was only kept locally
 */
const sendEmail = async ({ to, subject, text, html, headers }) => {
  if (process.env.SMTP_URL) {
    await getTransport().sendMail({ from: process.env.EMAIL_FROM || "Watch Strap Co. <no-reply@watchstrap.local>", to, subject, text, html, headers });
    return { sent: true };
  }

  if (isDevelopment()) {
    outbox.push({ to, subject, text, html, headers, at: new Date() });
    if (outbox.length > 20) outbox.shift();
    if (process.env.NODE_ENV === "development") {
      console.log(`[email] To ${to}: ${subject}\n${text}\n(development only, no email sent)`);
    }
    return { sent: false };
  }

  throw new AppError("Email is not set up on this store yet. Please contact us instead.", 503);
};

module.exports = { isDevelopment, canSendEmail, appUrl, sendEmail, outbox };
