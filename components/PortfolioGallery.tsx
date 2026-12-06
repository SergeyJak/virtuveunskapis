'use client'

import Image from 'next/image'
import Link from 'next/link'
import { useEffect, useLayoutEffect, useMemo, useRef, useState, type PointerEvent } from 'react'
import { useSearchParams } from 'next/navigation'
import { ArrowRight, Images, LayoutGrid, MoveHorizontal, Rows3 } from 'lucide-react'
import type { Project } from '@/data/site'
import { type Locale, withLocale, copy } from '@/data/i18n'
import { categoryLabels, localizeProject, localizedCategories } from '@/data/project-i18n'
import { categorySlugs, categoryPhotos, filterPortfolio } from '@/data/project-categories'
import styles from '@/app/portfolio/portfolio.module.css'
import { portfolioCategory, portfolioView, portfolioHref } from '@/data/portfolio-navigation'
import { slideIndex, dragSlide } from '@/data/portfolio-carousel'

const labels = {
  lv: { filters: 'Projektu kategorijas', view: 'Skats', large: 'Lieli attēli', compact: 'Režģis', swipe: 'Pavelciet foto', drag: 'Velciet foto', gallery: 'Foto galerija', keys: 'Izmantojiet kreiso un labo bulttaustiņu', featured: 'Izcelts', empty: 'Šajā kategorijā vēl nav projektu.', photos: 'foto', overview: 'Visa projekta foto' },
  ru: { filters: 'Категории проектов', view: 'Вид каталога', large: 'Крупные фото', compact: 'Сетка', swipe: 'Листайте фото', drag: 'Перетаскивайте фото', gallery: 'Галерея фотографий', keys: 'Используйте клавиши влево и вправо', featured: 'Избранное', empty: 'В этой категории пока нет проектов.', photos: 'фото', overview: 'Фото всего проекта' },
  en: { filters: 'Project categories', view: 'Gallery layout', large: 'Large photos', compact: 'Grid', swipe: 'Swipe photos', drag: 'Drag photos', gallery: 'Photo gallery', keys: 'Use the left and right arrow keys', featured: 'Featured', empty: 'No projects in this category yet.', photos: 'photos', overview: 'Full project photos' },
}
type View = 'large' | 'compact'

function PortfolioCard({ project, category, lang, view, featured }: { project: Project; category: string; lang: Locale; view: View; featured: boolean }) {
  const t = labels[lang]
  const localized = localizeProject(project, lang)
  const matching = categoryPhotos(project, category)
  const photos = matching.length ? matching : project.images
  const [index, setIndex] = useState(0)
  const [interacted, setInteracted] = useState(false)
  const track = useRef<HTMLDivElement>(null)
  const drag = useRef<{ pointer: number; x: number; offset: number; moved: boolean } | null>(null)
  const suppressClick = useRef(false)
  const current = Math.min(index, photos.length - 1)
  const href = withLocale('/projects/' + project.slug + '?from=' + (category || 'all') + '&view=' + view, lang)
  const sizes = view === 'compact' ? '(max-width:640px) 50vw, (max-width:1000px) 33vw, 25vw' : '(max-width:640px) 100vw, (max-width:1000px) 50vw, 33vw'

  useLayoutEffect(() => {
    const element = track.current
    if (element) element.scrollTo({ left: current * element.clientWidth, behavior: 'instant' })
    // Keep the selected photo when switching between grid layouts.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [view])

  function goTo(next: number) {
    const element = track.current
    if (!element) return
    const target = Math.max(0, Math.min(photos.length - 1, next))
    const reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches
    element.scrollTo({ left: target * element.clientWidth, behavior: reduced ? 'instant' : 'smooth' })
    setInteracted(true)
  }
  function pointerDown(event: PointerEvent<HTMLDivElement>) {
    suppressClick.current = false
    if (photos.length < 2 || event.pointerType !== 'mouse' || event.button !== 0) return
    drag.current = { pointer: event.pointerId, x: event.clientX, offset: event.currentTarget.scrollLeft, moved: false }
  }
  function pointerMove(event: PointerEvent<HTMLDivElement>) {
    const state = drag.current
    if (!state || state.pointer !== event.pointerId) return
    if (!(event.buttons & 1)) { finishDrag(event, true); return }
    const delta = event.clientX - state.x
    if (!state.moved && Math.abs(delta) < 8) return
    if (!state.moved) {
      state.moved = true
      suppressClick.current = true
      event.currentTarget.setPointerCapture(event.pointerId)
      event.currentTarget.style.scrollSnapType = 'none'
      event.currentTarget.dataset.dragging = 'true'
      setInteracted(true)
    }
    event.currentTarget.scrollLeft = state.offset - delta
    event.preventDefault()
  }
  function finishDrag(event: PointerEvent<HTMLDivElement>, cancelled = false) {
    const state = drag.current
    if (!state || state.pointer !== event.pointerId) return
    drag.current = null
    if (!state.moved) return
    const element = event.currentTarget
    const next = cancelled ? slideIndex(element.scrollLeft, element.clientWidth, photos.length) : dragSlide(state.offset, event.clientX - state.x, element.clientWidth, photos.length)
    element.style.scrollSnapType = ''
    delete element.dataset.dragging
    if (element.hasPointerCapture(event.pointerId)) element.releasePointerCapture(event.pointerId)
    goTo(next)
  }
  return <article id={'project-' + project.slug} className={styles.card}>
    <div className={styles.photo}>
      <div ref={track} className={styles.carousel} data-multiple={photos.length > 1} role="group" aria-label={t.gallery + ': ' + localized.title + '. ' + t.keys} tabIndex={photos.length > 1 ? 0 : undefined}
        onScroll={event => {
          const element = event.currentTarget
          const next = slideIndex(element.scrollLeft, element.clientWidth, photos.length)
          setIndex(next)
          if (next !== 0) setInteracted(true)
        }}
        onKeyDown={event => {
          if (photos.length < 2 || !['ArrowLeft','ArrowRight','Home','End'].includes(event.key)) return
          event.preventDefault()
          goTo(event.key === 'Home' ? 0 : event.key === 'End' ? photos.length - 1 : current + (event.key === 'ArrowLeft' ? -1 : 1))
        }}
        onPointerDown={pointerDown} onPointerMove={pointerMove} onPointerUp={finishDrag} onPointerCancel={event => finishDrag(event, true)}
        onPointerLeave={event => { if (!drag.current?.moved) finishDrag(event, true) }}
        onLostPointerCapture={event => finishDrag(event, true)}
        onDragStart={event => event.preventDefault()}
        onClickCapture={event => { if (suppressClick.current && event.detail !== 0) { event.preventDefault(); event.stopPropagation(); suppressClick.current = false } }}>
        {photos.map((photo, i) => <Link key={photo} href={href} className={styles.slide} tabIndex={i === current ? 0 : -1} aria-label={localized.title + ' · ' + (i + 1)} draggable={false}>
          {Math.abs(current - i) <= 1 && <Image src={photo} alt={localized.title + ' · ' + (i + 1)} fill sizes={sizes} loading="lazy" draggable={false}/>}
        </Link>)}
      </div>
      {featured && <span className={styles.featured}>{t.featured}</span>}
      <span className={styles.count} aria-live="polite"><Images size={13} aria-hidden="true"/>{current + 1} / {photos.length}</span>
      {photos.length > 1 && <div className={styles.carouselGuide} aria-hidden="true">
        {!interacted && <span className={styles.swipeHint}><MoveHorizontal size={15}/><span className={styles.touchHint}>{t.swipe}</span><span className={styles.mouseHint}>{t.drag}</span></span>}
        <span className={styles.progress}><span style={{ width: (100 / photos.length) + '%', transform: 'translateX(' + current * 100 + '%)' }}/></span>
      </div>}
    </div>
    <Link href={href} className={styles.meta}>
      <div><p className={styles.category}>{localizedCategories(project,lang)}</p><h2>{localized.title}</h2><p className={styles.total}>{project.images.length} {t.photos}{category && !matching.length ? ' · ' + t.overview : ''}</p></div>
      <ArrowRight size={19} aria-hidden="true"/>
    </Link>
  </article>
}

export function PortfolioGallery({ projects, featured, lang, initialCategory = '', initialView = '' }: { projects: Project[]; featured: string[]; lang: Locale; initialCategory?: string; initialView?: string }) {
  const search = useSearchParams()
  const category = portfolioCategory(search ? search.get('category') : initialCategory)
  const view = portfolioView(search ? search.get('view') : initialView)
  const t = labels[lang]
  const filters = [{ label: copy[lang].portfolio.all, slug: '', count: projects.length }, ...categorySlugs.map(slug => ({ label: categoryLabels[lang][slug], slug, count: filterPortfolio(projects, slug).length }))]
  const visible = useMemo(() => filterPortfolio(projects, category), [category, projects])
  useEffect(() => {
    const hash = window.location.hash
    if (!hash.startsWith('#project-')) return
    const id = hash.slice(1)
    const frame = requestAnimationFrame(() => document.getElementById(id)?.scrollIntoView({ block: 'start', behavior: 'instant' }))
    return () => cancelAnimationFrame(frame)
  }, [category, view])
  function selectCategory(slug: string) {
    const next = portfolioHref(slug, view, lang)
    if (next !== window.location.pathname + window.location.search + window.location.hash) window.history.pushState(null, '', next)
  }
  function selectView(next: View) {
    const href = portfolioHref(category, next, lang)
    if (href !== window.location.pathname + window.location.search + window.location.hash) window.history.pushState(null, '', href)
  }
  return <>
    <div id="portfolio-filters" className={styles.toolbar}>
      <nav className={styles.filters} aria-label={t.filters}>
        {filters.map(filter => <button key={filter.slug} type="button" data-analytics-category={filter.slug || 'all'} aria-pressed={category === filter.slug} onClick={() => selectCategory(filter.slug)}><span>{filter.label}</span><small>{filter.count}</small></button>)}
      </nav>
      <div className={styles.views} role="group" aria-label={t.view}>
        <button type="button" aria-label={t.large} title={t.large} aria-pressed={view === 'large'} onClick={() => selectView('large')}><Rows3 size={20}/></button>
        <button type="button" aria-label={t.compact} title={t.compact} aria-pressed={view === 'compact'} onClick={() => selectView('compact')}><LayoutGrid size={20}/></button>
      </div>
    </div>
    <div className={`${styles.grid} ${view === 'compact' ? styles.compact : ''}`}>{visible.map(project => <PortfolioCard key={project.slug + ':' + category} project={project} category={category} lang={lang} view={view} featured={featured.includes(project.slug)}/>)}</div>
    {!visible.length && <p className={styles.empty} role="status">{t.empty}</p>}
  </>
}
