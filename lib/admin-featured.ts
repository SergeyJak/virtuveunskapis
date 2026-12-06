import type { Project } from '../data/site'
import { hasCategory } from '../data/project-categories'
import { listAdminProjects } from './admin-projects'
import { AdminError, mutateDocument, readDocument } from './admin-store'

const filename = 'featured-projects.json'
const kinds: Project['categorySlug'][] = ['kitchens', 'wardrobes', 'bathrooms']
function valid(value: unknown): value is string[] {
  return Array.isArray(value) && value.length <= 6 && value.every(x => typeof x === 'string' && /^[a-z0-9āčēģīķļņšūž-]{1,150}$/i.test(x)) && new Set(value).size === value.length
}
export async function readFeaturedProjects(): Promise<string[]> {
  const value = await readDocument<unknown>(filename, [])
  if (!valid(value)) throw new AdminError('Повреждены настройки избранных проектов.', 500)
  return value
}
export async function saveFeaturedProjects(value: unknown): Promise<string[]> {
  if (!valid(value)) throw new AdminError('Выберите до шести разных проектов.')
  const published = (await listAdminProjects()).filter(p => p.published)
  if (value.some(slug => !published.some(p => p.slug === slug))) throw new AdminError('Выбирайте только опубликованные проекты.')
  return mutateDocument<string[]>(filename, [], previous => {
    if (!valid(previous)) throw new AdminError('Повреждены настройки избранных проектов.', 500)
    return [...value]
  })
}
// The published snapshot is authoritative even when settings reference a hidden project.
export function resolveFeaturedProjects(selected: string[], published: Project[]): Project[] {
  const lookup = new Map(published.map(p => [p.slug, p]))
  const curated = selected.flatMap(slug => {
    const p = lookup.get(slug)
    return p ? [p] : []
  })
  if (curated.length) return curated
  // An unconfigured homepage represents each available category, not an arbitrary first three.
  const defaults: Project[] = []
  for (const kind of kinds) {
    const p = published.find(project => project.categorySlug === kind && !defaults.some(x => x.slug === project.slug)) || published.find(project => hasCategory(project, kind) && !defaults.some(x => x.slug === project.slug))
    if (p) defaults.push(p)
  }
  return defaults
}
export async function getFeaturedProjects(published: Project[]): Promise<Project[]> {
  try { return resolveFeaturedProjects(await readFeaturedProjects(), published) }
  catch (error) {
    console.error('Featured project settings unavailable:', error instanceof Error ? error.message : 'unknown')
    return resolveFeaturedProjects([], published)
  }
}
