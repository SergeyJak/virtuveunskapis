'use client'

import Image from 'next/image'
import { Maximize2, MoveHorizontal, X } from 'lucide-react'
import { useEffect, useRef, useState, type PointerEvent } from 'react'
import type { Locale } from '@/data/i18n'
import { clampTransform, zoomAt, distance, midpoint, initialTransform, swipeOffset, swipeDirection, type Point, type PhotoTransform } from '@/data/photo-zoom'
import styles from '@/app/projects/[slug]/project-photo.module.css'

const labels = {
  lv: { gallery: 'Projektu fotogrāfijas', open: 'Atvērt foto', close: 'Aizvērt' },
  ru: { gallery: 'Фотографии проекта', open: 'Открыть фото', close: 'Закрыть' },
  en: { gallery: 'Project photos', open: 'Open photo', close: 'Close' },
}

function PhotoViewer({ images, start, title, lang, close }: { images: string[]; start: number; title: string; lang: Locale; close: () => void }) {
  const t = labels[lang]
  const [index, setIndex] = useState(start)
  const [swiped, setSwiped] = useState(false)
  const [offset, setOffset] = useState(0)
  const [settling, setSettling] = useState(false)
  const settlingRef = useRef(false)
  const animationTimer = useRef<number | undefined>(undefined)
  const [transform, setTransform] = useState(initialTransform)
  const current = useRef<PhotoTransform>(initialTransform)
  const dialog = useRef<HTMLDialogElement>(null)
  const stage = useRef<HTMLDivElement>(null)
  const image = useRef<HTMLImageElement>(null)
  const pointers = useRef(new Map<number, Point>())
  const gesture = useRef<{ transform: PhotoTransform; point: Point; distance: number } | null>(null)
  const swipe = useRef<{ point: Point; eligible: boolean; axis: 'x' | 'y' | null } | null>(null)

  function bounds() {
    return { width: stage.current?.clientWidth || 0, height: stage.current?.clientHeight || 0, imageWidth: image.current?.naturalWidth || 0, imageHeight: image.current?.naturalHeight || 0 }
  }
  function apply(value: PhotoTransform) {
    current.current = clampTransform(value, bounds())
    setTransform(current.current)
  }
  function changeZoom(ratio: number, anchor: Point = { x: 0, y: 0 }) {
    if (settlingRef.current || pointers.current.size) return
    apply(zoomAt(current.current, ratio, anchor, anchor, bounds()))
  }
  function settle(delta: number) {
    if (settlingRef.current) return
    const next = Math.max(0, Math.min(images.length - 1, index + delta))
    const width = stage.current?.clientWidth || 0
    const finish = () => {
      if (next !== index) {
        apply(initialTransform)
        setIndex(next)
        setSwiped(true)
      }
      setOffset(0)
      setSettling(false)
      settlingRef.current = false
    }
    if (!width || window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
      finish()
      return
    }
    settlingRef.current = true
    setSettling(true)
    setOffset((index - next) * width)
    animationTimer.current = window.setTimeout(finish, 300)
  }
  function move(delta: number) {
    if (settlingRef.current || pointers.current.size || index + delta < 0 || index + delta >= images.length) return
    apply(initialTransform)
    settle(delta)
  }
  useEffect(() => {
    const element = dialog.current
    if (!element) return
    const focused = document.activeElement as HTMLElement | null
    const overflow = document.body.style.overflow
    element.showModal()
    document.body.style.overflow = 'hidden'
    function resize() { apply(current.current) }
    window.addEventListener('resize', resize)
    return () => {
      window.clearTimeout(animationTimer.current)
      window.removeEventListener('resize', resize)
      document.body.style.overflow = overflow
      if (element.open) element.close()
      focused?.focus({ preventScroll: true })
    }
  }, [])

  useEffect(() => {
    const element = stage.current
    if (!element) return
    function wheel(event: WheelEvent) {
      event.preventDefault()
      const rect = element!.getBoundingClientRect()
      changeZoom(Math.exp(-event.deltaY * .002), { x: event.clientX - rect.left - rect.width / 2, y: event.clientY - rect.top - rect.height / 2 })
    }
    element.addEventListener('wheel', wheel, { passive: false })
    return () => element.removeEventListener('wheel', wheel)
  }, [])

  function point(event: PointerEvent<HTMLDivElement>): Point {
    const rect = event.currentTarget.getBoundingClientRect()
    return { x: event.clientX - rect.left - rect.width / 2, y: event.clientY - rect.top - rect.height / 2 }
  }
  function rebase() {
    const [a, b] = Array.from(pointers.current.values())
    gesture.current = a ? { transform: current.current, point: b ? midpoint(a, b) : a, distance: b ? Math.max(1, distance(a, b)) : 0 } : null
  }
  function down(event: PointerEvent<HTMLDivElement>) {
    if (settlingRef.current || (event.pointerType === 'mouse' && event.button !== 0)) return
    const p = point(event)
    pointers.current.set(event.pointerId, p)
    event.currentTarget.setPointerCapture(event.pointerId)
    if (pointers.current.size === 1) swipe.current = { point: p, eligible: current.current.scale === 1, axis: null }
    else if (swipe.current) { swipe.current.eligible = false; setOffset(0) }
    rebase()
  }
  function pointerMove(event: PointerEvent<HTMLDivElement>) {
    if (!pointers.current.has(event.pointerId)) return
    pointers.current.set(event.pointerId, point(event))
    const [a, b] = Array.from(pointers.current.values())
    const g = gesture.current
    if (!g || !a) return
    if (b && g.distance) {
      apply(zoomAt(g.transform, distance(a, b) / g.distance, g.point, midpoint(a, b), bounds()))
    } else if (g.transform.scale > 1) {
      apply({ ...g.transform, x: g.transform.x + a.x - g.point.x, y: g.transform.y + a.y - g.point.y })
    } else if (swipe.current?.eligible) {
      const s = swipe.current
      const dx = a.x - s.point.x, dy = a.y - s.point.y
      if (!s.axis && Math.hypot(dx, dy) >= 8) s.axis = Math.abs(dx) > Math.abs(dy) * 1.4 ? 'x' : 'y'
      if (s.axis === 'x') setOffset(swipeOffset(dx, event.currentTarget.clientWidth, index, images.length))
    }
  }
  function up(event: PointerEvent<HTMLDivElement>, cancelled = false) {
    if (!pointers.current.has(event.pointerId)) return
    const p = point(event)
    pointers.current.delete(event.pointerId)
    if (event.currentTarget.hasPointerCapture(event.pointerId)) event.currentTarget.releasePointerCapture(event.pointerId)
    if (pointers.current.size) { rebase(); return }
    const s = swipe.current
    swipe.current = null; gesture.current = null
    if (!s?.eligible || current.current.scale !== 1) { setOffset(0); return }
    if (s.axis === 'x') {
      const delta = cancelled ? 0 : swipeDirection(p.x - s.point.x, p.y - s.point.y, event.currentTarget.clientWidth, index, images.length)
      settle(delta)
    } else setOffset(0)
  }

  const gestureLabel = lang === 'ru' ? 'Свайп или клавиши влево и вправо. Масштаб двумя пальцами, колесом мыши или клавишами плюс и минус.' : lang === 'en' ? 'Swipe or use left and right arrow keys. Zoom with two fingers, the mouse wheel or plus and minus keys.' : 'Velciet pa kreisi vai pa labi vai izmantojiet bulttaustiņus. Tuviniet ar diviem pirkstiem, peles ritenīti vai plusa un mīnusa taustiņiem.'

  return <dialog ref={dialog} className={styles.viewer} aria-label={t.gallery} aria-describedby="photo-viewer-gestures" onCancel={event => { event.preventDefault(); close() }} onKeyDown={event => {
    if (event.key === 'ArrowLeft' || event.key === 'ArrowRight') { event.preventDefault(); move(event.key === 'ArrowLeft' ? -1 : 1) }
    if (event.key === '+' || event.key === '=') { event.preventDefault(); changeZoom(1.5) }
    if (event.key === '-') { event.preventDefault(); changeZoom(1 / 1.5) }
  }}>
    <span id="photo-viewer-gestures" className={styles.viewerSrOnly}>{gestureLabel}</span>
    <div className={styles.viewerToolbar}>
      <span className={styles.viewerCount} aria-live="polite">{index + 1} / {images.length}</span>
      <button type="button" className={styles.viewerClose} aria-label={t.close} autoFocus onClick={close}><X size={25}/></button>
    </div>
    <div ref={stage} className={styles.viewerStage} onPointerDown={down} onPointerMove={pointerMove} onPointerUp={event => up(event)} onPointerCancel={event => up(event, true)} onLostPointerCapture={event => up(event, true)}>
      <div className={styles.viewerTrack} data-settling={settling} style={{ transform: 'translate3d(' + offset + 'px,0,0)' }}>
        {images.map((src, i) => Math.abs(i - index) <= 1 ? <div key={i} className={styles.viewerSlide} style={{ left: (i - index) * 100 + '%' }} aria-hidden={i !== index}>
          {/* Keep the neighboring photos loaded, and use stored resolution for zoom. */}
          <img ref={i === index ? image : undefined} src={src} alt={i === index ? title + ' · ' + (i + 1) : ''} draggable={false} decoding="async" onLoad={i === index ? () => apply(current.current) : undefined} style={i === index ? { transform: 'translate(' + transform.x + 'px,' + transform.y + 'px) scale(' + transform.scale + ')' } : undefined}/>
        </div> : null)}
      </div>
    </div>
    {images.length > 1 && !swiped && transform.scale === 1 && <span className={styles.viewerSwipeHint} aria-hidden="true"><MoveHorizontal size={22}/></span>}
  </dialog>
}

export function ProjectPhotoGallery({ images, title, lang }: { images: string[]; title: string; lang: Locale }) {
  const [opened, setOpened] = useState<number | null>(null)
  const t = labels[lang]
  return <>
    <section className={styles.gallery} aria-label={t.gallery}>
      {images.map((image, index) => <button type="button" className={styles.photo} key={image} onClick={() => setOpened(index)} aria-label={t.open + ' ' + (index + 1)}>
        <Image src={image} alt={title + ' · ' + (index + 1)} fill priority={index === 0} sizes="(max-width: 1180px) 100vw, 1180px"/>
        <span className={styles.expand} aria-hidden="true"><Maximize2 size={18}/></span>
      </button>)}
    </section>
    {opened !== null && <PhotoViewer images={images} title={title} lang={lang} start={opened} close={() => setOpened(null)}/>}
  </>
}
