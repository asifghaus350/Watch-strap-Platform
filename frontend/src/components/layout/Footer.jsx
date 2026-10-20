import { useQuery } from "@tanstack/react-query";
import { Link, useLocation } from "react-router-dom";

import { contentApi } from "../../api/endpoints";

import { site } from "../../config/site";
import { useAuth } from "../../context/AuthContext";
import { useStrapTypes } from "../../hooks/queries";
import { useRebornBrands } from "../../hooks/useReborn";
import { useSection } from "../../hooks/useSection";
import { useSettings } from "../../hooks/useSettings";
import Icon from "../common/Icon";
import NewsletterForm from "../common/NewsletterForm";
import InstallApp from "./InstallApp";
import { ThemeSelect } from "./ThemeToggle";

const TRUST_ICONS = ["shield", "truck", "check"];
const WATCH_TRUST_ICONS = ["shield", "eye", "strap"];

/** The store's promises: the strap ones, or Watch Reborn's (`watches`). */
export function TrustBlocks({ title = "Why shop with us", watches = false }) {
  const blocks = watches ? site.watchTrustBlocks : site.trustBlocks;
  const icons = watches ? WATCH_TRUST_ICONS : TRUST_ICONS;
  const headingId = watches ? "watch-trust-heading" : "trust-heading";
  return (
    <section className="bg-brand text-white" aria-labelledby={headingId}>
      <h2 id={headingId} className="sr-only">
        {title}
      </h2>
      <div className="container-page grid gap-8 py-12 sm:grid-cols-3">
        {blocks.map((block, index) => (
          <div key={block.title} className="flex gap-4">
            <span className="flex size-11 shrink-0 items-center justify-center rounded-full bg-white/10">
              <Icon name={icons[index]} />
            </span>
            <div>
              <h3 className="font-sans text-base font-semibold">
                {block.title}
              </h3>
              <p className="mt-1 text-sm text-forest-soft">{block.text}</p>
            </div>
          </div>
        ))}
      </div>
    </section>
  );
}

const SOCIAL = [
  ["facebook", "Facebook"],
  ["instagram", "Instagram"],
  ["x", "X"],
  ["youtube", "YouTube"],
];

const linkClass = "text-sm text-sand/75 hover:text-white";

/**
 * An email address that, when the column is too narrow, wraps after the
 * "@" ("name@" / "domain.com") instead of splitting a word.
 */
function EmailText({ email }) {
  const at = email.indexOf("@");
  if (at < 0) return email;
  return (
    <span>
      {email.slice(0, at + 1)}
      <wbr />
      {email.slice(at + 1)}
    </span>
  );
}

// On phones the two short link lists sit side by side first, then the wide ones.
const PHONE_ORDER = { shop: "order-1", about: "order-2", wide: "order-3" };

function Column({ title, children, wide = false, slot }) {
  return (
    // Phones show two short columns side by side; `wide` ones take the full row.
    <div
      className={`${wide ? "col-span-2 sm:col-span-1" : ""} ${PHONE_ORDER[slot || (wide ? "wide" : "")] || ""} md:order-none`}
    >
      <h3 className="font-sans text-sm font-semibold uppercase tracking-wider text-white">
        {title}
      </h3>
      <div className="mt-4">{children}</div>
    </div>
  );
}

/** A small grey label over a group of links ("New", "Vintage"). */
function GroupLabel({ children }) {
  return (
    <p className="mb-2.5 text-[11px] font-semibold uppercase tracking-[0.18em] text-sand/60">
      {children}
    </p>
  );
}

// Help pages about straps (fitting, leather care) stay out of the Watch Reborn footer.
const STRAP_TOPIC = /strap|leather|suede|band/i;

function LinkList({ links }) {
  return (
    <ul className="space-y-2.5">
      {links.map((link) => (
        <li key={link.to}>
          <Link to={link.to} className={linkClass}>
            {link.label}
          </Link>
        </li>
      ))}
    </ul>
  );
}

/**
 * The footer follows the section (M11): the strap shop's links, or Watch
 * Reborn's (watches, brands, its promises above it). Help, account and
 * policies are the same in both.
 */
export default function Footer() {
  const settings = useSettings();
  const section = useSection();
  const watches = section === "watches";
  // The strap home page has its own big sign-up; one is enough there.
  const homeHasSignUp =
    useLocation().pathname === "/" &&
    (settings.homepageSections || []).some(
      (item) => item.type === "newsletter" && item.isVisible,
    );
  const social = SOCIAL.filter(([key]) => settings.social?.[key]);
  const { data: strapTypes = [] } = useStrapTypes();
  const { data: makers = [] } = useRebornBrands({ enabled: watches });
  const { isAuthenticated } = useAuth();
  // Published pages: help pages join About, policies the bottom bar.
  const { data: pages = [] } = useQuery({
    queryKey: ["pages"],
    queryFn: () => contentApi.pages().then((envelope) => envelope.data),
    staleTime: 5 * 60 * 1000,
  });
  const pageLinks = (placement) =>
    pages
      .filter((page) => page.placement === placement)
      .map((page) => ({ label: page.title, to: `/pages/${page.slug}` }));

  const phoneHref = settings.supportPhone
    ? `tel:${settings.supportPhone.replace(/[^+\d]/g, "")}`
    : null;
  const followUs = social.length > 0 || Boolean(settings.whatsappNumber);
  const authorised = makers.filter((maker) => maker.isAuthorised);
  const vintageMakers = makers.filter((maker) => !maker.isAuthorised);
  const brandLink = (maker) => ({ label: maker.name, to: `/reborn/brand/${maker.slug}` });
  const whatsappHref = settings.whatsappNumber
    ? `https://wa.me/91${settings.whatsappNumber}?text=${encodeURIComponent(`Hi ${settings.storeName}, I need help with`)}`
    : null;

  return (
    <>
      {watches ? <TrustBlocks title="Why buy your watch here" watches /> : null}
      <footer className="theme-fixed bg-ink text-sand">
        <div
          className={`container-page grid grid-cols-2 gap-x-6 gap-y-10 py-14 md:grid-cols-3 lg:gap-8 ${
            followUs
              ? "lg:grid-cols-[1.3fr_1fr_1.25fr_1.4fr_1fr_1fr]"
              : "lg:grid-cols-[1.3fr_1fr_1.25fr_1.4fr_1fr]"
          }`}
        >
          <div className="col-span-2 md:col-span-3 lg:col-span-1">
            <p className="font-display text-2xl text-white">
              {settings.storeName}
            </p>
            {watches ? (
              <>
                <p className="mt-1 text-[11px] font-semibold uppercase tracking-[0.22em] text-cognac-soft">
                  Watch Reborn
                </p>
                <p className="mt-3 max-w-xs text-sm text-sand/70">
                  New watches from brands we are an authorised dealer for, and
                  vintage pieces with an honest report.
                </p>
                {/* Every watch knows its lug width: the strap shop is one step away. */}
                <Link
                  to="/find-my-strap"
                  className="mt-5 inline-flex items-center gap-2 whitespace-nowrap rounded-full border border-white/20 px-4 py-2 text-sm text-white transition hover:border-white/60 hover:bg-white/5"
                >
                  <Icon name="strap" className="size-4" />
                  Find a matching strap
                  <Icon name="arrowRight" className="size-4" />
                </Link>
              </>
            ) : settings.tagline ? (
              <p className="mt-3 max-w-xs text-sm text-sand/70">
                {settings.tagline}
              </p>
            ) : null}
          </div>

          {watches ? (
            <>
              <Column title="Shop watches" slot="shop">
                <LinkList
                  links={[
                    { label: "All watches", to: "/reborn/watches" },
                    { label: "New watches", to: "/reborn/new" },
                    { label: "Vintage watches", to: "/reborn/vintage" },
                    { label: "Men", to: "/reborn/watches?gender=men" },
                    { label: "Women", to: "/reborn/watches?gender=women" },
                    {
                      label: "Automatic",
                      to: "/reborn/watches?movement=automatic",
                    },
                    {
                      label: "Under ₹5,000",
                      to: "/reborn/watches?price=under-2000,2000-5000",
                    },
                    { label: "Compare watches", to: "/reborn/compare" },
                  ]}
                />
              </Column>

              <Column title="Brands" wide>
                <div className="grid grid-cols-2 gap-6">
                  <div>
                    <GroupLabel>New</GroupLabel>
                    <LinkList links={authorised.map(brandLink)} />
                  </div>
                  {vintageMakers.length ? (
                    <div>
                      <GroupLabel>Vintage</GroupLabel>
                      <LinkList links={vintageMakers.map(brandLink)} />
                    </div>
                  ) : null}
                </div>
              </Column>
            </>
          ) : (
            <>
              <Column title="Shop" slot="shop">
                <LinkList
                  links={[
                    { label: "All straps", to: "/shop" },
                    { label: "Strap sets", to: "/sets" },
                    ...strapTypes.map((category) => ({
                      label: category.name,
                      to: `/shop?category=${category.slug}`,
                    })),
                    { label: "Sale", to: "/shop?onSale=true" },
                  ]}
                />
              </Column>

              <Column title="Find your fit" slot="about">
                <LinkList
                  links={[
                    { label: "Find my strap", to: "/find-my-strap" },
                    { label: "Straps by watch", to: "/watches" },
                    { label: "Lug width guide", to: "/lug-width-guide" },
                    { label: "Apple Watch straps", to: "/watches/apple" },
                    { label: "20mm straps", to: "/shop?lugWidth=20mm" },
                    { label: "22mm straps", to: "/shop?lugWidth=22mm" },
                  ]}
                />
              </Column>
            </>
          )}

          <Column title="Contact us" wide>
            <ul className="space-y-2.5 text-sm">
              {phoneHref ? (
                <li>
                  <a
                    href={phoneHref}
                    className="inline-flex items-center gap-2 text-sand/75 hover:text-white"
                  >
                    <Icon name="phone" className="size-4 shrink-0" />
                    {settings.supportPhone}
                  </a>
                </li>
              ) : null}
              <li>
                <a
                  href={`mailto:${settings.supportEmail}`}
                  className="inline-flex items-start gap-2 [overflow-wrap:anywhere] text-sand/75 hover:text-white"
                >
                  <Icon name="mail" className="mt-0.5 size-4 shrink-0" />
                  <EmailText email={settings.supportEmail} />
                </a>
              </li>
              {settings.businessHours || settings.supportHours ? (
                <li className="flex items-start gap-2 text-sand/60">
                  <Icon name="clock" className="mt-0.5 size-4 shrink-0" />
                  <span>
                    {settings.businessHours}
                    {settings.businessHours && settings.supportHours ? <br /> : null}
                    {settings.supportHours}
                  </span>
                </li>
              ) : null}
              <li className="pt-1">
                <Link to="/faq" className={linkClass}>
                  Help &amp; FAQs
                </Link>
              </li>
              <li>
                <Link to="/track-order" className={linkClass}>
                  Track my order
                </Link>
              </li>
              <li>
                <Link to="/contact" className={linkClass}>
                  Send us a message
                </Link>
              </li>
              <li>
                <Link
                  to={isAuthenticated ? "/account" : "/login"}
                  className={linkClass}
                >
                  {isAuthenticated ? "My account" : "Sign in"}
                </Link>
              </li>
            </ul>
          </Column>

          <Column title="About" slot="about">
            <LinkList
              links={[
                ...(watches
                  ? [{ label: "Shop straps", to: "/" }]
                  : [{ label: "Shop watches", to: "/reborn" }]),
                ...(watches
                  ? pageLinks("help").filter((link) => !STRAP_TOPIC.test(link.label))
                  : pageLinks("help")),
                // A watch buyer asks about warranty and returns first.
                ...(watches
                  ? pageLinks("policy").filter((link) => /warranty|return/i.test(link.label))
                  : []),
                { label: "Journal", to: "/blog" },
                { label: "Customer gallery", to: "/gallery" },
              ]}
            />
          </Column>

          {followUs ? (
            <Column title="Follow us" wide>
              {social.length ? (
                <ul className="flex flex-wrap gap-2" aria-label="Follow us">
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
                </ul>
              ) : null}
              {whatsappHref ? (
                <a
                  href={whatsappHref}
                  target="_blank"
                  rel="noreferrer"
                  className={`${social.length ? "mt-5" : ""} inline-flex items-center gap-2 text-sm font-medium text-white hover:underline`}
                >
                  <span className="flex size-8 items-center justify-center rounded-full bg-[#25D366] text-white">
                    <Icon name="whatsapp" className="size-[18px]" />
                  </span>
                  Chat with us on WhatsApp
                </a>
              ) : null}
            </Column>
          ) : null}
        </div>

        {homeHasSignUp ? null : (
        <div className="border-t border-white/10">
          <div className="container-page grid grid-cols-1 gap-4 py-8 md:grid-cols-[1fr_minmax(0,26rem)] md:items-center">
            <div>
              <p className="font-medium text-white">
                {watches
                  ? "New arrivals and vintage finds, once a month"
                  : "Get new straps and offers, once a month"}
              </p>
              <p className="mt-1 text-sm text-sand/60">
                No spam. Leave any time with the link in every email.
              </p>
            </div>
            <NewsletterForm
              id="footer-newsletter-email"
              source="footer"
              compact
            />
          </div>
        </div>
        )}

        <div className="border-t border-white/10">
          <div className="container-page flex flex-col gap-3 py-5 text-xs text-sand/60 sm:flex-row sm:items-center sm:justify-between">
            <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:gap-5">
              <p>
                © {new Date().getFullYear()} {settings.storeName} · Prices in
                INR, inclusive of taxes
              </p>
              <ThemeSelect />
              <InstallApp />
            </div>
            {pageLinks("policy").length ? (
              <ul
                className="flex flex-wrap gap-x-5 gap-y-2"
                aria-label="Policies"
              >
                {pageLinks("policy").map((link) => (
                  <li key={link.to}>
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
    </>
  );
}
