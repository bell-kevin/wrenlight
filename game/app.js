import { sites, colors, count, maskFor, createWorld, checkpoint, step, retry, focusTarget, distance, practice } from './world.js'
import { setupFullscreen, startFullscreen } from './fullscreen.js'

// Phones held sideways play full screen where the browser allows it.
setupFullscreen()

const byId = id => document.getElementById(id)
const canvas = byId('world')
const mainButton = byId('primary')
const help = byId('help')
const leave = byId('leave')
const overlay = byId('overlay')
const sound = byId('audio')
const pauseButton = byId('pauseButton')
const saveKey = 'wrenlight.v1'

function load(key) {
  try { return JSON.parse(localStorage.getItem(key)) } catch { return null }
}

function store(key, value) {
  try { localStorage.setItem(key, JSON.stringify(value)); return true } catch { return false }
}

let audio
let muted = load(saveKey + '.mute') === true
function enableSound() {
  if (muted || !window.AudioContext) return
  try {
    audio ??= new AudioContext()
    if (audio.state === 'suspended') audio.resume().catch(() => {})
  } catch { /* Audio is optional. */ }
}
const notes = {
  strike: [340], dash: [710], hurt: [130, 87], hit: [211], wake: [130, 164, 195],
  lock: [432, 649], block: [635, 286], heavy: [210], impact: [148, 314], clang: [515],
  warn: [165, 165], blast: [97], miss: [369, 261], win: [523, 659, 784, 1046, 1318],
  light0: [523], light1: [659], light2: [784], light3: [1046],
}
function play(event) {
  if (!audio || muted) return
  notes[event]?.forEach((pitch, i) => {
    const voice = audio.createOscillator(), gain = audio.createGain()
    const start = audio.currentTime + i * .117
    voice.type = pitch < 220 ? 'triangle' : 'sine'
    voice.frequency.setValueAtTime(pitch, start)
    const slide = ['strike', 'dash', 'hit', 'heavy', 'impact', 'block', 'blast'].includes(event)
    if (slide) voice.frequency.exponentialRampToValueAtTime(pitch * .41, start + .125)
    gain.gain.setValueAtTime(0, start)
    gain.gain.linearRampToValueAtTime(.099, start + .012)
    gain.gain.exponentialRampToValueAtTime(.0001, start + (slide ? .145 : .55))
    voice.connect(gain).connect(audio.destination)
    voice.start(start)
    voice.stop(start + .58)
  })
}
function paintSound() {
  sound.querySelector('use').setAttribute('href', muted ? '#silent' : '#note')
  sound.setAttribute('aria-label', muted ? 'Enable sound' : 'Mute sound')
}
sound.onclick = () => {
  muted = !muted
  store(saveKey + '.mute', muted)
  enableSound()
  play('light1')
  paintSound()
  sound.blur()
}
paintSound()

let game = createWorld(load(saveKey))
let screen = 'loading'
let back = 'title'
let saveOK = true
let draw
let frameTime = 0
let stickPointer = null
let axisX = 0, axisZ = 0
const held = new Set(), pressed = new Set()
const finger = new Map()
const stick = byId('stick')
const thumb = stick.firstElementChild

function resetInput() {
  held.clear()
  pressed.clear()
  finger.clear()
  stickPointer = null
  axisX = axisZ = 0
  thumb.style.transform = ''
  for (const id of ['dash', 'strike', 'guard']) byId(id).classList.remove('held')
}

function menu(next) {
  resetInput()
  screen = next
  const playing = screen === 'play'
  overlay.hidden = playing
  pauseButton.hidden = !playing
  byId('hud').hidden = !playing
  byId('toolbar').hidden = next === 'guide'
  overlay.classList.toggle('dialog', !['title', 'victory'].includes(next))
  overlay.scrollTop = 0
  if (playing) {
    document.activeElement.blur()
    return
  }
  const saved = game.solved !== 0 && game.won !== 7
  const content = {
    title: ['Wren Valley', 'Wrenlight', 'Cross the sky bridges. Outwit the guardians. Bring the lost lights home.', saved ? 'Continue journey' : 'Begin journey'],
    pause: ['Journey paused', sites[game.area].name, saveOK
      ? 'Your last solved puzzle and every light are saved on this device.'
      : 'Storage is unavailable. Keep this tab open to hold your progress.', 'Resume'],
    guide: ['Field notes', 'How to play', '', 'Back'],
    down: ['The light flickers', 'Try again', 'The puzzle is still solved. Focus on the guardian, then guard or dodge and counter.', 'Retry guardian'],
    victory: ['Three lights restored', 'Daybreak', 'The guardians are at peace. Wren Valley sings again.', 'New journey'],
    confirm: ['Begin again', 'Start over?', 'This will clear your saved lights and puzzles.', 'Start over'],
  }[next]
  byId('kicker').textContent = content[0]
  byId('heading').textContent = content[1]
  byId('copy').textContent = content[2]
  byId('guide').hidden = next !== 'guide'
  mainButton.querySelector('span').textContent = content[3]
  mainButton.hidden = false
  help.hidden = !['title', 'pause', 'down'].includes(next)
  leave.hidden = !['pause', 'down', 'confirm'].includes(next)
  leave.textContent = next === 'confirm' ? 'Cancel' : 'Return to title'
  if (next !== 'title') mainButton.focus({ preventScroll: true })
}

mainButton.onclick = () => {
  enableSound()
  if (screen === 'guide') return menu(back)
  if (screen === 'victory' || (screen === 'title' && game.won === 7)) return menu('confirm')
  if (screen === 'confirm') {
    game = createWorld()
    saveOK = store(saveKey, checkpoint(game))
  }
  if (screen === 'down') retry(game)
  // On a phone, starting or going back to play goes full screen.
  startFullscreen()
  play('light0')
  menu('play')
}
leave.onclick = () => {
  if (screen === 'confirm') return menu('victory')
  game = createWorld(checkpoint(game))
  menu('title')
}
help.onclick = () => { back = screen; menu('guide') }
pauseButton.onclick = () => menu('pause')

const keys = {
  KeyW: 'north', ArrowUp: 'north', KeyS: 'south', ArrowDown: 'south',
  KeyA: 'west', ArrowLeft: 'west', KeyD: 'east', ArrowRight: 'east',
  Space: 'strike', KeyJ: 'strike', KeyK: 'dash', ShiftLeft: 'dash', ShiftRight: 'dash',
  KeyZ: 'focus', KeyC: 'camera', KeyX: 'guard',

}
window.addEventListener('keydown', event => {
  if (event.metaKey || event.ctrlKey || event.altKey || screen === 'loading') return
  const key = event.code
  if (key === 'Escape' && !event.repeat) {
    if (screen === 'guide') menu(back)
    else if (screen === 'confirm') menu('victory')
    else if (screen === 'play') menu('pause')
    else if (screen === 'pause') menu('play')
    return
  }
  if (screen !== 'play') {
    if (['Space', 'Enter'].includes(key) && document.activeElement === document.body && !event.repeat) {
      event.preventDefault()
      mainButton.click()
    }
    return
  }
  if (!keys[key] || (key === 'Space' && document.activeElement.tagName === 'BUTTON')) return
  event.preventDefault()
  if (event.repeat) return
  held.add(key)
  pressed.add(keys[key])
})
window.addEventListener('keyup', e => held.delete(e.code))
function pauseOnBlur() {
  if (screen === 'play') menu('pause')
}
window.addEventListener('blur', pauseOnBlur)
document.addEventListener('visibilitychange', () => { if (document.hidden) pauseOnBlur() })

if (navigator.maxTouchPoints || matchMedia('(pointer: coarse)').matches) document.body.classList.add('touch')
window.addEventListener('pointerdown', e => {
  if (e.pointerType === 'touch') document.body.classList.add('touch')
}, true)

function moveStick(e) {
  if (e.pointerId !== stickPointer) return
  const r = stick.getBoundingClientRect()
  const max = r.width * .316
  const x = e.clientX - r.left - r.width / 2, z = e.clientY - r.top - r.height / 2
  const len = Math.max(max, Math.hypot(x, z))
  axisX = x / len
  axisZ = z / len
  thumb.style.transform = 'translate(' + axisX * max + 'px,' + axisZ * max + 'px)'
}
stick.onpointerdown = e => {
  if (stickPointer !== null) return
  e.preventDefault()
  stickPointer = e.pointerId
  stick.setPointerCapture(e.pointerId)
  moveStick(e)
}
stick.onpointermove = moveStick
stick.onlostpointercapture = e => {
  if (e.pointerId !== stickPointer) return
  stickPointer = null
  axisX = axisZ = 0
  thumb.style.transform = ''
}
for (const action of ['strike', 'dash', 'guard']) {
  const button = byId(action)
  button.onpointerdown = e => {
    e.preventDefault()
    button.setPointerCapture(e.pointerId)
    finger.set(e.pointerId, action)
    pressed.add(action)
    button.classList.add('held')
  }
  button.onlostpointercapture = e => {
    finger.delete(e.pointerId)
    if (![...finger.values()].includes(action)) button.classList.remove('held')
  }
  button.onclick = e => { if (!e.detail) pressed.add(action) }
}
for (const action of ['focus', 'camera']) {
  byId(action).onclick = () => { pressed.add(action); byId(action).blur() }
}
function controls() {
  const active = new Set([...held].map(k => keys[k]).concat([...finger.values()]))
  const input = {
    x: axisX + Number(active.has('east')) - Number(active.has('west')),
    z: axisZ + Number(active.has('south')) - Number(active.has('north')),
    strike: pressed.has('strike') || (active.has('strike') && (!!game.boss || (!game.area && distance(game.player, practice) < 5))),
    dash: pressed.has('dash'),
    focus: pressed.has('focus'),
    camera: pressed.has('camera'),
    guard: pressed.has('guard') || active.has('guard'),
    relative: true,
  }
  pressed.clear()
  return input
}

const heart = byId('hearts'), progress = byId('progress').querySelectorAll('i')
const dots = byId('map').querySelectorAll('i')
const text = (id, value) => {
  if (byId(id).textContent !== value) byId(id).textContent = value
}
function hud() {
  const g = game, id = g.area, site = sites[id], boss = g.boss
  const earned = count(g.won)
  const full = 5 + earned
  const label = g.player.hp + ' of ' + full + ' hearts'
  if (heart.getAttribute('aria-label') !== label) {
    heart.setAttribute('aria-label', label)
    heart.innerHTML = '♥'.repeat(g.player.hp) + '<span>' + '♥'.repeat(full - g.player.hp) + '</span>'
  }
  progress.forEach((p, i) => {
    const won = !!(g.won & maskFor(i + 1))
    p.style.backgroundColor = won ? colors[i + 1] : 'transparent'
    dots[i + 1].classList.toggle('done', won)
  })
  text('total', earned + ' / 3 lights')
  byId('you').style.left = 50 + g.player.x * 1.5 + '%'
  byId('you').style.top = 70 + g.player.z * (46 / 22) + '%'
  text('region', boss ? site.guardian : site.name)
  byId('region').style.color = site.color
  byId('bar').hidden = !boss
  if (boss) byId('bar').firstElementChild.style.width = boss.hp / boss.max * 100 + '%'
  let goal
  if (!id) goal = !earned && g.practiceHits < 3 && distance(g.player, practice) < 7 ?
    'Try the practice stone, or cross a bridge to a sanctum.' : 'Use the map to find an unlit sanctum.'
  else if (g.won & maskFor(id)) goal = 'Sanctum restored. Cross the bridge back to the valley.'
  else if (boss) goal = boss.phase === 'warn' ? 'Attack incoming. Guard or dash!' :
    boss.phase === 'rest' ? 'Open! Close in and chain strikes.' :
      boss.phase === 'rush' ? 'Dash sideways or face the charge and guard.' :
        g.locked ? 'Guard or dash. Watch for the gold opening.' : 'Focus to circle the guardian.'
  else if (g.timer > 0) goal = 'Light all four · ' + g.timer.toFixed(1) + 's left'
  else goal = site.hint
  text('objective', goal)
  text('alert', g.duration > 0 ? g.message : '')
  byId('dash').classList.toggle('cooling', g.player.recovery > 0)
  byId('guard').classList.toggle('raising', g.player.guard)
  const focus = byId('focus')
  focus.setAttribute('aria-pressed', String(g.locked))
  focus.classList.toggle('no-target', !focusTarget(g))
  const arrow = byId('map')
  arrow.style.setProperty('--camera-yaw', (-g.cameraYaw) + 'rad')
}

let last, bank = 0, paintNeeded = true
window.addEventListener('resize', () => { paintNeeded = true })
canvas.addEventListener('webglcontextlost', pauseOnBlur)
canvas.addEventListener('webglcontextrestored', () => { paintNeeded = true })
function frame(now) {
  const dt = Math.min(.1, (now - (last ?? now)) * .001)
  last = now
  if (screen === 'play') {
    bank += dt
    while (bank >= 1 / 60 && game.mode === 'play') {
      step(game, controls())
      bank -= 1 / 60
    }
    for (const event of game.events) {
      if (event === 'save') saveOK = store(saveKey, checkpoint(game))
      else play(event)
    }
    game.events.length = 0
    hud()
    if (game.mode !== 'play') menu(game.mode)
  } else bank = 0
  const live = ['play', 'title', 'victory'].includes(screen)
  if (live) frameTime += dt
  if (live || paintNeeded) draw(game, screen, frameTime, dt)
  paintNeeded = live
  requestAnimationFrame(frame)
}

async function init() {
  try {
    const { createView } = await import('./view.js')
    draw = createView(canvas)
    menu(game.won === 7 ? 'victory' : 'title')
    frame(performance.now())
  } catch (error) {
    console.error(error)
    byId('copy').textContent = 'Wren Valley needs WebGL 2. Try Lantern Vale instead, or enable graphics acceleration and reload.'
    byId('switch').hidden = false
    byId('switch').classList.add('fallback')
    byId('toolbar').hidden = mainButton.hidden = help.hidden = true
  }
}
init()
