'use client'

import { Check, Share2, X } from 'lucide-react'
import { useEffect, useRef, useState } from 'react'
import type { Locale } from '@/data/i18n'
import { projectShareUrl } from '@/data/project-share'
import styles from './ProjectShare.module.css'

const labels = {
  lv: { share: 'Kopīgot projektu', copied: 'Saite nokopēta', copy: 'Kopēt saiti', close: 'Aizvērt', manual: 'Atlasiet un nokopējiet saiti.' },
  ru: { share: 'Поделиться проектом', copied: 'Ссылка скопирована', copy: 'Копировать ссылку', close: 'Закрыть', manual: 'Выделите и скопируйте ссылку.' },
  en: { share: 'Share project', copied: 'Link copied', copy: 'Copy link', close: 'Close', manual: 'Select and copy the link.' },
}

export function ProjectShare({ slug, title, lang, dark = false }: { slug: string; title: string; lang: Locale; dark?: boolean }) {
  const t = labels[lang]
  const [copied, setCopied] = useState(false)
  const [fallback, setFallback] = useState('')
  const [busy, setBusy] = useState(false)
  const pending = useRef(false)
  const timer = useRef<number | undefined>(undefined)
  const dialog = useRef<HTMLDialogElement>(null)
  const input = useRef<HTMLInputElement>(null)
  useEffect(() => () => window.clearTimeout(timer.current), [])
  useEffect(() => {
    const element = dialog.current
    if (!fallback || !element) return
    if (!element.open) element.showModal()
    input.current?.select()
    return () => { if (element.open) element.close() }
  }, [fallback])

  function showCopied() {
    setCopied(true)
    window.clearTimeout(timer.current)
    timer.current = window.setTimeout(() => setCopied(false), 2200)
  }
  async function copy(url: string) {
    try {
      if (!navigator.clipboard?.writeText) return false
      await navigator.clipboard.writeText(url)
      showCopied()
      return true
    } catch { return false }
  }
  async function share() {
    if (pending.current) return
    pending.current = true
    setBusy(true)
    const url = projectShareUrl(window.location.origin, slug, lang)
    try {
      const data = { title: title + ' | Virtuve un Skapis', url }
      if (typeof navigator.share === 'function') {
        try {
          if (!navigator.canShare || navigator.canShare(data)) {
            await navigator.share(data)
            return
          }
        } catch (error) {
          if (error instanceof Error && error.name === 'AbortError') return
        }
      }
      if (!(await copy(url))) setFallback(url)
    } finally {
      pending.current = false
      setBusy(false)
    }
  }

  return <>
    <button type="button" className={styles.share} data-dark={dark} aria-label={t.share} title={copied ? t.copied : t.share} disabled={busy} onClick={() => void share()}>
      {copied ? <Check size={19} aria-hidden="true"/> : <Share2 size={19} aria-hidden="true"/>}
    </button>
    <span role="status" className={styles.srOnly}>{copied ? t.copied : ''}</span>
    {fallback && <dialog ref={dialog} className={styles.dialog} aria-label={t.share} onCancel={event => { event.preventDefault(); setFallback('') }}>
      <div className={styles.heading}><strong>{t.share}</strong><button type="button" className={styles.close} aria-label={t.close} onClick={() => setFallback('')}><X size={20}/></button></div>
      <input ref={input} readOnly aria-label={t.share} value={fallback} onFocus={event => event.currentTarget.select()}/>
      <button type="button" className={styles.copy} onClick={async () => { if (await copy(fallback)) setFallback(''); else { input.current?.focus(); input.current?.select() } }}>{t.copy}</button>
      <p>{t.manual}</p>
    </dialog>}
  </>
}
