import type { Project } from '../data/site'
import { hasCategory, photoCategory } from '../data/project-categories'
import { listAdminProjects } from './admin-projects'
import { AdminError, mutateDocument, readDocument } from './admin-store'

export type HeroPhoto = { slug: string; image: string; mobilePosition: 'left' | 'center' | 'right' }
const filename = 'hero.json'

function isHeroPhoto(value: unknown): value is HeroPhoto {
  if (!value || typeof value !== 'object') return false
  const p = value as Record<string, unknown>
  return typeof p.slug === 'string' && p.slug.length <= 150 &&
    typeof p.image === 'string' && p.image.length <= 2048 &&
    (p.mobilePosition === 'left' || p.mobilePosition === 'center' || p.mobilePosition === 'right')
}
function validPhotos(value: unknown): value is HeroPhoto[] {
  return Array.isArray(value) && value.length <= 3 && value.every(isHeroPhoto) &&
    new Set(value.map(p => p.image)).size === value.length
}
export async function readHeroPhotos(): Promise<HeroPhoto[]> {
  const value = await readDocument<unknown>(filename, [])
  if (!validPhotos(value)) throw new AdminError('Повреждены настройки главной страницы.', 500)
  return value
}
export function resolveHeroPhotos(photos: HeroPhoto[], published: Project[]): HeroPhoto[] {
  return photos.filter(photo => published.some(p => p.slug === photo.slug && hasCategory(p, 'kitchens') && p.images.includes(photo.image) && photoCategory(p, photo.image) === 'kitchens'))
}
export async function saveHeroPhotos(value: unknown): Promise<HeroPhoto[]> {
  if (!validPhotos(value)) throw new AdminError('Выберите до трёх разных фотографий.')
  const photos = value.map(({slug, image, mobilePosition}) => ({slug, image, mobilePosition}))
  const published = (await listAdminProjects()).filter(p => p.published)
  if (resolveHeroPhotos(photos, published).length !== photos.length) throw new AdminError('Выберите фотографии опубликованных кухонь.')
  return mutateDocument<HeroPhoto[]>(filename, [], previous => {
    if (!validPhotos(previous)) throw new AdminError('Повреждены настройки главной страницы.', 500)
    return photos
  })
}
export async function getHeroPhotos(published: Project[]): Promise<HeroPhoto[]> {
  try { return resolveHeroPhotos(await readHeroPhotos(), published) }
  catch (error) {
    // A settings failure must not take the public homepage offline.
    console.error('Homepage hero settings unavailable:', error instanceof Error ? error.message : 'unknown')
    return []
  }
}
