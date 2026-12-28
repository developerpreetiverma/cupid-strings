// Reads the direction things flow in a cut-out photo and plans every stroke and string.
import { blur, canvas, clamp, lerp, rng, smooth } from './util.js'

export const CUPIDS = 36
const S = 4 // analysis runs at a quarter of portrait size

export function planPortrait(cut) {
  const R = rng(11)
  const k = Math.min(1000 / cut.height, 1100 / cut.width)
  const W = Math.round(cut.width * k / S) * S, H = Math.round(cut.height * k / S) * S
  const w = W / S, h = H / S, n = w * h

  // Torn, bristly fringe wherever the photo itself was cropped at the bottom.
  const painted = canvas(W, H); painted.g.imageSmoothingQuality = 'high'
  painted.g.filter = 'saturate(1.12) contrast(1.04)'
  painted.g.drawImage(cut, 0, 0, W, H); painted.g.filter = 'none'
  painted.g.globalCompositeOperation = 'destination-out'
  for (let x = -20; x < W + 20; x += 2.5) { // tapered slivers of sky, longer in some places than others
    const long = 0.5 + 0.3 * Math.sin(x * 0.017) + 0.2 * Math.sin(x * 0.051 + 2), d = 8 + 62 * long * (0.25 + 0.75 * R() ** 1.6)
    const lean = 10 * Math.sin(x * 0.012 + 1) + (R() - 0.5) * 16, half = 2 + R() * 5
    painted.g.beginPath(); painted.g.moveTo(x - half, H + 2); painted.g.quadraticCurveTo(x, H - d * 0.4, x + lean, H - d); painted.g.quadraticCurveTo(x + half, H - d * 0.4, x + half, H + 2); painted.g.fill()
  }

  // The same at the sides, but only where the photo's own edge cuts through the person.
  const edge = canvas(w, h, true); edge.g.drawImage(painted, 0, 0, w, h)
  const ea = edge.g.getImageData(0, 0, w, h).data
  for (const [bx, ex, dir] of [[0, 0, 1], [W, w - 1, -1]]) for (let y = 0; y < H; y += 2.5) {
    if (ea[((y / S | 0) * w + ex) * 4 + 3] < 90) continue
    const d = 6 + 40 * (0.6 + 0.4 * Math.sin(y * 0.023)) * R() ** 1.4, half = 2 + R() * 5, tip = y + (R() - 0.3) * 18
    painted.g.beginPath(); painted.g.moveTo(bx - dir * 2, y - half); painted.g.quadraticCurveTo(bx + dir * d * 0.4, y, bx + dir * d, tip)
    painted.g.quadraticCurveTo(bx + dir * d * 0.4, y + half, bx - dir * 2, y + half); painted.g.fill()
  }

  const small = canvas(w, h, true); small.g.drawImage(painted, 0, 0, w, h)
  const px = small.g.getImageData(0, 0, w, h).data
  const A = new Float32Array(n), L = new Float32Array(n)
  for (let i = 0; i < n; i++) {
    A[i] = px[i * 4 + 3] / 255
    L[i] = (px[i * 4] * 0.3 + px[i * 4 + 1] * 0.59 + px[i * 4 + 2] * 0.11) / 255
  }

  // Structure tensor gives the local grain; the outline counts too, so edge strokes hug it.
  const xx = new Float32Array(n), xy = new Float32Array(n), yy = new Float32Array(n), E = new Float32Array(n)
  const F = L.map((v, i) => v * A[i] + 0.5 * (1 - A[i]))
  for (let y = 1; y < h - 1; y++) for (let x = 1; x < w - 1; x++) {
    const i = y * w + x
    const gx = F[i - w + 1] + 2 * F[i + 1] + F[i + w + 1] - F[i - w - 1] - 2 * F[i - 1] - F[i + w - 1] + 0.6 * (A[i + 1] - A[i - 1])
    const gy = F[i + w - 1] + 2 * F[i + w] + F[i + w + 1] - F[i - w - 1] - 2 * F[i - w] - F[i - w + 1] + 0.6 * (A[i + w] - A[i - w])
    xx[i] = gx * gx; xy[i] = gx * gy; yy[i] = gy * gy
    E[i] = Math.min(1, Math.hypot(gx, gy)) * A[i]
  }
  const near = [xx, xy, yy].map((a) => blur(a, w, h, 3)), wide = [xx, xy, yy].map((a) => blur(a, w, h, 14))
  const T = new Float32Array(n)
  for (let i = 0; i < n; i++) {
    const a = near[0][i] + wide[0][i] * 0.15, b = near[1][i] + wide[1][i] * 0.15, c = near[2][i] + wide[2][i] * 0.15
    T[i] = 0.5 * Math.atan2(2 * b, a - c) + Math.PI / 2
  }

  // Hair and cloth: broad, dark areas. Eyes and brows are too small to survive the blur,
  // which keeps strings off the face.
  const dark = L.map((v, i) => (1 - smooth(0.3, 0.5, v)) * A[i])
  const darkWide = blur(dark, w, h, Math.round(h * 0.03)), softA = blur(A, w, h, 3)
  const hair = new Float32Array(n)
  for (let i = 0; i < n; i++) hair[i] = smooth(0.45, 0.75, darkWide[i]) * dark[i]

  // A violet rim, as if the night were lighting the edges.
  const rim = canvas(w, h), rd = rim.g.createImageData(w, h)
  for (let i = 0; i < n; i++) { rd.data.set([214, 178, 255, 255 * clamp(A[i] * (1 - softA[i]) * 1.5)], i * 4) }
  rim.g.putImageData(rd, 0, 0)
  painted.g.globalCompositeOperation = 'source-atop'; painted.g.globalAlpha = 0.75
  painted.g.drawImage(rim, 0, 0, W, H); painted.g.globalAlpha = 1

  const at = (f, x, y) => f[clamp(y / S | 0, 0, h - 1) * w + clamp(x / S | 0, 0, w - 1)]
  function flow(x, y, len, step, ok) {
    const half = (sign) => {
      const out = []; let px = x, py = y, a = at(T, x, y) + (sign < 0 ? Math.PI : 0)
      for (let d = 0; d < len / 2; d += step) {
        let t = at(T, px, py); if (Math.cos(t - a) < 0) t += Math.PI
        a += Math.atan2(Math.sin(t - a), Math.cos(t - a)) * 0.45
        px += Math.cos(a) * step; py += Math.sin(a) * step
        if (px < 0 || py < 0 || px >= W || py >= H || !ok(px, py)) break
        out.push([px, py])
      }
      return out
    }
    return [...half(-1).reverse(), [x, y], ...half(1)]
  }

  // Broad strokes
  const strokes = [], gap = 23
  for (let y = gap / 2; y < H; y += gap) for (let x = gap / 2; x < W; x += gap) {
    const sx = x + (R() - 0.5) * gap, sy = y + (R() - 0.5) * gap
    if (at(A, sx, sy) < 0.3) continue
    const pts = flow(sx, sy, lerp(60, 130, R()), 7, (a, b) => at(A, a, b) > 0.3)
    if (pts.length < 3) pts.push([pts.at(-1)[0] + 6, pts.at(-1)[1] + 3])
    if (R() < 0.5) pts.reverse()
    strokes.push(bristled(pts, lerp(30, 42, R()), R))
  }

  // Fine strings
  const strands = []
  for (let y = 5; y < H; y += 13) for (let x = 5; x < W; x += 13) {
    const sx = x + (R() - 0.5) * 13, sy = y + (R() - 0.5) * 13
    if (at(hair, sx, sy) < 0.35 || R() < 0.45) continue
    const pts = flow(sx, sy, lerp(50, 210, R()), 5, (a, b) => at(hair, a, b) > 0.2)
    if (pts.length < 7) continue
    const i = ((sy / S | 0) * w + (sx / S | 0)) * 4, t = R()
    const tint = t < 0.3 ? [255, 150, 205] : t < 0.5 ? [196, 150, 255] : [255, 226, 205]
    const mix = lerp(0.3, 0.62, R()), c = [0, 1, 2].map((q) => lerp(px[i + q], tint[q], mix) | 0)
    if (R() < 0.5) pts.reverse()
    strands.push({ pts, len: (pts.length - 1) * 5, x: sx, y: sy, w: lerp(0.8, 1.9, R()), color: `rgba(${c},${lerp(0.4, 0.8, R()).toFixed(2)})` })
  }

  const { groups, centres } = share(strokes, R)
  // Each string goes to the nearest cupid; cupids over bare skin just follow the contours.
  const threads = Array.from({ length: CUPIDS }, () => [])
  for (const s of strands) threads[nearest(centres, s)].push(s)
  centres.forEach((c, i) => {
    threads[i] = threads[i].slice(0)
    if (threads[i].length < 3) for (let j = 0; j < 3; j++) {
      const st = groups[i][(R() * groups[i].length) | 0]; if (!st) break
      threads[i].push({ pts: st.pts, len: st.len, x: st.x, y: st.y, w: 0 })
    }
    threads[i] = tour(threads[i], c)
  })
  return { W, H, painted, groups, threads, strands }
}

function bristled(pts, width, R) {
  const n = pts.length, len = pts.reduce((s, p, i) => (i ? s + Math.hypot(p[0] - pts[i - 1][0], p[1] - pts[i - 1][1]) : 0), 0)
  const N = 8, hairs = []
  const norm = pts.map((_, i) => {
    const a = pts[Math.max(0, i - 1)], b = pts[Math.min(n - 1, i + 1)], d = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1
    return [-(b[1] - a[1]) / d, (b[0] - a[0]) / d]
  })
  for (let j = 0; j < N; j++) {
    const o = ((j + 0.5) / N - 0.5) * width, from = R() * 0.16, to = 1 - R() * 0.2
    hairs.push({ from, to, w: (width / N) * lerp(1.2, 2, R()), pts: pts.map((p, i) => [p[0] + norm[i][0] * o, p[1] + norm[i][1] * o]) })
  }
  const mid = pts[n >> 1]
  return { pts, len, hairs, width, x: mid[0], y: mid[1] }
}

const nearest = (cs, p) => { let b = 0, bd = Infinity; cs.forEach((c, i) => { const d = (c.x - p.x) ** 2 + (c.y - p.y) ** 2; if (d < bd) { bd = d; b = i } }); return b }

function share(items, R) {
  const cs = [items[(R() * items.length) | 0]].map((p) => ({ x: p.x, y: p.y }))
  while (cs.length < CUPIDS) {
    let best = items[0], bd = -1
    for (const p of items) { const c = cs[nearest(cs, p)], d = ((c.x - p.x) ** 2 + (c.y - p.y) ** 2) * (0.5 + R()); if (d > bd) { bd = d; best = p } }
    cs.push({ x: best.x, y: best.y })
  }
  let groups
  for (let it = 0; it < 10; it++) {
    groups = cs.map(() => []); for (const p of items) groups[nearest(cs, p)].push(p)
    groups.forEach((g, i) => { if (g.length) { cs[i].x = g.reduce((s, p) => s + p.x, 0) / g.length; cs[i].y = g.reduce((s, p) => s + p.y, 0) / g.length } })
  }
  return { groups: groups.map((g, i) => tour(g, cs[i])), centres: cs }
}

function tour(list, from) {
  const left = list.slice(), out = []; let p = from
  while (left.length) { const i = nearest(left, p); p = left.splice(i, 1)[0]; out.push(p) }
  return out
}

export function pointAt(pts, t) {
  const f = clamp(t) * (pts.length - 1), i = Math.min(pts.length - 2, f | 0), u = f - i
  return [lerp(pts[i][0], pts[i + 1][0], u), lerp(pts[i][1], pts[i + 1][1], u)]
}
// Traces the part of a polyline between two fractions into the current path.
export function tracePart(g, pts, a, b) {
  if (b <= a) return
  const n = pts.length - 1, p = pointAt(pts, a), q = pointAt(pts, b)
  g.moveTo(p[0], p[1])
  for (let i = Math.floor(a * n) + 1; i < b * n; i++) g.lineTo(pts[i][0], pts[i][1])
  g.lineTo(q[0], q[1])
}
