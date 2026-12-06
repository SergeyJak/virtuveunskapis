import { Header } from '@/components/Header'
import { Footer } from '@/components/Footer'
import { PortfolioGallery } from '@/components/PortfolioGallery'
import { getProjects } from '@/lib/admin-projects'
import { readFeaturedProjects } from '@/lib/admin-featured'
import { orderPortfolio } from '@/data/project-categories'

export const dynamic = 'force-dynamic'
import { copy, normalizeLocale } from '@/data/i18n'

export const metadata = { title: 'Projekti', description: 'Apskatiet Virtuve un Skapis mēbeļu risinājumu piemērus.' }

export default async function PortfolioPage({ searchParams }: { searchParams: Promise<{ category?: string; lang?: string; view?: string }> }) {
  const [published, featured] = await Promise.all([getProjects(), readFeaturedProjects().catch(() => [] as string[])])
  const projects = orderPortfolio(published, featured)
  const { category = '', lang: rawLang, view = '' } = await searchParams
  const lang = normalizeLocale(rawLang)
  const t = copy[lang]

  return <>
    <div className="dark-header"><Header lang={lang} /></div>
    <main id="main-content" className="page portfolio-page">
      <div className="container portfolio-shell">
        <div className="page-intro portfolio-intro">
          <p className="small-label">{t.portfolio.eyebrow}</p>
          <h1>{t.portfolio.title}</h1>
          <p>{t.portfolio.text}</p>
        </div>
        <PortfolioGallery projects={projects} featured={featured} lang={lang} initialCategory={category} initialView={view} />
      </div>
    </main>
    <Footer lang={lang} />
  </>
}
