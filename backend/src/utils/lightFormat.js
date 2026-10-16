/**
 * The storefront's light text format (see frontend RichText.jsx), turned
 * into email HTML and plain text for newsletters. Same rules: "## " and
 * "### " headings, "- " and "1. " lists, **bold**, *italic*, [text](link)
 * and "![caption](image)" on a line of its own. Everything is escaped
 * first, and only https, http, mailto and internal links are kept.
 */
const escapeHtml = (value) =>
  String(value).replace(/[&<>"']/g, (char) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[char]);

const IMAGE_LINE = /^!\[([^\]]*)\]\(([^)\s]+)\)$/;

/** A link the email may carry: absolute web or mailto, or a store path made absolute. */
const safeHref = (href, absolute) => {
  if (/^https?:\/\//i.test(href) || /^mailto:/i.test(href)) return href;
  if (/^\/(?!\/)/.test(href)) return absolute(href);
  return null;
};

const inlineHtml = (text, absolute) =>
  escapeHtml(text)
    .replace(/\*\*(.+?)\*\*/g, "<strong>$1</strong>")
    .replace(/(^|[^*])\*(?!\s)(.+?)\*(?!\*)/g, "$1<em>$2</em>")
    .replace(/\[([^\]]+)\]\(([^)\s]+)\)/g, (match, label, href) => {
      const safe = safeHref(href.replace(/&amp;/g, "&"), absolute);
      return safe ? `<a href="${escapeHtml(safe)}" style="color:#1d1b18">${label}</a>` : label;
    });

const inlineText = (text, absolute) =>
  text
    .replace(/\*\*(.+?)\*\*/g, "$1")
    .replace(/(^|[^*])\*(?!\s)(.+?)\*(?!\*)/g, "$1$2")
    .replace(/\[([^\]]+)\]\(([^)\s]+)\)/g, (match, label, href) => {
      const safe = safeHref(href, absolute);
      return safe ? `${label} (${safe})` : label;
    });

/** Splits the text into blocks: paragraphs, headings, lists and images. */
const blocksOf = (text) => {
  const blocks = [];
  let paragraph = [];
  let list = null;
  const closeParagraph = () => {
    if (paragraph.length) blocks.push({ type: "p", text: paragraph.join(" ") });
    paragraph = [];
  };
  const closeList = () => {
    if (list) blocks.push(list);
    list = null;
  };

  for (const raw of String(text || "").split(/\r?\n/)) {
    const line = raw.trim();
    const heading = /^(#{2,3})\s+(.*)$/.exec(line);
    const bullet = /^[-*]\s+(.*)$/.exec(line);
    const numbered = /^\d+\.\s+(.*)$/.exec(line);
    const image = IMAGE_LINE.exec(line);
    if (!line) {
      closeParagraph();
      closeList();
    } else if (image) {
      closeParagraph();
      closeList();
      if (/^https?:\/\//i.test(image[2])) blocks.push({ type: "img", alt: image[1], src: image[2] });
    } else if (heading) {
      closeParagraph();
      closeList();
      blocks.push({ type: heading[1].length === 2 ? "h2" : "h3", text: heading[2] });
    } else if (bullet || numbered) {
      closeParagraph();
      const type = bullet ? "ul" : "ol";
      if (list?.type !== type) {
        closeList();
        list = { type, items: [] };
      }
      list.items.push((bullet || numbered)[1]);
    } else {
      closeList();
      paragraph.push(line);
    }
  }
  closeParagraph();
  closeList();
  return blocks;
};

const P = 'style="margin:0 0 14px;font-size:15px;line-height:23px;color:#4a4540"';

/** @param {(path: string) => string} absolute turns "/shop" into the store's full address */
const toEmailHtml = (text, absolute) =>
  blocksOf(text)
    .map((block) => {
      switch (block.type) {
        case "h2":
          return `<h2 style="margin:22px 0 10px;font-family:Georgia,serif;font-size:20px;color:#1d1b18">${inlineHtml(block.text, absolute)}</h2>`;
        case "h3":
          return `<h3 style="margin:18px 0 8px;font-size:16px;color:#1d1b18">${inlineHtml(block.text, absolute)}</h3>`;
        case "ul":
        case "ol":
          return `<${block.type} style="margin:0 0 14px;padding-left:22px;font-size:15px;line-height:23px;color:#4a4540">${block.items
            .map((item) => `<li>${inlineHtml(item, absolute)}</li>`)
            .join("")}</${block.type}>`;
        case "img":
          return `<p style="margin:0 0 14px"><img src="${escapeHtml(block.src)}" alt="${escapeHtml(block.alt)}" width="456" style="max-width:100%;height:auto;border-radius:8px"></p>`;
        default:
          return `<p ${P}>${inlineHtml(block.text, absolute)}</p>`;
      }
    })
    .join("\n");

const toPlainText = (text, absolute) =>
  blocksOf(text)
    .map((block) => {
      if (block.type === "ul") return block.items.map((item) => `- ${inlineText(item, absolute)}`).join("\n");
      if (block.type === "ol") return block.items.map((item, index) => `${index + 1}. ${inlineText(item, absolute)}`).join("\n");
      if (block.type === "img") return block.alt ? `[${block.alt}]` : "";
      if (block.type === "h2") return inlineText(block.text, absolute).toUpperCase();
      return inlineText(block.text, absolute);
    })
    .filter(Boolean)
    .join("\n\n");

module.exports = { toEmailHtml, toPlainText, escapeHtml };
