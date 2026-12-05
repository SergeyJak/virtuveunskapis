'use client'

import Image from 'next/image'
import Link from 'next/link'
import { useState } from 'react'
import { ArrowRight, ChevronLeft, ChevronRight } from 'lucide-react'
import type { HeroPhoto } from '@/lib/admin-hero'
import { copy, withLocale, type Locale } from '@/data/i18n'
import styles from './HomeHero.module.css'

const labels = {
  lv: { title: 'Virtuves un mēbeles pēc individuāliem izmēriem', contact: 'Apspriest projektu', work: 'Apskatīt darbus', previous: 'Iepriekšējais foto', next: 'Nākamais foto', gallery: 'Projektu fotogrāfijas', photo: 'Foto', unavailable: 'Foto nav pieejams' },
  ru: { title: 'Кухни и мебель по индивидуальным размерам', contact: 'Обсудить проект', work: 'Смотреть работы', previous: 'Предыдущее фото', next: 'Следующее фото', gallery: 'Фотографии проектов', photo: 'Фото', unavailable: 'Фото недоступно' },
  en: { title: 'Made-to-measure kitchens and furniture', contact: 'Discuss your project', work: 'View our work', previous: 'Previous photo', next: 'Next photo', gallery: 'Project photos', photo: 'Photo', unavailable: 'Photo unavailable' },
}
const fallback: HeroPhoto = { slug: '', image: '/images/hero.jpg', mobilePosition: 'center' }

export function HomeHero({ photos, lang }: { photos: HeroPhoto[]; lang: Locale }) {
  const t = labels[lang]
  const slides = photos.length ? photos : [fallback]
  const [active, setActive] = useState(0)
  const [requested, setRequested] = useState<number | null>(null)
  const [mounted, setMounted] = useState<number[]>([0])
  const [loaded, setLoaded] = useState<number[]>([])
  const [failed, setFailed] = useState<number[]>([])
  const [error, setError] = useState(false)

  const canMove = slides.some((_, index) => index !== active && !failed.includes(index))

  function choose(index: number) {
    if (index === active || requested !== null || failed.includes(index)) return
    setError(false)
    if (loaded.includes(index)) { setActive(index); return }
    setRequested(index)
    setMounted(previous => previous.includes(index) ? previous : [...previous, index])
  }
  function move(direction: number) {
    for (let step = 1; step < slides.length; step++) {
      const index = (active + direction * step + slides.length) % slides.length
      if (!failed.includes(index)) { choose(index); return }
    }
  }

  return <section className={styles.hero}>
    <div className={styles.photos} aria-hidden="true">
      {mounted.map(index => {
        const slide = slides[index]
        if (!slide || failed.includes(index)) return null
        return <div key={slide.image} className={`${styles.layer} ${index === active ? styles.active : ''}`} data-position={slide.mobilePosition}>
          <Image src={slide.image} alt="" fill sizes="100vw" priority={index === 0} loading={index === 0 ? undefined : 'eager'} onLoad={() => {
            setLoaded(previous => previous.includes(index) ? previous : [...previous, index])
            if (requested === index) { setActive(index); setRequested(null) }
          }} onError={() => {
            setFailed(previous => previous.includes(index) ? previous : [...previous, index])
            if (requested === index) { setRequested(null); setError(true) }
          }}/>
        </div>
      })}
      {failed.includes(active) && slides[active]?.image !== fallback.image && <div className={`${styles.layer} ${styles.active}`}><Image src={fallback.image} alt="" fill sizes="100vw"/></div>}
    </div>
    <div className={styles.shade}/>
    <div className={`container ${styles.content}`}>
      <p className={styles.eyebrow}>VIRTUVE UN SKAPIS</p>
      <h1>{t.title}</h1>
      <p className={styles.lead}>{copy[lang].home.heroText}</p>
      <div className={styles.buttons}>
        <Link className="button button-primary" href={withLocale('/contacts', lang)}>{t.contact}<ArrowRight size={18}/></Link>
        <Link className="button button-ghost" href={withLocale('/portfolio', lang)}>{t.work}</Link>
      </div>
    </div>
    {slides.length > 1 && <div className={`container ${styles.controls}`} role="group" aria-label={t.gallery}>
      <button type="button" onClick={() => move(-1)} disabled={requested !== null || !canMove} aria-label={t.previous}><ChevronLeft size={20}/></button>
      <span className={styles.count} aria-live="polite">{String(active + 1).padStart(2, '0')} / {String(slides.length).padStart(2, '0')}</span>
      <div className={styles.dots}>{slides.map((slide, index) => <button key={slide.image} type="button" className={index === active ? styles.dotActive : ''} disabled={requested !== null || failed.includes(index)} aria-label={`${t.photo} ${index + 1}`} aria-pressed={index === active} onClick={() => choose(index)}/>)}</div>
      <button type="button" onClick={() => move(1)} disabled={requested !== null || !canMove} aria-label={t.next}><ChevronRight size={20}/></button>
      {error && <span role="status" className={styles.error}>{t.unavailable}</span>}
    </div>}
  </section>
}
