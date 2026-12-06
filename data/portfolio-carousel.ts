// Scroll snapping and mouse dragging share the same bounded slide index.
export function slideIndex(offset: number, width: number, length: number): number {
  if (width <= 0 || length <= 1) return 0
  return Math.max(0, Math.min(length - 1, Math.round(offset / width)))
}
export function dragSlide(start: number, delta: number, width: number, length: number): number {
  if (width <= 0 || length <= 1) return 0
  const threshold = Math.min(60, width * .18)
  if (Math.abs(delta) < threshold) return slideIndex(start, width, length)
  return slideIndex(start - Math.sign(delta) * Math.max(width, Math.abs(delta)), width, length)
}
