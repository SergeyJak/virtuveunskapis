import type { Project } from './site'
import { projectCategories } from './project-categories'

export const detailKeys = ['materials', 'dimensions', 'features', 'duration', 'price'] as const
export type DetailKey = typeof detailKeys[number]
export type ProjectDetails = Partial<Record<DetailKey, string>>

export function validProjectDetails(value: unknown): value is ProjectDetails {
  return !!value && typeof value === 'object' && !Array.isArray(value) &&
    Object.entries(value).every(([key, text]) => detailKeys.some(k => k === key) && typeof text === 'string' && text.length <= 300)
}

export function cleanProjectDetails(value: ProjectDetails): ProjectDetails {
  return Object.fromEntries(detailKeys.flatMap(key => {
    const text = value[key]?.trim()
    return text ? [[key, text]] : []
  }))
}

export function relatedProjects(project: Project, published: Project[]): Project[] {
  const categories = projectCategories(project)
  return published.filter(p => p.slug !== project.slug)
    .map(p => ({ project: p, score: projectCategories(p).filter(c => categories.includes(c)).length }))
    .filter(p => p.score > 0)
    .sort((a, b) => b.score - a.score || Number(b.project.categorySlug === project.categorySlug) - Number(a.project.categorySlug === project.categorySlug))
    .slice(0, 3).map(p => p.project)
}

export function inquiryProject(projects: Project[], slug: unknown): Project | undefined {
  return typeof slug === 'string' ? projects.find(p => p.slug === slug) : undefined
}
