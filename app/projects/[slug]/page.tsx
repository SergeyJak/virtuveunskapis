import type { Metadata } from 'next'
import { ProjectIntro, ProjectSummary } from '@/components/ProjectSummary'
import { ProjectShare } from '@/components/ProjectShare'
import { ProjectPhotoGallery } from '@/components/ProjectPhotoGallery'
import Link from 'next/link'
import { notFound } from 'next/navigation'
import { getProjects } from '@/lib/admin-projects'

export const dynamic = 'force-dynamic'
import { localizeProject } from '@/data/project-i18n'
import { projectReturnHref } from '@/data/portfolio-navigation'
import { Header } from '@/components/Header'
import { copy, normalizeLocale } from '@/data/i18n'
import styles from './project-photo.module.css'



export async function generateMetadata({ params, searchParams }: { params: Promise<{ slug: string }>; searchParams: Promise<{ lang?: string }> }): Promise<Metadata> {
  const [{ slug }, { lang: rawLang }] = await Promise.all([params, searchParams])
  const projects = await getProjects()
  const project = projects.find((item) => item.slug === slug)
  if (!project) return {}
  const lang = normalizeLocale(rawLang)
  const localized = localizeProject(project, lang)
  return {
    title: localized.title,
    description: localized.description,
    alternates: { canonical: `/projects/${project.slug}` },
    openGraph: { title: `${localized.title} | Virtuve un Skapis`, description: localized.description, type: 'article', images: [{ url: project.cover, alt: localized.title }] },
  }
}

export default async function ProjectPage({ params, searchParams }: { params: Promise<{ slug: string }>; searchParams: Promise<{ lang?: string; from?: string; view?: string }> }) {
  const [{ slug }, { lang: rawLang, from, view }] = await Promise.all([params, searchParams])
  const projects = await getProjects()
  const project = projects.find((item) => item.slug === slug)
  if (!project) notFound()

  const lang = normalizeLocale(rawLang)
  const t = copy[lang]
  const localized = localizeProject(project, lang)
  const portfolioHref = projectReturnHref(project, from, view, lang)

  return <><div className="dark-header"><Header lang={lang}/></div><main id="main-content" className={styles.page}>
    <div className={styles.topbar}>
      <Link className={styles.back} href={portfolioHref}>{t.project.back}</Link>
      <ProjectShare slug={project.slug} title={localized.title} lang={lang} dark/>
    </div>
    <ProjectIntro project={project} lang={lang}/>
    <ProjectPhotoGallery images={project.images} title={localized.title} lang={lang}/>
    <ProjectSummary project={project} projects={projects} lang={lang}/>
  </main></>
}
