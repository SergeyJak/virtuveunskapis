// Original files are compressed locally; server limits apply to the resulting payload.
export const ORIGINAL_PHOTO_MAX_MB = 100
export const ORIGINAL_PHOTO_MAX_PIXELS = 60_000_000
export function validateOriginalPhoto(file: { size: number; type: string }) {
  if (!['image/jpeg', 'image/png', 'image/webp'].includes(file.type)) throw new Error('Разрешены только JPEG, PNG и WebP.')
  if (!file.size || file.size > ORIGINAL_PHOTO_MAX_MB * 1024 * 1024) throw new Error(`Исходная фотография должна быть не больше ${ORIGINAL_PHOTO_MAX_MB} МБ и не быть пустой.`)
}
