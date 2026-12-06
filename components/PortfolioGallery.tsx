'use client'

import Image from 'next/image'
import Link from 'next/link'
import { useEffect, useMemo, useState } from 'react'
import { ArrowRight, ChevronLeft, ChevronRight, Images, LayoutGrid, Rows3 } from 'lucide-react'
import type { Project } from '@/data/site'
import { type Locale, withLocale, copy } from '@/data/i18n'
import { categoryLabels, localizeProject, localizedCategories } from '@/data/project-i18n'
import { categorySlugs, categoryPhotos, filterPortfolio, isCategory } from '@/data/project-categories'
import styles from '@/app/portfolio/portfolio.module.css'

const labels = {
  lv: { filters: 'Projektu kategorijas', view: 'Skats', large: 'Lieli attēli', compact: 'Režģis', prev: 'Iepriekšējais foto', next: 'Nākamais foto', featured: 'Izcelts', empty: 'Šajā kategorijā vēl nav projektu.', photos: 'foto', overview: 'Visa projekta foto' },
  ru: { filters: 'Категории проектов', view: 'Вид каталога', large: 'Крупные фото', compact: 'Сетка', prev: 'Предыдущее фото', next: 'Следующее фото', featured: 'Избранное', empty: 'В этой категории пока нет проектов.', photos: 'фото', overview: 'Фото всего проекта' },
  en: { filters: 'Project categories', view: 'Gallery layout', large: 'Large photos', compact: 'Grid', prev: 'Previous photo', next: 'Next photo', featured: 'Featured', empty: 'No projects in this category yet.', photos: 'photos', overview: 'Full project photos' },
}
type View = 'large' | 'compact'
const normalizeCategory = (value: string) => isCategory(value) ? value : ''
const normalizeView = (value: string): View => value === 'compact' ? 'compact' : 'large'

function PortfolioCard({ project, category, lang, view, featured }: { project: Project; category: string; lang: Locale; view: View; featured: boolean }) {
  const t = labels[lang]
  const localized = localizeProject(project, lang)
  const matching = categoryPhotos(project, category)
  const photos = matching.length ? matching : project.images
  const [index, setIndex] = useState(0)
  const current = Math.min(index, photos.length - 1)
  const href = withLocale('/projects/' + project.slug + '?from=' + (category || 'all') + '&view=' + view, lang)
  const move = (delta: number) => setIndex(value => (value + delta + photos.length) % photos.length)
  return <article id={'project-' + project.slug} className={styles.card}>
    <div className={styles.photo}>
      <Link href={href} className={styles.imageLink} aria-label={localized.title}>
        <Image src={photos[current] || project.cover} alt={localized.title + ' · ' + (current + 1)} fill sizes={view === 'compact' ? '(max-width:640px) 50vw, (max-width:1000px) 33vw, 25vw' : '(max-width:640px) 100vw, (max-width:1000px) 50vw, 33vw'} loading="lazy"/>
      </Link>
      {featured && <span className={styles.featured}>{t.featured}</span>}
      <span className={styles.count}><Images size={13} aria-hidden="true"/>{current + 1} / {photos.length}</span>
      {photos.length > 1 && <div className={styles.photoControls}>
        <button type="button" aria-label={t.prev} onClick={() => move(-1)}><ChevronLeft size={18}/></button>
        <button type="button" aria-label={t.next} onClick={() => move(1)}><ChevronRight size={18}/></button>
      </div>}
    </div>
    <Link href={href} className={styles.meta}>
      <div><p className={styles.category}>{localizedCategories(project,lang)}</p><h2>{localized.title}</h2><p className={styles.total}>{project.images.length} {t.photos}{category && !matching.length ? ' · ' + t.overview : ''}</p></div>
      <ArrowRight size={19} aria-hidden="true"/>
    </Link>
  </article>
}

export function PortfolioGallery({ projects, featured, lang, initialCategory = '', initialView = '' }: { projects: Project[]; featured: string[]; lang: Locale; initialCategory?: string; initialView?: string }) {
  const [category, setCategory] = useState(normalizeCategory(initialCategory))
  const [view, setView] = useState<View>(normalizeView(initialView))
  const t = labels[lang]
  const filters = [{ label: copy[lang].portfolio.all, slug: '', count: projects.length }, ...categorySlugs.map(slug => ({ label: categoryLabels[lang][slug], slug, count: filterPortfolio(projects, slug).length }))]
  const visible = useMemo(() => filterPortfolio(projects, category), [category, projects])
  useEffect(() => { setCategory(normalizeCategory(initialCategory)); setView(normalizeView(initialView)) }, [initialCategory, initialView])
  useEffect(() => {
    function sync() {
      const url = new URL(window.location.href)
      setCategory(normalizeCategory(url.searchParams.get('category') || ''))
      setView(normalizeView(url.searchParams.get('view') || ''))
    }
    function onCategoryChange(event: Event) {
      setCategory(normalizeCategory((event as CustomEvent<{ category?: string }>).detail?.category || ''))
    }
    window.addEventListener('portfolio-category-change', onCategoryChange)
    window.addEventListener('popstate', sync)
    return () => { window.removeEventListener('portfolio-category-change', onCategoryChange); window.removeEventListener('popstate', sync) }
  }, [])
  useEffect(() => {
    const hash = window.location.hash
    if (!hash.startsWith('#project-')) return
    const id = hash.slice(1)
    const frame = requestAnimationFrame(() => document.getElementById(id)?.scrollIntoView({ block: 'start', behavior: 'instant' }))
    return () => cancelAnimationFrame(frame)
  }, [category, view])
  function selectCategory(slug: string) {
    setCategory(normalizeCategory(slug))
    const url = new URL(window.location.href)
    if (slug) url.searchParams.set('category', slug)
    else url.searchParams.delete('category')
    url.hash = ''
    window.history.replaceState(window.history.state, '', url.pathname + url.search)
  }
  function selectView(next: View) {
    setView(next)
    const url = new URL(window.location.href)
    if (next === 'compact') url.searchParams.set('view', next)
    else url.searchParams.delete('view')
    url.hash = ''
    window.history.replaceState(window.history.state, '', url.pathname + url.search)
  }
  return <>
    <div className={styles.toolbar}>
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
