import { useMemo, useState } from 'react'
import { keepPreviousData, useQuery } from '@tanstack/react-query'
import { Link, useParams, useSearchParams } from 'react-router-dom'

import { contentApi } from '../../api/endpoints'
import Icon from '../../components/common/Icon'
import Pagination from '../../components/common/Pagination'
import { EmptyState, ErrorState, Skeleton } from '../../components/common/ui'
import RichText from '../../components/content/RichText'
import { useDocumentTitle } from '../../hooks/useDocumentTitle'
import { toDescription, useSeo } from '../../hooks/useSeo'
import { useSettings } from '../../hooks/useSettings'
import { fillPlaceholders } from '../../utils/content'
import NotFoundPage from './NotFoundPage'
import { thumbnail } from '../../utils/images'

const longDate = new Intl.DateTimeFormat('en-IN', { day: 'numeric', month: 'long', year: 'numeric', timeZone: 'Asia/Kolkata' })
const formatDate = (value) => (value ? longDate.format(new Date(value)) : '')

/** Placeholders such as {freeShipping} come from the store settings. */
function useContentValues() {
  const { freeShippingThreshold, shippingFee, codLimit, returnDaysStrap, returnDaysWatch, returnHoursVintage } = useSettings()
  return { freeShippingThreshold, shippingFee, codLimit, returnDaysStrap, returnDaysWatch, returnHoursVintage }
}

function ArticleSkeleton() {
  return (
    <div className="container-page max-w-3xl py-12">
      <Skeleton className="h-10 w-2/3" />
      <Skeleton className="mt-4 h-5 w-1/2" />
      <div className="mt-10 space-y-3">
        {[1, 2, 3, 4, 5].map((key) => (
          <Skeleton key={key} className="h-4 w-full" />
        ))}
      </div>
    </div>
  )
}

/* ---------- /pages/:slug ---------- */

export function CmsPage() {
  const { slug } = useParams()
  const values = useContentValues()
  const page = useQuery({ queryKey: ['page', slug], queryFn: () => contentApi.page(slug).then((envelope) => envelope.data) })
  useSeo({ title: page.data?.title, description: page.data?.seoDescription || page.data?.summary || page.data?.body, image: page.data?.shareImage })

  if (page.isError && page.error.status === 404) return <NotFoundPage />
  if (page.isError) {
    return (
      <div className="container-page py-12">
        <ErrorState error={page.error} onRetry={page.refetch} />
      </div>
    )
  }
  if (page.isLoading) return <ArticleSkeleton />

  const { title, summary, body, status, updatedAt } = page.data
  return (
    <article className="container-page max-w-3xl py-12">
      {status !== 'published' ? (
        <p className="mb-6 rounded-lg bg-cognac-soft px-4 py-2 text-sm text-cognac-dark">
          Preview: this page is {status} and only staff can see it.
        </p>
      ) : null}
      <h1 className="text-3xl sm:text-4xl">{title}</h1>
      {summary ? <p className="mt-3 text-lg text-ink-soft">{summary}</p> : null}
      <p className="mt-3 text-xs text-muted">Last updated {formatDate(updatedAt)}</p>
      <RichText text={body} values={values} className="mt-8" />
    </article>
  )
}

/* ---------- /blog ---------- */

function PostCard({ post }) {
  return (
    <li>
      <Link to={`/blog/${post.slug}`} className="group block">
        <div className="aspect-[16/10] overflow-hidden rounded-card bg-sand">
          {post.coverImage ? (
            <img src={thumbnail(post.coverImage)} alt="" className="size-full object-cover transition group-hover:scale-[1.02]" />
          ) : (
            <div className="flex size-full items-center justify-center bg-brand text-white">
              <Icon name="watch" className="size-10 opacity-60" strokeWidth={1.25} />
            </div>
          )}
        </div>
        <p className="mt-3 text-xs text-muted">
          {formatDate(post.publishedAt)} · {post.readingMinutes} min read
        </p>
        <h2 className="mt-1 font-display text-xl group-hover:underline">{post.title}</h2>
        {post.excerpt ? <p className="mt-1 line-clamp-2 text-sm text-ink-soft">{post.excerpt}</p> : null}
      </Link>
    </li>
  )
}

export function BlogListPage() {
  useDocumentTitle('Journal')
  const [searchParams, setSearchParams] = useSearchParams()
  const tag = searchParams.get('tag') || ''
  const page = Number(searchParams.get('page')) || 1
  const params = { tag: tag || undefined, page, limit: 9 }

  const posts = useQuery({
    queryKey: ['blog', params],
    queryFn: () => contentApi.posts(params),
    placeholderData: keepPreviousData,
  })
  const tags = useQuery({ queryKey: ['blog', 'tags'], queryFn: () => contentApi.tags().then((envelope) => envelope.data) })

  const go = (changes) => {
    const next = new URLSearchParams(searchParams)
    for (const [key, value] of Object.entries(changes)) {
      if (value) next.set(key, value)
      else next.delete(key)
    }
    setSearchParams(next)
  }

  return (
    <div className="container-page py-12">
      <p className="text-xs font-semibold uppercase tracking-[0.2em] text-cognac">Journal</p>
      <h1 className="mt-2 text-3xl sm:text-4xl">Guides and stories</h1>
      <p className="mt-3 max-w-2xl text-ink-soft">How to find the right fit, choose a material and care for your straps.</p>

      {tags.data?.length ? (
        <div className="mt-8 flex flex-wrap gap-2" role="group" aria-label="Filter by topic">
          {[{ tag: '', count: null }, ...tags.data].map((item) => (
            <button
              key={item.tag || 'all'}
              type="button"
              aria-pressed={tag === item.tag}
              onClick={() => go({ tag: item.tag, page: '' })}
              className={`rounded-full border px-4 py-1.5 text-sm capitalize transition ${
                tag === item.tag ? 'border-ink bg-ink text-paper' : 'border-line hover:border-ink'
              }`}
            >
              {item.tag || 'All'}
              {item.count ? <span className="ml-1 text-xs opacity-70">{item.count}</span> : null}
            </button>
          ))}
        </div>
      ) : null}

      <div className="mt-8">
        {posts.isError ? (
          <ErrorState error={posts.error} onRetry={posts.refetch} />
        ) : posts.isLoading ? (
          <div className="grid gap-8 sm:grid-cols-2 lg:grid-cols-3">
            {[1, 2, 3].map((key) => (
              <Skeleton key={key} className="aspect-[16/10] w-full" />
            ))}
          </div>
        ) : posts.data.data.length === 0 ? (
          <EmptyState title="Nothing here yet" text={tag ? 'No posts with this topic yet.' : 'New guides are on their way.'} />
        ) : (
          <>
            <ul className={`grid gap-x-8 gap-y-12 sm:grid-cols-2 lg:grid-cols-3 ${posts.isFetching ? 'opacity-60' : ''}`}>
              {posts.data.data.map((post) => (
                <PostCard key={post._id} post={post} />
              ))}
            </ul>
            <Pagination page={page} totalPages={posts.data.meta.totalPages} onChange={(next) => go({ page: next > 1 ? String(next) : '' })} />
          </>
        )}
      </div>
    </div>
  )
}

/* ---------- /blog/:slug ---------- */

export function BlogPostPage() {
  const { slug } = useParams()
  const values = useContentValues()
  const post = useQuery({ queryKey: ['blog', 'post', slug], queryFn: () => contentApi.post(slug).then((envelope) => envelope.data) })
  useSeo(
    post.data
      ? {
          title: post.data.title,
          description: post.data.seoDescription || post.data.excerpt || post.data.body,
          image: post.data.coverImage,
          type: 'article',
          jsonLd: {
            '@context': 'https://schema.org',
            '@type': 'BlogPosting',
            headline: post.data.title,
            datePublished: post.data.publishedAt,
            dateModified: post.data.updatedAt,
            author: { '@type': 'Person', name: post.data.authorName || 'Watch Strap Co.' },
            ...(post.data.coverImage ? { image: [post.data.coverImage] } : {}),
          },
        }
      : {}
  )

  if (post.isError && post.error.status === 404) return <NotFoundPage />
  if (post.isError) {
    return (
      <div className="container-page py-12">
        <ErrorState error={post.error} onRetry={post.refetch} />
      </div>
    )
  }
  if (post.isLoading) return <ArticleSkeleton />

  const { title, excerpt, body, coverImage, tags, authorName, publishedAt, readingMinutes, related, status } = post.data
  return (
    <div className="container-page py-12">
      <article className="mx-auto max-w-3xl">
        <Link to="/blog" className="inline-flex items-center gap-1 text-sm text-muted hover:text-ink">
          <Icon name="chevronLeft" className="size-4" />
          Journal
        </Link>
        {status !== 'published' ? (
          <p className="mt-4 rounded-lg bg-cognac-soft px-4 py-2 text-sm text-cognac-dark">
            Preview: this post is {status} and only staff can see it.
          </p>
        ) : null}
        <h1 className="mt-3 text-3xl sm:text-4xl">{title}</h1>
        {excerpt ? <p className="mt-3 text-lg text-ink-soft">{excerpt}</p> : null}
        <p className="mt-3 text-sm text-muted">
          {[authorName, formatDate(publishedAt), `${readingMinutes} min read`].filter(Boolean).join(' · ')}
        </p>
        {coverImage ? <img src={coverImage} alt="" className="mt-8 aspect-[16/9] w-full rounded-card object-cover" /> : null}
        <RichText text={body} values={values} className="mt-8" />
        {tags.length ? (
          <ul className="mt-10 flex flex-wrap gap-2" aria-label="Topics">
            {tags.map((tag) => (
              <li key={tag}>
                <Link to={`/blog?tag=${encodeURIComponent(tag)}`} className="rounded-full bg-sand px-3 py-1 text-sm capitalize hover:bg-line">
                  {tag}
                </Link>
              </li>
            ))}
          </ul>
        ) : null}
      </article>

      {related?.length ? (
        <section className="mx-auto mt-16 max-w-5xl border-t border-line pt-10">
          <h2 className="text-2xl">Keep reading</h2>
          <ul className="mt-6 grid gap-8 sm:grid-cols-3">
            {related.map((item) => (
              <PostCard key={item._id} post={item} />
            ))}
          </ul>
        </section>
      ) : null}
    </div>
  )
}

/* ---------- /faq ---------- */

export function FaqPage() {
  const values = useContentValues()
  const [search, setSearch] = useState('')
  const faqs = useQuery({ queryKey: ['faqs'], queryFn: () => contentApi.faqs().then((envelope) => envelope.data) })
  useSeo({
    title: 'FAQ',
    description: 'Answers about fit, lug widths, delivery, returns and caring for your strap.',
    jsonLd: faqs.data?.length
      ? {
          '@context': 'https://schema.org',
          '@type': 'FAQPage',
          mainEntity: faqs.data.slice(0, 30).map((faq) => ({
            '@type': 'Question',
            name: faq.question,
            acceptedAnswer: { '@type': 'Answer', text: toDescription(fillPlaceholders(faq.answer, values)) },
          })),
        }
      : null,
  })

  const groups = useMemo(() => {
    const term = search.trim().toLowerCase()
    const matches = (faqs.data || []).filter(
      (faq) => !term || faq.question.toLowerCase().includes(term) || faq.answer.toLowerCase().includes(term)
    )
    const byCategory = new Map()
    for (const faq of matches) byCategory.set(faq.category, [...(byCategory.get(faq.category) || []), faq])
    return [...byCategory]
  }, [faqs.data, search])

  return (
    <div className="container-page max-w-3xl py-12">
      <h1 className="text-3xl sm:text-4xl">Frequently asked questions</h1>
      <p className="mt-3 text-ink-soft">Delivery, fit, payments, returns and care. Can’t find an answer? Write to us.</p>

      <label htmlFor="faq-search" className="sr-only">
        Search questions
      </label>
      <div className="relative mt-8">
        <Icon name="search" className="pointer-events-none absolute left-4 top-1/2 size-4 -translate-y-1/2 text-muted" />
        <input
          id="faq-search"
          type="search"
          value={search}
          onChange={(event) => setSearch(event.target.value)}
          placeholder="Search, e.g. delivery or lug width"
          className="h-12 w-full rounded-full border border-line bg-surface pl-11 pr-4 text-sm focus:border-ink focus:outline-none"
        />
      </div>

      <div className="mt-8">
        {faqs.isError ? (
          <ErrorState error={faqs.error} onRetry={faqs.refetch} />
        ) : faqs.isLoading ? (
          <div className="space-y-3">
            {[1, 2, 3, 4].map((key) => (
              <Skeleton key={key} className="h-14 w-full" />
            ))}
          </div>
        ) : groups.length === 0 ? (
          <EmptyState title={search ? 'No questions match' : 'No questions yet'} text={search ? 'Try another word.' : undefined} />
        ) : (
          <div className="space-y-10">
            {groups.map(([category, items]) => (
              <section key={category}>
                <h2 className="font-sans text-sm font-semibold uppercase tracking-wider text-muted">{category}</h2>
                <div className="mt-3 divide-y divide-line rounded-card border border-line bg-surface">
                  {items.map((faq) => (
                    <details key={faq._id} className="group px-5 py-4" open={Boolean(search.trim())}>
                      <summary className="flex cursor-pointer list-none items-center justify-between gap-4 font-medium">
                        {faq.question}
                        <Icon name="chevronDown" className="size-4 shrink-0 transition group-open:rotate-180" />
                      </summary>
                      <RichText text={faq.answer} values={values} className="mt-3 text-sm" />
                    </details>
                  ))}
                </div>
              </section>
            ))}
          </div>
        )}
      </div>
    </div>
  )
}
