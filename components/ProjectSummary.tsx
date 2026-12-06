import Image from 'next/image'
import Link from 'next/link'
import { ArrowRight } from 'lucide-react'
import type { Project } from '@/data/site'
import { copy, withLocale, type Locale } from '@/data/i18n'
import { localizeProject, localizedCategories } from '@/data/project-i18n'
import { cleanProjectDetails, detailKeys, relatedProjects, type DetailKey } from '@/data/project-details'
import styles from './ProjectSummary.module.css'

const labels: Record<Locale, { heading: string; related: string; action: string; photos: string; fields: Record<DetailKey, string> }> = {
  lv: { heading: 'Par projektu', related: 'Līdzīgi projekti', action: 'Apspriest līdzīgu projektu', photos: 'foto', fields: { materials: 'Materiāli un furnitūra', dimensions: 'Izmēri', features: 'Risinājuma īpatnības', duration: 'Izgatavošanas laiks', price: 'Izmaksas' } },
  ru: { heading: 'О проекте', related: 'Похожие проекты', action: 'Обсудить похожий проект', photos: 'фото', fields: { materials: 'Материалы и фурнитура', dimensions: 'Размеры', features: 'Особенности проекта', duration: 'Срок изготовления', price: 'Стоимость' } },
  en: { heading: 'About the project', related: 'Related projects', action: 'Discuss a similar project', photos: 'photos', fields: { materials: 'Materials and fittings', dimensions: 'Dimensions', features: 'Project features', duration: 'Production time', price: 'Cost' } },
}

export function ProjectIntro({ project, lang }: { project: Project; lang: Locale }) {
  return <div className={styles.intro}>
    <p>{localizedCategories(project, lang)}</p>
    <h1>{localizeProject(project, lang).title}</h1>
  </div>
}

export function ProjectSummary({ project, projects, lang }: { project: Project; projects: Project[]; lang: Locale }) {
  const t = labels[lang]
  const localized = localizeProject(project, lang)
  const description = project.managed ? localized.description.trim() : ''
  const facts = cleanProjectDetails(project.details || {})
  const keys = detailKeys.filter(key => !!facts[key])
  const related = relatedProjects(project, projects)
  const inquiryHref = withLocale('/contacts?project=' + encodeURIComponent(project.slug), lang) + '#request-form'
  return <div className={styles.summary}>
    {(description || keys.length > 0) && <section className={styles.details}>
      <h2>{t.heading}</h2>
      {description && <p className={styles.description}>{description}</p>}
      {keys.length > 0 && <dl className={styles.facts}>{keys.map(key => <div key={key}><dt>{t.fields[key]}</dt><dd>{facts[key]}</dd></div>)}</dl>}
    </section>}
    <section className={styles.cta}>
      <div><h2>{copy[lang].project.similar}</h2><p>{copy[lang].project.similarText}</p></div>
      <Link href={inquiryHref} className="button button-primary">{t.action}<ArrowRight size={18} aria-hidden="true"/></Link>
    </section>
    {related.length > 0 && <section className={styles.related}>
      <h2>{t.related}</h2>
      <div className={styles.grid}>{related.map(item => {
        const name = localizeProject(item, lang).title
        return <Link key={item.slug} className={styles.card} href={withLocale('/projects/' + item.slug, lang)}>
          <div className={styles.photo}><Image src={item.cover} alt={name} fill sizes="(max-width:640px) 65vw, 33vw" loading="lazy"/></div>
          <div className={styles.meta}><div><strong>{name}</strong><small>{localizedCategories(item, lang)} · {item.images.length} {t.photos}</small></div><ArrowRight size={17} aria-hidden="true"/></div>
        </Link>
      })}</div>
    </section>}
  </div>
}
