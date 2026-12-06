'use client'

import Image from 'next/image'
import { Maximize2, Minus, Plus, X, ChevronLeft, ChevronRight } from 'lucide-react'
import { useEffect, useRef, useState, type PointerEvent } from 'react'
import type { Locale } from '@/data/i18n'
import { clampTransform, zoomAt, distance, midpoint, initialTransform, type Point, type PhotoTransform } from '@/data/photo-zoom'
import styles from '@/app/projects/[slug]/project-photo.module.css'

const labels = {
  lv: { gallery: 'Projektu fotogrāfijas', open: 'Atvērt foto', close: 'Aizvērt', zoomIn: 'Palielināt', zoomOut: 'Samazināt', previous: 'Iepriekšējais foto', next: 'Nākamais foto' },
  ru: { gallery: 'Фотографии проекта', open: 'Открыть фото', close: 'Закрыть', zoomIn: 'Увеличить', zoomOut: 'Уменьшить', previous: 'Предыдущее фото', next: 'Следующее фото' },
  en: { gallery: 'Project photos', open: 'Open photo', close: 'Close', zoomIn: 'Zoom in', zoomOut: 'Zoom out', previous: 'Previous photo', next: 'Next photo' },
}

function PhotoViewer({ images, start, title, lang, close }: { images: string[]; start: number; title: string; lang: Locale; close: () => void }) {
  const t = labels[lang]
  const [index, setIndex] = useState(start)
  const [transform, setTransform] = useState(initialTransform)
  const current = useRef<PhotoTransform>(initialTransform)
  const dialog = useRef<HTMLDialogElement>(null)
  const stage = useRef<HTMLDivElement>(null)
  const image = useRef<HTMLImageElement>(null)
  const pointers = useRef(new Map<number, Point>())
  const gesture = useRef<{ transform: PhotoTransform; point: Point; distance: number } | null>(null)
  const swipe = useRef<{ point: Point; eligible: boolean } | null>(null)
  const lastTap = useRef(0)

  function bounds() {
    return { width: stage.current?.clientWidth || 0, height: stage.current?.clientHeight || 0, imageWidth: image.current?.naturalWidth || 0, imageHeight: image.current?.naturalHeight || 0 }
  }
  function apply(value: PhotoTransform) {
    current.current = clampTransform(value, bounds())
    setTransform(current.current)
  }
  function changeZoom(ratio: number, anchor: Point = { x: 0, y: 0 }) {
    apply(zoomAt(current.current, ratio, anchor, anchor, bounds()))
  }
  function move(delta: number) {
    const next = index + delta
    if (next < 0 || next >= images.length) return
    pointers.current.clear(); gesture.current = null; swipe.current = null; lastTap.current = 0
    apply(initialTransform)
    setIndex(next)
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
    if (event.pointerType === 'mouse' && event.button !== 0) return
    const p = point(event)
    pointers.current.set(event.pointerId, p)
    event.currentTarget.setPointerCapture(event.pointerId)
    if (pointers.current.size === 1) swipe.current = { point: p, eligible: current.current.scale === 1 }
    else if (swipe.current) swipe.current.eligible = false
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
    if (cancelled || !s?.eligible || current.current.scale !== 1) { lastTap.current = 0; return }
    const dx = p.x - s.point.x, dy = p.y - s.point.y
    if (Math.abs(dx) > 55 && Math.abs(dx) > Math.abs(dy) * 1.4) { move(dx < 0 ? 1 : -1); lastTap.current = 0; return }
    if (Math.hypot(dx, dy) < 10 && event.pointerType !== 'mouse') {
      const now = Date.now()
      if (now - lastTap.current < 300) { changeZoom(2.5, p); lastTap.current = 0 }
      else lastTap.current = now
    }
  }

  return <dialog ref={dialog} className={styles.viewer} aria-label={t.gallery} onCancel={event => { event.preventDefault(); close() }} onKeyDown={event => {
    if (event.key === 'ArrowLeft' || event.key === 'ArrowRight') { event.preventDefault(); move(event.key === 'ArrowLeft' ? -1 : 1) }
    if (event.key === '+' || event.key === '=') { event.preventDefault(); changeZoom(1.5) }
    if (event.key === '-') { event.preventDefault(); changeZoom(1 / 1.5) }
  }}>
    <div className={styles.viewerToolbar}>
      <span className={styles.viewerCount} aria-live="polite">{index + 1} / {images.length}</span>
      <div className={styles.viewerActions}>
        <button type="button" aria-label={t.zoomOut} disabled={transform.scale <= 1} onClick={() => changeZoom(1 / 1.5)}><Minus size={22}/></button>
        <button type="button" aria-label={t.zoomIn} disabled={transform.scale >= 5} onClick={() => changeZoom(1.5)}><Plus size={22}/></button>
        <button type="button" aria-label={t.close} autoFocus onClick={close}><X size={25}/></button>
      </div>
    </div>
    <div ref={stage} className={styles.viewerStage} onPointerDown={down} onPointerMove={pointerMove} onPointerUp={up} onPointerCancel={event => up(event, true)} onLostPointerCapture={event => up(event, true)} onDoubleClick={event => {
      if (event.detail !== 2) return
      const rect = event.currentTarget.getBoundingClientRect()
      if (current.current.scale > 1) apply(initialTransform)
      else changeZoom(2.5, { x: event.clientX - rect.left - rect.width / 2, y: event.clientY - rect.top - rect.height / 2 })
    }}>
      {/* Use the stored photo directly so details are not limited to thumbnail resolution. */}
      <img key={images[index]} ref={image} src={images[index]} alt={title + ' · ' + (index + 1)} draggable={false} onLoad={() => apply(current.current)} style={{ transform: 'translate(' + transform.x + 'px,' + transform.y + 'px) scale(' + transform.scale + ')' }}/>
    </div>
    {images.length > 1 && <div className={styles.viewerNav}>
      <button type="button" aria-label={t.previous} disabled={index === 0} onClick={() => move(-1)}><ChevronLeft size={25}/></button>
      <button type="button" aria-label={t.next} disabled={index === images.length - 1} onClick={() => move(1)}><ChevronRight size={25}/></button>
    </div>}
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
