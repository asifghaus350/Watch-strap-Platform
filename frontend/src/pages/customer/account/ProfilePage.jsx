import { useRef, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { useNavigate } from "react-router-dom";

import { authApi } from "../../../api/endpoints";
import FormField from "../../../components/common/FormField";
import { ConfirmDialog, Modal } from "../../../components/common/Modal";
import Avatar from "../../../components/account/Avatar";
import Icon from "../../../components/common/Icon";
import { Button } from "../../../components/common/ui";
import { useAuth } from "../../../context/AuthContext";
import { useToast } from "../../../context/ToastContext";
import { useDocumentTitle } from "../../../hooks/useDocumentTitle";
import { useSettings } from "../../../hooks/useSettings";
import { formatPhone } from "../../../utils/format";
import { isStaff } from "../../../utils/permissions";

const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
// "+91 98450-12345" or "09845 012345" -> "9845012345" (the API does the same).
const cleanPhone = (value) =>
  value.replace(/[\s()-]/g, "").replace(/^(\+91|91|0)(?=\d{10}$)/, "");
const PHOTO_TYPES = ["image/jpeg", "image/png", "image/webp"];
const MAX_PHOTO_BYTES = 5 * 1024 * 1024;

function Section({ title, description, children }) {
  return (
    <section className="rounded-card border border-line bg-surface p-5 sm:p-6">
      <h3 className="font-sans text-base font-semibold">{title}</h3>
      {description ? (
        <p className="mt-1 text-sm text-muted">{description}</p>
      ) : null}
      <div className="mt-5">{children}</div>
    </section>
  );
}

function FormError({ message }) {
  if (!message) return null;
  return (
    <p
      role="alert"
      className="rounded-lg bg-sale/10 px-4 py-3 text-sm text-sale"
    >
      {message}
    </p>
  );
}

/** Shows server field errors under their inputs, anything else above the form. */
const splitError = (error) => {
  const fieldErrors = error.fieldErrors || {};
  return {
    fieldErrors,
    formError: Object.keys(fieldErrors).length ? "" : error.message,
  };
};

function PhotoSection({ user, onSaved }) {
  const toast = useToast();
  const input = useRef(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  const save = async (avatar) => {
    const { data } = await authApi.updateProfile({ avatar });
    onSaved(data.user);
  };

  const upload = async (event) => {
    const file = event.target.files?.[0];
    event.target.value = "";
    if (!file) return;
    if (!PHOTO_TYPES.includes(file.type))
      return setError("Choose a JPG, PNG or WebP photo");
    if (file.size > MAX_PHOTO_BYTES)
      return setError("The photo must be 5 MB or smaller");

    setBusy(true);
    setError("");
    try {
      const { data } = await authApi.uploadAvatar(file);
      await save(data[0].url);
      toast.show("Profile photo updated");
    } catch (err) {
      setError(err.message);
    } finally {
      setBusy(false);
    }
  };

  const remove = async () => {
    setBusy(true);
    setError("");
    try {
      await save(null);
      toast.show("Profile photo removed");
    } catch (err) {
      setError(err.message);
    } finally {
      setBusy(false);
    }
  };

  return (
    <Section title="Profile photo">
      <div className="flex flex-wrap items-center gap-5">
        <Avatar user={user} />
        <div className="flex flex-wrap gap-2">
          <input
            ref={input}
            type="file"
            accept={PHOTO_TYPES.join(",")}
            className="sr-only"
            onChange={upload}
            aria-label="Choose a profile photo"
            tabIndex={-1}
          />
          <Button
            type="button"
            variant="outline"
            loading={busy}
            onClick={() => input.current?.click()}
          >
            {user.avatar ? "Change photo" : "Upload photo"}
          </Button>
          {user.avatar ? (
            <Button
              type="button"
              variant="ghost"
              disabled={busy}
              onClick={remove}
            >
              Remove
            </Button>
          ) : null}
        </div>
      </div>
      <p className="mt-3 text-xs text-muted">JPG, PNG or WebP, up to 5 MB.</p>
      {error ? (
        <p role="alert" className="mt-3 text-sm text-sale">
          {error}
        </p>
      ) : null}
    </Section>
  );
}

function DetailsSection({ user, hasPassword, onSaved }) {
  const toast = useToast();
  const { confirmEmails } = useSettings();
  // An account made by mobile number signs in with it, so only email accounts edit it here.
  const phoneEditable = Boolean(user.email);
  const [values, setValues] = useState({
    name: user.name,
    email: user.email || "",
    phone: user.phone || "",
    currentPassword: "",
  });
  const [errors, setErrors] = useState({});
  const [formError, setFormError] = useState("");
  const [busy, setBusy] = useState(false);

  const emailChanged = values.email.trim().toLowerCase() !== (user.email || "");
  const needsPassword = emailChanged && hasPassword;

  const field = (name) => ({
    value: values[name],
    error: errors[name],
    onChange: (event) => {
      setValues({ ...values, [name]: event.target.value });
      if (errors[name]) setErrors({ ...errors, [name]: undefined });
    },
  });

  const submit = async (event) => {
    event.preventDefault();
    setFormError("");
    const name = values.name.trim();
    const email = values.email.trim();
    const phone = cleanPhone(values.phone.trim());

    const found = {};
    if (phoneEditable && phone && !/^[6-9]\d{9}$/.test(phone))
      found.phone = "Enter a valid 10-digit mobile number";
    if (name.length < 2) found.name = "Enter your name (at least 2 characters)";
    if (email ? !EMAIL.test(email) : user.email)
      found.email = "Enter a valid email address";
    if (needsPassword && !values.currentPassword)
      found.currentPassword =
        "Enter your current password to change your email";
    setErrors(found);
    if (Object.keys(found).length) return;

    const body = {};
    if (name !== user.name) body.name = name;
    if (phoneEditable && phone !== (user.phone || "")) body.phone = phone;
    if (emailChanged) {
      body.email = email;
      if (needsPassword) body.currentPassword = values.currentPassword;
    }
    if (!Object.keys(body).length) {
      toast.show("Nothing to save");
      return;
    }

    setBusy(true);
    try {
      const { data } = await authApi.updateProfile(body);
      onSaved(data.user);
      setValues({
        name: data.user.name,
        email: data.user.email || "",
        phone: data.user.phone || "",
        currentPassword: "",
      });
      toast.show("Details saved");
    } catch (error) {
      const split = splitError(error);
      setErrors(split.fieldErrors);
      setFormError(split.formError);
    } finally {
      setBusy(false);
    }
  };

  return (
    <Section title="Your details">
      <form onSubmit={submit} noValidate className="space-y-5">
        <FormError message={formError} />
        <FormField
          id="profile-name"
          label="Full name"
          autoComplete="name"
          {...field("name")}
        />
        <FormField
          id="profile-email"
          label="Email"
          type="email"
          autoComplete="email"
          hint={
            !user.email
              ? "Add an email to get order updates and to sign in with a password"
              : user.emailVerifiedAt
                ? "Verified"
                : confirmEmails
                  ? "Not confirmed yet: open the link we emailed you"
                  : undefined
          }
          {...field("email")}
        />
        {needsPassword ? (
          <FormField
            id="profile-current-password"
            label="Current password"
            type="password"
            autoComplete="current-password"
            hint="Needed to change the email you sign in with"
            {...field("currentPassword")}
          />
        ) : null}
        {phoneEditable ? (
          <FormField
            id="profile-phone"
            label="Mobile number"
            type="tel"
            autoComplete="tel-national"
            inputMode="tel"
            placeholder="10-digit mobile number"
            hint={
              user.phoneVerifiedAt && values.phone === user.phone
                ? "Verified"
                : "For order and delivery updates. Leave it empty to remove it."
            }
            {...field("phone")}
          />
        ) : (
          <div>
            <p className="block text-sm font-medium">Mobile number</p>
            <p className="mt-1.5 text-sm text-ink-soft">
              {user.phone ? (
                <>
                  {formatPhone(user.phone)}
                  {user.phoneVerifiedAt ? (
                    <span className="ml-2 inline-flex items-center gap-1 rounded-full bg-forest-soft px-2 py-0.5 text-xs font-medium text-forest">
                      <Icon name="check" className="size-3" />
                      Verified
                    </span>
                  ) : null}
                </>
              ) : (
                "Not added."
              )}
            </p>
          </div>
        )}
        {user.googleId ? (
          <p className="text-sm text-ink-soft">
            Connected to Google: you can sign in with the Google account for
            this email.
          </p>
        ) : null}
        <Button type="submit" loading={busy}>
          Save details
        </Button>
      </form>
    </Section>
  );
}

function PasswordSection({ hasPassword, onChanged }) {
  const toast = useToast();
  const [values, setValues] = useState({
    currentPassword: "",
    newPassword: "",
    confirm: "",
  });
  const [errors, setErrors] = useState({});
  const [formError, setFormError] = useState("");
  const [busy, setBusy] = useState(false);

  const field = (name) => ({
    value: values[name],
    error: errors[name],
    onChange: (event) => {
      setValues({ ...values, [name]: event.target.value });
      if (errors[name]) setErrors({ ...errors, [name]: undefined });
    },
  });

  const submit = async (event) => {
    event.preventDefault();
    setFormError("");

    const found = {};
    if (hasPassword && !values.currentPassword)
      found.currentPassword = "Enter your current password";
    if (values.newPassword.length < 8)
      found.newPassword = "Use at least 8 characters";
    else if (hasPassword && values.newPassword === values.currentPassword)
      found.newPassword = "Choose a password different from the current one";
    if (values.confirm !== values.newPassword)
      found.confirm = "The passwords do not match";
    setErrors(found);
    if (Object.keys(found).length) return;

    setBusy(true);
    try {
      const body = hasPassword
        ? {
            currentPassword: values.currentPassword,
            newPassword: values.newPassword,
          }
        : { newPassword: values.newPassword };
      const { data } = await authApi.changePassword(body);
      onChanged(data);
      setValues({ currentPassword: "", newPassword: "", confirm: "" });
      toast.show(
        hasPassword
          ? "Password changed. Other devices are signed out."
          : "Password set",
      );
    } catch (error) {
      const split = splitError(error);
      setErrors(split.fieldErrors);
      setFormError(split.formError);
    } finally {
      setBusy(false);
    }
  };

  return (
    <Section
      title={hasPassword ? "Change password" : "Set a password"}
      description={
        hasPassword
          ? "Changing it signs you out on every other device."
          : "You sign in with a one-time code. Add a password to also sign in with your email."
      }
    >
      <form onSubmit={submit} noValidate className="space-y-5">
        <FormError message={formError} />
        {hasPassword ? (
          <FormField
            id="password-current"
            label="Current password"
            type="password"
            autoComplete="current-password"
            {...field("currentPassword")}
          />
        ) : null}
        <FormField
          id="password-new"
          label="New password"
          type="password"
          autoComplete="new-password"
          hint="At least 8 characters"
          {...field("newPassword")}
        />
        <FormField
          id="password-confirm"
          label="Confirm new password"
          type="password"
          autoComplete="new-password"
          {...field("confirm")}
        />
        <Button type="submit" loading={busy}>
          {hasPassword ? "Change password" : "Set password"}
        </Button>
      </form>
    </Section>
  );
}

/** Pre-ticks "Send order updates on WhatsApp" at checkout. */
function WhatsAppSection({ user, onSaved }) {
  const settings = useSettings();
  const toast = useToast();
  const [busy, setBusy] = useState(false);
  if (!settings.features?.whatsappUpdates) return null;

  const change = async (whatsappUpdates) => {
    setBusy(true);
    try {
      const { data } = await authApi.updateProfile({ whatsappUpdates });
      onSaved(data.user);
      toast.show(
        whatsappUpdates
          ? "WhatsApp updates will be on for new orders"
          : "WhatsApp updates will be off for new orders",
      );
    } catch (error) {
      toast.show(error.message, { tone: "error" });
    } finally {
      setBusy(false);
    }
  };

  return (
    <Section
      title="Order updates on WhatsApp"
      description="Messages when an order is placed, shipped and delivered, to the mobile number of its delivery address. You can also choose for each order."
    >
      <label className="flex cursor-pointer items-center gap-3 text-sm">
        <input
          type="checkbox"
          checked={Boolean(user.whatsappUpdates)}
          disabled={busy}
          onChange={(event) => change(event.target.checked)}
          className="size-4 accent-ink"
        />
        Send me WhatsApp updates for new orders
      </label>
    </Section>
  );
}

/** "You left something in your cart" emails (E50): on unless turned off here or from the email's link. */
function CartRemindersSection({ user, onSaved }) {
  const toast = useToast();
  const [busy, setBusy] = useState(false);
  if (!user.email) return null;

  const change = async (cartReminders) => {
    setBusy(true);
    try {
      const { data } = await authApi.updateProfile({ cartReminders });
      onSaved(data.user);
      toast.show(
        cartReminders
          ? "Cart reminder emails are on"
          : "Cart reminder emails are off",
      );
    } catch (error) {
      toast.show(error.message, { tone: "error" });
    } finally {
      setBusy(false);
    }
  };

  return (
    <Section
      title="Cart reminders"
      description="One email when you leave something in your cart for a few hours."
    >
      <label className="flex cursor-pointer items-center gap-3 text-sm">
        <input
          type="checkbox"
          checked={user.cartReminders !== false}
          disabled={busy}
          onChange={(event) => change(event.target.checked)}
          className="size-4 accent-ink"
        />
        Email me about items left in my cart
      </label>
    </Section>
  );
}

function SessionsSection() {
  const { logoutEverywhere } = useAuth();
  const navigate = useNavigate();
  const [asking, setAsking] = useState(false);

  return (
    <Section
      title="Signed-in devices"
      description="Lost a phone, or signed in on a shared computer? End every session, including this one."
    >
      <Button type="button" variant="outline" onClick={() => setAsking(true)}>
        Sign out of all devices
      </Button>
      <ConfirmDialog
        open={asking}
        title="Sign out of all devices?"
        message="You will be signed out here too, and need to sign in again on each device."
        confirmLabel="Sign out everywhere"
        onConfirm={async () => {
          await logoutEverywhere();
          navigate("/login", { replace: true });
        }}
        onClose={() => setAsking(false)}
      />
    </Section>
  );
}

/**
 * Close the account (customer item 7). Personal details go; order records
 * and invoices stay, as tax law asks. A password account confirms with its
 * password; one without (mobile or Google sign-in) needs a recent sign-in.
 */
function CloseAccountSection({ hasPassword }) {
  const { closeAccount } = useAuth();
  const toast = useToast();
  const navigate = useNavigate();
  const [open, setOpen] = useState(false);
  const [password, setPassword] = useState("");
  const [typed, setTyped] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  const close = () => {
    if (busy) return;
    setOpen(false);
    setPassword("");
    setTyped("");
    setError("");
  };

  const confirm = async (event) => {
    event.preventDefault();
    if (typed.trim().toUpperCase() !== "DELETE")
      return setError("Type DELETE to confirm");
    if (hasPassword && !password) return setError("Enter your password");
    setBusy(true);
    setError("");
    try {
      await closeAccount(hasPassword ? password : undefined);
      toast.show("Your account is closed. Thank you for shopping with us.");
      navigate("/", { replace: true });
    } catch (err) {
      setError(err.fieldErrors?.password || err.message);
      setBusy(false);
    }
  };

  return (
    <Section
      title="Close your account"
      description="Deletes your name, email, mobile number, addresses, wishlist and saved watches. Your orders and their invoices are kept, as tax law asks."
    >
      <Button
        type="button"
        variant="outline"
        className="border-sale/40 text-sale hover:border-sale"
        onClick={() => setOpen(true)}
      >
        Close my account
      </Button>
      <Modal open={open} title="Close your account?" onClose={close}>
        <form onSubmit={confirm} noValidate className="space-y-4">
          <ul className="list-disc space-y-1 pl-5 text-sm text-ink-soft">
            <li>
              You are signed out on every device and cannot sign in to this
              account again.
            </li>
            <li>
              Your reviews stay on the store as a verified buyer, without your
              name.
            </li>
            <li>
              An order still on its way or an open return must finish first.
            </li>
          </ul>
          {hasPassword ? (
            <FormField
              id="close-password"
              label="Your password"
              type="password"
              autoComplete="current-password"
              value={password}
              onChange={(event) => setPassword(event.target.value)}
            />
          ) : (
            <p className="text-sm text-muted">
              For your safety, this works within 15 minutes of signing in. If it
              asks, sign out and sign in again first.
            </p>
          )}
          <FormField
            id="close-confirm"
            label="Type DELETE to confirm"
            autoComplete="off"
            value={typed}
            onChange={(event) => setTyped(event.target.value)}
          />
          <FormError message={error} />
          <div className="flex flex-wrap justify-end gap-2">
            <Button
              type="button"
              variant="outline"
              onClick={close}
              disabled={busy}
            >
              Keep my account
            </Button>
            <Button type="submit" variant="accent" loading={busy}>
              Close my account
            </Button>
          </div>
        </form>
      </Modal>
    </Section>
  );
}

export default function ProfilePage() {
  useDocumentTitle("Profile");
  const { user, setUser, startSession } = useAuth();
  // The fresh profile says whether the account has a password.
  const profile = useQuery({
    queryKey: ["me"],
    queryFn: () => authApi.profile().then((envelope) => envelope.data.user),
  });
  const hasPassword =
    profile.data?.hasPassword ?? user.hasPassword ?? !user.phone;

  const saved = (next) => {
    setUser(next);
    profile.refetch();
  };

  return (
    <div className="space-y-6">
      <h2 className="text-2xl">Profile</h2>
      <PhotoSection user={user} onSaved={saved} />
      <DetailsSection
        key={`${user.name}|${user.email}`}
        user={user}
        hasPassword={hasPassword}
        onSaved={saved}
      />
      <PasswordSection
        hasPassword={hasPassword}
        onChanged={(session) => {
          startSession(session);
          profile.refetch();
        }}
      />
      <WhatsAppSection user={user} onSaved={saved} />
      {isStaff(user) ? null : (
        <CartRemindersSection user={user} onSaved={saved} />
      )}
      <SessionsSection />
      {/* Staff accounts are closed by the owner, not from here. */}
      {isStaff(user) ? null : <CloseAccountSection hasPassword={hasPassword} />}
    </div>
  );
}
