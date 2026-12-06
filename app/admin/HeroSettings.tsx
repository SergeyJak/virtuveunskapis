'use client'

import { useEffect, useRef, useState } from 'react'
import Image from 'next/image'
import { ArrowDown, ArrowUp, Check, ImagePlus, Plus, Search, X } from 'lucide-react'
import type { ManagedProject } from '@/lib/admin-projects'
import { hasCategory, categoryPhotos } from '@/data/project-categories'
import type { HeroPhoto } from '@/lib/admin-hero'
import type { HomePhotoSlot } from '@/lib/admin-home-photos'
import styles from './admin.module.css'
import heroStyles from './HeroSettings.module.css'

const slotNames = { hero: 'Фон первого экрана', about: 'Фото блока «О компании»', kitchens: 'Обложка категории «Кухни»', wardrobes: 'Обложка категории «Шкафы»', bathrooms: 'Обложка категории «Ванные комнаты»' }
export function HeroSettings({ projects, api, disabled, slot = 'hero' }: { projects: ManagedProject[]; api: (path: string, options?: RequestInit) => Promise<any>; disabled: boolean; slot?: 'hero' | HomePhotoSlot }) {
  const isHero = slot === 'hero'
  const maxPhotos = isHero ? 3 : 1
  const endpoint = isHero ? 'hero' : 'home-photo/' + slot
  const [photos, setPhotos] = useState<HeroPhoto[]>([])
  const [saved, setSaved] = useState<HeroPhoto[]>([])
  const [loading, setLoading] = useState(true)
  const [ready, setReady] = useState(false)
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState('')
  const [notice, setNotice] = useState('')
  const [picker, setPicker] = useState<number | null>(null)
  const [search, setSearch] = useState('')
  const [limit, setLimit] = useState(36)
  const pickerRef = useRef<HTMLDialogElement>(null)
  const kitchens = projects.filter(p => p.published && (slot === 'about' || hasCategory(p, isHero ? 'kitchens' : slot)))
  const eligiblePhotos = (p: ManagedProject) => categoryPhotos(p, slot === 'about' ? '' : isHero ? 'kitchens' : slot)
  const locked = disabled || loading || saving || !ready
  const dirty = JSON.stringify(photos) !== JSON.stringify(saved)
  const invalid = photos.some(photo => !kitchens.some(p => p.slug === photo.slug && eligiblePhotos(p).includes(photo.image))) || new Set(photos.map(p => p.image)).size !== photos.length

  useEffect(() => {
    let active = true
    api(endpoint).then(data => {
      if (active) { setPhotos(data.photos); setSaved(data.photos); setReady(true) }
    }).catch(e => { if (active) setError(e.message) }).finally(() => { if (active) setLoading(false) })
    return () => { active = false }
  }, [api, endpoint])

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
  const gallery = kitchens.flatMap(project => eligiblePhotos(project).map((image, index) => ({ project, image, index })))
  const matching = gallery.filter(({ project }) => project.title.toLocaleLowerCase().includes(search.trim().toLocaleLowerCase()))
  useEffect(() => {
    if (picker === null) return
    const dialog = pickerRef.current
    if (!dialog) return
    const previousOverflow = document.body.style.overflow
    if (!dialog.open) dialog.showModal()
    document.body.style.overflow = 'hidden'
    return () => {
      if (dialog.open) dialog.close()
      document.body.style.overflow = previousOverflow
    }
  }, [picker])
  function openPicker(index: number) {
    if (locked || index > photos.length || index >= maxPhotos) return
    setSearch(''); setLimit(36); setPicker(index)
  }
  function choosePhoto(project: ManagedProject, image: string) {
    if (picker === null || locked || picker >= maxPhotos || picker > photos.length || !project.published || !eligiblePhotos(project).includes(image)) return
    if (photos.some((photo, i) => i !== picker && photo.image === image)) return
    const chosen: HeroPhoto = { slug: project.slug, image, mobilePosition: 'center' }
    setPhotos(previous => {
      if (previous.some((photo, i) => i !== picker && photo.image === image)) return previous
      if (picker === previous.length && previous.length < maxPhotos) return [...previous, chosen]
      return previous.map((photo, i) => i === picker ? (photo.image === image && photo.slug === project.slug ? photo : chosen) : photo)
    })
    setNotice(''); setPicker(null)
  }
  async function save() {
    if (locked || invalid || !dirty) return
    setSaving(true); setError(''); setNotice('')
    try {
      const data = await api(endpoint, { method: 'POST', body: JSON.stringify({ photos }) })
      setPhotos(data.photos); setSaved(data.photos); setNotice('Главная страница обновлена.')
    } catch (e) { setError((e as Error).message) } finally { setSaving(false) }
  }
  return <details className={heroStyles.settings}>
    <summary>{slotNames[slot]} <span>{ready ? photos.length + ' / ' + maxPhotos : ''}</span></summary>
    <div className={heroStyles.body}>
      <p className={styles.muted}>{isHero ? 'Выберите до трёх фотографий опубликованных кухонь. Первая открывается сразу, остальные автоматически меняются примерно каждые 8 секунд. Если ничего не выбрано, используется текущая обложка сайта.' : 'Выберите одну фотографию из опубликованных работ. Она не зависит от избранных проектов и других фотографий главной. Если фото не выбрано, используется автоматическая обложка.'}</p>
      {loading && <p role="status">Загружаем настройки…</p>}
      {photos.map((photo, index) => {
        const project = kitchens.find(p => p.slug === photo.slug)
        const valid = project && eligiblePhotos(project).includes(photo.image)
        return <div key={index} className={heroStyles.item}>
          <div className={heroStyles.previews}>
            <div className={heroStyles.desktop}>{valid && <img src={photo.image} alt="Предпросмотр на компьютере" loading="lazy"/>}</div>
            {isHero && <div className={heroStyles.mobile}>{valid && <img src={photo.image} alt="Предпросмотр на телефоне" loading="lazy" style={{ objectPosition: photo.mobilePosition === 'left' ? '18% center' : photo.mobilePosition === 'right' ? '82% center' : 'center' }}/>}</div>}
          </div>
          <div className={heroStyles.fields}>
            <strong>Фото {index + 1}{index === 0 ? ' · основное' : ''}</strong>
            <p className={styles.muted}>{valid ? project?.title : 'Фото недоступно — выберите другое'}</p>
            <button type="button" className={styles.secondary} disabled={locked} onClick={() => openPicker(index)}><ImagePlus size={16}/>Заменить фото</button>
            {isHero && <label>Кадр на телефоне<select disabled={locked} value={photo.mobilePosition} onChange={e => change(index, { mobilePosition: e.target.value as HeroPhoto['mobilePosition'] })}>
              <option value="left">Левая часть</option><option value="center">Центр</option><option value="right">Правая часть</option>
            </select></label>}
            <div className={heroStyles.actions}>
              {isHero && <><button type="button" className={styles.iconButton} disabled={locked || index === 0} onClick={() => move(index, -1)} aria-label="Переместить выше"><ArrowUp size={18}/></button>
              <button type="button" className={styles.iconButton} disabled={locked || index === photos.length - 1} onClick={() => move(index, 1)} aria-label="Переместить ниже"><ArrowDown size={18}/></button></>}
              <button type="button" className={styles.iconButton} disabled={locked} onClick={() => { setPhotos(previous => previous.filter((_, i) => i !== index)); setNotice('') }} aria-label="Убрать фото"><X size={18}/></button>
            </div>
          </div>
        </div>
      })}
      {ready && invalid && <p className={styles.error}>Уберите недоступные или повторяющиеся фотографии перед сохранением.</p>}
      {error && <p className={styles.error} role="alert">{error}</p>}
      {notice && <p className={styles.success} role="status">{notice}</p>}
      <div className={heroStyles.actions}>
        <button type="button" className={styles.secondary} disabled={locked || photos.length >= maxPhotos || !kitchens.some(p => eligiblePhotos(p).some(image => !photos.some(photo => photo.image === image)))} onClick={() => openPicker(photos.length)}><Plus size={16}/>Добавить фото</button>
        <button type="button" className={styles.primary} disabled={locked || invalid || !dirty} onClick={() => void save()}><Check size={16}/>{saving ? 'Сохраняем…' : 'Сохранить'}</button>
        {dirty && <button type="button" className={styles.secondary} disabled={locked} onClick={() => { setPhotos(saved); setNotice('') }}>Отмена</button>}
      </div>
    </div>
    {picker !== null && <dialog ref={pickerRef} className={heroStyles.picker} aria-labelledby={slot + "-picker-title"} onCancel={event => { event.preventDefault(); setPicker(null) }} onClick={event => { if (event.target === event.currentTarget) { const rect = event.currentTarget.getBoundingClientRect(); if (event.clientX < rect.left || event.clientX > rect.right || event.clientY < rect.top || event.clientY > rect.bottom) setPicker(null) } }}>
      <div className={heroStyles.pickerHeader}>
        <div><h2 id={slot + "-picker-title"}>Выберите фотографию</h2><p className={styles.muted}>Нажмите на нужное фото. Уже выбранные фотографии отмечены.</p></div>
        <button type="button" className={styles.iconButton} onClick={() => setPicker(null)} aria-label="Закрыть выбор фото"><X size={20}/></button>
      </div>
      <div className={heroStyles.pickerToolbar}>
        <label className={styles.search}><Search size={17}/><input aria-label="Поиск фотографий по названию проекта" placeholder="Поиск по названию проекта" value={search} onChange={event => { setSearch(event.target.value); setLimit(36) }}/></label>
        <span className={styles.muted}>Найдено: {matching.length}</span>
      </div>
      <div className={heroStyles.pickerScroll}>
        <div className={heroStyles.pickerGrid}>
          {matching.slice(0, limit).map(({ project, image, index }) => {
            const selectedIndex = photos.findIndex(photo => photo.image === image)
            const unavailable = selectedIndex !== -1 && selectedIndex !== picker
            return <button type="button" key={project.slug + ':' + image} className={heroStyles.choice} disabled={locked || unavailable} aria-label={project.title + ', фото ' + (index + 1) + (selectedIndex !== -1 ? ', выбрано' : '')} onClick={() => choosePhoto(project, image)}>
              <div className={heroStyles.thumbnail}><Image src={image} alt="" fill sizes="(max-width: 640px) 45vw, (max-width: 1000px) 30vw, 220px" loading="lazy"/>{selectedIndex !== -1 && <span className={heroStyles.chosen}><Check size={14}/> {selectedIndex + 1}</span>}</div>
              <span className={heroStyles.choiceTitle}>{project.title}</span><small>Фото {index + 1}</small>
            </button>
          })}
        </div>
        {!matching.length && <p className={styles.empty}>Фотографии не найдены.</p>}
        {matching.length > limit && <button type="button" className={`${styles.secondary} ${heroStyles.more}`} onClick={() => setLimit(n => n + 36)}>Показать ещё ({matching.length - limit})</button>}
      </div>
    </dialog>}
  </details>
}
