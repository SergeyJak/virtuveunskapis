'use client'

import { FormEvent, useState } from 'react'
import { withLocale, type Locale } from '@/data/i18n'
import type { Category } from '@/data/project-categories'
import { projectShareUrl } from '@/data/project-share'

const CONTACT_ENDPOINT = 'https://formsubmit.co/ajax/andrej.petjko@gmail.com'

const formCopy: Record<Locale, { name:string; phone:string; email:string; type:string; options:string[]; message:string; send:string; sending:string; successTitle:string; successText:string; error:string }> = {
  lv: { name:'Vārds', phone:'Tālrunis', email:'E-pasts (nav obligāts)', type:'Ko vēlaties izgatavot?', options:['Virtuvi','Skapi','Garderobi','Vannas istabas mēbeles','Citu'], message:'Īss apraksts', send:'Nosūtīt pieteikumu', sending:'Nosūtām…', successTitle:'Paldies!', successText:'Pieteikums ir nosūtīts. Mēs sazināsimies ar jums tuvākajā laikā.', error:'Pieteikumu neizdevās nosūtīt. Lūdzu, mēģiniet vēlreiz vai sazinieties ar mums pa tālruni.' },
  ru: { name:'Имя', phone:'Телефон', email:'E-mail (необязательно)', type:'Что вы хотите изготовить?', options:['Кухню','Шкаф','Гардеробную','Мебель для ванной','Другое'], message:'Краткое описание', send:'Отправить заявку', sending:'Отправляем…', successTitle:'Спасибо!', successText:'Заявка отправлена. Мы свяжемся с вами в ближайшее время.', error:'Не удалось отправить заявку. Попробуйте ещё раз или свяжитесь с нами по телефону.' },
  en: { name:'Name', phone:'Phone', email:'Email (optional)', type:'What would you like us to make?', options:['Kitchen','Wardrobe','Walk-in closet','Bathroom furniture','Other'], message:'Short description', send:'Send request', sending:'Sending…', successTitle:'Thank you!', successText:'Your request has been sent. We will contact you shortly.', error:'We could not send your request. Please try again or contact us by phone.' },
}

export function ContactForm({ lang = 'lv', project }: { lang?: Locale; project?: { slug: string; title: string; category: Category } }) {
  const [sent, setSent] = useState(false)
  const [sending, setSending] = useState(false)
  const [error, setError] = useState('')
  const t = formCopy[lang]
  const contextLabel = lang === 'ru' ? 'Понравившийся проект' : lang === 'en' ? 'Project reference' : 'Izvēlētais projekts'
  const defaultType = project ? t.options[project.category === 'kitchens' ? 0 : project.category === 'wardrobes' ? 1 : 3] : t.options[0]

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (sending) return
    setSending(true)
    setError('')
    const form = event.currentTarget
    const data = new FormData(form)
    const email = String(data.get('email') || '').trim()
    const payload = {
      name: String(data.get('name') || '').trim(),
      phone: String(data.get('phone') || '').trim(),
      ...(email ? { email } : {}),
      type: String(data.get('type') || '').trim(),
      message: String(data.get('message') || '').trim(),
      ...(project ? { project: project.title, project_url: projectShareUrl(window.location.origin, project.slug, lang) } : {}),
      _subject: 'Jauns pieteikums no virtuveunskapis.lv',
      _template: 'table',
      _honey: String(data.get('_honey') || ''),
    }
    try {
      const response = await fetch(CONTACT_ENDPOINT, { method: 'POST', headers: { 'Content-Type': 'application/json', Accept: 'application/json' }, body: JSON.stringify(payload) })
      if (!response.ok) throw new Error('Request failed')
      const result = await response.json().catch(() => null)
      if (result && result.success === false) throw new Error('Submission failed')
      form.reset()
      setSent(true)
    } catch {
      setError(t.error)
    } finally {
      setSending(false)
    }
  }

  if (sent) return <div className="form-success" role="status"><h2>{t.successTitle}</h2><p>{t.successText}</p></div>

  return <>
    <form className="contact-form" onSubmit={submit}>
      {project && <div className="project-reference"><span>{contextLabel}</span><a href={withLocale("/projects/" + encodeURIComponent(project.slug), lang)}>{project.title}</a></div>}
      <label>{t.name}<input required name="name" autoComplete="name" /></label>
      <label>{t.phone}<input required name="phone" type="tel" autoComplete="tel" inputMode="tel" /></label>
      <label>{t.email}<input name="email" type="email" autoComplete="email" inputMode="email" maxLength={254} /></label>
      <label>{t.type}<select name="type" defaultValue={defaultType}>{t.options.map(option => <option key={option}>{option}</option>)}</select></label>
      <label>{t.message}<textarea name="message" rows={4} /></label>
      <input className="form-honeypot" type="text" name="_honey" tabIndex={-1} autoComplete="off" aria-hidden="true" />
      {error && <p className="form-error" role="alert">{error}</p>}
      <button className="button button-primary" type="submit" disabled={sending} aria-busy={sending}>{sending ? t.sending : t.send}</button>
    </form>
    <style jsx>{`
      .project-reference { display:grid; gap:5px; padding:12px 14px; background:#f2ebe0; border:1px solid #e6d9c7; border-left:3px solid #b68d54; border-radius:10px; overflow-wrap:anywhere; }
      .project-reference span { font-size:12px; color:#665d52; }
      .project-reference a { font-size:15px; font-weight:600; color:#30271e; text-decoration:underline; }
      .form-honeypot { position:absolute; width:1px; height:1px; padding:0; margin:-1px; overflow:hidden; clip:rect(0,0,0,0); white-space:nowrap; border:0; }
      .form-error { margin:0; padding:12px 14px; border:1px solid rgba(138,54,38,.22); background:rgba(138,54,38,.07); border-radius:8px; color:#7b3528; font-size:14px; line-height:1.5; }
      button:disabled { cursor:wait; opacity:.68; }
    `}</style>
  </>
}
