'use client'

import Image from 'next/image'
import Link from 'next/link'
import { useEffect, useRef, useState } from 'react'
import { ArrowRight } from 'lucide-react'
import type { HeroPhoto } from '@/lib/admin-hero'
import { copy, withLocale, type Locale } from '@/data/i18n'
import styles from './HomeHero.module.css'

const labels = {
  lv: { title: 'Virtuves un mēbeles pēc individuāliem izmēriem', contact: 'Apspriest projektu', work: 'Apskatīt darbus' },
  ru: { title: 'Кухни и мебель по индивидуальным размерам', contact: 'Обсудить проект', work: 'Смотреть работы' },
  en: { title: 'Made-to-measure kitchens and furniture', contact: 'Discuss your project', work: 'View our work' },
}
const fallback: HeroPhoto = { slug: '', image: '/images/hero.jpg', mobilePosition: 'center' }
const interval = 8000
const imageTimeout = 20000

export function HomeHero({ photos, lang }: { photos: HeroPhoto[]; lang: Locale }) {
  const t = labels[lang]
  const slides = photos.length ? photos : [fallback]
  const heroRef = useRef<HTMLElement>(null)
  const [frame, setFrame] = useState<{ active: number; previous: number | null }>({ active: 0, previous: null })
  const { active, previous } = frame
  const [requested, setRequested] = useState<number | null>(null)
  const [mounted, setMounted] = useState<number[]>([0])
  const [loaded, setLoaded] = useState<number[]>([])
  const [failed, setFailed] = useState<number[]>([])
  const [visible, setVisible] = useState(false)
  const [inViewport, setInViewport] = useState(false)
  const [reducedMotion, setReducedMotion] = useState(true)

  useEffect(() => {
    const media = window.matchMedia('(prefers-reduced-motion: reduce)')
    const sync = () => { setVisible(!document.hidden); setReducedMotion(media.matches) }
    sync()
    document.addEventListener('visibilitychange', sync)
    media.addEventListener('change', sync)
    if (!('IntersectionObserver' in window)) {
      setInViewport(true)
      return () => { document.removeEventListener('visibilitychange', sync); media.removeEventListener('change', sync) }
    }
    const observer = new IntersectionObserver(entries => setInViewport(entries.some(entry => entry.isIntersecting)), { threshold: 0 })
    if (heroRef.current) observer.observe(heroRef.current)
    return () => {
      document.removeEventListener('visibilitychange', sync)
      media.removeEventListener('change', sync)
      observer.disconnect()
    }
  }, [])

  const canRotate = visible && inViewport && !reducedMotion && slides.length > 1
  const next = Array.from({ length: slides.length - 1 }, (_, step) => (active + step + 1) % slides.length).find(index => !failed.includes(index))

  // Allow the first image to finish before starting its viewing interval.
  useEffect(() => {
    if (!canRotate || requested !== null || next === undefined || (!loaded.includes(active) && !failed.includes(active))) return
    const timer = window.setTimeout(() => {
      setMounted(values => values.includes(next) ? values : [...values, next])
      setRequested(next)
    }, interval)
    return () => window.clearTimeout(timer)
  }, [canRotate, requested, next, active, loaded, failed])

  // Only reveal a fully loaded image. Retain the previous image underneath it
  // throughout the fade so slow or broken images never cause a black flash.
  useEffect(() => {
    if (requested === null) return
    if (!canRotate || failed.includes(requested)) { setRequested(null); return }
    if (loaded.includes(requested)) {
      setFrame(current => ({ active: requested, previous: current.active }))
      setRequested(null)
      return
    }
    const timer = window.setTimeout(() => {
      setFailed(values => values.includes(requested) ? values : [...values, requested])
      setRequested(null)
    }, imageTimeout)
    return () => window.clearTimeout(timer)
  }, [requested, canRotate, loaded, failed])

  useEffect(() => {
    if (previous === null) return
    const timer = window.setTimeout(() => setFrame(current => ({ ...current, previous: null })), 1300)
    return () => window.clearTimeout(timer)
  }, [previous, active])

  return <section ref={heroRef} className={styles.hero}>
    <div className={styles.photos} aria-hidden="true">
      {failed.includes(0) && slides[0].image !== fallback.image && <div className={styles.fallback}><Image src={fallback.image} alt="" fill sizes="100vw"/></div>}
      {mounted.map(index => {
        const slide = slides[index]
        if (!slide || failed.includes(index)) return null
        const layer = index === active ? styles.active : index === previous ? styles.previous : ''
        return <div key={slide.image} className={`${styles.layer} ${layer}`} data-position={slide.mobilePosition}>
          <Image src={slide.image} alt="" fill sizes="100vw" priority={index === 0} loading={index === 0 ? undefined : 'eager'} onLoad={() => {
            setLoaded(values => values.includes(index) ? values : [...values, index])
          }} onError={() => {
            setFailed(values => values.includes(index) ? values : [...values, index])
          }}/>
        </div>
      })}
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
  </section>
}
