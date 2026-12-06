import Image from 'next/image'
import Link from 'next/link'
import { ArrowRight, CalendarCheck, Layers3, MessageCircle, Monitor, Ruler, Settings, ShieldCheck, Truck } from 'lucide-react'
import { copy, withLocale, type Locale } from '@/data/i18n'
import { localizeProject } from '@/data/project-i18n'
import type { Project } from '@/data/site'
import { hasCategory, categoryPhotos } from '@/data/project-categories'
import type { HomePhoto, HomePhotoSlot } from '@/lib/admin-home-photos'
import styles from './HomeSections.module.css'

const content = {
  lv: {
    title: 'Funkcionālas un kvalitatīvas mēbeles Jūsu mājām',
    benefits: ['Individuāli risinājumi', 'Kvalitatīvi materiāli', 'Saskaņoti termiņi', 'Kvalitāte un atbildība'],
    categories: 'Mēs izgatavojam', categoryNames: ['Virtuves', 'Skapji un garderobes', 'Vannas istabas mēbeles'],
    projects: 'Īstenotie projekti', all: 'Skatīt visus darbus', process: 'Kā notiek sadarbība',
    cta: 'Sāksim Jūsu projektu?', ctaText: 'Sazinieties ar mums, lai pārrunātu Jūsu ideju.', action: 'Apspriest projektu',
  },
  ru: {
    title: 'Функциональная и качественная мебель для вашего дома',
    benefits: ['Индивидуальные решения', 'Качественные материалы', 'Согласованные сроки', 'Качество и ответственность'],
    categories: 'Мы изготавливаем', categoryNames: ['Кухни', 'Шкафы и гардеробные', 'Мебель для ванной'],
    projects: 'Реализованные проекты', all: 'Смотреть все работы', process: 'Как проходит работа',
    cta: 'Начнём ваш проект?', ctaText: 'Свяжитесь с нами, чтобы обсудить вашу идею.', action: 'Обсудить проект',
  },
  en: {
    title: 'Functional, quality furniture for your home',
    benefits: ['Tailored solutions', 'Quality materials', 'Agreed timelines', 'Quality and care'],
    categories: 'What we make', categoryNames: ['Kitchens', 'Wardrobes and dressing rooms', 'Bathroom furniture'],
    projects: 'Completed projects', all: 'View all work', process: 'How we work',
    cta: 'Let’s start your project', ctaText: 'Get in touch to discuss your ideas.', action: 'Discuss your project',
  },
}
const kinds: Project['categorySlug'][] = ['kitchens', 'wardrobes', 'bathrooms']
const benefitIcons = [Ruler, Layers3, CalendarCheck, ShieldCheck]
const processIcons = [MessageCircle, Ruler, Monitor, Settings, Truck]

export function HomeSections({ projects, featured, homePhotos, lang }: { projects: Project[]; featured: Project[]; homePhotos: Partial<Record<HomePhotoSlot, HomePhoto>>; lang: Locale }) {
  const t = content[lang]
  const h = copy[lang].home
  const categories = kinds.flatMap((kind, index) => {
    const selected = homePhotos[kind]
    const project = projects.find(p => p.slug === selected?.slug && hasCategory(p, kind)) || projects.find(p => hasCategory(p, kind) && categoryPhotos(p, kind).length > 0)
    return project ? [{ kind, image: selected?.image || categoryPhotos(project, kind)[0] || project.cover, name: t.categoryNames[index] }] : []
  })
  const detail = projects.find(p => p.slug === homePhotos.about?.slug) || projects.find(p => p.images.length > 1) || projects[0]
  const detailImage = homePhotos.about?.image || detail?.images[1] || detail?.cover
  return <div className={styles.showroom}>
    <section id="about" className={styles.about}>
      <div className="container">
        <div className={styles.aboutGrid}>
          <div className={styles.aboutCopy}>
            <p className={styles.eyebrow}>{h.aboutEyebrow}</p>
            <h2>{t.title}</h2>
            <p className={styles.lead}>{h.aboutTitle}. {h.aboutLead}</p>
            <p>{h.aboutText}</p>
          </div>
          {detailImage && detail && <div className={styles.aboutPhoto}><Image src={detailImage} alt={localizeProject(detail, lang).title} fill sizes="(max-width: 700px) 100vw, 45vw"/></div>}
        </div>
        <div className={styles.benefits}>{t.benefits.map((label, index) => {
          const Icon = benefitIcons[index]
          return <div key={label} className={styles.benefit}><span className={styles.icon}><Icon size={24} aria-hidden="true"/></span><strong>{label}</strong></div>
        })}</div>
      </div>
    </section>
    {categories.length > 0 && <section className={styles.section}>
      <div className="container">
        <div className={styles.heading}><h2 className={styles.sectionTitle}>{t.categories}</h2></div>
        <div className={styles.categories}>{categories.map(({ kind, image, name }) => <Link key={kind} href={withLocale('/portfolio?category=' + kind, lang)} className={styles.category}>
          <Image src={image} alt="" fill sizes="(max-width: 640px) 100vw, 33vw"/>
          <span className={styles.categoryLabel}><strong>{name}</strong><span className={styles.circle}><ArrowRight size={19} aria-hidden="true"/></span></span>
        </Link>)}</div>
      </div>
    </section>}
    <section className={styles.section}>
      <div className="container">
        <div className={styles.heading}><h2 className={styles.sectionTitle}>{t.process}</h2></div>
        <ol className={styles.process}>{h.process.map(([number, title, description], index) => {
          const Icon = processIcons[index]
          return <li key={number} className={styles.step}><span className={styles.stepIcon}><Icon size={26} aria-hidden="true"/></span><div><h3>{index + 1}. {title}</h3><p>{description}</p></div></li>
        })}</ol>
      </div>
    </section>
    {featured.length > 0 && <section className={styles.works}>
      <div className="container">
        <div className={styles.heading}><h2 className={styles.sectionTitle}>{t.projects}</h2><Link className={styles.all} href={withLocale('/portfolio', lang)}>{t.all}<ArrowRight size={17} aria-hidden="true"/></Link></div>
        <div className={styles.workGrid}>{featured.map(p => {
          const localized = localizeProject(p, lang)
          return <Link key={p.slug} href={withLocale('/projects/' + p.slug, lang)} className={styles.work} aria-label={localized.title}>
            <div className={styles.workPhoto}><Image src={p.cover} alt={localized.title} fill sizes="(max-width:640px) 78vw, (max-width:900px) 45vw, 33vw"/></div>
            <span className={styles.workLabel}>{localized.title}<ArrowRight size={16} aria-hidden="true"/></span>
          </Link>
        })}</div>
      </div>
    </section>}
    <section id="materials" className={styles.materials}>
      <div className={`container ${styles.materialsInner}`}>
        <span className={styles.icon}><Layers3 size={28} aria-hidden="true"/></span>
        <div><p className={styles.eyebrow}>{h.materialsEyebrow}</p><h2>{h.materialsTitle}</h2><p>{h.materialsText}</p></div>
      </div>
    </section>
    <section className={styles.cta}>
      <div className={`container ${styles.ctaInner}`}>
        <span className={styles.ctaIcon}><CalendarCheck size={30} aria-hidden="true"/></span>
        <div className={styles.ctaCopy}><h2>{t.cta}</h2><p>{t.ctaText}</p></div>
        <Link className="button button-primary" href={withLocale('/contacts', lang)}>{t.action}<ArrowRight size={19} aria-hidden="true"/></Link>
      </div>
    </section>
  </div>
}
