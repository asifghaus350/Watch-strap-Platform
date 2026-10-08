const AppError = require("../../errors/AppError");

/**
 * Sends the sign-in code by SMS.
 *
 * No SMS provider is connected yet. In development and tests the code is
 * printed in the server's terminal (and returned to the app as `devCode`,
 * see otp.service), so the whole flow can be used without sending a real
 * message. In production, sign-in by mobile is refused until a provider is
 * connected here.
 *
 * To go live, add a provider (for example MSG91 or Twilio) behind
 * SMS_PROVIDER. In India, SMS sign-in messages also need a DLT-registered
 * sender ID and template.
 */
const isDevelopment = () => ["development", "test"].includes(process.env.NODE_ENV);

const canSendSms = () => isDevelopment() || Boolean(process.env.SMS_PROVIDER);

const sendOtpSms = async (phone, code) => {
  if (isDevelopment()) {
    if (process.env.NODE_ENV === "development") {
      console.log(`[sms] Sign-in code for +91 ${phone}: ${code} (development only, no SMS sent)`);
    }
    return;
  }

  // A real provider is wired here when SMS_PROVIDER is set.
  throw new AppError("Sign-in by mobile number is not available yet. Please use your email.", 503);
};

module.exports = { canSendSms, sendOtpSms, isDevelopment };
