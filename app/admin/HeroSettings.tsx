'use client'

import { useEffect, useState } from 'react'
import { ArrowDown, ArrowUp, Check, Plus, X } from 'lucide-react'
import type { ManagedProject } from '@/lib/admin-projects'
import type { HeroPhoto } from '@/lib/admin-hero'
import styles from './admin.module.css'
import heroStyles from './HeroSettings.module.css'

export function HeroSettings({ projects, api, disabled }: { projects: ManagedProject[]; api: (path: string, options?: RequestInit) => Promise<any>; disabled: boolean }) {
  const [photos, setPhotos] = useState<HeroPhoto[]>([])
  const [saved, setSaved] = useState<HeroPhoto[]>([])
  const [loading, setLoading] = useState(true)
  const [ready, setReady] = useState(false)
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState('')
  const [notice, setNotice] = useState('')
  const kitchens = projects.filter(p => p.published && p.categorySlug === 'kitchens')
  const locked = disabled || loading || saving || !ready
  const dirty = JSON.stringify(photos) !== JSON.stringify(saved)
  const invalid = photos.some(photo => !kitchens.some(p => p.slug === photo.slug && p.images.includes(photo.image))) || new Set(photos.map(p => p.image)).size !== photos.length

  useEffect(() => {
    let active = true
    api('hero').then(data => {
      if (active) { setPhotos(data.photos); setSaved(data.photos); setReady(true) }
    }).catch(e => { if (active) setError(e.message) }).finally(() => { if (active) setLoading(false) })
    return () => { active = false }
  }, [api])

  function change(index: number, patch: Partial<HeroPhoto>) {
    setPhotos(previous => previous.map((photo, i) => i === index ? { ...photo, ...patch } : photo))
    setNotice('')
  }
  function move(index: number, delta: number) {
    setPhotos(previous => {
      const next = [...previous]
      const other = index + delta
      ;[next[index], next[other]] = [next[other], next[index]]
      return next
    })
    setNotice('')
  }
  function add() {
    const project = kitchens.find(p => p.images.some(image => !photos.some(photo => photo.image === image)))
    const image = project?.images.find(image => !photos.some(photo => photo.image === image))
    if (project && image) { setPhotos(previous => [...previous, { slug: project.slug, image, mobilePosition: 'center' }]); setNotice('') }
  }
  async function save() {
    if (locked || invalid || !dirty) return
    setSaving(true); setError(''); setNotice('')
    try {
      const data = await api('hero', { method: 'POST', body: JSON.stringify({ photos }) })
      setPhotos(data.photos); setSaved(data.photos); setNotice('Главная страница обновлена.')
    } catch (e) { setError((e as Error).message) } finally { setSaving(false) }
  }
  return <details className={heroStyles.settings}>
    <summary>Фотографии главной страницы <span>{ready ? photos.length + ' / 3' : ''}</span></summary>
    <div className={heroStyles.body}>
      <p className={styles.muted}>Выберите до трёх фотографий опубликованных кухонь. Первая открывается сразу, остальные можно листать. Если ничего не выбрано, используется текущая обложка сайта.</p>
      {loading && <p role="status">Загружаем настройки…</p>}
      {photos.map((photo, index) => {
        const project = kitchens.find(p => p.slug === photo.slug)
        const valid = project?.images.includes(photo.image)
        return <div key={index} className={heroStyles.item}>
          <div className={heroStyles.previews}>
            <div className={heroStyles.desktop}>{valid && <img src={photo.image} alt="Предпросмотр на компьютере" loading="lazy"/>}</div>
            <div className={heroStyles.mobile}>{valid && <img src={photo.image} alt="Предпросмотр на телефоне" loading="lazy" style={{ objectPosition: photo.mobilePosition === 'left' ? '18% center' : photo.mobilePosition === 'right' ? '82% center' : 'center' }}/>}</div>
          </div>
          <div className={heroStyles.fields}>
            <strong>Фото {index + 1}{index === 0 ? ' · основное' : ''}</strong>
            <label>Проект<select disabled={locked} value={photo.slug} onChange={event => {
              const next = kitchens.find(p => p.slug === event.target.value)
              if (next) change(index, { slug: next.slug, image: next.images.find(image => !photos.some((p, i) => i !== index && p.image === image)) || next.cover })
            }}>
              {!project && <option value={photo.slug}>Проект скрыт или недоступен</option>}
              {kitchens.map(p => <option key={p.slug} value={p.slug}>{p.title} · {p.slug}</option>)}
            </select></label>
            <label>Фотография<select disabled={locked || !project} value={photo.image} onChange={e => change(index, { image: e.target.value })}>
              {!valid && <option value={photo.image}>Фото недоступно</option>}
              {project?.images.map((image, i) => <option key={image} value={image} disabled={photos.some((p, j) => j !== index && p.image === image)}>Фото {i + 1}</option>)}
            </select></label>
            <label>Кадр на телефоне<select disabled={locked} value={photo.mobilePosition} onChange={e => change(index, { mobilePosition: e.target.value as HeroPhoto['mobilePosition'] })}>
              <option value="left">Левая часть</option><option value="center">Центр</option><option value="right">Правая часть</option>
            </select></label>
            <div className={heroStyles.actions}>
              <button type="button" className={styles.iconButton} disabled={locked || index === 0} onClick={() => move(index, -1)} aria-label="Переместить выше"><ArrowUp size={18}/></button>
              <button type="button" className={styles.iconButton} disabled={locked || index === photos.length - 1} onClick={() => move(index, 1)} aria-label="Переместить ниже"><ArrowDown size={18}/></button>
              <button type="button" className={styles.iconButton} disabled={locked} onClick={() => { setPhotos(previous => previous.filter((_, i) => i !== index)); setNotice('') }} aria-label="Убрать фото"><X size={18}/></button>
            </div>
          </div>
        </div>
      })}
      {ready && invalid && <p className={styles.error}>Уберите недоступные или повторяющиеся фотографии перед сохранением.</p>}
      {error && <p className={styles.error} role="alert">{error}</p>}
      {notice && <p className={styles.success} role="status">{notice}</p>}
      <div className={heroStyles.actions}>
        <button type="button" className={styles.secondary} disabled={locked || photos.length >= 3 || !kitchens.some(p => p.images.some(image => !photos.some(photo => photo.image === image)))} onClick={add}><Plus size={16}/>Добавить фото</button>
        <button type="button" className={styles.primary} disabled={locked || invalid || !dirty} onClick={() => void save()}><Check size={16}/>{saving ? 'Сохраняем…' : 'Сохранить'}</button>
        {dirty && <button type="button" className={styles.secondary} disabled={locked} onClick={() => { setPhotos(saved); setNotice('') }}>Отмена</button>}
      </div>
    </div>
  </details>
}
