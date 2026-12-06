import { mkdir, readFile, writeFile, unlink, statfs } from 'node:fs/promises'
import path from 'node:path'
import sharp from 'sharp'
import { randomUUID } from 'node:crypto'
import { projects as originals, categories, type Project } from '../data/site'
import { AdminError, dataDir, mutateDocument, readDocument } from './admin-store'
import { isCategory, projectCategories, type Category } from '../data/project-categories'
import { projectPublicTitles, validPublicTitles, cleanPublicTitles } from '../data/project-public-titles'
import { validProjectDetails, cleanProjectDetails } from '../data/project-details'

export type ManagedProject = Project & { published: boolean; order: number; managed?: boolean }
const baseline: ManagedProject[] = originals.map((p, index) => ({ ...p, published: true, order: index }))
function validSlug(value: unknown): value is string { return typeof value === 'string' && /^[a-z0-9āčēģīķļņšūž-]{1,150}$/i.test(value) }
function validImage(value: unknown): value is string {
  return typeof value === 'string' && (originals.some(p => p.images.includes(value)) || /^\/media\/[a-f0-9-]{36}\.(jpg|png|webp)$/.test(value))
}
function validCategories(value: unknown, primary: Category): value is Category[] {
  return Array.isArray(value) && value.length >= 1 && value.length <= 3 && value.every(isCategory) &&
    value.includes(primary) && new Set(value).size === value.length
}
function validPhotoCategories(value: unknown, images: string[], selected: Category[]): value is Record<string, Category> {
  return !!value && typeof value === 'object' && !Array.isArray(value) &&
    Object.entries(value).every(([image, category]) => images.includes(image) && isCategory(category) && selected.includes(category))
}
function validateRows(rows: ManagedProject[]): void {
  if (!Array.isArray(rows) || rows.some(p => !p || !validSlug(p.slug) || typeof p.title !== 'string' || !p.title.trim() || typeof p.description !== 'string' || (p.publicTitles !== undefined && !validPublicTitles(p.publicTitles)) || (p.details !== undefined && !validProjectDetails(p.details)) || typeof p.sourceName !== 'string' || !categories.some(c => c.slug === p.categorySlug) || typeof p.category !== 'string' || (p.categorySlugs !== undefined && !validCategories(p.categorySlugs, p.categorySlug)) || !Array.isArray(p.images) || !p.images.length || !p.images.every(validImage) || p.cover !== p.images[0] || (p.photoCategories !== undefined && !validPhotoCategories(p.photoCategories, p.images, projectCategories(p))) || typeof p.published !== 'boolean' || !Number.isSafeInteger(p.order)) || new Set(rows.map(p => p.slug)).size !== rows.length) {
    throw new AdminError('Повреждён каталог проектов.', 500)
  }
}
export async function listAdminProjects(): Promise<ManagedProject[]> {
  const saved = await readDocument<ManagedProject[]>('projects.json', [])
  validateRows(saved)
  const merged = new Map(baseline.map(p => [p.slug, p]))
  for (const p of saved) merged.set(p.slug, p)
  return [...merged.values()].map(p => ({ ...p, publicTitles: projectPublicTitles(p) })).sort((a, b) => a.order - b.order || a.slug.localeCompare(b.slug))
}
export async function getProjects(): Promise<Project[]> { return (await listAdminProjects()).filter(p => p.published) }
export async function saveProject(input: Record<string, unknown>): Promise<ManagedProject> {
  const category = categories.find(c => c.slug === input.categorySlug)
  if (!category || typeof input.title !== 'string' || !input.title.trim() || input.title.length > 160) throw new AdminError('Укажите название (до 160 символов) и категорию.')
  if (input.slug !== undefined && !validSlug(input.slug)) throw new AdminError('Некорректный адрес проекта.')
  if (!Array.isArray(input.images) || input.images.length < 1 || input.images.length > 40 || !input.images.every(validImage)) throw new AdminError('Добавьте от 1 до 40 фотографий допустимого формата.')
  if (new Set(input.images).size !== input.images.length) throw new AdminError('Фотографии не должны повторяться.')
  if (input.description !== undefined && (typeof input.description !== 'string' || input.description.length > 4000)) throw new AdminError('Описание: максимум 4000 символов.')
  if (input.published !== undefined && typeof input.published !== 'boolean') throw new AdminError('Некорректный статус публикации.')
  if (input.order !== undefined && (!Number.isSafeInteger(input.order) || Math.abs(Number(input.order)) > 100000)) throw new AdminError('Некорректный порядок проекта.')
  const slug = (input.slug as string | undefined) || `${category.slug}-${randomUUID()}`
  const known = (await listAdminProjects()).find(p => p.slug === slug)
  if (input.slug && !known) throw new AdminError('Проект не найден.', 404)
  const requestedTitles = input.publicTitles === undefined ? known?.publicTitles || {} : input.publicTitles
  if (!validPublicTitles(requestedTitles)) throw new AdminError('Публичные названия LV/RU/EN: до 160 символов на язык.')
  const publicTitles = cleanPublicTitles(requestedTitles)
  const requestedDetails = input.details === undefined ? known?.details || {} : input.details
  if (!validProjectDetails(requestedDetails)) throw new AdminError('Характеристики проекта: до 300 символов на поле.')
  const details = cleanProjectDetails(requestedDetails)
  const primary = category.slug as Category
  const images = input.images as string[]
  const requestedCategories = input.categorySlugs === undefined
    ? (known?.categorySlug === primary ? projectCategories(known) : [primary])
    : input.categorySlugs
  if (!validCategories(requestedCategories, primary)) throw new AdminError('Выберите от одной до трёх категорий, включая основную.')
  const selected = [primary, ...requestedCategories.filter(c => c !== primary)]
  const requestedPhotos = input.photoCategories === undefined
    ? Object.fromEntries(Object.entries(known?.photoCategories || {}).filter(([image, c]) => images.includes(image) && selected.includes(c)))
    : input.photoCategories
  if (!validPhotoCategories(requestedPhotos, images, selected)) throw new AdminError('Проверьте категории фотографий: они должны принадлежать этому проекту.')
  for (const image of images) if (image.startsWith('/media/')) await readMedia(image.slice(7))
  const project: ManagedProject = {
    publicTitles,
    slug, sourceName: known?.sourceName || slug, title: input.title.trim(), description: (input.description as string || '').trim(),
    ...(Object.keys(details).length ? { details } : {}),
    category: category.title, categorySlug: primary,
    ...(selected.length > 1 ? { categorySlugs: selected } : {}),
    ...(Object.keys(requestedPhotos).length ? { photoCategories: { ...requestedPhotos } } : {}),
    images, cover: images[0],
    published: input.published === true, order: typeof input.order === 'number' ? input.order : -1,
    managed: true,
  }
  await mutateDocument<ManagedProject[]>('projects.json', [], rows => {
    validateRows(rows)
    if (rows.length >= 5000 && !rows.some(p => p.slug === slug)) throw new AdminError('Достигнут лимит проектов.')
    return [...rows.filter(p => p.slug !== slug), project]
  })
  return project
}
// Publish only the selected projects, without replacing their current metadata.
export async function publishProjects(input: unknown): Promise<ManagedProject[]> {
  if (!Array.isArray(input) || !input.length || input.length > 5000 || !input.every(validSlug)) throw new AdminError('Выберите от 1 до 5000 проектов.')
  const slugs = new Set<string>(input)
  if (slugs.size !== input.length) throw new AdminError('Проекты не должны повторяться.')
  let published: ManagedProject[] = []
  await mutateDocument<ManagedProject[]>('projects.json', [], async rows => {
    validateRows(rows)
    const merged = new Map(baseline.map(p => [p.slug, p]))
    for (const p of rows) merged.set(p.slug, p)
    const selected = [...slugs].map(slug => merged.get(slug))
    if (selected.some(p => !p)) throw new AdminError('Один из проектов не найден.', 404)
    const changes = new Map<string, ManagedProject>()
    for (const p of selected as ManagedProject[]) {
      if (p.published) continue
      if (p.images.length > 40 || new Set(p.images).size !== p.images.length) throw new AdminError('Проверьте фотографии проекта: ' + p.title)
      for (const image of p.images) if (image.startsWith('/media/')) await readMedia(image.slice(7))
      changes.set(p.slug, { ...p, published: true, managed: true })
    }
    const next = new Map(rows.map(p => [p.slug, p]))
    for (const [slug, p] of changes) next.set(slug, p)
    if (next.size > 5000) throw new AdminError('Достигнут лимит проектов.')
    published = (selected as ManagedProject[]).map(p => { const result = changes.get(p.slug) || p; return { ...result, publicTitles: projectPublicTitles(result) } })
    return [...next.values()]
  })
  return published
}
const mediaPattern = /^[a-f0-9-]{36}\.(jpg|png|webp)$/
function imageType(data: Buffer) {
  if (data.length < 12) throw new AdminError('Повреждённое изображение.')
  if (data[0] === 0xff && data[1] === 0xd8 && data[2] === 0xff) return 'jpg'
  if (data.subarray(0, 8).equals(Buffer.from([137,80,78,71,13,10,26,10]))) return 'png'
  if (data.toString('ascii', 0, 4) === 'RIFF' && data.toString('ascii', 8, 12) === 'WEBP') return 'webp'
  throw new AdminError('Разрешены только JPEG, PNG и WebP. SVG не поддерживается.')
}
// Serialize upload batches so the space check and rollback cannot race each other.
let uploadQueue: Promise<unknown> = Promise.resolve()
const STORAGE_RESERVE = 8 * 1024 * 1024

export async function optimizeImage(data: Buffer) {
  imageType(data)
  try {
    const source = sharp(data, { limitInputPixels: 60_000_000, failOn: 'error' })
    const metadata = await source.metadata()
    if ((metadata.pages || 1) > 1) throw new AdminError('Анимированные фотографии не поддерживаются.')
    const result = await source.rotate().resize(2200, 2200, { fit: 'inside', withoutEnlargement: true }).webp({ quality: 84, effort: 4 }).toBuffer()
    // Browser-compressed WebP needs no second lossy encode if it is already small.
    if (metadata.format === 'webp' && (metadata.width || 0) <= 2200 && (metadata.height || 0) <= 2200 &&
        (!metadata.orientation || metadata.orientation === 1) && data.length <= result.length && data.length <= 1_500_000) return data
    return result
  } catch (error) {
    if (error instanceof AdminError) throw error
    throw new AdminError('Не удалось обработать фотографию. Проверьте формат и размер изображения.')
  }
}

async function persistImages(files: File[]) {
  if (!files.length || files.length > 10) throw new AdminError('Загрузите от 1 до 10 фотографий за раз.')
  const prepared: { data: Buffer; name: string }[] = []
  for (const file of files) {
    if (file.size > 8 * 1024 * 1024 || !file.size) throw new AdminError('Размер уже обработанной фотографии превышает 8 МБ или файл пуст. Обновите страницу админки для автоматического сжатия.', 413)
    const data = await optimizeImage(Buffer.from(await file.arrayBuffer()))
    prepared.push({ data, name: `${randomUUID()}.webp` })
  }
  const dir = path.join(/* turbopackIgnore: true */ dataDir(true), 'uploads')
  await mkdir(dir, { recursive: true, mode: 0o700 })
  const space = await statfs(dir)
  if (space.bavail * space.bsize < STORAGE_RESERVE + prepared.reduce((sum, file) => sum + file.data.length, 0)) {
    throw new AdminError('Недостаточно места в хранилище фотографий. Обратитесь к администратору.', 507)
  }
  const attempted: string[] = []
  try {
    for (const file of prepared) {
      const target = path.join(dir, file.name)
      try {
        await writeFile(target, file.data, { flag: 'wx', mode: 0o600 })
        attempted.push(target)
      } catch (error) {
        // A failed write can leave a partial new file. Never unlink an existing collision.
        if ((error as NodeJS.ErrnoException).code !== 'EEXIST') attempted.push(target)
        throw error
      }
    }
  } catch (error) {
    await Promise.allSettled(attempted.map(target => unlink(target)))
    throw error
  }
  return prepared.map(file => `/media/${file.name}`)
}

export function uploadImages(files: File[]) {
  const operation = uploadQueue.catch(() => {}).then(() => persistImages(files))
  uploadQueue = operation
  return operation
}
export async function readMedia(name: string) {
  if (!mediaPattern.test(name)) throw new AdminError('Файл не найден.', 404)
  try {
    const data = await readFile(path.join(/* turbopackIgnore: true */ dataDir(), 'uploads', name))
    return { data, contentType: name.endsWith('.jpg') ? 'image/jpeg' : name.endsWith('.png') ? 'image/png' : 'image/webp' }
  } catch (e) { if ((e as NodeJS.ErrnoException).code === 'ENOENT') throw new AdminError('Файл не найден.', 404); throw e }
}
