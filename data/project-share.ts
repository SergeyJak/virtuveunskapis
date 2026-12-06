import type { Locale } from './i18n'

// Share the project itself, not the visitor's portfolio filters or scroll anchor.
export function projectShareUrl(origin: string, slug: string, lang: Locale): string {
  const url = new URL('/projects/' + encodeURIComponent(slug), origin)
  if (lang !== 'lv') url.searchParams.set('lang', lang)
  return url.href
}
