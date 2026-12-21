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
export const practice = { x: 2.8, z: -3.5 }
const angleDelta = (a, b) => Math.atan2(Math.sin(a - b), Math.cos(a - b))
const bearing = (a, b) => Math.atan2(b.x - a.x, b.z - a.z)
const facing = (a, b, spread) => distance(a, b) < .01 || Math.abs(angleDelta(bearing(a, b), a.angle)) < spread
export const focusTarget = g => g.boss ?? (!g.area && distance(g.player, practice) < 10 ? practice : null)


export function walkable(x, z) {
  return sites.some(s => Math.hypot(s.x - x, s.z - z) < s.radius - 0.36)
    || (Math.abs(x) < 1.42 && z < 0 && z > -22)
    || (Math.abs(z) < 1.42 && Math.abs(x) < 22)
}

function heroAt(x, z, hp) {
  return {
    x, z, hp, angle: Math.PI, dashAngle: Math.PI, dash: 0, recovery: 0,
    swing: 0, swingTotal: .34, swingAge: 0, swingHit: true, combo: 0, chain: 0, queued: false,
    immunity: 0, guard: false, moving: false,
  }
}

export function createWorld(data) {
  const valid = m => Number.isInteger(m) && m >= 0 && m <= 7
  const won = valid(data?.won) ? data.won : 0
  const solved = (valid(data?.solved) ? data.solved : 0) | won
  return {
    player: heroAt(0, 0, 5 + count(won)), won, solved,
    area: 0, lights: [0, 0, 0, 0b0101], timer: 0, time: 0, mode: won === 7 ? 'victory' : 'play',
    boss: null, bolts: [], rings: [], sparks: [], events: [], message: '', duration: 0,
    locked: false, cameraYaw: 0, cameraGoal: 0, practiceHits: 0, practiceFlash: 0, hitStop: 0,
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
  g.locked = false
  announce(g, 'Focus on the guardian. Guard or dash, then strike when it opens.', 3.5)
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
  g.locked = false
  g.bolts = []
  g.rings = []
  g.events.push('save', 'win')
  announce(g, 'A light returns to the valley. +1 heart', 3)
  if (g.won === 7) g.mode = 'victory'
}

function startStrike(g, timed) {
  const p = g.player
  p.combo = timed ? (p.chain > 0 ? p.combo % 3 + 1 : 1) : 0
  p.swingTotal = timed ? (p.combo === 3 ? .54 : .36) : .34
  p.swing = p.swingTotal
  p.swingAge = 0
  p.swingHit = !timed
  p.chain = .73
  p.queued = false
  g.events.push(p.combo === 3 ? 'heavy' : 'strike')
  if (!timed && g.area && !(g.won & maskFor(g.area))) {
    const site = sites[g.area]
    const i = stones.findIndex(s => distance(p, at(site, s)) < 2.6)
    if (i !== -1) light(g, i)
  }
}

function landStrike(g) {
  const p = g.player
  const target = focusTarget(g)
  if (!target || distance(p, target) > (p.combo === 3 ? 3.42 : 3.18) || !facing(p, target, 1.16)) return
  if (g.boss) {
    const b = g.boss
    if (b.phase !== 'rest') {
      if (b.phase !== 'wake') {
        burst(g, target, '#98b9c8', 5)
        g.events.push('clang')
        if (g.duration < .55) announce(g, 'Armored. Strike during the gold opening.', 1.3)
      }
      return
    }
    b.hp = Math.max(0, b.hp - (p.combo === 3 ? 3 : 2))
    b.flash = p.combo === 3 ? .23 : .13
    // A landed hit leaves just enough time to chain the finisher.
    b.wait = Math.max(b.wait, p.combo === 3 ? .12 : .41)
    if (!b.hp) defeat(g)
  } else {
    g.practiceFlash = .24
    g.practiceHits++
    if (g.practiceHits === 1) announce(g, 'Good! Keep pressing Strike to chain three hits.', 2.8)
    if (g.practiceHits === 3) announce(g, 'Ready. Follow a bridge to awaken its sanctum.', 3.4)
  }
  g.hitStop = p.combo === 3 ? .066 : .031
  burst(g, target, p.combo === 3 ? '#ffd57f' : '#fff3ac', p.combo === 3 ? 22 : 10)
  g.events.push(p.combo === 3 ? 'impact' : 'hit')
}

function hurt(g, source) {
  const p = g.player
  if (p.immunity > 0) return
  if (p.guard && source && facing(p, source, 1.38)) {
    p.immunity = .26
    g.hitStop = .045
    if (g.boss) {
      g.boss.phase = 'rest'
      g.boss.wait = Math.max(g.boss.wait, 1.22)
    }
    g.events.push('block')
    burst(g, p, '#a6ebff', 13)
    announce(g, 'Blocked. Counter now!', 1.25)
    return
  }
  p.immunity = .88
  p.queued = false
  p.chain = 0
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
    if (distance(b, p) < 1.56) hurt(g, b)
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
    if (b.phase === 'rush') {
      b.phase = 'rest'
      b.wait = 1.42
    } else if (b.phase === 'hunt') {
      const patterns = [[], ['rush', 'wave'], ['fan', 'wave'], ['wave', 'rush', 'fan', 'bloom']]
      b.kind = patterns[g.area][b.move++ % patterns[g.area].length]
      b.phase = 'warn'
      b.wait = anger ? .66 : .88
      b.aim = Math.atan2(p.z - b.z, p.x - b.x)
      g.events.push('warn')
    } else if (b.phase === 'warn') {
      b.phase = 'rest'
      b.wait = 1.22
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
          g.bolts.push({ x: b.x, z: b.z, originX: b.x, originZ: b.z, vx: 7.5 * Math.cos(a), vz: 7.5 * Math.sin(a) })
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
    if (distance(o, p) < .72) { hurt(g, { x: o.originX ?? b.x, z: o.originZ ?? b.z }); return false }
    return distance(o, site) < 9
  })
  g.rings = g.rings.filter(o => {
    o.r += dt * 6.3
    if (Math.abs(distance(p, o) - o.r) < .46) hurt(g, o)
    return o.r < 15
  })
}

export function step(g, input, dt = 1 / 60) {
  if (g.mode !== 'play') return
  const target = focusTarget(g)
  if (input.focus) {
    g.locked = !g.locked && !!target
    if (g.locked) g.events.push('lock')
    else if (!target) announce(g, 'No target nearby. Approach a guardian or the practice stone.', 1.8)
  }
  if (!target) g.locked = false
  if (g.locked && distance(g.player, target) > 15) g.locked = false
  if (g.locked) g.cameraGoal = bearing(g.player, target) + Math.PI
  else if (input.camera) g.cameraGoal = g.player.angle + Math.PI
  if (input.camera) g.cameraYaw = g.cameraGoal
  else g.cameraYaw += angleDelta(g.cameraGoal, g.cameraYaw) * (1 - Math.exp(-dt * (g.locked ? 5 : 10)))
  if (g.hitStop > 0) {
    g.hitStop -= dt
    if (input.strike && g.player.swing > 0) g.player.queued = true
    if (input.dash) g.player.queuedDash = true
    return
  }
  g.time += dt
  g.duration -= dt
  g.practiceFlash = Math.max(0, g.practiceFlash - dt)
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
  for (const key of ['immunity', 'dash', 'recovery', 'chain']) p[key] = Math.max(0, p[key] - dt)
  if (p.swing > 0) {
    p.swing = Math.max(0, p.swing - dt)
    p.swingAge += dt
  }
  const { x = 0, z = 0 } = input
  const speed = Math.min(1, Math.hypot(x, z))
  p.moving = speed > .05
  const focus = g.locked ? bearing(p, target) : null
  const moveAngle = Math.atan2(x, z) + (focus !== null && input.relative ? focus + Math.PI : input.relative ? g.cameraYaw : 0)
  p.guard = !!input.guard && !p.dash && !p.swing
  if (!p.dash) {
    if (focus !== null) p.angle = focus
    else if (p.moving && !p.guard && (!p.swing || p.swingHit)) p.angle = moveAngle
  }
  const dashRequested = input.dash || p.queuedDash
  p.queuedDash = false
  if (dashRequested && !p.recovery) {
    p.recovery = .87
    p.dash = .18
    p.dashAngle = p.moving ? moveAngle : focus !== null ? focus + Math.PI : p.angle
    p.guard = false
    p.swing = 0
    p.swingHit = true
    p.queued = false
    p.immunity = Math.max(p.immunity, .29)
    g.events.push('dash')
    burst(g, p, '#98f8ff', 5)
  }
  const move = (p.dash ? 21 : p.moving ? (p.guard ? 2.8 : p.swing ? 3.5 : 5.8) * speed : 0) * dt
  const nx = p.x + Math.sin(p.dash ? p.dashAngle : moveAngle) * move
  const nz = p.z + Math.cos(p.dash ? p.dashAngle : moveAngle) * move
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
  if (g.locked && target) p.angle = bearing(p, target)
  if (!p.swingHit && p.swingAge >= (p.combo === 3 ? .191 : .118)) {
    p.swingHit = true
    landStrike(g)
  }
  if (input.strike && p.swing > 0 && (g.boss || (!g.area && distance(p, practice) < 5))) p.queued = true
  if (!p.swing && !p.dash && !p.guard && (input.strike || p.queued)) {
    startStrike(g, !!g.boss || (!g.area && distance(p, practice) < 5))
  }
  if (g.boss) updateGuardian(g, dt)
}
