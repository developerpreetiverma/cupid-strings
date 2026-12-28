import { canvas } from './util.js'

const dot = (g, x, y, r, c) => { g.fillStyle = c; g.beginPath(); g.arc(x, y, r, 0, 7); g.fill() }

export function glowSprite(size, stops) {
  const c = canvas(size, size), g = c.g.createRadialGradient(size / 2, size / 2, 0, size / 2, size / 2, size / 2)
  for (const [o, col] of stops) g.addColorStop(o, col)
  c.g.fillStyle = g; c.g.fillRect(0, 0, size, size); return c
}

// Six wing positions of a small curly-haired cupid, facing right.
export const cupidFrames = () => Array.from({ length: 6 }, (_, f) => {
  const c = canvas(160, 160), g = c.g, flap = Math.sin((f / 6) * Math.PI * 2)
  g.translate(80, 84); g.lineCap = g.lineJoin = 'round'
  for (const [side, tone] of [[1, '#dccdf7'], [-1, '#ffffff']]) { // far wing, near wing
    g.save(); g.translate(-8 + side * 5, -4); g.rotate(-0.35 + flap * 0.42 * (side > 0 ? 0.8 : 1)); g.scale(side > 0 ? -0.8 : 1, 1)
    for (let i = 0; i < 5; i++) {
      g.save(); g.rotate(0.62 - i * 0.3); g.fillStyle = tone; g.strokeStyle = 'rgba(150,120,205,.45)'; g.lineWidth = 1.3
      g.beginPath(); g.ellipse(-27 - i * 2, 0, 27 + i * 2, 8.5, 0, 0, 7); g.fill(); g.stroke(); g.restore()
    }
    g.restore()
  }
  const skin = '#ffd3b8', shade = '#f2a98f'
  g.strokeStyle = shade; g.lineWidth = 12 // legs, tucked back
  g.beginPath(); g.moveTo(-6, 28); g.quadraticCurveTo(-12, 42, -24, 44); g.stroke()
  g.strokeStyle = skin; g.beginPath(); g.moveTo(4, 30); g.quadraticCurveTo(2, 46, -11, 52); g.stroke()
  g.fillStyle = skin; g.beginPath(); g.ellipse(0, 12, 15, 20, 0.12, 0, 7); g.fill()
  g.fillStyle = '#c79bff'; g.beginPath(); g.ellipse(-1, 26, 16, 9.5, 0.1, 0, 7); g.fill() // sash
  g.strokeStyle = '#e6ceff'; g.lineWidth = 5; g.beginPath(); g.moveTo(-9, 1); g.quadraticCurveTo(8, 10, 13, 22); g.stroke()
  g.strokeStyle = skin; g.lineWidth = 8.5; g.beginPath(); g.moveTo(8, 5); g.quadraticCurveTo(20, 14, 30, 8); g.stroke() // arm on the string
  dot(g, 31, 8, 5, skin)
  dot(g, 3, -20, 19, skin)
  for (const [x, y, r] of [[-13, -22, 9], [-14, -11, 7], [-11, -33, 9.5], [-1, -39, 9.5], [10, -38, 8.5], [18, -32, 6.5]]) { dot(g, x, y + 1.5, r, '#e0983a'); dot(g, x - 1, y - 0.5, r - 1.2, '#ffc95e'); dot(g, x - 2, y - 2.5, r * 0.4, '#ffe9a8') }
  g.strokeStyle = '#5b3350'; g.lineWidth = 2.2
  g.beginPath(); g.arc(7, -19, 2.8, Math.PI, 0); g.stroke(); g.beginPath(); g.arc(17, -19, 2.4, Math.PI, 0); g.stroke()
  g.beginPath(); g.arc(12.5, -13, 3.2, 0.2, Math.PI - 0.2); g.stroke()
  dot(g, 4, -13, 3.6, 'rgba(255,120,140,.55)'); dot(g, 19, -13, 2.8, 'rgba(255,120,140,.5)')
  return c
})

export function heartPath(g, s) {
  g.beginPath(); g.moveTo(0, s * 0.85)
  g.bezierCurveTo(-s * 1.3, -s * 0.05, -s * 0.75, -s * 0.95, 0, -s * 0.32)
  g.bezierCurveTo(s * 0.75, -s * 0.95, s * 1.3, -s * 0.05, 0, s * 0.85)
}
export const heartSprites = () => ['#ff5fa8', '#ff8fc4', '#d06bff'].map((col) => {
  const c = canvas(64, 64); c.g.translate(32, 32); c.g.shadowBlur = 12; c.g.shadowColor = col; c.g.fillStyle = col
  heartPath(c.g, 17); c.g.fill(); c.g.shadowBlur = 0; c.g.fillStyle = 'rgba(255,255,255,.55)'; c.g.beginPath(); c.g.ellipse(-7, -7, 3.6, 2.2, -0.7, 0, 7); c.g.fill(); return c
})
