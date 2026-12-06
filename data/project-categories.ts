import type { Project } from './site'

export type Category = Project['categorySlug']
export const categorySlugs = ['kitchens', 'wardrobes', 'bathrooms'] as const
export function isCategory(value: unknown): value is Category {
  return categorySlugs.some(category => category === value)
}
export function projectCategories(project: Pick<Project, 'categorySlug' | 'categorySlugs'>): Category[] {
  return [...new Set([project.categorySlug, ...(project.categorySlugs || [])])]
}
export function hasCategory(project: Pick<Project, 'categorySlug' | 'categorySlugs'>, category: string): boolean {
  return projectCategories(project).some(value => value === category)
}
export function photoCategory(project: Project, image: string): Category {
  return project.photoCategories?.[image] || project.categorySlug
}
export function categoryPhotos(project: Project, category: string): string[] {
  return category ? project.images.filter(image => photoCategory(project, image) === category) : project.images
}
export function categoryCover(project: Project, category: string): string {
  return categoryPhotos(project, category)[0] || project.cover
}
export function orderPortfolio(projects: Project[], featured: string[]): Project[] {
  const ranks = new Map(featured.map((slug, index) => [slug, index]))
  return [...projects].sort((a,b) => (ranks.get(a.slug) ?? Infinity) - (ranks.get(b.slug) ?? Infinity))
}
export function filterPortfolio(projects: Project[], category: string): Project[] {
  return category ? projects.filter(p => hasCategory(p, category)) : projects
}
