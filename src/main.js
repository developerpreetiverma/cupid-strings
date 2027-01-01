import '@fontsource/sacramento/400.css'
import '@fontsource/alegreya-sans/400.css'
import '@fontsource/alegreya-sans/700.css'
import './style.css'
import { Scene } from './scene.js'
import { cutOut } from './matte.js'
import sampleUrl from './sample.webp'
import { planPortrait } from './portrait.js'
import { planName } from './handwriting.js'

const $ = (id) => document.getElementById(id)
const scene = new Scene($('stage'))
if (import.meta.env.DEV) window.__scene = scene
const setup = $('setup'), dock = $('dock'), status = $('status'), go = $('go')
let noteTimer, photo = null, current = null, thumb = ''

const say = (text, bad = false) => { status.textContent = text; status.classList.toggle('bad', bad) }
const paint = () => new Promise((ok) => setTimeout(ok, 40)) // lets the status text appear before heavy work

// What the cupids paint before you add a photo: a picture with its background already removed
async function sample() { const img = new Image(); img.src = sampleUrl; await img.decode(); return img }

async function choose(file) {
  if (!file) return
  const url = URL.createObjectURL(file), img = new Image(); img.src = url
  try { await img.decode() } catch {
    URL.revokeObjectURL(url); return say('That file could not be opened. Try a JPG, PNG or WebP photo.', true)
  }
  if (thumb) URL.revokeObjectURL(thumb)
  photo = img; thumb = url
  $('preview').src = url; $('drop').classList.add('filled'); $('dropText').textContent = 'Change photo'; go.textContent = 'Paint this portrait'; say('')
}

async function begin(e) {
  e.preventDefault(); if (go.disabled) return
  go.disabled = true
  try {
    say(photo ? 'Cutting you out of the background' : 'Waking the cupids'); await paint()
    const { image, found } = photo ? await cutOut(photo) : { image: await sample(), found: true }
    say('Handing out the strings'); await paint()
    const name = $('name').value.normalize('NFC').trim()
    await document.fonts.load('40px "Sacramento"', name || 'A')
    current = { plan: planPortrait(image), name: name ? planName(name) : null }
    say(''); $('note').textContent = found ? '' : 'No person found, so the cupids are painting the whole photo.'
    clearTimeout(noteTimer); noteTimer = setTimeout(() => { $('note').textContent = '' }, 7000)
    setup.classList.add('gone'); setup.inert = true; start()
  } catch (err) { console.error(err); say('Something went wrong with that photo. Please try another one.', true) }
  go.disabled = false
}

function start() {
  scene.play(current.plan, current.name)
  if (matchMedia('(prefers-reduced-motion: reduce)').matches) scene.skip()
  dock.hidden = false
}

$('photo').onchange = (e) => { choose(e.target.files[0]); e.target.value = '' }
setup.onsubmit = begin
$('again').onclick = start
$('skip').onclick = () => scene.skip()
$('fresh').onclick = () => { scene.show = null; scene.t = -1; dock.hidden = true; setup.inert = false; setup.classList.remove('gone'); say('') }
$('save').onclick = () => $('stage').toBlob((b) => {
  const a = document.createElement('a'); a.href = URL.createObjectURL(b)
  a.download = `${$('name').value.trim() || 'portrait'}.png`; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 5000)
})
setInterval(() => { const p = scene.playing; $('skip').hidden = !p; $('save').hidden = p }, 200)

addEventListener('dragover', (e) => { e.preventDefault(); $('drop').classList.add('over') })
addEventListener('dragleave', () => $('drop').classList.remove('over'))
addEventListener('drop', (e) => { e.preventDefault(); $('drop').classList.remove('over'); if (!setup.inert) choose(e.dataTransfer.files[0]) })
