export type Point = { x: number; y: number }
export type PhotoTransform = Point & { scale: number }
export type PhotoBounds = { width: number; height: number; imageWidth: number; imageHeight: number }
export const initialTransform: PhotoTransform = { x: 0, y: 0, scale: 1 }
export const distance = (a: Point, b: Point) => Math.hypot(a.x - b.x, a.y - b.y)
export const midpoint = (a: Point, b: Point): Point => ({ x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 })
export function clampTransform(value: PhotoTransform, bounds: PhotoBounds): PhotoTransform {
  const scale = Math.max(1, Math.min(5, value.scale))
  const fit = bounds.imageWidth > 0 && bounds.imageHeight > 0 ? Math.min(bounds.width / bounds.imageWidth, bounds.height / bounds.imageHeight) : 1
  const w = Math.max(0, ((bounds.imageWidth || bounds.width) * fit * scale - bounds.width) / 2)
  const h = Math.max(0, ((bounds.imageHeight || bounds.height) * fit * scale - bounds.height) / 2)
  return { scale, x: Math.max(-w, Math.min(w, value.x)), y: Math.max(-h, Math.min(h, value.y)) }
}
export function zoomAt(start: PhotoTransform, ratio: number, anchor: Point, target: Point, bounds: PhotoBounds): PhotoTransform {
  const scale = Math.max(1, Math.min(5, start.scale * ratio))
  const factor = scale / start.scale
  return clampTransform({ scale, x: target.x - (anchor.x - start.x) * factor, y: target.y - (anchor.y - start.y) * factor }, bounds)
}
