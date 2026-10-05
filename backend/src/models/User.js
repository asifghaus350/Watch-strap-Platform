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

    email: {
      type: String,
      required: [true, "Email is required"],
      unique: true,
      lowercase: true,
      trim: true,
      match: [
        /^[^\s@]+@[^\s@]+\.[^\s@]+$/,
        "Please provide a valid email address",
      ],
    },

    password: {
      type: String,
      required: [true, "Password is required"],
      minlength: [8, "Password must be at least 8 characters long"],
      select: false,
    },

    role: {
      type: String,
      enum: {
        values: USER_ROLES,
        message: "Role must be either customer or admin",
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
  },
  {
    timestamps: true,
  }
);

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
  if (!this.isModified("password")) {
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
  return bcrypt.compare(candidatePassword, this.password);
};

/**
 * Prevent password and sensitive fields from being exposed
 * when a User document is converted to JSON.
 */
UserSchema.methods.toJSON = function () {
  const user = this.toObject();

  delete user.password;
  delete user.tokenVersion;
  delete user.__v;

  return user;
};

const User = mongoose.model("User", UserSchema);

module.exports = User;