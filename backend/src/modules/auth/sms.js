const AppError = require("../../errors/AppError");
const { sendMsg91Flow } = require("../notifications/sms");

/**
 * Sends the sign-in code by SMS (D46).
 *
 * - With SMS_PROVIDER=msg91, MSG91_AUTH_KEY and MSG91_TEMPLATE_OTP (a
 *   DLT-approved MSG91 flow template whose ##var1## is the code), the code
 *   is really sent, in development too, so a real phone can be tried.
 * - Otherwise, in development and tests the code is printed in the
 *   server's terminal (and returned to the app as `devCode`, see
 *   otp.service), and production refuses sign-in by mobile (503).
 */
const isDevelopment = () => ["development", "test"].includes(process.env.NODE_ENV);

const msg91Ready = () =>
  process.env.SMS_PROVIDER === "msg91" && Boolean(process.env.MSG91_AUTH_KEY && process.env.MSG91_TEMPLATE_OTP);

const canSendSms = () => isDevelopment() || msg91Ready();

const sendOtpSms = async (phone, code) => {
  if (msg91Ready()) {
    try {
      await sendMsg91Flow(process.env.MSG91_TEMPLATE_OTP, phone, [code]);
    } catch {
      throw new AppError("We could not send the code right now. Please try again in a minute, or use your email.", 502);
    }
    return;
  }

  if (isDevelopment()) {
    if (process.env.NODE_ENV === "development") {
      console.log(`[sms] Sign-in code for +91 ${phone}: ${code} (development only, no SMS sent)`);
    }
    return;
  }

  throw new AppError("Sign-in by mobile number is not available yet. Please use your email.", 503);
};

module.exports = { canSendSms, sendOtpSms, isDevelopment };
