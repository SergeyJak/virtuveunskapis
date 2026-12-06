import seeds from './project-public-titles.json'
import type { Locale } from './i18n'

export type PublicTitles = Partial<Record<Locale, string>>
export const publicTitleLocales = ['lv', 'ru', 'en'] as const
const defaults: Record<string, PublicTitles> = seeds

// Explicitly saved values (including an empty object) take precedence over the review seed.
export function projectPublicTitles(project: { slug: string; publicTitles?: PublicTitles }): PublicTitles {
  return project.publicTitles ?? defaults[project.slug] ?? {}
}
export function validPublicTitles(value: unknown): value is PublicTitles {
  return !!value && typeof value === 'object' && !Array.isArray(value) &&
    Object.entries(value).every(([key, title]) => publicTitleLocales.includes(key as Locale) && typeof title === 'string' && title.length <= 160)
}
export function cleanPublicTitles(value: PublicTitles): PublicTitles {
  return Object.fromEntries(publicTitleLocales.flatMap(lang => value[lang]?.trim() ? [[lang, value[lang]!.trim()]] : []))
}
