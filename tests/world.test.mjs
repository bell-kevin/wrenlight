import assert from 'node:assert/strict'
import test from 'node:test'
import { at, checkpoint, createWorld, distance, maskFor, retry, sites, step, stones, walkable } from '../game/world.js'

function wait(g, frames, input = {}) {
  for (let i = 0; i < frames; i++) step(g, input)
}

function go(g, pos) {
  for (let n = 0; n < 420; n++) {
    if (distance(g.player, pos) < .11) return
    step(g, { x: pos.x - g.player.x, z: pos.z - g.player.z })
    assert.ok(walkable(g.player.x, g.player.z))
  }
  assert.fail('Could not walk to ' + JSON.stringify(pos))
}

function touchStone(g, id, i) {
  go(g, at(sites[id], stones[i]))
  step(g, { strike: true })
}

test('the hub connects all three sanctums and water remains impassable', () => {
  const g = createWorld()
  for (let id = 1; id <= 3; id++) {
    go(g, sites[id])
    assert.equal(g.area, id)
    go(g, sites[0])
    assert.equal(g.area, 0)
  }
  wait(g, 300, { z: 1, dash: true })
  assert.ok(walkable(g.player.x, g.player.z))
  assert.ok(g.player.z < 9 && g.player.z > 8)
})

test('dash grants a brief immunity and must recharge', () => {
  const g = createWorld()
  step(g, { dash: true, x: 1 })
  assert.ok(g.player.immunity > 0)
  wait(g, 24)
  assert.equal(g.player.immunity, 0)
  assert.ok(g.player.x > 3 && g.player.x < 4)
  step(g, { dash: true })
  assert.equal(g.player.dash, 0)
  wait(g, 48)
  step(g, { dash: true })
  assert.ok(g.player.dash > 0)
})

test('sun puzzle rejects an out-of-order note and ignores already lit stones', () => {
  const g = createWorld()
  go(g, sites[1])
  touchStone(g, 1, 0)
  wait(g, 30)
  step(g, { strike: true })
  assert.equal(g.lights[1], 1)
  touchStone(g, 1, 2)
  assert.equal(g.lights[1], 0)
  assert.equal(g.solved, 0)
})

test('moon puzzle resets on timeout and can start at any stone', () => {
  const g = createWorld()
  go(g, sites[2])
  touchStone(g, 2, 3)
  assert.equal(g.lights[2], 8)
  wait(g, 422)
  assert.equal(g.lights[2], 0)
  touchStone(g, 2, 1)
  assert.equal(g.lights[2], 2)
})

test('star puzzle flips neighboring lights and supports undo', () => {
  const g = createWorld()
  go(g, sites[3])
  const initial = g.lights[3]
  touchStone(g, 3, 0)
  assert.equal(g.lights[3], initial ^ 0b1011)
  wait(g, 23)
  step(g, { strike: true })
  assert.equal(g.lights[3], initial)
})

test('saved puzzles stay solved after a defeat, with a full-health retry', () => {
  const g = createWorld({ solved: 3, won: 1 })
  wait(g, 190, { z: -1 })
  assert.equal(g.area, 2)
  assert.ok(g.boss)
  wait(g, 60 * 40)
  assert.equal(g.mode, 'down')
  const data = checkpoint(g)
  retry(g)
  assert.equal(g.mode, 'play')
  assert.equal(g.player.hp, 6)
  assert.equal(g.boss.hp, g.boss.max)
  assert.equal(g.bolts.length + g.rings.length, 0)
  assert.deepEqual(checkpoint(g), data)
})

test('invalid storage cannot unlock the final scene', () => {
  assert.deepEqual(checkpoint(createWorld({ solved: 10, won: '7' })), { won: 0, solved: 0 })
  assert.deepEqual(checkpoint(createWorld({ solved: -1, won: 3 })), { won: 3, solved: 3 })
})

test('a player can walk, solve, fight and finish the entire campaign from spawn', () => {
  const g = createWorld()
  for (let id = 1; id <= 3; id++) {
    go(g, sites[id])
    for (const i of id === 3 ? [1, 3] : [0, 1, 2, 3]) touchStone(g, id, i)
    assert.ok(g.boss)
    assert.ok(g.solved & maskFor(id))
    assert.equal(g.timer, 0)
    // Use movement and held strikes only. No state mutation or artificial damage.
    for (let i = 0; i < 60 * 20 && g.boss; i++) {
      const { x, z } = g.boss
      step(g, { x: x - g.player.x, z: z - g.player.z, strike: true })
    }
    assert.equal(g.boss, null)
    assert.ok(g.won & maskFor(id))
    assert.equal(g.player.hp, 5 + id)
    if (id < 3) { go(g, sites[id]); go(g, sites[0]) }
  }
  assert.equal(g.mode, 'victory')
  assert.equal(createWorld(checkpoint(g)).mode, 'victory')
})

test('all guardians telegraph attacks before releasing them', () => {
  const first = ['rush', 'fan', 'wave']
  for (let id = 1; id <= 3; id++) {
    const g = createWorld({ solved: maskFor(id) })
    const bridge = { x: Math.sign(sites[id].x), z: Math.sign(sites[id].z) }
    wait(g, 158, bridge)
    assert.equal(g.boss.phase, 'wake')
    for (let t = 0; t < 200 && g.boss.phase !== 'warn'; t++) step(g, {})
    assert.equal(g.boss.phase, 'warn')
    assert.equal(g.boss.kind, first[id - 1])
    assert.equal(g.player.hp, 5)
    assert.equal(g.rings.length + g.bolts.length, 0)
    wait(g, 54)
    if (id === 1) assert.equal(g.boss.phase, 'rush')
    if (id === 2) assert.equal(g.bolts.length, 5)
    if (id === 3) assert.equal(g.rings.length, 1)
  }
})

test('focus keeps the hero facing the target while lateral movement strafes it', () => {
  const g = createWorld({ solved: 1 })
  go(g, sites[1])
  wait(g, 100)
  const target = g.boss
  const p = g.player
  Object.assign(p, { x: target.x, z: target.z + 2.9 })
  step(g, { focus: true })
  assert.equal(g.locked, true)
  const initial = p.x
  for (let i = 0; i < 8; i++) step(g, { x: 1, relative: true })
  assert.ok(p.x > initial + .5)
  const aim = Math.atan2(target.x - p.x, target.z - p.z)
  assert.ok(Math.abs(Math.sin((p.angle - aim) / 2)) < .08)
  step(g, { focus: true })
  assert.equal(g.locked, false)
  step(g, { camera: true })
  assert.ok(Math.abs(Math.sin((g.cameraYaw - p.angle - Math.PI) / 2)) < .01)
})

test('practice supports a timed combo without changing save progress', () => {
  const g = createWorld({ solved: 1 })
  go(g, { x: 2.8, z: -1.3 })
  step(g, { focus: true, strike: true })
  assert.equal(g.locked, true)
  assert.equal(g.practiceHits, 0)
  wait(g, 89, { strike: true })
  assert.ok(g.practiceHits >= 3)
  assert.ok(g.events.includes('impact'))
  assert.deepEqual(checkpoint(g), { solved: 1, won: 0 })
})

test('guards only work from the front and a block creates a gold counter window', () => {
  const g = createWorld({ solved: 1 })
  go(g, sites[1])
  const b = g.boss, p = g.player
  Object.assign(b, { phase: 'hunt', wait: 5 })
  Object.assign(p, { x: b.x, z: b.z + 2.5, angle: Math.PI })
  g.bolts.push({ x: p.x, z: p.z, vx: 0, vz: 0, originX: b.x, originZ: b.z })
  step(g, { guard: true })
  assert.equal(p.hp, 5)
  assert.equal(b.phase, 'rest')
  assert.ok(g.events.includes('block'))
  wait(g, 30)
  p.angle = 0
  g.bolts.push({ x: p.x, z: p.z, vx: 0, vz: 0, originX: p.x, originZ: p.z - 3 })
  step(g, { guard: true })
  assert.equal(p.hp, 4)
})

test('armored guardians deflect blind swings, but the third clean counter hits harder', () => {
  const g = createWorld({ solved: 4 })
  go(g, sites[3])
  const b = g.boss, p = g.player
  Object.assign(b, { phase: 'hunt', wait: 2 })
  Object.assign(p, { x: b.x, z: b.z + 2.1, angle: Math.PI })
  wait(g, 14, { strike: true })
  assert.equal(b.hp, b.max)
  assert.ok(g.events.includes('clang'))
  wait(g, 52)
  Object.assign(b, { phase: 'rest', wait: 2 })
  step(g, { focus: true, strike: true })
  wait(g, 67, { strike: true })
  assert.ok(b.hp <= b.max - 7)
  assert.ok(g.events.includes('impact'))
})
