import { readdir, readFile, stat, statfs, writeFile, rename, unlink } from 'node:fs/promises'
import path from 'node:path'
import { randomUUID } from 'node:crypto'
import sharp from 'sharp'

// Run only against the existing persistent volume, with admin writes paused.
// Default is a read-only estimate. Existing URLs and file extensions never change.
const apply = process.argv.includes('--apply')
if (!process.env.ADMIN_DATA_DIR || !path.isAbsolute(process.env.ADMIN_DATA_DIR)) {
  throw new Error('Set ADMIN_DATA_DIR to the absolute path of the existing storage.')
}
const dir = path.join(process.env.ADMIN_DATA_DIR, 'uploads')
const pattern = /^[a-f0-9-]{36}\.(jpg|png|webp)$/
const files = (await readdir(dir, { withFileTypes: true })).filter(e => e.isFile() && pattern.test(e.name))
let before = 0, savings = 0, changed = 0, skipped = 0, failed = 0
for (const entry of files) {
  const target = path.join(dir, entry.name)
  const tmp = path.join(dir, '.compact-' + randomUUID())
  let created = false
  try {
    const original = await readFile(target)
    before += original.length
    if (original.length < 150_000) { skipped++; continue }
    const source = sharp(original, { limitInputPixels: 60_000_000, failOn: 'error' })
    const meta = await source.metadata()
    const extension = path.extname(entry.name)
    const format = extension === '.jpg' ? 'jpeg' : extension.slice(1)
    if (meta.format !== format || (meta.pages || 1) > 1) { skipped++; continue }
    const resized = source.rotate().resize(2200, 2200, { fit: 'inside', withoutEnlargement: true })
    const optimized = await (format === 'jpeg' ? resized.jpeg({ quality: 85, mozjpeg: true }) : format === 'png' ? resized.png({ compressionLevel: 9 }) : resized.webp({ quality: 84, effort: 4 })).toBuffer()
    if (optimized.length > original.length * 0.8) { skipped++; continue }
    if (apply) {
      const free = await statfs(dir)
      if (free.bavail * free.bsize < optimized.length + 65536) {
        console.warn('Not enough temporary space:', entry.name)
        failed++; continue
      }
      const current = await stat(target)
      if (current.size !== original.length) { skipped++; continue }
      try {
        await writeFile(tmp, optimized, { flag: 'wx', mode: 0o600 })
        created = true
      } catch (error) {
        if (error.code !== 'EEXIST') await unlink(tmp).catch(() => {})
        throw error
      }
      await rename(tmp, target)
      created = false
    }
    savings += original.length - optimized.length
    changed++
  } catch (error) {
    console.warn('Skipped:', entry.name, error.code || error.message)
    failed++
  } finally { if (created) await unlink(tmp).catch(() => {}) }
}
console.log(JSON.stringify({ mode: apply ? 'apply' : 'dry-run', files: files.length, beforeBytes: before, savedBytes: savings, optimized: changed, skipped, failed }, null, 2))
if (failed) process.exitCode = 1
