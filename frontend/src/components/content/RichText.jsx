import { Fragment } from 'react'
import { Link } from 'react-router-dom'

import { fillPlaceholders } from '../../utils/content'

/**
 * Renders the light formatting used by pages, blog posts and FAQ answers,
 * as React elements (never raw HTML, so content cannot inject scripts):
 *
 *   ## Heading           ### Smaller heading
 *   - item               1. numbered item
 *   **bold**  *italic*   [text](/internal/path or https://… or mailto:…)
 *   ![caption](image address)   an image, on a line of its own
 *
 * Paragraphs are separated by a blank line. {freeShipping} and
 * {shippingFee} are filled in from the store settings passed as `values`.
 */

const INLINE = /(\*\*[^*]+\*\*|\*[^*\s][^*]*\*|\[[^\]]+\]\([^)\s]+\))/g

const IMAGE_LINE = /^!\[([^\]]*)\]\(([^)\s]+)\)$/

/** Images come from our uploads or an https address; anything else is dropped. */
const safeImage = (src) => (/^\/uploads\//.test(src) || /^https?:\/\//i.test(src) ? src : null)

const safeHref = (href) => {
  if (href.startsWith('/') && !href.startsWith('//')) return { internal: true, href }
  if (/^https?:\/\//i.test(href) || /^mailto:/i.test(href)) return { internal: false, href }
  return null
}

function Inline({ text }) {
  return text.split(INLINE).map((part, index) => {
    if (!part) return null
    if (part.startsWith('**') && part.endsWith('**')) return <strong key={index}>{part.slice(2, -2)}</strong>
    if (part.startsWith('[')) {
      const [, label, rawHref] = part.match(/^\[([^\]]+)\]\(([^)\s]+)\)$/)
      const link = safeHref(rawHref)
      if (!link) return <Fragment key={index}>{label}</Fragment>
      return link.internal ? (
        <Link key={index} to={link.href} className="font-medium text-ink underline underline-offset-2 hover:text-cognac">
          {label}
        </Link>
      ) : (
        <a key={index} href={link.href} target="_blank" rel="noreferrer noopener" className="font-medium text-ink underline underline-offset-2 hover:text-cognac">
          {label}
        </a>
      )
    }
    if (part.startsWith('*') && part.endsWith('*') && part.length > 2) return <em key={index}>{part.slice(1, -1)}</em>
    return <Fragment key={index}>{part}</Fragment>
  })
}

/** Splits the text into headings, lists and paragraphs. */
const toBlocks = (text) => {
  const blocks = []
  let list = null

  const closeList = () => {
    if (list) blocks.push(list)
    list = null
  }

  let paragraph = []
  const closeParagraph = () => {
    if (paragraph.length) blocks.push({ type: 'p', text: paragraph.join(' ') })
    paragraph = []
  }

  for (const raw of text.split(/\r?\n/)) {
    const line = raw.trim()
    const image = line.match(IMAGE_LINE)
    const bullet = line.match(/^[-*]\s+(.*)$/)
    const numbered = line.match(/^\d+[.)]\s+(.*)$/)

    if (!line) {
      closeParagraph()
      closeList()
    } else if (image) {
      closeParagraph()
      closeList()
      if (safeImage(image[2])) blocks.push({ type: 'img', alt: image[1], src: image[2] })
    } else if (line.startsWith('### ') || line.startsWith('## ')) {
      closeParagraph()
      closeList()
      blocks.push({ type: line.startsWith('### ') ? 'h3' : 'h2', text: line.replace(/^#{2,3}\s+/, '') })
    } else if (bullet || numbered) {
      closeParagraph()
      const type = bullet ? 'ul' : 'ol'
      if (list?.type !== type) {
        closeList()
        list = { type, items: [] }
      }
      list.items.push((bullet || numbered)[1])
    } else {
      closeList()
      paragraph.push(line)
    }
  }
  closeParagraph()
  closeList()
  return blocks
}

export default function RichText({ text, values, className = '' }) {
  const blocks = toBlocks(fillPlaceholders(text || '', values))

  return (
    <div className={`space-y-4 leading-relaxed text-ink-soft ${className}`}>
      {blocks.map((block, index) => {
        if (block.type === 'h2') {
          return (
            <h2 key={index} className="pt-4 text-2xl text-ink">
              <Inline text={block.text} />
            </h2>
          )
        }
        if (block.type === 'h3') {
          return (
            <h3 key={index} className="pt-2 font-sans text-lg font-semibold text-ink">
              <Inline text={block.text} />
            </h3>
          )
        }
        if (block.type === 'img') {
          return (
            <figure key={index} className="py-2">
              <img src={block.src} alt={block.alt} loading="lazy" className="w-full rounded-card bg-sand object-cover" />
              {block.alt ? <figcaption className="mt-2 text-center text-sm text-muted">{block.alt}</figcaption> : null}
            </figure>
          )
        }
        if (block.type === 'ul' || block.type === 'ol') {
          const List = block.type
          return (
            <List key={index} className={`space-y-1.5 pl-5 ${block.type === 'ul' ? 'list-disc' : 'list-decimal'}`}>
              {block.items.map((item, itemIndex) => (
                <li key={itemIndex}>
                  <Inline text={item} />
                </li>
              ))}
            </List>
          )
        }
        return (
          <p key={index}>
            <Inline text={block.text} />
          </p>
        )
      })}
    </div>
  )
}
