import {checkpoint, leave, newGame, objective, retry, shrines, step} from './game.mjs'
import {Scene} from './scene.mjs'

const el = id => document.getElementById(id)
const scene = new Scene(el('world'))
const titleWorld = newGame()
const menu = el('menu')
const keys = new Set()
const pointers = new Map()
// Preserve taps shorter than a frame on slower phones.
const pending = new Set()
const stick = {x: 0, z: 0}
const quiet = matchMedia('(prefers-reduced-motion: reduce)')
const saveKey = 'wrenlight.checkpoint.1'
const soundKey = 'wrenlight.sound'
let game, screen, modal, sound, audio, save, stored = true

function write(key, data) {
  try { localStorage.setItem(key, JSON.stringify(data)) }
  catch { stored = false }
}

try {
  save = JSON.parse(localStorage.getItem(saveKey))
  sound = localStorage.getItem(soundKey) !== 'false'
} catch { sound = true }

function setSound(enabled) {
  sound = enabled
  el('sound').setAttribute('aria-pressed', String(enabled))
}

function enableAudio() {
  if (!sound || !window.AudioContext) return
  try {
    audio ??= new AudioContext()
    if (audio.state === 'suspended') audio.resume().catch(() => {})
  } catch { setSound(false) }
}

function play(notes) {
  if (!audio || !sound || !notes) return
  notes.forEach((note, i) => {
    const oscillator = audio.createOscillator()
    const gain = audio.createGain()
    const at = audio.currentTime + i * 0.095
    oscillator.type = note > 175 ? 'sine' : 'triangle'
    oscillator.frequency.value = note
    gain.gain.setValueAtTime(0.001, at)
    gain.gain.exponentialRampToValueAtTime(0.13, at + 0.012)
    gain.gain.exponentialRampToValueAtTime(0.001, at + 0.28)
    oscillator.connect(gain).connect(audio.destination)
    oscillator.start(at)
    oscillator.stop(at + 0.3)
  })
}

const sounds = {
  checkpoint: [440,660,880], chime: [784,988], miss: [220,165], dash: [392],
  slash: [147], hit: [330,494], blast: [90,60], hurt: [138,98],
  win: [523,659,784,988,1047,1319],
}

function events() {
  for (const e of game.events) {
    if (e === 'checkpoint') {
      save = checkpoint(game)
      write(saveKey, save)
    } else if (e === 'win') {
      save = null
      write(saveKey, null)
    }
    play(sounds[e])
  }
  game.events.length = 0
}

function setText(id, text) {
  if (el(id).textContent !== text) el(id).textContent = text
}

function updateHUD() {
  const {player, cleared, shrine, boss, stage} = game
  const title = boss ? shrines[shrine].boss : stage ?
    shrines[shrine].name + ' · ' + stage + ' / 2' : 'Lantern Vale'
  setText('place', title)
  setText('objective', objective(game))
  el('bossBar').hidden = !boss
  if (boss) el('bossBar').firstElementChild.style.width = (100 * boss.hp / boss.max) + '%'
  setText('hearts', '♥'.repeat(player.hp) + '♡'.repeat(5-player.hp))
  el('hearts').setAttribute('aria-label', player.hp + ' of 5 hearts')
  if (el('lanterns').dataset.state !== String(cleared)) {
    el('lanterns').dataset.state = String(cleared)
    el('lanterns').replaceChildren(...cleared.map((lit,i) => {
      const span = document.createElement('span')
      span.textContent = lit ? '◆' : '◇'
      span.style.color = shrines[i].color
      return span
    }))
    el('lanterns').setAttribute('aria-label', cleared.filter(Boolean).length + ' of 3 lanterns')
  }
  el('dash').classList.toggle('recharging', player.cooldown > 0)
}

function stopStick() {
  stick.x = stick.z = 0
  el('pad').firstElementChild.style.transform = ''
}

function clearInput() {
  keys.clear()
  pointers.clear()
  pending.clear()
  stopStick()
}

function show(target) {
  clearInput()
  screen = target
  modal = null
  menu.close()
  const home = target === 'home'
  el('home').hidden = !home
  el('hud').hidden = home
  el('pause').hidden = home
  if (home) {
    setText('start', save ? 'Continue' : 'Begin journey')
    if (game) el('start').focus({preventScroll: true})
  } else {
    events()
    updateHUD()
    document.activeElement.blur()
    scene.draw(game, game.time)
  }
}

function dialog(type) {
  clearInput()
  modal = type
  const canRetry = game?.stage > 0 && (type === 'pause' || type === 'lost')
  const options = {
    pause: ['Paused', stored ? 'Your room was saved on entry.' : 'Storage is unavailable. Keep this tab open.', 'Resume'],
    help: ['How to play', '', 'Back'],
    lost: ['Out of light', 'The guardian still watches. Dash when the red ring fills.', 'Try again'],
    won: ['Home at last', 'All three lanterns shine again. The flock returns to Lantern Vale.', 'Play again'],
    confirm: ['Start over?', 'This replaces your current journey and its saved progress.', 'Keep playing'],
  }
  const [title, message, action] = options[type]
  setText('heading', title)
  setText('message', message)
  setText('resume', action)
  el('message').hidden = !message
  el('reset').hidden = !canRetry || type === 'lost'
  el('leave').hidden = !canRetry
  el('restart').hidden = type !== 'pause' && type !== 'confirm'
  setText('restart', type === 'confirm' ? 'Erase save and restart' : 'New journey')
  el('guide').hidden = type !== 'pause'
  el('quit').hidden = !['pause','lost','won'].includes(type)
  el('help').hidden = type !== 'help'
  if (!menu.open) menu.showModal()
  el('resume').focus()
  menu.scrollTop = 0
}

function resume() {
  if (modal === 'lost') retry(game)
  else if (modal === 'won') game = newGame()
  else if (modal === 'help' && screen === 'play') return dialog('pause')
  show(screen)
}

el('start').onclick = () => {
  enableAudio()
  game = newGame(save)
  show('play')
}
el('sound').onclick = () => {
  setSound(!sound)
  write(soundKey, sound)
  enableAudio()
  play([659,880])
  if (screen === 'play') el('sound').blur()
}
el('pause').onclick = () => dialog('pause')
el('guide').onclick = el('how').onclick = () => dialog('help')
el('resume').onclick = resume
el('quit').onclick = () => show('home')
el('reset').onclick = () => { retry(game); show('play') }
el('leave').onclick = () => { leave(game); show('play') }
el('restart').onclick = () => {
  if (modal !== 'confirm') return dialog('confirm')
  game = newGame()
  show('play')
}
menu.oncancel = e => {
  e.preventDefault()
  if (modal !== 'lost' && modal !== 'won') resume()
}

const codes = ['KeyW','KeyA','KeyS','KeyD','ArrowUp','ArrowDown','ArrowLeft','ArrowRight','Space','ShiftLeft','ShiftRight']
window.addEventListener('keydown', e => {
  if (screen !== 'play' || modal || e.altKey || e.metaKey || e.ctrlKey) return
  if (e.code === 'Escape') {
    e.preventDefault()
    dialog('pause')
    return
  }
  if (!codes.includes(e.code) || (e.code === 'Space' && document.activeElement.tagName === 'BUTTON')) return
  e.preventDefault()
  keys.add(e.code)
  if (e.code === 'Space') pending.add('attack')
  if (e.code.startsWith('Shift')) pending.add('dash')
})
window.addEventListener('keyup', e => keys.delete(e.code))
function pauseOnExit() {
  clearInput()
  if (screen === 'play' && !modal) dialog('pause')
}
window.addEventListener('blur', pauseOnExit)
document.addEventListener('visibilitychange', () => {
  if (document.hidden) pauseOnExit()
})

function moveStick(e) {
  if (pointers.get(e.pointerId) !== 'pad') return
  const b = el('pad').getBoundingClientRect()
  const x = e.clientX - b.left - b.width / 2
  const z = e.clientY - b.top - b.height / 2
  const radius = b.width * 0.33
  const d = Math.max(radius, Math.hypot(x,z))
  stick.x = x / d
  stick.z = z / d
  el('pad').firstElementChild.style.transform = 'translate(' + stick.x*radius + 'px,' + stick.z*radius + 'px)'
}
for (const id of ['pad','dash','attack']) {
  const button = el(id)
  button.onpointerdown = e => {
    e.preventDefault()
    button.setPointerCapture(e.pointerId)
    pointers.set(e.pointerId,id)
    if (id !== 'pad') pending.add(id)
    moveStick(e)
  }
  button.onpointermove = moveStick
  button.onpointerup = button.onpointercancel = button.onlostpointercapture = e => {
    if (pointers.get(e.pointerId) === 'pad') stopStick()
    pointers.delete(e.pointerId)
  }
}

function input() {
  const pressed = (...list) => list.some(k => keys.has(k))
  const held = [...pointers.values()]
  return {
    x: stick.x + pressed('KeyD','ArrowRight') - pressed('KeyA','ArrowLeft'),
    z: stick.z + pressed('KeyS','ArrowDown') - pressed('KeyW','ArrowUp'),
    attack: pressed('Space') || pending.has('attack') || held.includes('attack'),
    dash: pressed('ShiftLeft','ShiftRight') || pending.has('dash') || held.includes('dash'),
  }
}

function resize() {
  scene.resize(innerWidth, innerHeight, Math.min(devicePixelRatio || 1, 2))
  scene.draw(screen === 'play' ? game : titleWorld, 0, screen !== 'play')
}
window.addEventListener('resize',resize)
setSound(sound)
show('home')
resize()
let last = performance.now(), titleFrame = 0, elapsed = 0
function frame(now) {
  const dt = Math.min(0.1, (now-last)/1000)
  last = now
  if (!modal && screen === 'play') {
    elapsed += dt
    const controls = input()
    while (elapsed >= 1/60) {
      step(game, controls)
      pending.clear()
      elapsed -= 1/60
    }
    events()
    updateHUD()
    scene.draw(game,quiet.matches ? 0 : game.time)
    if (game.status !== 'playing') dialog(game.status)
  } else if (!modal && screen === 'home' && !quiet.matches && now-titleFrame > 40) {
    scene.draw(titleWorld,now/1000,true)
    titleFrame = now
  }
  requestAnimationFrame(frame)
}
requestAnimationFrame(frame)
