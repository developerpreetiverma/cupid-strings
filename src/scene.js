// The night sky, the cupids, and the timeline that ties everything together.
import { canvas, clamp, easeOut, lerp, rng, smooth } from './util.js'
import { CUPIDS, pointAt, tracePart } from './portrait.js'
import { cupidFrames, glowSprite, heartSprites } from './sprites.js'
import { backdrop, cloudBank, vignette } from './sky.js'

// Seconds each act begins.
const ARRIVE = 0.5, PAINT = 2.6, STRING = 9, FINISH = 13.6, WRITE = 15.2
const TAU = Math.PI * 2

// A small blurred copy with room around it, used as glow.
function softCopy(src) {
  const w = src.width / 4, h = src.height / 4, c = canvas(w * 1.4, h * 1.4)
  c.g.filter = 'blur(12px)'; c.g.drawImage(src, w * 0.2, h * 0.2, w, h); return c
}

export class Scene {
  constructor(el) {
    this.el = el; this.g = el.getContext('2d')
    this.R = rng(3); this.time = 0; this.t = -1; this.show = null
    this.pointer = { x: -999, y: -999, px: 0, py: 0 }; this.hearts = []; this.sparks = []
    this.frames = cupidFrames(); this.heartArt = heartSprites()
    this.halo = glowSprite(128, [[0, 'rgba(255,255,255,1)'], [0.22, 'rgba(255,240,205,.75)'], [0.5, 'rgba(255,170,205,.22)'], [1, 'rgba(255,150,220,0)']])
    this.mote = glowSprite(48, [[0, '#fff'], [0.25, 'rgba(255,225,240,.9)'], [1, 'rgba(255,170,220,0)']])
    this.starArt = ['255,255,255', '206,216,255', '255,222,200'].map((c) => glowSprite(48, [[0, `rgba(${c},1)`], [0.1, `rgba(${c},.95)`], [0.2, `rgba(${c},.28)`], [0.5, `rgba(${c},.06)`], [1, `rgba(${c},0)`]]))
    this.stars = Array.from({ length: 95 }, () => ({ x: this.R(), y: this.R() ** 1.4 * 0.66, r: 2.6 + this.R() ** 5 * 9, p: this.R() * TAU, v: 0.3 + this.R() * 0.9, art: this.starArt[(this.R() * 3) | 0] }))
    this.back = backdrop(); this.edges = vignette(); this.shore = 0.76
    this.veil = cloudBank({ seed: 12, cells: 4, h: 420, soft: 0.75, bare: true, dark: [40, 27, 66], mid: [104, 62, 104], lit: [214, 146, 152] })
    this.mist = cloudBank({ seed: 31, cells: 7, h: 260, soft: 0.7, bare: true, dark: [48, 32, 74], mid: [104, 66, 112], lit: [226, 160, 172] })
    this.banks = [ // far to near: v drift, up how far the crests rise above the shore line
      { art: cloudBank({ seed: 5, cells: 6, edge: 0.32, soft: 0.34, dark: [66, 40, 84], mid: [142, 84, 118], lit: [255, 200, 180] }), v: 3, up: 0.09 },
      { art: cloudBank({ seed: 23, cells: 5, edge: 0.34, soft: 0.4, dark: [40, 27, 66], mid: [98, 62, 110], lit: [236, 168, 178] }), v: -5, up: 0.045 },
      { art: cloudBank({ seed: 58, cells: 4, edge: 0.36, soft: 0.5, dark: [20, 15, 42], mid: [58, 40, 86], lit: [176, 124, 168] }), v: 8, up: -0.07 },
    ]
    this.resize()
    addEventListener('resize', () => this.resize())
    addEventListener('pointermove', (e) => this.move(e.clientX, e.clientY))
    el.addEventListener('pointerdown', (e) => { for (let i = 0; i < 16; i++) this.heart(e.clientX, e.clientY, 130) })
    let last = performance.now()
    const loop = (now) => { this.step(Math.min(0.05, (now - last) / 1000)); last = now; requestAnimationFrame(loop) }
    requestAnimationFrame(loop)
  }

  resize() {
    this.w = innerWidth; this.h = innerHeight
    this.dpr = Math.min(devicePixelRatio || 1, 2, Math.sqrt(4.2e6 / (this.w * this.h)))
    this.el.width = this.w * this.dpr; this.el.height = this.h * this.dpr
    this.place()
  }

  place() {
    if (!this.show) return
    const { plan, name } = this.show, { w, h } = this
    const s = Math.min((h * 0.73) / plan.H, (w * 0.94) / plan.W)
    const ns = name ? Math.min((h * 0.27) / name.H, (w * 0.96) / name.W) : 0
    const top = Math.max(h * 0.045, (h * 0.8 - plan.H * s) * 0.5)
    this.pos = { s, x: (w - plan.W * s) / 2, y: top, ns, nx: name ? (w - name.W * ns) / 2 : 0, ny: name ? Math.min(top + plan.H * s - 72 * ns, h - 250 * ns) : 0 }
  }

  play(plan, name) {
    const { W, H } = plan
    this.show = { plan, name, mask: canvas(W, H), layer: canvas(W, H), threads: canvas(W, H), bloom: null, core: name && canvas(name.W, name.H), glow: name && canvas(name.W, name.H), pen: 0, hot: [], done: false }
    if (name) { this.show.coreMask = canvas(name.W, name.H); this.show.glowMask = canvas(name.W, name.H) }
    this.t = 0; this.sparks = []; this.place()
    const R = rng(29)
    this.cupids = plan.groups.map((strokes, i) => {
      const a = R() * TAU, schedule = (list, from, to) => {
        const cost = list.reduce((s, p) => s + p.len + 45, 0) || 1; let t = from
        return list.map((p) => { const d = ((p.len + 45) / cost) * (to - from), o = { item: p, t0: t + d * 0.22, t1: t + d }; t += d; return o })
      }
      return {
        i, jobs: schedule(strokes, PAINT + R() * 0.35, STRING - R() * 0.9), strings: schedule(plan.threads[i], STRING, FINISH - R() * 0.5),
        x: 0.5 + Math.cos(a) * 0.85, y: 0.45 + Math.sin(a) * 0.85, arrive: ARRIVE + R() * 1.1, ph: R() * TAU, size: 0.88 + R() * 0.26, dir: 1, born: false, away: a, tip: null,
      }
    })
    this.glints = plan.strands.filter((s) => s.len > 80).slice().sort(() => R() - 0.5).slice(0, 34).map((s) => ({ s, u: R(), v: 0.1 + R() * 0.16 }))
  }

  skip() { while (this.show && this.t < this.endsAt) this.step(0.05, true) }
  get writeTime() { return this.show?.name ? clamp(this.show.name.total / 620, 1.8, 6) : 0 }
  get endsAt() { return WRITE + this.writeTime + 1.2 }
  get playing() { return !!this.show && this.t < this.endsAt }

  move(x, y) {
    const p = this.pointer, d = Math.hypot(x - p.x, y - p.y)
    if (p.x > -900 && this.t > FINISH) { this.trail = (this.trail || 0) + d; while (this.trail > 24) { this.trail -= 24; this.heart(x, y, 26) } }
    p.x = x; p.y = y
  }
  heart(x, y, speed) {
    if (this.hearts.length > 160) this.hearts.shift()
    const a = Math.random() * TAU, v = speed * (0.3 + Math.random())
    this.hearts.push({ x: x + (Math.random() - 0.5) * 18, y: y + (Math.random() - 0.5) * 12, vx: Math.cos(a) * v, vy: Math.sin(a) * v - 22, s: 0.32 + Math.random() * 0.45, r: (Math.random() - 0.5) * 0.8, life: 0, max: 0.9 + Math.random() * 0.9, art: this.heartArt[(Math.random() * 3) | 0] })
  }

  step(dt, silent) {
    this.time += dt
    if (this.show) { this.t += dt; this.advance() }
    if (!silent) this.draw(dt)
  }

  // Moves the artwork forward to the current time.
  advance() {
    const S = this.show, t = this.t, ms = S.mask.g, th = S.threads.g
    ms.lineCap = th.lineCap = 'round'; ms.strokeStyle = '#fff'
    if (t < FINISH + 1) for (const c of this.cupids) {
      c.tip = null
      for (const j of c.jobs) {
        if (t < j.t0 || j.done) continue
        const u = clamp((t - j.t0) / (j.t1 - j.t0)), was = j.u || 0
        for (const b of j.item.hairs) { const a = clamp(was, b.from, b.to), e = clamp(u, b.from, b.to); if (e > a) { ms.lineWidth = b.w; ms.beginPath(); tracePart(ms, b.pts, a, e); ms.stroke() } }
        if (!was) S.hot.push(j)
        j.u = u; j.done = u === 1
      }
      for (const j of c.strings) {
        if (t < j.t0 || j.done) continue
        const u = clamp((t - j.t0) / (j.t1 - j.t0)), s = j.item
        if (s.w) {
          for (const [o, w, col] of [[1.3, s.w * 1.3, 'rgba(22,4,34,.5)'], [0, s.w, s.color]]) { th.save(); th.translate(o, o); th.lineWidth = w; th.strokeStyle = col; th.beginPath(); tracePart(th, s.pts, j.u || 0, u); th.stroke(); th.restore() }
        }
        j.u = u; j.done = u === 1
      }
      const list = t < STRING ? c.jobs : c.strings, j = list.find((q) => t <= q.t1) || list.at(-1)
      if (j) c.tip = pointAt(j.item.pts, j.u || 0)
    }
    S.hot = S.hot.filter((j) => t - j.t1 < 0.8)

    if (!S.done) {
      const L = S.layer.g, { W, H } = S.plan
      L.globalCompositeOperation = 'source-over'; L.clearRect(0, 0, W, H); L.drawImage(S.mask, 0, 0)
      const fill = smooth(STRING - 0.5, STRING + 1.6, t); if (fill) { L.globalAlpha = fill; L.fillStyle = '#fff'; L.fillRect(0, 0, W, H); L.globalAlpha = 1 }
      L.globalCompositeOperation = 'source-in'; L.drawImage(S.plan.painted, 0, 0)
      L.globalCompositeOperation = 'source-atop'; L.drawImage(S.threads, 0, 0)
      const melt = L.createLinearGradient(0, H * 0.84, 0, H * 0.985) // the lower edge dissolves into the mist
      melt.addColorStop(0, 'rgba(0,0,0,0)'); melt.addColorStop(0.5, 'rgba(0,0,0,.4)'); melt.addColorStop(1, '#000')
      L.globalCompositeOperation = 'destination-out'; L.fillStyle = melt; L.fillRect(0, H * 0.84, W, H * 0.16)
      if (t > FINISH) { S.done = true; S.bloom = softCopy(S.layer) }
    }

    if (S.name && t > WRITE && S.pen < S.name.total) {
      const to = Math.min(S.name.total, ((t - WRITE) / this.writeTime) * S.name.total)
      for (const s of S.name.seg) {
        const a = clamp((S.pen - s.from) / s.len), b = clamp((to - s.from) / s.len); if (b <= a) continue
        for (const [m, w] of [[S.coreMask.g, 26], [S.glowMask.g, 58]]) { if (w > 50) { m.shadowBlur = 26; m.shadowColor = '#000' } m.lineCap = m.lineJoin = 'round'; m.lineWidth = w; m.beginPath(); tracePart(m, s.pts, a, b); m.stroke() }
        S.nib = pointAt(s.pts, b)
      }
      S.pen = to
      if (to === S.name.total) for (const m of [S.coreMask.g, S.glowMask.g]) m.fillRect(0, 0, S.name.W, S.name.H)
      for (const [out, m, art] of [[S.core.g, S.coreMask, S.name.core], [S.glow.g, S.glowMask, S.name.glow]]) { out.globalCompositeOperation = 'copy'; out.drawImage(m, 0, 0); out.globalCompositeOperation = 'source-in'; out.drawImage(art, 0, 0) }
    }
  }

  draw(dt) {
    const { g, w, h, t } = this, S = this.show
    g.setTransform(this.dpr, 0, 0, this.dpr, 0, 0); g.globalAlpha = 1; g.globalCompositeOperation = 'source-over'
    const night = S ? smooth(PAINT + 1, STRING + 1, t) : 0 // the sky deepens as the portrait comes to life
    const p = this.pointer
    if (p.x > -900) { p.px = lerp(p.px, p.x / w - 0.5, 0.04); p.py = lerp(p.py, p.y / h - 0.5, 0.04) }
    this.sky(night)
    this.banksAt()
    if (S) {
      this.portrait(dt)
      const tall = S.plan.H * this.pos.s, base = this.pos.y + tall // only a low band of mist passes in front, never the face
      this.drift(this.mist, base - tall * 0.2, tall * 0.36, 9, 40, smooth(ARRIVE, PAINT + 2, t))
    }
    g.drawImage(this.edges, 0, 0, w, h)
    if (S) { this.signature(); this.drawCupids(dt) }
    this.drawHearts(dt)
  }

  sky(night) {
    const { g, w, h, time, pointer: p } = this
    const bs = Math.max((w + 40) / this.back.width, (h + 30) / this.back.height), bw = this.back.width * bs, bh = this.back.height * bs
    g.drawImage(this.back, (w - bw) / 2 - p.px * 10, h + 10 - bh - p.py * 8, bw, bh)
    g.globalCompositeOperation = 'lighter'
    for (const s of this.stars) {
      const a = 0.5 + 0.5 * Math.sin(time * s.v + s.p), z = s.r * 2
      g.globalAlpha = (0.35 + a * 0.6) * (1 - smooth(0.36, 0.68, s.y)); g.drawImage(s.art, s.x * w - p.px * 14 - z / 2, s.y * h - p.py * 10 - z / 2, z, z)
    }
    g.globalCompositeOperation = 'source-over'
    this.drift(this.veil, h * 0.2 - p.py * 12, h * 0.5, 2.2, 14, 0.5 - night * 0.12)
    const k = time % 11 // the odd shooting star
    if (k < 0.8) {
      const seed = Math.floor(time / 11), x = w * (0.15 + ((seed * 0.37) % 0.6)) + k * w * 0.25, y = h * (0.06 + ((seed * 0.23) % 0.2)) + k * h * 0.14
      const q = g.createLinearGradient(x, y, x - 110, y - 44); q.addColorStop(0, '#fff'); q.addColorStop(1, 'rgba(255,255,255,0)')
      g.globalAlpha = Math.sin((k / 0.8) * Math.PI); g.strokeStyle = q; g.lineWidth = 1.6; g.beginPath(); g.moveTo(x, y); g.lineTo(x - 110, y - 44); g.stroke()
    }
    g.globalAlpha = 1
  }

  // One endlessly repeating strip of cloud.
  drift(art, y, high, speed, sway, alpha) {
    const { g, w, h, time, pointer: p } = this, wide = Math.max((art.width / art.height) * h * 0.5, 820)
    const snap = (v) => Math.round(v * this.dpr) / this.dpr // tiles meet exactly, so no seam shows
    g.globalAlpha = alpha
    for (let x = ((time * speed - p.px * sway) % wide + wide) % wide - wide; x < w; x += wide) g.drawImage(art, snap(x), y, snap(x + wide) - snap(x), high)
    g.globalAlpha = 1
  }

  // The sea of cloud. It rises to meet the portrait, so the sitter stands in mist.
  banksAt() {
    const { g, w, h, pointer: p, pos, show: S } = this
    const goal = S ? clamp((pos.y + S.plan.H * pos.s) / h - 0.09, 0.5, 0.8) : 0.76
    this.shore = lerp(this.shore, goal, 0.02)
    this.banks.forEach((b, i) => {
      const crest = h * (this.shore - b.up), high = (h - crest) / 0.62
      this.drift(b.art, h - high + h * 0.03 - p.py * (6 + i * 7), high, b.v, 16 + i * 20, 1)
    })
  }

  portrait(dt) {
    const { g, t, show: S, pos } = this, { W, H } = S.plan
    const float = S.done ? Math.sin(this.time * 0.7) * 3 : 0
    g.save(); g.translate(pos.x, pos.y + float); g.scale(pos.s, pos.s)
    if (S.done) { g.globalCompositeOperation = 'lighter'; g.globalAlpha = 0.3; g.drawImage(S.bloom, -W * 0.2, -H * 0.2, W * 1.4, H * 1.4); g.globalCompositeOperation = 'source-over'; g.globalAlpha = 1 }
    g.drawImage(S.layer, 0, 0)
    g.globalCompositeOperation = 'lighter'; g.lineCap = 'round'
    for (const j of S.hot) { // fresh paint is white hot, then cools through gold to the real colour
      const age = Math.max(0, t - lerp(j.t0, j.t1, 0.6)), k = 1 - smooth(0, 0.7, age)
      if (k <= 0) continue
      g.strokeStyle = `rgba(255,${lerp(60, 250, k) | 0},${lerp(10, 225, k * k) | 0},${k.toFixed(3)})`
      g.lineWidth = (j.item.width / 8) * 1.5; g.beginPath(); for (const b of j.item.hairs) tracePart(g, b.pts, b.from, Math.min(b.to, j.u)); g.stroke()
    }
    if (t > FINISH) {
      const flash = Math.exp(-(t - FINISH) * 1.7) * smooth(FINISH, FINISH + 0.25, t)
      if (flash > 0.01) { g.globalAlpha = Math.min(1, flash * 1.5); g.drawImage(S.bloom, -W * 0.2, -H * 0.2, W * 1.4, H * 1.4) }
      for (const q of this.glints) { // light running along the strings
        q.u += q.v * dt; if (q.u > 1) q.u = 0
        const [x, y] = pointAt(q.s.pts, q.u), a = Math.sin(q.u * Math.PI)
        g.globalAlpha = a * 0.6; g.strokeStyle = '#ff9fd4'; g.lineWidth = 1.8; g.beginPath(); tracePart(g, q.s.pts, Math.max(0, q.u - 0.3), q.u); g.stroke()
        g.globalAlpha = a; const r = 13 / Math.max(0.6, pos.s); g.drawImage(this.mote, x - r / 2, y - r / 2, r, r)
      }
      const mx = (this.pointer.x - pos.x) / pos.s, my = (this.pointer.y - pos.y) / pos.s // strings near the cursor light up
      g.strokeStyle = '#ffa6e0'; g.lineWidth = 1.7
      for (const s of S.plan.strands) { const d = Math.hypot(s.x - mx, s.y - my); if (d < 95) { g.globalAlpha = (1 - d / 95) * 0.75; g.beginPath(); tracePart(g, s.pts, 0, 1); g.stroke() } }
    }
    g.restore()
  }

  signature() {
    const { g, show: S, pos, time } = this; if (!S.name || !S.pen) return
    const { W, H } = S.name, a = [pos.nx, pos.ny, W * pos.ns, H * pos.ns]
    g.globalCompositeOperation = 'lighter'; g.globalAlpha = 0.78 + 0.16 * Math.sin(time * 1.9); g.drawImage(S.glow, ...a)
    g.globalCompositeOperation = 'source-over'; g.globalAlpha = 1; g.drawImage(S.core, ...a)
  }

  drawCupids(dt) {
    const { g, w, h, t, time, show: S, pos } = this
    if (t > this.endsAt + 2.5) return
    const writer = this.cupids[0], unit = clamp(Math.min(w, h) / 900, 0.55, 1.25)
    for (const c of this.cupids) {
      if (t < c.arrive) continue
      if (!c.born) { c.born = true; c.x *= w; c.y *= h; c.vx = c.vy = 0 }
      let tx, ty, tip = null, pull = 5
      if (t < FINISH) {
        if (!c.tip) continue
        tip = [pos.x + c.tip[0] * pos.s, pos.y + c.tip[1] * pos.s]
        const lift = t < PAINT ? 0 : t < STRING ? 7 : 20
        tx = tip[0] - 14 * unit * c.dir; ty = tip[1] - lift * unit; pull = lerp(3.2, 15, smooth(c.arrive, PAINT + 0.6, t))
      } else if (c === writer && S.name && t < this.endsAt - 0.6) {
        const nib = S.nib || S.name.seg[0].pts[0]; tip = [pos.nx + nib[0] * pos.ns, pos.ny + nib[1] * pos.ns]
        tx = tip[0] + 5; ty = tip[1] - 44 * unit; pull = 7; if (t < WRITE - 0.4) tip = null
      } else { // off they go
        c.left ??= t; const d = easeOut(clamp((t - c.left) / 2.4)) * Math.max(w, h) * 1.1
        tx = w / 2 + Math.cos(c.away) * (60 + d); ty = h * 0.4 + Math.sin(c.away) * (60 + d); pull = 1.7
      }
      const k = 1 - Math.exp(-pull * dt), ox = c.x
      c.x += (tx - c.x) * k; c.y += (ty - c.y) * k
      const speed = (c.x - ox) / Math.max(dt, 0.001); c.vx = lerp(c.vx, speed, 0.15); if (Math.abs(c.vx) > 45) c.dir = Math.sign(c.vx)
      if (c.x < -120 || c.y < -120 || c.x > w + 120 || c.y > h + 120) continue
      const x = c.x + Math.sin(time * 2.3 + c.ph) * 2.5, y = c.y + Math.sin(time * 3.1 + c.ph) * 3.5, z = 46 * unit * c.size
      const heat = 1 - smooth(STRING - 1.2, STRING + 1, t)
      if (tip && t > PAINT) {
        g.globalAlpha = 0.75; g.strokeStyle = '#ffe3f4'; g.lineWidth = 0.9
        g.beginPath(); g.moveTo(x + z * 0.2 * c.dir, y + z * 0.06); g.quadraticCurveTo((x + tip[0]) / 2 + 4, Math.max(y, tip[1]) + 3, tip[0], tip[1]); g.stroke()
      }
      g.save(); g.translate(x, y); g.globalCompositeOperation = 'lighter'
      const gl = z * (2 + heat * 0.7); g.globalAlpha = 0.3 + heat * 0.55; g.drawImage(this.halo, -gl / 2, -gl / 2, gl, gl)
      g.globalCompositeOperation = 'source-over'; g.globalAlpha = 1; g.scale(c.dir, 1); g.rotate(clamp(c.vx / 900, -0.4, 0.4) * c.dir)
      g.drawImage(this.frames[Math.floor(time * 20 + c.ph * 3) % 6], -z / 2, -z / 2, z, z); g.restore()
    }
    g.globalAlpha = 1; g.globalCompositeOperation = 'source-over'
  }

  drawHearts(dt) {
    const { g } = this
    this.hearts = this.hearts.filter((q) => (q.life += dt) < q.max)
    for (const q of this.hearts) {
      q.vx *= 1 - 1.6 * dt; q.vy = q.vy * (1 - 1.6 * dt) - 14 * dt; q.x += q.vx * dt; q.y += q.vy * dt
      const u = q.life / q.max, z = 64 * q.s * smooth(0, 0.15, u) * (1 - u * 0.4)
      g.save(); g.globalAlpha = 1 - u * u; g.translate(q.x, q.y); g.rotate(q.r); g.drawImage(q.art, -z / 2, -z / 2, z, z); g.restore()
    }
    g.globalAlpha = 1
  }
}
