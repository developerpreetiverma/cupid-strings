// Turns a name into pen movements: each letter is thinned to its centre line, then walked.
import { canvas } from './util.js'

const FONT = '"Sacramento", "Snell Roundhand", "Noto Nastaliq Urdu", cursive'
const letters = (s) => (Intl.Segmenter ? [...new Intl.Segmenter(undefined, { granularity: 'grapheme' }).segment(s)].map((x) => x.segment) : [...s])

export function planName(name) {
  const size = 190, pad = 70, m = canvas(1, 1).g
  m.font = `${size}px ${FONT}`
  const width = m.measureText(name).width, W = Math.ceil(width + pad * 2), H = 340, base = 215
  const text = (c, x = pad, s = name) => { c.font = `${size}px ${FONT}`; c.lineJoin = c.lineCap = 'round'; c.lineWidth = 5; c.fillText(s, x, base); c.strokeText(s, x, base) }

  const core = canvas(W, H); core.g.fillStyle = core.g.strokeStyle = '#fff7fd'; text(core.g)
  const glow = canvas(W, H)
  for (const [b, col] of [[42, '#8a4dff'], [24, '#d45cff'], [12, '#ff8fe0'], [5, '#ffc4ee']]) {
    glow.g.shadowBlur = b; glow.g.shadowColor = col; glow.g.fillStyle = glow.g.strokeStyle = col; text(glow.g)
  }

  // Right-to-left and joined scripts reshape letters in context, so trace those as one piece.
  const joined = /[\u0590-\u08ff]/.test(name), runs = []
  let done = ''
  for (const ch of joined ? [name] : letters(name)) {
    const x = pad + (joined ? 0 : m.measureText(done + ch).width - m.measureText(ch).width)
    done += ch
    if (!ch.trim()) continue
    const w = Math.ceil(m.measureText(ch).width + 100) >> 1, h = H >> 1, c = canvas(w, h, true)
    c.g.scale(0.5, 0.5); c.g.fillStyle = c.g.strokeStyle = '#000'; text(c.g, 50, ch)
    const d = c.g.getImageData(0, 0, w, h).data, bits = new Uint8Array(w * h)
    for (let i = 0; i < bits.length; i++) { const X = i % w, Y = (i / w) | 0; bits[i] = X && Y && X < w - 1 && Y < h - 1 && d[i * 4 + 3] > 110 ? 1 : 0 }
    thin(bits, w, h)
    for (const r of walk(bits, w)) runs.push(relax(r.map(([a, b]) => [a * 2 + x - 50, b * 2])))
  }
  const seg = []; let total = 0
  for (const r of runs) {
    let len = 4
    for (let i = 1; i < r.length; i++) len += Math.hypot(r[i][0] - r[i - 1][0], r[i][1] - r[i - 1][1])
    seg.push({ pts: r.length > 1 ? r : [r[0], [r[0][0] + 1, r[0][1]]], from: total, len }); total += len
  }
  return { W, H, core, glow, seg, total }
}

function thin(b, w, h) { // Zhang-Suen
  let changed = true
  while (changed) {
    changed = false
    for (const odd of [0, 1]) {
      const kill = []
      for (let y = 1; y < h - 1; y++) for (let x = 1; x < w - 1; x++) {
        const i = y * w + x; if (!b[i]) continue
        const p = [b[i - w], b[i - w + 1], b[i + 1], b[i + w + 1], b[i + w], b[i + w - 1], b[i - 1], b[i - w - 1]]
        const s = p[0] + p[1] + p[2] + p[3] + p[4] + p[5] + p[6] + p[7]; if (s < 2 || s > 6) continue
        let t = 0; for (let k = 0; k < 8; k++) if (!p[k] && p[(k + 1) & 7]) t++
        if (t !== 1) continue
        if (odd ? !(p[0] && p[2] && p[6]) && !(p[0] && p[4] && p[6]) : !(p[0] && p[2] && p[4]) && !(p[2] && p[4] && p[6])) kill.push(i)
      }
      for (const i of kill) b[i] = 0
      if (kill.length) changed = true
    }
  }
}

function walk(b, w) {
  const left = new Set(); b.forEach((v, i) => v && left.add(i))
  const all = new Set(left), xy = (i) => [i % w, (i / w) | 0]
  const D = [1, -1, w, -w, w + 1, w - 1, -w + 1, -w - 1], deg = (i) => D.filter((d) => all.has(i + d)).length
  const runs = []; let pen = null
  while (left.size) {
    let start, best = Infinity
    for (const i of left) { // begin at the leftmost loose end, then at whatever is closest
      const [x, y] = xy(i), end = deg(i) === 1 ? 0 : 14
      const c = pen ? Math.hypot(x - pen[0], y - pen[1]) + end : x + end
      if (c < best) { best = c; start = i }
    }
    const run = [xy(start)]; left.delete(start)
    for (let cur = start; ;) {
      const a = run[Math.max(0, run.length - 6)], e = run.at(-1), hx = e[0] - a[0], hy = e[1] - a[1]
      let next = -1, score = -Infinity
      for (const d of D) if (left.has(cur + d)) { const [x, y] = xy(cur + d), dx = x - e[0], dy = y - e[1], s = (dx * hx + dy * hy) / Math.hypot(dx, dy) - Math.hypot(dx, dy) * 0.01; if (s > score) { score = s; next = cur + d } }
      if (next < 0) break
      left.delete(next); cur = next; run.push(xy(next))
    }
    if (run.length > 2 || !runs.length) { runs.push(run); pen = run.at(-1) }
  }
  return runs
}

const relax = (r) => r.map((p, i) => { let x = 0, y = 0, n = 0; for (let k = Math.max(0, i - 3); k <= Math.min(r.length - 1, i + 3); k++) { x += r[k][0]; y += r[k][1]; n++ } return [x / n, y / n] })
