import { Link } from "react-router-dom";

import { site } from "../../config/site";
import { thumbnail } from "../../utils/images";
import Icon from "../common/Icon";
import NewsletterForm from "../common/NewsletterForm";
import InstallApp from "./InstallApp";
import { ThemeSelect } from "./ThemeToggle";

/**
 * The site footer for both sections: a heading line under each column, an
 * icon before every link, the section's promises in a strip and the
 * newsletter in a card. The strap shop sits on dark charcoal, Watch Reborn
 * on deep green (with an optional photo from Store settings). The links are
 * the store's own data (settings, catalogue, brands, published pages).
 */

// Help pages about straps (fitting, leather care) stay out of the watch footer.
const STRAP_TOPIC = /strap|leather|suede|band/i;

const LOOKS = {
  straps: {
    background: "bg-[#1a1815]",
    glow: "bg-[radial-gradient(ellipse_at_top_left,rgba(150,85,42,0.22),transparent_55%)]",
    photoLayer: "",
    promises: () => site.trustBlocks,
    promiseIcons: ["shield", "truck", "check"],
    promiseTitle: "Why shop with us",
    promiseId: "footer-trust-heading",
    newsletter: "Get new straps and offers, once a month",
  },
  watches: {
    background: "bg-[#14211a]",
    glow: "bg-[radial-gradient(ellipse_at_top_left,rgba(64,104,80,0.45),transparent_55%)]",
    photoLayer: "from-[#14211a]/75 via-[#14211a]/90 to-[#14211a]/95",
    promises: () => site.watchTrustBlocks,
    promiseIcons: ["shield", "eye", "strap"],
    promiseTitle: "Why buy your watch here",
    promiseId: "watch-trust-heading",
    newsletter: "New arrivals and vintage finds, once a month",
  },
};

const linkClass =
  "group inline-flex items-center gap-3 text-sm text-sand/80 transition hover:text-white";

function Heading({ children }) {
  return (
    <h3 className="font-sans text-xs font-semibold uppercase tracking-[0.2em] text-white">
      {children}
      <span
        aria-hidden="true"
        className="mt-2.5 block h-0.5 w-7 rounded-full bg-cognac-soft/70"
      />
    </h3>
  );
}

/** The icon before a link, in a fixed box so every label lines up. */
function LinkIcon({ name }) {
  return (
    <span className="flex size-5 shrink-0 items-center justify-center text-sand/60 transition group-hover:text-white">
      <Icon name={name} className="size-[18px]" />
    </span>
  );
}

function IconLinks({ links }) {
  return (
    <ul className="space-y-3">
      {links.map((link) => (
        <li key={link.to}>
          <Link to={link.to} className={linkClass}>
            <LinkIcon name={link.icon} />
            <span className="xl:whitespace-nowrap">{link.label}</span>
          </Link>
        </li>
      ))}
    </ul>
  );
}

/** A brand: its logo when the admin added one, else its initial. */
function BrandLinks({ makers }) {
  return (
    <ul className="space-y-3">
      {makers.map((maker) => (
        <li key={maker._id}>
          <Link to={`/reborn/brand/${maker.slug}`} className={linkClass}>
            <span className="flex size-5 shrink-0 items-center justify-center overflow-hidden rounded-sm">
              {maker.logo ? (
                <img
                  src={thumbnail(maker.logo)}
                  alt=""
                  className="size-full object-contain"
                />
              ) : (
                <span
                  aria-hidden="true"
                  className="font-sans text-base font-extrabold leading-none text-white"
                >
                  {maker.name.charAt(0)}
                </span>
              )}
            </span>
            {maker.name}
          </Link>
        </li>
      ))}
    </ul>
  );
}

function GroupLabel({ children }) {
  return (
    <p className="mb-3 text-[11px] font-semibold uppercase tracking-[0.18em] text-sand/60">
      {children}
    </p>
  );
}

/** A column with a divider on its left on wide screens (five columns from 1280px). */
function Column({ title, children, className = "" }) {
  return (
    <div className={`xl:border-l xl:border-white/10 xl:pl-7 ${className}`}>
      <Heading>{title}</Heading>
      <div className="mt-5">{children}</div>
    </div>
  );
}

const ABOUT_ICONS = [
  [/about/i, "users"],
  [/fit|guide/i, "sparkle"],
  [/care|leather|suede/i, "heart"],
  [/return/i, "box"],
  [/warrant/i, "shield"],
  [/ship|deliver/i, "truck"],
];
const iconForPage = (label) =>
  ABOUT_ICONS.find(([pattern]) => pattern.test(label))?.[1] || "link";

/**
 * @param {"straps" | "watches"} variant
 * @param {boolean} showPromises / showNewsletter: off on the strap home page,
 *   which already shows them as its own sections
 */
export default function SiteFooter({
  variant,
  settings,
  makers = [],
  strapTypes = [],
  pageLinks,
  isAuthenticated,
  social,
  whatsappHref,
  phoneHref,
  EmailText,
  showPromises = true,
  showNewsletter = true,
}) {
  const watches = variant === "watches";
  const look = LOOKS[variant];
  const authorised = makers.filter((maker) => maker.isAuthorised);
  const vintageMakers = makers.filter((maker) => !maker.isAuthorised);
  const policies = pageLinks("policy");

  return (
    <footer className={`theme-fixed relative overflow-hidden ${look.background} text-sand`}>
      {/* The admin's photo (Store settings), under a green layer that keeps the links readable. */}
      {watches && settings.rebornFooterImage ? (
        <>
          <img
            src={settings.rebornFooterImage}
            alt=""
            loading="lazy"
            className="pointer-events-none absolute inset-0 size-full object-cover object-left"
          />
          <span
            aria-hidden="true"
            className={`pointer-events-none absolute inset-0 bg-gradient-to-r ${look.photoLayer}`}
          />
        </>
      ) : null}
      {/* A soft light from the top left, so the colour is not flat. */}
      <span aria-hidden="true" className={`pointer-events-none absolute inset-0 ${look.glow}`} />

      <div className="container-page relative grid grid-cols-2 gap-x-6 gap-y-10 py-14 md:grid-cols-3 xl:grid-cols-[1.25fr_1fr_1.15fr_1.5fr_1.1fr] xl:gap-x-7">
        <div className="col-span-2 md:col-span-3 xl:col-span-1">
          <p className="font-display text-3xl text-white">{settings.storeName}</p>
          <p className="mt-2 flex items-center gap-3 whitespace-nowrap text-[11px] font-semibold uppercase tracking-[0.22em] text-cognac-soft">
            <span aria-hidden="true" className="h-px w-6 bg-cognac-soft/60" />
            {watches ? "Watch Reborn" : "Premium watch straps"}
            <span aria-hidden="true" className="h-px w-6 bg-cognac-soft/60" />
          </p>
          {watches || settings.tagline ? (
            <p className="mt-4 max-w-xs text-sm leading-relaxed text-sand/75">
              {watches
                ? "New watches from brands we are an authorised dealer for, and vintage pieces with an honest report."
                : settings.tagline}
            </p>
          ) : null}
          {social.length || whatsappHref ? (
            <ul className="mt-5 flex flex-wrap gap-2.5" aria-label="Follow us">
              {social.map(([key, label]) => (
                <li key={key}>
                  <a
                    href={settings.social[key]}
                    target="_blank"
                    rel="noreferrer"
                    aria-label={`${settings.storeName} on ${label}`}
                    className="flex size-10 items-center justify-center rounded-full bg-white/10 text-sand transition hover:bg-white hover:text-ink"
                  >
                    <Icon name={key} className="size-[18px]" />
                  </a>
                </li>
              ))}
              {whatsappHref ? (
                <li>
                  <a
                    href={whatsappHref}
                    target="_blank"
                    rel="noreferrer"
                    aria-label="Chat with us on WhatsApp"
                    className="flex size-10 items-center justify-center rounded-full bg-white/10 text-sand transition hover:bg-[#25D366] hover:text-white"
                  >
                    <Icon name="whatsapp" className="size-[18px]" />
                  </a>
                </li>
              ) : null}
            </ul>
          ) : null}
          {/* Watch Reborn: every watch knows its lug width. Straps: the core feature. */}
          <Link
            to="/find-my-strap"
            className="mt-6 inline-flex items-center gap-2 whitespace-nowrap rounded-full border border-white/20 px-4 py-2 text-sm text-white transition hover:border-white/60 hover:bg-white/5"
          >
            <Icon name={watches ? "strap" : "watch"} className="size-4" />
            {watches ? "Find a matching strap" : "Find my strap"}
            <Icon name="arrowRight" className="size-4" />
          </Link>
        </div>

        {watches ? (
          <>
        <Column title="Shop watches" className="order-1 md:order-none">
          <IconLinks
            links={[
              { label: "All watches", to: "/reborn/watches", icon: "grid" },
              { label: "New watches", to: "/reborn/new", icon: "sparkle" },
              { label: "Vintage watches", to: "/reborn/vintage", icon: "clock" },
              { label: "Men", to: "/reborn/watches?gender=men", icon: "user" },
              { label: "Women", to: "/reborn/watches?gender=women", icon: "user" },
              { label: "Automatic", to: "/reborn/watches?movement=automatic", icon: "settings" },
              { label: "Under ₹5,000", to: "/reborn/watches?price=under-2000,2000-5000", icon: "tag" },
              { label: "Compare watches", to: "/reborn/compare", icon: "layers" },
            ]}
          />
        </Column>

        <Column title="Brands" className="order-3 col-span-2 sm:col-span-1 md:order-none">
          <div className="grid grid-cols-2 gap-6">
            <div>
              <GroupLabel>New</GroupLabel>
              <BrandLinks makers={authorised} />
            </div>
            {vintageMakers.length ? (
              <div>
                <GroupLabel>Vintage</GroupLabel>
                <BrandLinks makers={vintageMakers} />
              </div>
            ) : null}
          </div>
        </Column>

          </>
        ) : (
          <>
        <Column title="Shop" className="order-1 md:order-none">
          <IconLinks
            links={[
              { label: "All straps", to: "/shop", icon: "grid" },
              { label: "Strap sets", to: "/sets", icon: "layers" },
              ...strapTypes.map((category) => ({
                label: category.name,
                to: `/shop?category=${category.slug}`,
                icon: "strap",
              })),
              { label: "Sale", to: "/shop?onSale=true", icon: "tag" },
            ]}
          />
        </Column>

        <Column title="Find your fit" className="order-3 col-span-2 sm:col-span-1 md:order-none">
          <IconLinks
            links={[
              { label: "Find my strap", to: "/find-my-strap", icon: "search" },
              { label: "Straps by watch", to: "/watches", icon: "watch" },
              { label: "Lug width guide", to: "/lug-width-guide", icon: "sparkle" },
              { label: "Apple Watch straps", to: "/watches/apple", icon: "watch" },
              { label: "20mm straps", to: "/shop?lugWidth=20mm", icon: "strap" },
              { label: "22mm straps", to: "/shop?lugWidth=22mm", icon: "strap" },
            ]}
          />
        </Column>

          </>
        )}

        <Column title="Contact us" className="order-3 col-span-2 sm:col-span-1 md:order-none">
          <ul className="space-y-3 text-sm">
            {phoneHref ? (
              <li>
                <a href={phoneHref} className={linkClass}>
                  <LinkIcon name="phone" />
                  {settings.supportPhone}
                </a>
              </li>
            ) : null}
            <li>
              <a
                href={`mailto:${settings.supportEmail}`}
                className={`${linkClass} [overflow-wrap:anywhere]`}
              >
                <LinkIcon name="mail" />
                {/* One line where the column is wide enough; phones may break it after the @. */}
                <span className="xl:whitespace-nowrap">
                  <EmailText email={settings.supportEmail} />
                </span>
              </a>
            </li>
            {settings.businessHours || settings.supportHours ? (
              <li className="flex items-start gap-3 text-sand/65">
                <LinkIcon name="clock" />
                <span>
                  {settings.businessHours ? <span className="block">{settings.businessHours}</span> : null}
                  {/* How fast we answer reads as a note under the hours, not part of them. */}
                  {settings.supportHours ? (
                    <span className={`block text-xs text-sand/50 ${settings.businessHours ? "mt-1.5" : ""}`}>{settings.supportHours}</span>
                  ) : null}
                </span>
              </li>
            ) : null}
          </ul>
          <div className="mt-3">
            <IconLinks
              links={[
                { label: "Help & FAQs", to: "/faq", icon: "help" },
                { label: "Track my order", to: "/track-order", icon: "box" },
                { label: "Send us a message", to: "/contact", icon: "edit" },
                {
                  label: isAuthenticated ? "My account" : "Sign in",
                  to: isAuthenticated ? "/account" : "/login",
                  icon: "user",
                },
              ]}
            />
          </div>
        </Column>

        <Column title="About" className="order-2 md:order-none">
          <IconLinks
            links={[
              watches
                ? { label: "Shop straps", to: "/", icon: "bag" }
                : { label: "Shop watches", to: "/reborn", icon: "watch" },
              ...pageLinks("help")
                .filter((link) => !watches || !STRAP_TOPIC.test(link.label))
                .map((link) => ({ ...link, icon: iconForPage(link.label) })),
              // A watch buyer asks about warranty and returns first.
              ...(watches ? policies.filter((link) => /warranty|return/i.test(link.label)) : []).map((link) => ({
                ...link,
                icon: iconForPage(link.label),
              })),
              { label: "Journal", to: "/blog", icon: "edit" },
              { label: "Customer gallery", to: "/gallery", icon: "grid" },
            ]}
          />
        </Column>
      </div>

      {/* The section's promises. */}
      {showPromises ? (
      <section
        aria-labelledby={look.promiseId}
        className="relative border-t border-white/10"
      >
        <h2 id={look.promiseId} className="sr-only">
          {look.promiseTitle}
        </h2>
        <div className="container-page grid gap-6 py-7 sm:grid-cols-3 sm:gap-0">
          {look.promises().map((block, index) => (
            <div
              key={block.title}
              className={`flex items-start gap-4 ${index ? "sm:border-l sm:border-white/10 sm:pl-6" : ""} sm:pr-6`}
            >
              <span className="flex size-11 shrink-0 items-center justify-center rounded-full border border-white/15 text-cognac-soft">
                <Icon name={look.promiseIcons[index]} />
              </span>
              <div>
                <h3 className="font-sans text-sm font-semibold text-white">{block.title}</h3>
                <p className="mt-1 text-sm text-sand/70">{block.text}</p>
              </div>
            </div>
          ))}
        </div>
      </section>
      ) : null}

      {showNewsletter ? (
      <div className={`container-page relative pb-8 ${showPromises ? "" : "border-t border-white/10 pt-8"}`}>
        <div className="flex flex-col gap-5 rounded-card border border-white/10 bg-white/[0.04] p-5 sm:p-7 md:flex-row md:items-center md:justify-between">
          <div className="flex items-start gap-4">
            <span className="hidden size-14 shrink-0 items-center justify-center rounded-full bg-white/10 text-white sm:flex">
              <Icon name="mail" className="size-6" />
            </span>
            <div>
              <p className="font-display text-2xl text-white">{look.newsletter}</p>
              <p className="mt-1 text-sm text-sand/70">
                No spam. Leave any time with the link in every email.
              </p>
            </div>
          </div>
          <div className="w-full md:max-w-md">
            <NewsletterForm id="footer-newsletter-email" source="footer" compact />
          </div>
        </div>
      </div>
      ) : null}

      <div className="relative border-t border-white/10">
        <div className="container-page flex flex-col gap-4 py-5 text-xs text-sand/65 xl:flex-row xl:items-center xl:justify-between">
          <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:gap-5">
            <p>
              © {new Date().getFullYear()} {settings.storeName} · Prices in INR,
              inclusive of taxes
            </p>
            <ThemeSelect />
            <InstallApp />
          </div>
          {policies.length ? (
            <ul className="flex flex-wrap gap-x-4 gap-y-2 xl:gap-x-0" aria-label="Policies">
              {policies.map((link, index) => (
                <li
                  key={link.to}
                  // Dividers only on one line (wide screens); wrapped lines would start with one.
                  className={index ? "xl:ml-4 xl:border-l xl:border-white/15 xl:pl-4" : ""}
                >
                  <Link to={link.to} className="hover:text-white">
                    {link.label}
                  </Link>
                </li>
              ))}
            </ul>
          ) : null}
        </div>
      </div>
    </footer>
  );
}
