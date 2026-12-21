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
