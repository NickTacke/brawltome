// a rectangle of the level, in level units, y down
export type Rect = { x: number; y: number; width: number; height: number }

// matrix is [a, b, c, d, e, f], as canvas setTransform takes it: x' = a*x + c*y + e, y' = b*x + d*y + f
export type Matrix = [number, number, number, number, number, number]

export const multiply = (p: Matrix, q: Matrix): Matrix => [
  p[0] * q[0] + p[2] * q[1],
  p[1] * q[0] + p[3] * q[1],
  p[0] * q[2] + p[2] * q[3],
  p[1] * q[2] + p[3] * q[3],
  p[0] * q[4] + p[2] * q[5] + p[4],
  p[1] * q[4] + p[3] * q[5] + p[5],
]
