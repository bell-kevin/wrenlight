// The simulation uses ground coordinates (x,z), in metres, and a fixed 60 Hz clock.
export const TAU = Math.PI * 2
export const distance = (a, b) => Math.hypot(a.x - b.x, a.z - b.z)
export const sites = [
  { x: 0, z: 0, name: 'Wren Valley', color: '#ffe58d', radius: 9 },
  { x: -22, z: 0, name: 'Sun orchard', color: '#ffae55', radius: 8,
    guardian: 'The Gilded Ram', hint: 'Strike the stones in order, from 1 to 4.' },
  { x: 0, z: -22, name: 'Moon hollow', color: '#71ffe3', radius: 8,
    guardian: 'The Hollow Owl', hint: 'Light all four stones in 7 seconds. Dash between them.' },
  { x: 22, z: 0, name: 'Star garden', color: '#f9a5fe', radius: 8,
    guardian: 'The Thorn Crown', hint: 'Light all four. Each strike flips a stone and both neighbors.' },
]
export const stones = [
  { x: -3.3, z: -3.3 }, { x: 3.3, z: -3.3 }, { x: 3.3, z: 3.3 }, { x: -3.3, z: 3.3 },
]
export const at = (site, point) => ({ x: site.x + point.x, z: site.z + point.z })
export const colors = ['#fff6ba', '#fdb965', '#6aeadb', '#ed97ff']
export const count = mask => (mask & 1) + ((mask >> 1) & 1) + ((mask >> 2) & 1)
export const maskFor = id => 1 << (id - 1)

export function walkable(x, z) {
  return sites.some(s => Math.hypot(s.x - x, s.z - z) < s.radius - 0.36)
    || (Math.abs(x) < 1.42 && z < 0 && z > -22)
    || (Math.abs(z) < 1.42 && Math.abs(x) < 22)
}

function heroAt(x, z, hp) {
  return { x, z, hp, angle: 0, dash: 0, recovery: 0, swing: 0, immunity: 0, moving: false }
}

export function createWorld(data) {
  const valid = m => Number.isInteger(m) && m >= 0 && m <= 7
  const won = valid(data?.won) ? data.won : 0
  const solved = (valid(data?.solved) ? data.solved : 0) | won
  return {
    player: heroAt(0, 0, 5 + count(won)), won, solved,
    area: 0, lights: [0, 0, 0, 0b0101], timer: 0, time: 0, mode: won === 7 ? 'victory' : 'play',
    boss: null, bolts: [], rings: [], sparks: [], events: [], message: '', duration: 0,
  }
}

export function checkpoint(g) {
  return { won: g.won, solved: g.solved }
}

function announce(g, message, duration = 2.2) {
  g.message = message
  g.duration = duration
}

function burst(g, pos, color, n = 12) {
  for (let i = 0; i < n; i++) {
    const a = i * 2.4
    const speed = 1.7 + i % 4
    g.sparks.push({ x: pos.x, z: pos.z, y: .65, vx: Math.cos(a) * speed,
      vz: Math.sin(a) * speed, vy: 1 + i % 5, life: .55, color })
  }
}

function enterBoss(g) {
  const site = sites[g.area]
  const hp = 8 + g.area * 4
  g.boss = { x: site.x, z: site.z, hp, max: hp, phase: 'wake', wait: 1.6, move: 0, flash: 0 }
  g.player.hp = 5 + count(g.won)
  g.events.push('wake', 'save')
  announce(g, 'Dodge the red warnings. Strike up close!', 3.5)
  burst(g, site, site.color, 30)
}

export function retry(g) {
  if (g.mode !== 'down') return
  const site = sites[g.area]
  g.player = heroAt(site.x, site.z + 5, 5 + count(g.won))
  g.mode = 'play'
  g.bolts = []
  g.rings = []
  g.sparks = []
  enterBoss(g)
}

function light(g, index) {
  const id = g.area
  const bit = 1 << index
  let mask = g.lights[id]
  const site = sites[id]
  if (id === 1) {
    if (mask & bit) return
    if (mask + 1 !== bit) {
      announce(g, 'The melody broke. Start again at 1.')
      g.events.push('miss')
      g.lights[id] = 0
      return
    }
    mask |= bit
  } else if (id === 2) {
    if (mask & bit) return
    if (!mask) g.timer = 7
    mask |= bit
  } else {
    // Neighbors wrap around the square. Striking the same stone twice undoes the move.
    mask ^= 15 ^ (1 << ((index + 2) % 4))
  }
  g.lights[id] = mask
  g.events.push('light' + index)
  burst(g, at(site, stones[index]), site.color)
  if (mask === 15) {
    g.solved |= maskFor(id)
    g.timer = 0
    enterBoss(g)
  }
}

function defeat(g) {
  const id = g.area
  g.won |= maskFor(id)
  burst(g, g.boss, sites[id].color, 48)
  g.player.hp = 5 + count(g.won)
  g.boss = null
  g.bolts = []
  g.rings = []
  g.events.push('save', 'win')
  announce(g, 'A light returns to the valley. +1 heart', 3)
  if (g.won === 7) g.mode = 'victory'
}

function strike(g) {
  const p = g.player
  p.swing = .34
  g.events.push('strike')
  if (!g.area) return
  if (g.boss) {
    const b = g.boss
    if (b.phase === 'wake' || distance(p, b) > 3.15) return
    b.hp--
    b.flash = .13
    burst(g, b, '#fff3ac', 7)
    g.events.push('hit')
    if (!b.hp) defeat(g)
  } else if (!(g.won & maskFor(g.area))) {
    const site = sites[g.area]
    const i = stones.findIndex(s => distance(p, at(site, s)) < 2.6)
    if (i !== -1) light(g, i)
  }
}

function hurt(g) {
  const p = g.player
  if (p.immunity > 0) return
  p.immunity = 1.1
  p.hp--
  g.events.push('hurt')
  burst(g, p, '#ff675a', 10)
  if (p.hp === 0) g.mode = 'down'
}

function radiusLimit(obj, site, limit) {
  const r = distance(obj, site)
  if (r <= limit) return
  obj.x = site.x + (obj.x - site.x) * limit / r
  obj.z = site.z + (obj.z - site.z) * limit / r
}

function updateGuardian(g, dt) {
  const p = g.player
  const b = g.boss
  const site = sites[g.area]
  const d = distance(b, p) || .001
  const anger = b.hp <= b.max / 2
  b.wait -= dt
  b.flash = Math.max(0, b.flash - dt)
  if (b.phase === 'rush') {
    b.x += b.vx * dt
    b.z += b.vz * dt
    radiusLimit(b, site, 6.4)
    if (distance(b, p) < 1.4) hurt(g)
  } else if (b.phase === 'hunt' && d > 1.65) {
    const k = (anger ? 3.7 : 2.7) * dt / d
    b.x += (p.x - b.x) * k
    b.z += (p.z - b.z) * k
    radiusLimit(b, site, 6.4)
  }
  // Keep silhouettes distinct during close combat, except while dashing through each other.
  if (!p.dash && b.phase !== 'rush' && b.phase !== 'wake' && distance(b, p) < 1.36) {
    const dir = Math.atan2(p.z - b.z, p.x - b.x)
    p.x = b.x + Math.cos(dir) * 1.36
    p.z = b.z + Math.sin(dir) * 1.36
    radiusLimit(p, site, 7.48)
  }
  if (b.wait <= 0) {
    if (b.phase === 'hunt') {
      const patterns = [[], ['rush', 'wave'], ['fan', 'wave'], ['wave', 'rush', 'fan', 'bloom']]
      b.kind = patterns[g.area][b.move++ % patterns[g.area].length]
      b.phase = 'warn'
      b.wait = anger ? .66 : .88
      b.aim = Math.atan2(p.z - b.z, p.x - b.x)
      g.events.push('warn')
    } else if (b.phase === 'warn') {
      b.phase = 'rest'
      b.wait = .8
      if (b.kind === 'rush') {
        b.phase = 'rush'
        b.wait = .42
        b.vx = 20 * Math.cos(b.aim)
        b.vz = 20 * Math.sin(b.aim)
      } else if (b.kind === 'wave') {
        g.rings.push({ x: b.x, z: b.z, r: .25 })
      } else {
        const all = b.kind === 'bloom'
        const n = all ? 14 : 5
        for (let i = 0; i < n; i++) {
          const a = b.aim + (all ? i * TAU / n : (i - 2) * .34)
          g.bolts.push({ x: b.x, z: b.z, vx: 7.5 * Math.cos(a), vz: 7.5 * Math.sin(a) })
        }
      }
      g.events.push('blast')
    } else {
      b.phase = 'hunt'
      b.wait = anger ? .65 : .93
    }
  }
  g.bolts = g.bolts.filter(o => {
    o.x += o.vx * dt
    o.z += o.vz * dt
    if (distance(o, p) < .72) { hurt(g); return false }
    return distance(o, site) < 9
  })
  g.rings = g.rings.filter(o => {
    o.r += dt * 6.3
    if (Math.abs(distance(p, o) - o.r) < .46) hurt(g)
    return o.r < 15
  })
}

export function step(g, input, dt = 1 / 60) {
  if (g.mode !== 'play') return
  g.time += dt
  g.duration -= dt
  g.sparks = g.sparks.filter(s => {
    s.life -= dt
    s.x += s.vx * dt
    s.z += s.vz * dt
    s.y += s.vy * dt
    s.vy -= 10 * dt
    return s.life > 0
  })
  if (g.timer > 0) {
    g.timer = Math.max(0, g.timer - dt)
    if (!g.timer) {
      g.lights[2] = 0
      g.events.push('miss')
      announce(g, 'Time ran out. Strike any stone to try again.')
    }
  }
  const p = g.player
  for (const key of ['immunity', 'swing', 'dash', 'recovery']) p[key] = Math.max(0, p[key] - dt)
  const { x = 0, z = 0 } = input
  const speed = Math.min(1, Math.hypot(x, z))
  p.moving = speed > .05
  if (p.moving && !p.dash) p.angle = Math.atan2(x, z)
  if (input.dash && !p.recovery) {
    p.recovery = 1.05
    p.dash = .18
    p.immunity = Math.max(p.immunity, .36)
    g.events.push('dash')
    burst(g, p, '#98f8ff', 5)
  }
  const move = (p.dash ? 21 : p.moving ? 5.8 * speed : 0) * dt
  const nx = p.x + Math.sin(p.angle) * move
  const nz = p.z + Math.cos(p.angle) * move
  if (walkable(nx, p.z)) p.x = nx
  if (walkable(p.x, nz)) p.z = nz
  if (g.boss) {
    radiusLimit(p, sites[g.area], 7.48)
  } else {
    const zone = sites.findIndex(s => distance(s, p) < s.radius)
    g.area = zone > 0 ? zone : 0
    if (g.area && (g.solved & ~g.won & maskFor(g.area)) && distance(p, sites[g.area]) < 7.45) {
      enterBoss(g)
    }
  }
  if (input.strike && !p.swing) strike(g)
  if (g.boss) updateGuardian(g, dt)
}
