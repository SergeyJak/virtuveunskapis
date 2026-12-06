import type { Project } from '../data/site'
import { hasCategory, photoCategory } from '../data/project-categories'
import { listAdminProjects } from './admin-projects'
import { AdminError, mutateDocument, readDocument } from './admin-store'

export const photoSlots = ['about', 'kitchens', 'wardrobes', 'bathrooms'] as const
export type HomePhotoSlot = typeof photoSlots[number]
export type HomePhoto = { slug: string; image: string; mobilePosition: 'center' }
export function isHomePhotoSlot(value: string): value is HomePhotoSlot {
  return photoSlots.some(slot => slot === value)
}
function valid(value: unknown): value is HomePhoto[] {
  return Array.isArray(value) && value.length <= 1 && value.every(photo =>
    !!photo && typeof photo === 'object' && typeof photo.slug === 'string' &&
    photo.slug.length <= 150 && typeof photo.image === 'string' && photo.image.length <= 2048 &&
    photo.mobilePosition === 'center')
}
function file(slot: HomePhotoSlot) { return 'home-photo-' + slot + '.json' }
export async function readHomePhoto(slot: HomePhotoSlot): Promise<HomePhoto[]> {
  const value = await readDocument<unknown>(file(slot), [])
  if (!valid(value)) throw new AdminError('Повреждены настройки фотографии.', 500)
  return value
}
export function resolveHomePhoto(slot: HomePhotoSlot, value: HomePhoto[], published: Project[]): HomePhoto | undefined {
  return value.find(photo => published.some(p => p.slug === photo.slug && (slot === 'about' || (hasCategory(p, slot) && photoCategory(p, photo.image) === slot)) && p.images.includes(photo.image)))
}
export async function saveHomePhoto(slot: HomePhotoSlot, value: unknown): Promise<HomePhoto[]> {
  if (!valid(value)) throw new AdminError('Выберите одну фотографию.')
  const published = (await listAdminProjects()).filter(p => p.published)
  if (value.length && !resolveHomePhoto(slot, value, published)) throw new AdminError('Выберите фотографию опубликованного проекта подходящей категории.')
  const photos = value.map(({slug, image, mobilePosition}) => ({slug, image, mobilePosition}))
  return mutateDocument<HomePhoto[]>(file(slot), [], previous => {
    if (!valid(previous)) throw new AdminError('Повреждены настройки фотографии.', 500)
    return photos
  })
}
export async function getHomePhotos(published: Project[]): Promise<Partial<Record<HomePhotoSlot, HomePhoto>>> {
  const result: Partial<Record<HomePhotoSlot, HomePhoto>> = {}
  await Promise.all(photoSlots.map(async slot => {
    try {
      const photo = resolveHomePhoto(slot, await readHomePhoto(slot), published)
      if (photo) result[slot] = photo
    } catch (error) {
      console.error('Homepage photo unavailable:', slot, error instanceof Error ? error.message : 'unknown')
    }
  }))
  return result
}
