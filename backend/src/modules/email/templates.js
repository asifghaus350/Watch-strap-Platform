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

module.exports = { passwordResetEmail, verifyEmailEmail, backInStockEmail, orderUpdateEmail };
