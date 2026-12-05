import { Header } from '@/components/Header'
import { Footer } from '@/components/Footer'
import { getProjects } from '@/lib/admin-projects'
import { getHeroPhotos } from '@/lib/admin-hero'
import { getFeaturedProjects } from '@/lib/admin-featured'
import { getHomePhotos } from '@/lib/admin-home-photos'
import { HomeHero } from '@/components/HomeHero'
import { HomeSections } from '@/components/HomeSections'
import { normalizeLocale } from '@/data/i18n'

export const dynamic = 'force-dynamic'

export default async function HomePage({searchParams}:{searchParams:Promise<{lang?:string}>}) {
  const projects = await getProjects()
  const [heroPhotos, featured, homePhotos] = await Promise.all([getHeroPhotos(projects), getFeaturedProjects(projects), getHomePhotos(projects)])
  const {lang:rawLang} = await searchParams
  const lang = normalizeLocale(rawLang)
  return <>
    <div className="hero-shell hero-shell-home">
      <Header lang={lang} hero/>
      <main id="main-content">
        <HomeHero key={heroPhotos.map(photo => photo.image + photo.mobilePosition).join('|')} photos={heroPhotos} lang={lang}/>
        <HomeSections projects={projects} featured={featured} homePhotos={homePhotos} lang={lang}/>
      </main>
    </div>
    <Footer lang={lang}/>
  </>
}
