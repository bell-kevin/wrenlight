// World coordinates are in metres. North is -z. The simulation has no DOM dependencies.
export const shrines = [
  { x: -9, z: -3, name: 'Whisper Grove', boss: 'The Thornwing', color: '#99ffad' },
  { x: 0, z: -11, name: 'Tidal Spire', boss: 'The Hollow Tide', color: '#67e9ff' },
  { x: 9, z: -3, name: 'Ember Peak', boss: 'The Cinder King', color: '#ffad67' },
]
export const beacon = { x: 0, z: 8, name: 'The lantern', color: '#fff1a1' }
export const distance = (a, b) => Math.hypot(a.x - b.x, a.z - b.z)
export const clamp = (n, min, max) => Math.min(max, Math.max(min, n))
const tau = Math.PI * 2

export function newGame(save = {}) {
  const cleared = Array.from({length: 3}, (_, i) => save?.cleared?.[i] === true)
  const inside = [0, 1, 2].includes(save?.shrine) && !cleared[save.shrine]
  const game = { cleared, time: 0, events: [] }
  const stage = [1, 2, 3].includes(save?.stage) ? save.stage : 1
  enter(game, inside ? save.shrine : -1, inside ? stage : 0)
  return game
}

export function checkpoint({cleared, shrine, stage}) {
  return { cleared: [...cleared], shrine, stage }
}

function flip(tiles, index) {
  const count = tiles.length
  for (const i of [index, (index + 1) % count, (index + count - 1) % count]) {
    tiles[i].lit = !tiles[i].lit
  }
}

function tilesFor(shrine, stage) {
  if (stage !== 1 && stage !== 2) return []
  const count = stage + (shrine === 1 ? 3 : 2)
  const order = stage === 1 ? [2, 1, 3] : [3, 1, 4, 2]
  const tiles = Array.from({length: count}, (_, i) => {
    const a = i * tau / count + (count === 4 ? Math.PI / 4 : 0)
    return { x: Math.sin(a) * 3.6, z: -Math.cos(a) * 3.6, lit: shrine === 1, order: order[i] }
  })
  // Scramble from the solved board using legal moves. Every board is reversible.
  if (shrine === 1) for (const i of stage === 1 ? [0, 2] : [0, 1, 3]) flip(tiles, i)
  return tiles
}

function enter(g, shrine, stage) {
  const hp = 8 + shrine * 3
  Object.assign(g, {
    shrine, stage, status: 'playing',
    player: { x: 0, z: 5, ax: 0, az: -1, hp: 5, moving: false,
      dash: 0, cooldown: 0, swing: 0, safe: 0 },
    tiles: tilesFor(shrine, stage), lastTile: -1, clock: 0, delay: 0,
    shots: [], boss: stage === 3 ? { x: 0, z: -3, hp, max: hp, flash: 0,
      mode: 'hunt', timer: 2, turn: 0 } : null,
  })
  g.events.push('checkpoint')
}

export function retry(g) {
  enter(g, g.shrine, g.stage)
}

export function leave(g) {
  enter(g, -1, 0)
}

export function objective(g) {
  if (g.delay > 0) return g.boss ? 'Lantern recovered!' : 'Passage opened!'
  if (g.stage === 0) return g.cleared.every(Boolean)
    ? 'Return to the golden lantern in the south' : 'Walk into a glowing arch'
  if (g.boss) return [
    'Strike up close. Dash through the red blast.',
    'Dodge the second wave. Strike up close.',
    'Keep moving between strikes to avoid fire.',
  ][g.shrine]
  if (g.shrine === 0) return 'Step on the stones in number order'
  if (g.shrine === 1) return 'Light all stones. Step to flip one and its neighbors.'
  return g.clock > 0 ? 'Light every stone • ' + g.clock.toFixed(1) + 's' : 'Light every stone before time runs out'
}

function puzzle(g, dt) {
  if (g.clock > 0 && (g.clock = Math.max(0, g.clock - dt)) === 0) {
    for (const t of g.tiles) t.lit = false
    g.lastTile = -1
    g.events.push('miss')
  }
  const index = g.tiles.findIndex(t => distance(t, g.player) < 1.05)
  const last = g.lastTile
  g.lastTile = index
  if (index < 0 || index === last) return
  const t = g.tiles[index]
  if (g.shrine === 1) flip(g.tiles, index)
  else if (t.lit) return
  else if (g.shrine === 0 && t.order !== 1 + g.tiles.filter(t => t.lit).length) {
    for (const tile of g.tiles) tile.lit = false
    g.events.push('miss')
    return
  } else {
    t.lit = true
    if (g.shrine === 2 && !g.clock) g.clock = g.stage === 1 ? 5.5 : 4.5
  }
  g.events.push('chime')
  if (g.tiles.every(t => t.lit)) g.delay = 1
}

function damage(g) {
  const p = g.player
  if (p.safe > 0 || p.dash > 0) return
  p.hp--
  p.safe = 1.15
  g.events.push('hurt')
  if (p.hp <= 0) g.status = 'lost'
}

function volley(g, count, angle, speed) {
  const {x, z} = g.boss
  for (let i = 0; i < count; i++) {
    const a = angle + i * tau / count
    g.shots.push({x, z, vx: Math.sin(a)*speed, vz: Math.cos(a)*speed})
  }
}

function fight(g, dt, strike) {
  const {boss: b, player: p} = g
  const range = distance(b, p)
  if (strike && range < 2.95) {
    b.hp--
    b.flash = 0.16
    g.events.push('hit')
    if (b.hp === 0) {
      g.delay = 1.25
      g.shots = []
      g.events.push('chime')
      return
    }
  }
  b.flash = Math.max(0, b.flash - dt)
  b.timer -= dt
  if (b.mode === 'hunt') {
    const speed = 1.7 + g.shrine * 0.38
    if (range > 1.45) {
      b.x += (p.x - b.x) / range * speed * dt
      b.z += (p.z - b.z) / range * speed * dt
    }
    if (b.timer <= 0 || (range < 2.5 && b.timer < 1.35)) {
      b.mode = 'windup'
      b.timer = 0.86
    }
  } else if (b.mode === 'windup' && b.timer <= 0) {
    if (range < 3.5) damage(g)
    volley(g, [6, 8, 12][g.shrine], b.turn * 0.35, 4)
    if (g.shrine === 1) b.secondWave = true
    b.turn++
    b.mode = 'rest'
    b.timer = 0.95 - g.shrine * 0.12
    g.events.push('blast')
  } else if (b.mode === 'rest' && b.timer <= 0) {
    b.mode = 'hunt'
    b.timer = 1.7 - g.shrine * 0.2
    if (g.shrine === 2) volley(g, 1, Math.atan2(p.x-b.x, p.z-b.z), 6)
  }
  if (b.secondWave && b.timer < 0.38) {
    volley(g, 8, (b.turn-1)*0.35 + Math.PI/8, 4.5)
    b.secondWave = false
  }
  // Keep the two bodies apart while allowing the bird to dash through the guardian.
  if (range < 1.25 && p.dash <= 0) {
    const scale = 1.25 / (range || 1)
    p.x = clamp(b.x + (range ? p.x - b.x : 1) * scale, -6.8, 6.8)
    p.z = clamp(b.z + (p.z - b.z) * scale, -6.8, 6.8)
  }
  g.shots = g.shots.filter(s => {
    s.x += s.vx * dt
    s.z += s.vz * dt
    if (distance(s, p) < 0.55) {
      damage(g)
      return false
    }
    return Math.max(Math.abs(s.x), Math.abs(s.z)) < 8
  })
}

// Call at a fixed 60 Hz. Holding either action repeats it at its cooldown.
export function step(g, input, dt = 1 / 60) {
  if (g.status !== 'playing') return
  g.time += dt
  const p = g.player
  if (g.delay > 0) {
    p.moving = false
    if ((g.delay -= dt) <= 0) {
      if (g.stage < 3) enter(g, g.shrine, g.stage + 1)
      else {
        g.cleared[g.shrine] = true
        leave(g)
      }
    }
    return
  }
  for (const key of ['dash', 'cooldown', 'swing', 'safe']) p[key] = Math.max(0, p[key] - dt)
  const length = Math.hypot(input.x, input.z)
  p.moving = length > 0.12
  if (p.moving && !p.dash) {
    p.ax = input.x / length
    p.az = input.z / length
  }
  if (input.dash && !p.cooldown) {
    p.dash = 0.18
    p.cooldown = 0.95
    g.events.push('dash')
  }
  const speed = p.dash ? 17 : p.moving ? 5.2 * Math.min(1, length) : 0
  p.x = clamp(p.x + p.ax * speed * dt, g.stage ? -6.8 : -12, g.stage ? 6.8 : 12)
  p.z = clamp(p.z + p.az * speed * dt, g.stage ? -6.8 : -13, g.stage ? 6.8 : 10)
  const strike = input.attack && !p.swing
  if (strike) {
    p.swing = 0.41
    g.events.push('slash')
  }
  if (g.boss) fight(g, dt, strike)
  else if (g.stage) puzzle(g, dt)
  else if (g.cleared.every(Boolean) && distance(beacon, p) < 1.45) {
    g.status = 'won'
    g.events.push('win')
  } else {
    const i = shrines.findIndex((s, index) => !g.cleared[index] && distance(s, p) < 1.55)
    if (i >= 0) enter(g, i, 1)
  }
}
