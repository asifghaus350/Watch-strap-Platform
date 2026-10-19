import { useEffect, useRef, useState } from "react";
import { Link } from "react-router-dom";

import { fillAnnouncement, useSettings } from "../../hooks/useSettings";
import { useAuth } from "../../context/AuthContext";
import { useCart } from "../../context/CartContext";
import { useMenu } from "../../hooks/useMenu";
import { useWatchCompare } from "../../hooks/useCompare";
import { SECTIONS, useSection } from "../../hooks/useSection";
import { accountContact } from "../../utils/format";
import AuthModal from "../auth/AuthModal";
import Icon from "../common/Icon";
import MegaMenu from "./MegaMenu";
import MobileMenu from "./MobileMenu";
import SearchBox from "./SearchBox";
import { ThemeToggle } from "./ThemeToggle";

/** An icon that fits what a message is about (delivery, cash on delivery, warranty, returns). */
const announcementIcon = (text) => {
  const words = text.toLowerCase();
  if (/cash|cod\b|upi/.test(words)) return "cash";
  if (/deliver|shipping|dispatch/.test(words)) return "truck";
  if (/warrant|genuine|authori/.test(words)) return "shield";
  if (/return|exchange/.test(words)) return "box";
  return "sparkle";
};

/** "Need help?": contact, FAQs, Track order, and the store's email and phone. */
function HelpMenu() {
  const settings = useSettings();
  const [open, setOpen] = useState(false);
  const box = useRef(null);

  useEffect(() => {
    if (!open) return undefined;
    const onPointer = (event) =>
      !box.current?.contains(event.target) && setOpen(false);
    const onKey = (event) => event.key === "Escape" && setOpen(false);
    document.addEventListener("mousedown", onPointer);
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("mousedown", onPointer);
      document.removeEventListener("keydown", onKey);
    };
  }, [open]);

  const links = [
    ["Contact us", "/contact"],
    ["Help & FAQs", "/faq"],
    ["Track your order", "/track-order"],
  ];

  return (
    <div ref={box} className="relative">
      <button
        type="button"
        onClick={() => setOpen(!open)}
        aria-expanded={open}
        className="flex h-9 items-center gap-1.5 text-xs font-medium text-forest-soft hover:text-white"
      >
        <Icon name="help" className="size-4" />
        Need help?
        <Icon
          name="chevronDown"
          className={`size-3.5 transition-transform ${open ? "rotate-180" : ""}`}
        />
      </button>
      {open ? (
        <div className="theme-follow absolute right-0 top-full z-50 mt-1 w-60 rounded-card border border-line bg-surface p-2 text-sm text-ink shadow-lg">
          {links.map(([label, to]) => (
            <Link
              key={to}
              to={to}
              onClick={() => setOpen(false)}
              className="block rounded-md px-3 py-2 hover:bg-sand"
            >
              {label}
            </Link>
          ))}
          <div className="mt-1 border-t border-line px-3 pb-1 pt-2 text-xs text-muted">
            {settings.supportEmail ? (
              <a
                href={`mailto:${settings.supportEmail}`}
                className="flex items-center gap-2 py-1 hover:text-ink"
              >
                <Icon name="mail" className="size-3.5" />
                {settings.supportEmail}
              </a>
            ) : null}
            {settings.supportPhone ? (
              <a
                href={`tel:${settings.supportPhone}`}
                className="flex items-center gap-2 py-1 hover:text-ink"
              >
                <Icon name="phone" className="size-3.5" />
                {settings.supportPhone}
              </a>
            ) : null}
          </div>
        </div>
      ) : null}
    </div>
  );
}

function AnnouncementBar({ section }) {
  const settings = useSettings();
  const { isVisible } = settings.announcement;
  // A strap promise ("1 year warranty on every strap") reads wrong on watch pages.
  const messages =
    section === "watches"
      ? [
          ...new Set(
            settings.announcement.messages.map((text) =>
              /\bstraps?\b/i.test(text)
                ? "Official brand warranty on every new watch"
                : text,
            ),
          ),
        ]
      : settings.announcement.messages;
  if (!isVisible || !messages.length) return null;

  return (
    <div className="theme-fixed bg-brand text-xs text-forest-soft">
      <div className="container-page relative flex h-9 items-center justify-center">
        <div className="absolute right-4 top-0 hidden border-l border-white/20 pl-5 lg:block">
          <HelpMenu />
        </div>
        <ul className="flex h-9 items-center justify-center overflow-hidden lg:pr-36">
          {messages.map((text, index) => {
            const filled = fillAnnouncement(text, settings);
            return (
              <li
                key={`${index}-${text}`}
                className={`items-center gap-2 ${index > 0 ? "hidden border-l border-white/20 md:flex" : "flex"} px-5 lg:px-7`}
              >
                <Icon
                  name={announcementIcon(filled)}
                  className="size-4 shrink-0 opacity-90"
                />
                {filled}
              </li>
            );
          })}
        </ul>
      </div>
    </div>
  );
}

// Header shortcuts (C40): an icon with a short label under it from tablet
// width up; phones show the icons only (each keeps its accessible name).
const SHORTCUT =
  "relative flex flex-col items-center gap-1 rounded-lg px-2 py-1.5 hover:bg-sand md:min-w-14";
const SHORTCUT_LABEL =
  "hidden text-[11px] font-medium leading-none text-ink-soft md:block";

function Shortcut({ to, icon, label, className = "" }) {
  return (
    <Link to={to} className={`${SHORTCUT} ${className}`} aria-label={label}>
      <Icon name={icon} />
      <span className={SHORTCUT_LABEL} aria-hidden="true">
        {label}
      </span>
    </Link>
  );
}

/**
 * Straps or Watches (M11): the two halves of the store, one site. The
 * header's menu, search and main button follow the one you are in.
 */
function SectionTabs({ section }) {
  return (
    <nav aria-label="Shop" className="border-b border-line bg-paper">
      <div className="container-page flex justify-center py-2.5">
        <ul className="grid w-full max-w-sm grid-cols-2 rounded-full border border-line bg-surface p-1 shadow-sm">
          {Object.entries(SECTIONS).map(([key, { label, home, icon }]) => {
            const active = key === section;
            return (
              <li key={key}>
                <Link
                  to={home}
                  aria-current={active ? "true" : undefined}
                  className={`flex h-10 items-center justify-center gap-2 rounded-full text-sm font-semibold transition-colors ${
                    active
                      ? "bg-brand text-white shadow-md shadow-brand/30"
                      : "text-ink-soft hover:bg-sand hover:text-ink"
                  }`}
                >
                  <Icon name={icon} className="size-[18px]" />
                  {label}
                </Link>
              </li>
            );
          })}
        </ul>
      </div>
    </nav>
  );
}

/** The main button: Find my strap in the strap shop, Compare in Watch Reborn. */
function SectionAction({ section }) {
  const compare = useWatchCompare();
  const classes =
    "mr-2 hidden items-center gap-2 rounded-full bg-brand px-4 py-2.5 text-sm font-medium text-white hover:bg-brand/90 lg:inline-flex";

  if (section === "watches") {
    return (
      <Link to="/reborn/compare" className={classes}>
        <Icon name="layers" className="size-4" />
        Compare{compare.items.length ? ` (${compare.items.length})` : ""}
      </Link>
    );
  }
  return (
    <Link to="/find-my-strap" className={classes}>
      <Icon name="watch" className="size-4" />
      Find my strap
    </Link>
  );
}

const GUEST_LINKS = [
  ["Track my order", "/track-order"],
  ["Wishlist", "/account/wishlist"],
  ["Find My Strap", "/find-my-strap"],
  ["Help & FAQs", "/faq"],
];

const ACCOUNT_LINKS = [
  ["My account", "/account"],
  ["My orders", "/account/orders"],
  ["Wishlist", "/account/wishlist"],
  ["My watches", "/account/watches"],
  ["Addresses", "/account/addresses"],
  ["My requests", "/account/support"],
  ["Profile", "/account/profile"],
];

/** The account menu: sign-in for guests, account links once signed in. */
function AccountLink() {
  const { user, isAuthenticated, isStaff, logout } = useAuth();
  const [open, setOpen] = useState(false);
  const [signingIn, setSigningIn] = useState(false);
  const menu = useRef(null);

  // A click outside the menu or Escape closes it.
  useEffect(() => {
    if (!open) return undefined;
    const onPointer = (event) => {
      if (!menu.current?.contains(event.target)) setOpen(false);
    };
    const onKey = (event) => {
      if (event.key === "Escape") setOpen(false);
    };
    document.addEventListener("mousedown", onPointer);
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("mousedown", onPointer);
      document.removeEventListener("keydown", onKey);
    };
  }, [open]);

  const links = isAuthenticated ? ACCOUNT_LINKS : GUEST_LINKS;

  return (
    <div className="relative" ref={menu}>
      {/* The name includes the visible label (the first name when signed in). */}
      <button
        type="button"
        onClick={() => setOpen(!open)}
        aria-expanded={open}
        className={SHORTCUT}
        aria-label={
          isAuthenticated ? `Account, ${user.name.split(" ")[0]}` : "Account"
        }
      >
        <Icon name="user" />
        <span
          className={`${SHORTCUT_LABEL} max-w-20 truncate`}
          aria-hidden="true"
        >
          {isAuthenticated ? user.name.split(" ")[0] : "Account"}
        </span>
      </button>
      {open ? (
        <div className="absolute right-0 top-full z-50 mt-2 w-64 rounded-card border border-line bg-surface p-2 shadow-lg">
          {isAuthenticated ? (
            <div className="px-3 py-2">
              <p className="truncate text-sm font-medium">{user.name}</p>
              <p className="truncate text-xs text-muted">
                {accountContact(user)}
              </p>
            </div>
          ) : (
            <div className="px-3 pb-3 pt-2">
              <p className="font-display text-lg">Welcome</p>
              <p className="mt-0.5 text-xs text-muted">
                Sign in to see your orders, wishlist and saved addresses.
              </p>
              <button
                type="button"
                onClick={() => {
                  setOpen(false);
                  setSigningIn(true);
                }}
                className="mt-3 w-full rounded-full bg-ink px-4 py-2.5 text-sm font-medium text-paper hover:bg-ink/90"
              >
                Login / Sign up
              </button>
            </div>
          )}
          {isStaff ? (
            <Link
              to="/admin"
              onClick={() => setOpen(false)}
              className="mb-1 block rounded-md bg-brand px-3 py-2 text-sm font-medium text-white hover:bg-brand/90"
            >
              Admin panel
            </Link>
          ) : null}
          <div className="border-t border-line pt-1">
            {links.map(([label, to]) => (
              <Link
                key={to}
                to={to}
                onClick={() => setOpen(false)}
                className="block rounded-md px-3 py-2 text-sm hover:bg-sand"
              >
                {label}
              </Link>
            ))}
          </div>
          {isAuthenticated ? (
            <>
              <div className="my-1 border-t border-line" />
              <button
                type="button"
                onClick={() => {
                  setOpen(false);
                  logout();
                }}
                className="w-full rounded-md px-3 py-2 text-left text-sm hover:bg-sand"
              >
                Sign out
              </button>
            </>
          ) : null}
        </div>
      ) : null}
      <AuthModal open={signingIn} onClose={() => setSigningIn(false)} />
    </div>
  );
}

function CartLink() {
  const { count } = useCart();

  return (
    <Link
      to="/cart"
      className={SHORTCUT}
      aria-label={
        count ? `Cart, ${count} ${count === 1 ? "item" : "items"}` : "Cart"
      }
    >
      <Icon name="bag" />
      <span className={SHORTCUT_LABEL} aria-hidden="true">
        Cart
      </span>
      {count ? (
        <span className="absolute right-0 top-0 flex min-w-5 items-center justify-center rounded-full bg-accent px-1 text-[11px] font-semibold leading-5 text-white md:right-1.5">
          {count > 99 ? "99+" : count}
        </span>
      ) : null}
    </Link>
  );
}

export default function Header() {
  const { storeName } = useSettings();
  const section = useSection();
  const sections = useMenu(section);
  const [mobileOpen, setMobileOpen] = useState(false);

  return (
    <header className="sticky top-0 z-40 bg-surface/95 backdrop-blur">
      <AnnouncementBar section={section} />
      <SectionTabs section={section} />

      <div className="container-page flex h-16 items-center gap-3 lg:h-20 lg:gap-8">
        <button
          type="button"
          onClick={() => setMobileOpen(true)}
          className="-ml-2 rounded-full p-2.5 hover:bg-sand lg:hidden"
          aria-label="Open menu"
        >
          <Icon name="menu" />
        </button>

        <Link
          to={SECTIONS[section].home}
          className="flex shrink-0 flex-col leading-none"
        >
          <span className="font-display text-xl font-semibold tracking-tight lg:text-2xl">
            {storeName}
          </span>
          <span className="mt-1 text-[10px] font-semibold uppercase tracking-[0.22em] text-cognac-dark lg:text-[11px]" aria-hidden={section === 'straps'}>
            {section === "watches" ? "Watch Reborn" : "Premium watch straps"}
          </span>
        </Link>

        <SearchBox
          key={section}
          id="site-search"
          section={section}
          className="hidden flex-1 md:block lg:max-w-xl"
        />

        <div className="ml-auto flex items-center gap-0.5 md:gap-1">
          <SectionAction section={section} />
          <span
            className="mx-1 hidden h-8 w-px bg-line lg:block"
            aria-hidden="true"
          />
          <ThemeToggle />
          <Shortcut
            to="/track-order"
            icon="truck"
            label="Track order"
            className="hidden sm:flex"
          />
          <Shortcut
            to="/account/wishlist"
            icon="heart"
            label="Wishlist"
            className="hidden sm:flex"
          />
          <AccountLink />
          <CartLink />
        </div>
      </div>

      <div className="container-page pb-3 md:hidden">
        <SearchBox key={section} id="site-search-mobile" section={section} />
      </div>

      <MegaMenu sections={sections} />
      <MobileMenu
        open={mobileOpen}
        onClose={() => setMobileOpen(false)}
        sections={sections}
        section={section}
      />
      <div className="border-b border-line" />
    </header>
  );
}
