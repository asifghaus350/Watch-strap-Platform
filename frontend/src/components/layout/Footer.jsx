import { useQuery } from "@tanstack/react-query";
import { useLocation } from "react-router-dom";

import { contentApi } from "../../api/endpoints";

import { site } from "../../config/site";
import { useAuth } from "../../context/AuthContext";
import { useStrapTypes } from "../../hooks/queries";
import { useRebornBrands } from "../../hooks/useReborn";
import { useSection } from "../../hooks/useSection";
import { useSettings } from "../../hooks/useSettings";
import Icon from "../common/Icon";
import SiteFooter from "./SiteFooter";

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

/**
 * The footer follows the section (M11): the strap shop's links, or Watch
 * Reborn's (watches, brands). Both are drawn by SiteFooter; help, account
 * and policies are the same in both.
 */
export default function Footer() {
  const settings = useSettings();
  const section = useSection();
  const watches = section === "watches";
  const { pathname } = useLocation();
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
  const whatsappHref = settings.whatsappNumber
    ? `https://wa.me/91${settings.whatsappNumber}?text=${encodeURIComponent(`Hi ${settings.storeName}, I need help with`)}`
    : null;

  // The strap home page already shows the promises and a sign-up as its own sections.
  const onHome = pathname === "/";
  const homeShows = (type) => onHome && (settings.homepageSections || []).some((item) => item.type === type && item.isVisible);

  return (
    <SiteFooter
      variant={watches ? "watches" : "straps"}
      settings={settings}
      makers={makers}
      strapTypes={strapTypes}
      pageLinks={pageLinks}
      isAuthenticated={isAuthenticated}
      social={social}
      whatsappHref={whatsappHref}
      phoneHref={phoneHref}
      EmailText={EmailText}
      showPromises={watches || !homeShows("trust")}
      showNewsletter={watches || !homeShows("newsletter")}
    />
  );
}
