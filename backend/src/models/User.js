const mongoose = require("mongoose");
const bcrypt = require("bcryptjs");
const { USER_ROLES } = require("../constants/enums");

const UserSchema = new mongoose.Schema(
  {
    name: {
      type: String,
      required: [true, "Name is required"],
      trim: true,
      minlength: [2, "Name must be at least 2 characters long"],
      maxlength: [100, "Name cannot exceed 100 characters"],
    },

    // Optional for accounts created by mobile number (OTP), required otherwise.
    email: {
      type: String,
      required: [
        function emailNeeded() {
          return !this.phone && !this.isGuest && !this.deletedAt;
        },
        "Email is required",
      ],
      lowercase: true,
      trim: true,
      match: [
        /^[^\s@]+@[^\s@]+\.[^\s@]+$/,
        "Please provide a valid email address",
      ],
    },

    // Set when the customer opens the link emailed to them (or resets their
    // password through it); cleared when the email changes.
    emailVerifiedAt: {
      type: Date,
      default: null,
    },

    // A 10-digit Indian mobile number, used to sign in with a one-time code.
    phone: {
      type: String,
      trim: true,
      match: [/^[6-9]\d{9}$/, "Enter a valid 10-digit mobile number"],
    },
    phoneVerifiedAt: {
      type: Date,
      default: null,
    },
    // Asked for order updates on WhatsApp (ticked at checkout or in the profile).
    // Checkout pre-ticks the box from this; each order keeps its own choice.
    whatsappUpdates: {
      type: Boolean,
      default: false,
    },
    // Turned off from the cart reminder email's link or the profile (E50).
    cartReminders: {
      type: Boolean,
      default: true,
    },
    // The Google account ("sub") used to sign in with Google, once linked.
    googleId: {
      type: String,
      trim: true,
    },
    // Accounts created by mobile number have no password until they set one.
    password: {
      type: String,
      required: [
        function passwordNeeded() {
          return !this.phone && !this.googleId && !this.isGuest && !this.deletedAt;
        },
        "Password is required",
      ],
      minlength: [8, "Password must be at least 8 characters long"],
      select: false,
    },

    /**
     * Made by guest checkout (D44) for one order: no email, phone or
     * password, so nobody can sign in to it. The buyer's email is kept in
     * guestEmail (not unique: a guest may order many times, and the email
     * may also belong to an account).
     */
    isGuest: {
      type: Boolean,
      default: false,
    },
    guestEmail: {
      type: String,
      lowercase: true,
      trim: true,
      default: undefined,
    },

    role: {
      type: String,
      enum: {
        values: USER_ROLES,
        message: "Role must be customer, admin, operations or support",
      },
      default: "customer",
    },

    isActive: {
      type: Boolean,
      default: true,
    },

    avatar: {
      type: String,
      trim: true,
      default: null,
    },

    /**
     * Set when the customer closed their account (auth/accountDeletion.service.js):
     * the shell keeps their orders together, with nothing personal left.
     */
    deletedAt: {
      type: Date,
      default: null,
    },

    lastLoginAt: {
      type: Date,
      default: null,
    },

    /**
     * Embedded in every JWT. Incrementing it (password change,
     * deactivation) invalidates all previously issued tokens.
     */
    tokenVersion: {
      type: Number,
      default: 0,
    },

    /**
     * Two-step sign-in for staff (auth/twoFactor.service.js). The secret is
     * encrypted, recovery codes are hashes, lastStep stops a code being used
     * twice; none of them is ever loaded unless asked for.
     */
    twoFactor: {
      enabled: { type: Boolean, default: false },
      enabledAt: { type: Date, default: null },
      secret: { type: String, select: false, default: null },
      pendingSecret: { type: String, select: false, default: null },
      recoveryCodes: { type: [String], select: false, default: undefined },
      lastStep: { type: Number, select: false, default: null },
    },
  },
  {
    timestamps: true,
  }
);

// Unique only when present: an account can have an email, a phone or both.
UserSchema.index({ email: 1 }, { unique: true, partialFilterExpression: { email: { $type: "string" } } });
UserSchema.index({ phone: 1 }, { unique: true, partialFilterExpression: { phone: { $type: "string" } } });
UserSchema.index({ googleId: 1 }, { unique: true, partialFilterExpression: { googleId: { $type: "string" } } });
// The admin customers list and its CSV: newest first.
UserSchema.index({ createdAt: -1, _id: -1 });

/**
 * Hash password before saving.
 *
 * Password is only hashed when:
 * - the document is new, or
 * - the password field has been modified.
 *
 * This prevents an already hashed password from being hashed again
 * during unrelated user updates.
 */
UserSchema.pre("save", async function () {
  if (!this.isModified("password") || !this.password) {
    return;
  }

  const saltRounds = 12;
  this.password = await bcrypt.hash(this.password, saltRounds);
});
/**
 * Compare a plain-text password with the stored password hash.
 *
 * This method is intentionally kept on the User model because
 * password comparison is behavior directly related to the model.
 */
UserSchema.methods.comparePassword = async function (candidatePassword) {
  if (!this.password) return false;
  return bcrypt.compare(candidatePassword, this.password);
};

/**
 * Prevent password and sensitive fields from being exposed
 * when a User document is converted to JSON.
 */
UserSchema.methods.toJSON = function () {
  const user = this.toObject();

  // Known only when the password was loaded: tells the profile page whether
  // to ask for the current password or let a mobile-only account set one.
  if (this.isSelected("password")) user.hasPassword = Boolean(this.password);
  delete user.password;
  delete user.tokenVersion;
  delete user.__v;
  // Only whether it is on: never the secret or the recovery codes.
  user.twoFactor = { enabled: Boolean(this.twoFactor?.enabled) };

  return user;
};

const User = mongoose.model("User", UserSchema);

module.exports = User;