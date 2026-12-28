// The painted parts of the sky: a dusk backdrop and drifting cloud, both grown from noise.
import { canvas, clamp, lerp, rng, smooth } from './util.js'

// Smooth value noise that repeats every `px` cells across, so layers can drift forever.
function noise(seed) {
  const R = rng(seed), T = Float32Array.from({ length: 65536 }, () => R())
  return (x, y, px) => {
    const xi = Math.floor(x), yi = Math.floor(y), fx = x - xi, fy = y - yi
    const u = fx * fx * fx * (fx * (fx * 6 - 15) + 10), v = fy * fy * fy * (fy * (fy * 6 - 15) + 10)
    const a = ((xi % px) + px) % px, b = (a + 1) % px, r = (yi & 255) << 8, q = ((yi + 1) & 255) << 8
    return lerp(lerp(T[r + a], T[r + b], u), lerp(T[q + a], T[q + b], u), v)
  }
}
function fbm(n, x, y, px, oct) {
  let s = 0, a = 0.5, t = 0
  for (let o = 0; o < oct; o++) { s += a * n(x, y + o * 17.3, px); t += a; a *= 0.52; x *= 2; y *= 2; px *= 2 }
  return s / t
}
const ramp = (stops, t) => {
  let i = 1; while (i < stops.length - 1 && t > stops[i][0]) i++
  const [p, a] = stops[i - 1], [q, b] = stops[i], k = smooth(p, q, t)
  return [lerp(a[0], b[0], k), lerp(a[1], b[1], k), lerp(a[2], b[2], k)]
}

const DUSK = [[0, [6, 7, 20]], [0.25, [15, 14, 40]], [0.45, [40, 29, 74]], [0.6, [92, 52, 100]], [0.72, [164, 92, 120]], [0.84, [226, 150, 138]], [1, [244, 186, 156]]]

export function backdrop(w = 1280, h = 800) {
  const c = canvas(w, h), im = c.g.createImageData(w, h), d = im.data, n = noise(41), R = rng(77)
  for (let y = 0; y < h; y++) {
    const v = y / h
    for (let x = 0; x < w; x++) {
      const u = x / w, X = u * 5, Y = v * 3.4
      const wx = fbm(n, X, Y, 64, 3), haze = fbm(n, X * 0.8 + wx * 0.8, Y * 1.3 + wx * 0.6, 64, 5)
      const side = (u - 0.5) ** 2 // the light sits behind the sitter and falls away to the sides
      const col = ramp(DUSK, clamp(v * 1.06 - side * 0.62 + (haze - 0.5) * 0.16))
      const band = Math.exp(-(((v - 0.62 + u * 0.62 + (wx - 0.5) * 0.3) / 0.15) ** 2)) * smooth(0.36, 0.74, haze) * (1 - smooth(0.45, 0.8, v))
      const grain = (R() + R() - 1) * 3.2, i = (y * w + x) * 4
      d[i] = col[0] + band * 58 + grain; d[i + 1] = col[1] + band * 42 + grain; d[i + 2] = col[2] + band * 78 + grain; d[i + 3] = 255
    }
  }
  c.g.putImageData(im, 0, 0)
  for (let i = 0; i < 1500; i++) { // star dust, thicker along the pale band
    let x = R(), y = R() * 0.72
    if (i % 5 < 3) y = 0.62 - x * 0.62 + (R() + R() + R() - 1.5) * 0.2
    if (y < 0 || y > 0.74) continue
    c.g.globalAlpha = (0.12 + R() ** 3 * 0.6) * (1 - smooth(0.4, 0.74, y)); c.g.fillStyle = R() < 0.3 ? '#ffe3d2' : '#dfe4ff'
    const r = 0.3 + R() ** 4 * 0.6; c.g.beginPath(); c.g.arc(x * w, y * h, r, 0, 7); c.g.fill()
  }
  return c
}

// A bank of cloud. Light comes from above and behind, so crests glow and hollows stay dark.
// `edge` is how far down the crests start, `soft` how misty they are, `bare` leaves gaps with sky below.
export function cloudBank({ w = 1100, h = 380, seed, cells = 5, edge = 0.3, soft = 0.3, bare = false, dark, mid, lit }) {
  const n = noise(seed), D = new Float32Array(w * h), c = canvas(w, h), im = c.g.createImageData(w, h), d = im.data
  for (let y = 0; y < h; y++) {
    const v = y / h
    for (let x = 0; x < w; x++) {
      const X = (x / w) * cells, Y = v * cells * (h / w) * 1.7
      const q = fbm(n, X, Y + 5, cells, 3)
      const base = fbm(n, X + q * 0.5, Y + q * 0.4, cells, 5), puff = 1 - Math.abs(2 * fbm(n, X * 2 + q * 0.5, Y * 2 + 31, cells * 2, 3) - 1)
      const f = base * 0.78 + puff * 0.22
      D[y * w + x] = bare ? (f - 0.56) * 2.6 - ((v - 0.5) / 0.36) ** 2 * 0.42 : (f - 0.52) * 1.9 + (v - edge) * 1.7
    }
  }
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    const o = y * w + x, v = D[o], i = o * 4
    const up = (k) => D[Math.max(0, y - k) * w + x]
    const relief = (v - up(9)) * 0.75 + (v - up(26)) * 0.6
    const depth = smooth(0, 1.1, v), L = clamp(0.3 + relief * 1.25 - depth * 0.34)
    const col = ramp([[0, dark], [0.5, mid], [1, lit]], L)
    d[i] = col[0]; d[i + 1] = col[1]; d[i + 2] = col[2]
    d[i + 3] = 255 * smooth(0, soft, v) * smooth(0, 0.1, y / h) * (bare ? smooth(1, 0.85, y / h) : 1)
  }
  c.g.putImageData(im, 0, 0); return c
}

export function vignette() {
  const c = canvas(320, 200), g = c.g.createRadialGradient(160, 92, 70, 160, 92, 210)
  g.addColorStop(0, 'rgba(4,3,14,0)'); g.addColorStop(1, 'rgba(4,3,14,.62)')
  c.g.fillStyle = g; c.g.fillRect(0, 0, 320, 200); return c
}
