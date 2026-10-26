/**
 * Email texts. Each returns { subject, text, html }: a plain-text version
 * for every mail client and a small HTML version with one button.
 */
const escape = (value) =>
  String(value).replace(/[&<>"']/g, (char) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[char]);

const layout = ({ storeName, heading, lines, button, url, footer }) => `<!doctype html>
<html><body style="margin:0;background:#f7f4ef;font-family:Arial,Helvetica,sans-serif;color:#1d1b18">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="padding:24px 12px"><tr><td align="center">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="max-width:520px;background:#ffffff;border-radius:12px;padding:32px">
<tr><td style="font-family:Georgia,serif;font-size:20px;padding-bottom:20px">${escape(storeName)}</td></tr>
<tr><td style="font-size:18px;font-weight:bold;padding-bottom:12px">${escape(heading)}</td></tr>
${lines.map((line) => `<tr><td style="font-size:15px;line-height:22px;color:#4a4540;padding-bottom:12px">${escape(line)}</td></tr>`).join("\n")}
<tr><td style="padding:12px 0 20px"><a href="${escape(url)}" style="display:inline-block;background:#1d1b18;color:#ffffff;text-decoration:none;border-radius:999px;padding:12px 24px;font-size:15px">${escape(button)}</a></td></tr>
<tr><td style="font-size:12px;line-height:18px;color:#8a837b">If the button does not work, open this link: ${escape(url)}<br>${escape(footer)}</td></tr>
</table></td></tr></table></body></html>`;

const passwordResetEmail = ({ storeName, name, url, minutes }) => {
  const lines = [`Hi ${name},`, `Someone (hopefully you) asked to reset the password of your ${storeName} account. The link works once, for ${minutes} minutes.`];
  const footer = "If you did not ask for this, ignore this email: your password stays the same.";
  return {
    subject: `Reset your ${storeName} password`,
    text: `${lines.join("\n\n")}\n\nChoose a new password: ${url}\n\n${footer}`,
    html: layout({ storeName, heading: "Reset your password", lines, button: "Choose a new password", url, footer }),
  };
};

const verifyEmailEmail = ({ storeName, name, url, hours }) => {
  const lines = [`Hi ${name},`, `Please confirm this is your email address, so we can send you order updates and help you back into your account. The link works for ${hours} hours.`];
  const footer = `If you did not create a ${storeName} account, ignore this email.`;
  return {
    subject: `Confirm your email for ${storeName}`,
    text: `${lines.join("\n\n")}\n\nConfirm your email: ${url}\n\n${footer}`,
    html: layout({ storeName, heading: "Confirm your email", lines, button: "Confirm my email", url, footer }),
  };
};

const backInStockEmail = ({ storeName, strap, url }) => {
  const lines = ["Good news!", `${strap} is back in stock at ${storeName}. Stock is limited, so it may sell out again.`];
  const footer = "You asked us to tell you once. We will not email you about this strap again.";
  return {
    subject: `Back in stock: ${strap}`,
    text: `${lines.join("\n\n")}\n\nSee the strap: ${url}\n\n${footer}`,
    html: layout({ storeName, heading: "It is back in stock", lines, button: "See the strap", url, footer }),
  };
};

const ORDER_EMAILS = {
  placed: { subject: "Order {n} is placed", heading: "Thank you for your order", button: "See your order" },
  shipped: { subject: "Order {n} has shipped", heading: "Your strap is on its way", button: "Track your parcel" },
  delivered: { subject: "Order {n} was delivered", heading: "Your order has arrived", button: "See your order" },
  cancelled: { subject: "Order {n} is cancelled", heading: "Your order is cancelled", button: "See your order" },
  returned: { subject: "We received the return of order {n}", heading: "Your return is in", button: "See your order" },
};

/**
 * An order update (D43). `lines` are ready-made sentences (the order
 * summary, the courier, the refund); `url` is the order page, or the
 * courier's tracking page for "shipped" when there is one.
 */
const orderUpdateEmail = ({ storeName, event, orderNumber, name, lines, url }) => {
  const copy = ORDER_EMAILS[event];
  const all = [`Hi ${name},`, ...lines];
  const footer = "Questions about your order? Reply to this email or use the contact page on our website.";
  return {
    subject: `${copy.subject.replace("{n}", orderNumber)} · ${storeName}`,
    text: `${all.join("\n\n")}\n\n${copy.button}: ${url}\n\n${footer}`,
    html: layout({ storeName, heading: copy.heading, lines: all, button: copy.button, url, footer }),
  };
};

/** "We have your message" after the contact form, with the link to follow it. */
const supportReceivedEmail = ({ storeName, name, requestNumber, subject, url }) => {
  const lines = [`Hi ${name},`, `Thank you for writing to ${storeName}. Your request ${requestNumber} ("${subject}") has reached our team, and we usually answer within one working day.`];
  const footer = "Keep this email: the link shows our replies and lets you write back.";
  return {
    subject: `We have your message (${requestNumber}) · ${storeName}`,
    text: `${lines.join("\n\n")}\n\nFollow your request: ${url}\n\n${footer}`,
    html: layout({ storeName, heading: "We have your message", lines, button: "Follow your request", url, footer }),
  };
};

/** A staff reply to a support request, with the reply itself and the link to answer. */
const supportReplyEmail = ({ storeName, name, requestNumber, reply, url }) => {
  const excerpt = reply.length > 600 ? `${reply.slice(0, 600).trimEnd()}…` : reply;
  const lines = [`Hi ${name},`, `Our team replied to your request ${requestNumber}:`, excerpt];
  const footer = "Please answer through the link rather than by replying to this email.";
  return {
    subject: `New reply to your request ${requestNumber} · ${storeName}`,
    text: `${lines.join("\n\n")}\n\nRead and answer: ${url}\n\n${footer}`,
    html: layout({ storeName, heading: "We replied to your request", lines, button: "Read and answer", url, footer }),
  };
};

/**
 * A newsletter: the admin's text (already turned into safe HTML and plain
 * text by utils/lightFormat.js) and the reader's own unsubscribe link.
 */
const newsletterEmail = ({ storeName, subject, html, text, unsubscribeUrl }) => ({
  subject,
  text: `${text}\n\n--\n${storeName}\nUnsubscribe: ${unsubscribeUrl}`,
  html: `<!doctype html>
<html><body style="margin:0;background:#f7f4ef;font-family:Arial,Helvetica,sans-serif;color:#1d1b18">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="padding:24px 12px"><tr><td align="center">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="max-width:520px;background:#ffffff;border-radius:12px;padding:32px">
<tr><td style="font-family:Georgia,serif;font-size:20px;padding-bottom:20px">${escape(storeName)}</td></tr>
<tr><td>${html}</td></tr>
<tr><td style="font-size:12px;line-height:18px;color:#6e665b;padding-top:16px;border-top:1px solid #e2d9ca">You get this email because you subscribed to ${escape(storeName)} news. <a href="${escape(unsubscribeUrl)}" style="color:#6e665b">Unsubscribe</a></td></tr>
</table></td></tr></table></body></html>`,
});

/** For the store team: a new order to pack. */
const newOrderAlertEmail = ({ storeName, orderNumber, customer, place, total, payment, items, hasWatch, url }) => {
  const lines = [
    `${customer}${place ? ` (${place})` : ""} placed order ${orderNumber}: ${total}, ${payment}.`,
    ...items,
    ...(hasWatch ? ["It has a watch: enter its serial number before it ships."] : []),
  ];
  const footer = "You get this email because new-order alerts are on in Store settings.";
  return {
    subject: `New order ${orderNumber} · ${total} · ${storeName}`,
    text: `${lines.join("\n")}\n\nOpen the order: ${url}\n\n${footer}`,
    html: layout({ storeName, heading: "New order", lines, button: "Open the order", url, footer }),
  };
};

/** For the store team: a product fell to its low-stock level. */
const lowStockAlertEmail = ({ storeName, product, sku, stock, threshold, url }) => {
  const lines = [
    stock > 0 ? `${product} (${sku}) is running low: ${stock} left (alert level ${threshold}).` : `${product} (${sku}) has sold out.`,
    "Restock it, or turn it off if it will not come back.",
  ];
  const footer = "You get this email because low-stock alerts are on in Store settings.";
  return {
    subject: `${stock > 0 ? "Low stock" : "Sold out"}: ${product} (${sku}) · ${storeName}`,
    text: `${lines.join("\n\n")}\n\nOpen inventory: ${url}\n\n${footer}`,
    html: layout({ storeName, heading: stock > 0 ? "Running low" : "Sold out", lines, button: "Open inventory", url, footer }),
  };
};

const RETURN_EMAILS = {
  requested: { subject: "We have your return request {r}", heading: "We have your return request" },
  approved: { subject: "Your return {r} is approved", heading: "Your return is approved" },
  rejected: { subject: "About your return request {r}", heading: "We cannot accept this return" },
  completed: { subject: "Your return {r} is complete", heading: "Your return is complete" },
};

/** A return request's progress (customer item 6); `lines` are ready-made sentences. */
const returnUpdateEmail = ({ storeName, event, returnNumber, orderNumber, name, lines, url }) => {
  const copy = RETURN_EMAILS[event];
  const all = [`Hi ${name},`, ...lines];
  const footer = `Order ${orderNumber}. Questions? Reply to this email or use the contact page on our website.`;
  return {
    subject: `${copy.subject.replace("{r}", returnNumber)} · ${storeName}`,
    text: `${all.join("\n\n")}\n\nSee your order: ${url}\n\n${footer}`,
    html: layout({ storeName, heading: copy.heading, lines: all, button: "See your order", url, footer }),
  };
};

/** For the store team: a customer asked to return items. */
const newReturnAlertEmail = ({ storeName, returnNumber, orderNumber, customer, reason, items, details, url }) => {
  const lines = [`${customer} asked to return items of order ${orderNumber} (${returnNumber}). Reason: ${reason}.`, ...items, ...(details ? [`"${details}"`] : [])];
  const footer = "You get this email because new-order alerts are on in Store settings (they include return requests).";
  return {
    subject: `Return request ${returnNumber} · order ${orderNumber} · ${storeName}`,
    text: `${lines.join("\n")}\n\nOpen the request: ${url}\n\n${footer}`,
    html: layout({ storeName, heading: "New return request", lines, button: "Open the request", url, footer }),
  };
};

/** Sent to the old address when a customer closes their account (customer item 7). */
const accountDeletedEmail = ({ storeName, name, keptOrders, url }) => {
  const lines = [
    `Hi ${name},`,
    `Your ${storeName} account is closed and your personal details (name, email, mobile number, addresses, wishlist and saved watches) are deleted.`,
    keptOrders
      ? `We keep the records of your ${keptOrders} order${keptOrders === 1 ? "" : "s"} and their GST invoices (with the delivery details printed on them), because tax law asks us to.`
      : "You had no orders with us, so nothing else is kept.",
    "You are signed out everywhere. You can create a new account at any time.",
  ];
  const footer = "If you did not close your account, write to us straight away through the contact page.";
  return {
    subject: `Your ${storeName} account is closed`,
    text: `${lines.join("\n\n")}\n\n${footer}`,
    html: layout({ storeName, heading: "Your account is closed", lines, button: `Visit ${storeName}`, url, footer }),
  };
};

/** "You left something in your cart" (E50), with the customer's own link to stop these emails. */
const cartReminderEmail = ({ storeName, name, lines, total, url, unsubscribeUrl }) => {
  const all = [`Hi ${name},`, "You left these in your cart. They are still there, ready when you are:", ...lines, `Cart total today: ${total}.`];
  const footer = `Stock is limited and we cannot hold it for you. Do not want these reminders? Turn them off: ${unsubscribeUrl}`;
  return {
    subject: `You left something in your cart · ${storeName}`,
    text: `${all.join("\n\n")}\n\nGo to your cart: ${url}\n\n${footer}`,
    html: layout({ storeName, heading: "Still thinking it over?", lines: all, button: "Go to your cart", url, footer }),
  };
};

module.exports = {
  cartReminderEmail,
  returnUpdateEmail,
  newReturnAlertEmail,
  accountDeletedEmail,
  passwordResetEmail,
  verifyEmailEmail,
  backInStockEmail,
  orderUpdateEmail,
  supportReceivedEmail,
  supportReplyEmail,
  newsletterEmail,
  newOrderAlertEmail,
  lowStockAlertEmail,
};
