'use client'

import Image from 'next/image'
import { useEffect, useState } from 'react'
import { ArrowDown, ArrowUp, Check, X } from 'lucide-react'
import type { ManagedProject } from '@/lib/admin-projects'
import { hasCategory } from '@/data/project-categories'
import styles from './admin.module.css'
import featured from './FeaturedSettings.module.css'

export function FeaturedSettings({ projects, api, disabled }: { projects: ManagedProject[]; api: (path: string, options?: RequestInit) => Promise<any>; disabled: boolean }) {
  const [expanded, setExpanded] = useState(false)
  const [slugs, setSlugs] = useState<string[]>([])
  const [saved, setSaved] = useState<string[]>([])
  const [ready, setReady] = useState(false)
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState('')
  const [notice, setNotice] = useState('')
  const [query, setQuery] = useState('')
  const [category, setCategory] = useState('')
  const [limit, setLimit] = useState(24)
  const published = projects.filter(p => p.published)
  const locked = disabled || !ready || saving
  const dirty = JSON.stringify(saved) !== JSON.stringify(slugs)
  const invalid = slugs.some(slug => !published.some(p => p.slug === slug))
  const visible = published.filter(p => (!category || hasCategory(p, category)) && p.title.toLowerCase().includes(query.trim().toLowerCase()))
  useEffect(() => {
    let active = true
    api('featured').then(data => {
      if (active) { setSaved(data.slugs); setSlugs(data.slugs); setReady(true) }
    }).catch(e => { if (active) setError(e.message) })
    return () => { active = false }
  }, [api])
  function toggle(slug: string) {
    setSlugs(previous => previous.includes(slug) ? previous.filter(s => s !== slug) : previous.length < 6 ? [...previous, slug] : previous)
    setNotice('')
  }
  function move(index: number, delta: number) {
    setSlugs(previous => {
      const next = [...previous]
      const other = index + delta
      if (other < 0 || other >= next.length) return previous
      ;[next[index], next[other]] = [next[other], next[index]]
      return next
    })
    setNotice('')
  }
  async function save() {
    if (locked || invalid || !dirty) return
    setSaving(true); setError(''); setNotice('')
    try {
      const data = await api('featured', { method: 'POST', body: JSON.stringify({ slugs }) })
      setSaved(data.slugs); setSlugs(data.slugs); setNotice('Избранные проекты обновлены.')
    } catch (e) { setError((e as Error).message) } finally { setSaving(false) }
  }
  return <details className={featured.settings} onToggle={event => setExpanded(event.currentTarget.open)}>
    <summary>Избранные проекты главной страницы <span>{ready ? slugs.length + ' / 6' : ''}</span></summary>
    {expanded && <div className={featured.body}>
      <p className={styles.muted}>Выберите до шести опубликованных работ. Они появятся на главной в выбранном порядке. Фотография блока «О компании» и обложки категорий настраиваются отдельно. Если ничего не выбрано, показывается по одной работе из каждой доступной категории.</p>
      {!ready && !error && <p role="status">Загружаем настройки…</p>}
      {slugs.length > 0 && <div className={featured.selected}>
        {slugs.map((slug, index) => {
          const project = published.find(p => p.slug === slug)
          return <div key={slug} className={featured.selectedRow}>
            <span className={featured.order}>{index + 1}</span>
            {project && <div className={featured.preview}><Image src={project.cover} alt="" fill sizes="64px"/></div>}
            <span className={featured.selectedTitle}>{project?.title || 'Проект скрыт или недоступен'}</span>
            <div className={featured.actions}>
              <button type="button" className={styles.iconButton} disabled={locked || index === 0} onClick={() => move(index, -1)} aria-label="Переместить выше"><ArrowUp size={16}/></button>
              <button type="button" className={styles.iconButton} disabled={locked || index === slugs.length - 1} onClick={() => move(index, 1)} aria-label="Переместить ниже"><ArrowDown size={16}/></button>
              <button type="button" className={styles.iconButton} disabled={locked} onClick={() => toggle(slug)} aria-label="Убрать проект"><X size={16}/></button>
            </div>
          </div>
        })}
      </div>}
      <div className={featured.filters}>
        <input aria-label="Поиск проектов" placeholder="Поиск по названию" value={query} onChange={e => { setQuery(e.target.value); setLimit(24) }}/>
        <select aria-label="Категория" value={category} onChange={e => { setCategory(e.target.value); setLimit(24) }}>
          <option value="">Все категории</option><option value="kitchens">Кухни</option><option value="wardrobes">Шкафы</option><option value="bathrooms">Ванные комнаты</option>
        </select>
      </div>
      <div className={featured.grid}>
        {visible.slice(0, limit).map(project => {
          const selected = slugs.includes(project.slug)
          return <button type="button" key={project.slug} className={featured.choice} aria-pressed={selected} disabled={locked || (!selected && slugs.length >= 6)} onClick={() => toggle(project.slug)}>
            <div className={featured.image}><Image src={project.cover} alt="" fill sizes="(max-width:640px) 42vw, 180px" loading="lazy"/>{selected && <span className={featured.badge}><Check size={14}/> {slugs.indexOf(project.slug) + 1}</span>}</div>
            <span>{project.title}</span>
          </button>
        })}
      </div>
      {!visible.length && <p className={styles.muted}>Проекты не найдены.</p>}
      {visible.length > limit && <button className={styles.secondary} type="button" onClick={() => setLimit(n => n + 24)}>Показать ещё ({visible.length - limit})</button>}
      {invalid && <p className={styles.error}>Уберите недоступные проекты перед сохранением.</p>}
      {error && <p role="alert" className={styles.error}>{error}</p>}
      {notice && <p role="status" className={styles.muted}>{notice}</p>}
      <div className={featured.actions}>
        <button type="button" className={styles.primary} disabled={locked || invalid || !dirty} onClick={() => void save()}><Check size={16}/>{saving ? 'Сохраняем…' : 'Сохранить'}</button>
        {dirty && <button className={styles.secondary} type="button" disabled={locked} onClick={() => { setSlugs(saved); setNotice('') }}>Отмена</button>}
      </div>
    </div>}
  </details>
}
