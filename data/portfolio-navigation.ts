import { isCategory, hasCategory } from './project-categories'
import type { Project } from './site'
import type { Locale } from './i18n'

export function portfolioCategory(value: unknown): string { return isCategory(value) ? value : '' }
export function portfolioView(value: unknown): 'large' | 'compact' { return value === 'compact' ? 'compact' : 'large' }

export function portfolioHref(category: unknown, view: unknown, lang: Locale, slug?: string): string {
  const params = new URLSearchParams()
  const selected = portfolioCategory(category)
  if (selected) params.set('category', selected)
  if (portfolioView(view) === 'compact') params.set('view', 'compact')
  if (lang !== 'lv') params.set('lang', lang)
  const query = params.toString()
  return '/portfolio' + (query ? '?' + query : '') + (slug ? '#project-' + encodeURIComponent(slug) : '')
}
export function projectReturnHref(project: Project, from: unknown, view: unknown, lang: Locale): string {
  const category = from === 'all' ? '' : isCategory(from) && hasCategory(project, from) ? from : project.categorySlug
  return portfolioHref(category, view, lang, project.slug)
}
export function languageHref(path: string, search: string, lang: Locale, hash = ''): string {
  const params = new URLSearchParams(search)
  if (lang === 'lv') params.delete('lang')
  else params.set('lang', lang)
  const query = params.toString()
  return path + (query ? '?' + query : '') + hash
}
