export interface GesturePoint {
  x: number
  y: number
}

export type MarkupGesture = 'like' | 'dislike' | 'none'

export function recognizeMarkupGesture(
  points: GesturePoint[],
  width: number,
  height: number
): MarkupGesture {
  if (points.length < 3 || width <= 0 || height <= 0) return 'none'

  const xs = points.map((point) => point.x)
  const ys = points.map((point) => point.y)
  const minX = Math.min(...xs)
  const maxX = Math.max(...xs)
  const minY = Math.min(...ys)
  const maxY = Math.max(...ys)
  const spanX = maxX - minX
  const spanY = maxY - minY
  const pathLength = points.slice(1).reduce((total, point, index) => {
    const previous = points[index]
    return total + Math.hypot(point.x - previous.x, point.y - previous.y)
  }, 0)
  const diagonal = Math.hypot(width, height)
  const closure = Math.hypot(points[0].x - points[points.length - 1].x, points[0].y - points[points.length - 1].y)

  let doubledArea = 0
  points.forEach((point, index) => {
    const next = points[(index + 1) % points.length]
    doubledArea += point.x * next.y - next.x * point.y
  })
  const boxArea = spanX * spanY
  const fillRatio = boxArea ? Math.abs(doubledArea) / (2 * boxArea) : 0
  const closedLoop =
    closure < diagonal * 0.18 &&
    spanX > width * 0.22 &&
    spanY > height * 0.22 &&
    spanX / spanY > 0.5 &&
    spanX / spanY < 2 &&
    pathLength > diagonal * 1.1 &&
    fillRatio > 0.24

  if (closedLoop) return 'like'
  if (spanX > width * 0.3 && (spanY > height * 0.12 || spanX > width * 0.55)) return 'dislike'
  return 'none'
}
