import test from 'node:test'
import assert from 'node:assert/strict'
import { newGame, step, shrines, beacon, distance, retry, leave, checkpoint } from '../game.mjs'

const idle = {x: 0, z: 0}
const center = {x: 0, z: 0}
const tick = (g, n, input = idle) => {
  for (let i=0; i<n; i++) step(g, input)
}

// Use the same directional inputs as the stick. Stop on a room change or victory.
function walk(g, target) {
  for (let frames=0; frames<400; frames++) {
    const {player:p} = g
    const d = distance(p, target)
    if (d < 0.1 || g.delay || g.status !== 'playing') return
    step(g,{x:(target.x-p.x)/d, z:(target.z-p.z)/d})
    if (p !== g.player) return
  }
  assert.fail('Unreachable target ' + JSON.stringify(target))
}

test('all six chambers, all guardians and the final lantern can be reached in one run', () => {
  const g = newGame()
  for (const i of [1, 0, 2]) {
    walk(g, shrines[i])
    assert.equal(g.shrine, i)
    for (let stage=1; stage<=2; stage++) {
      assert.equal(g.stage, stage)
      const order = [
        g.tiles.toSorted((a,b)=>a.order-b.order),
        (stage === 1 ? [0,2] : [0,1,3]).map(n=>g.tiles[n]),
        stage === 1 ? [g.tiles[1],g.tiles[0],g.tiles[2]] : [g.tiles[1],g.tiles[0],g.tiles[3],g.tiles[2]],
      ][i]
      // Approach from the center so we do not accidentally toggle adjacent switches.
      if (i !== 2) walk(g,center)
      for (const tile of order) {
        walk(g,tile)
        if (i !== 2) walk(g, center)
      }
      assert.ok(g.delay > 0, 'puzzle ' + i + '.' + stage)
      tick(g,65)
    }
    assert.equal(g.stage,3)
    // Close the distance, swing and evade through the guardian just before the blast.
    for (let frame=0; frame<1200 && g.boss && g.status === 'playing'; frame++) {
      const {player:p,boss:b} = g
      const d = distance(p,b)
      const dash = b.mode === 'windup' && b.timer < 0.13
      const follow = dash || d > 2
      step(g, {
        x: follow ? (b.x-p.x)/d : 0, z: follow ? (b.z-p.z)/d : 0,
        attack:true, dash,
      })
    }
    assert.equal(g.status,'playing')
    assert.equal(g.stage,0)
    assert.equal(g.cleared[i], true)
    assert.deepEqual(checkpoint(newGame(checkpoint(g))),checkpoint(g))
  }
  walk(g, beacon)
  assert.equal(g.status,'won')
  tick(g,120)
  assert.equal(g.events.filter(e=>e==='win').length,1)
})

test('out-of-order steps reset Whisper Grove and standing still never double-toggles a stone', () => {
  const g = newGame({shrine:0,stage:1})
  walk(g,g.tiles[1])
  assert.equal(g.tiles[1].lit,true)
  walk(g,g.tiles[2])
  assert.ok(g.tiles.every(t=>!t.lit))
  assert.ok(g.events.includes('miss'))
  const h = newGame({shrine:1,stage:1})
  walk(h,h.tiles[1])
  const state = structuredClone(h.tiles)
  tick(h,120)
  assert.deepEqual(h.tiles,state)
})

test('Ember Peak resets on timeout and the player can start again', () => {
  const g = newGame({shrine:2,stage:2})
  walk(g,g.tiles[1])
  assert.ok(g.clock>0)
  walk(g,center)
  tick(g,350)
  assert.equal(g.clock,0)
  assert.ok(g.tiles.every(t=>!t.lit))
  walk(g,g.tiles[0])
  assert.ok(g.clock>0)
})

test('dash protects against contact with the blast and has a cooldown', () => {
  const g = newGame({shrine:1,stage:3})
  g.boss.mode = 'windup'
  g.boss.timer = 0.01
  g.boss.z = 3
  step(g,{...idle,dash:true})
  assert.equal(g.player.hp,5)
  assert.ok(g.shots.length)
  tick(g,15,{...idle,dash:true})
  assert.equal(g.player.dash,0)
  assert.ok(g.player.cooldown>0)
})

test('loss freezes play and retry resets only the active chamber', () => {
  const g = newGame({shrine:2,stage:3,cleared:[true,false,false]})
  tick(g,1800)
  assert.equal(g.status,'lost')
  assert.equal(g.player.hp,0)
  const t = g.time
  tick(g,20)
  assert.equal(g.time,t)
  retry(g)
  assert.equal(g.status,'playing')
  assert.equal(g.player.hp,5)
  assert.equal(g.boss.hp,g.boss.max)
  assert.equal(g.shots.length,0)
  assert.equal(g.stage,3)
  leave(g)
  assert.deepEqual(g.cleared,[true,false,false])
  assert.equal(g.stage,0)
})

test('invalid, stale and partial saves restore safely', () => {
  for (const data of [null,{},'oops',{shrine:5, stage:8},{shrine:1,stage:3,cleared:[true,true]}]) {
    const g = newGame(data)
    assert.equal(g.stage,0)
    assert.equal(g.shrine,-1)
  }
  const g = newGame({shrine:0, stage:'broken'})
  assert.equal(g.stage,1)
  assert.equal(g.tiles.length,3)
})

test('the beacon requires all lanterns and a cleared sanctum cannot trap the player', () => {
  const g = newGame({cleared:[false,true,true]})
  walk(g,beacon)
  assert.equal(g.status,'playing')
  walk(g,shrines[1])
  assert.equal(g.stage,0)
  tick(g,600,{x:0,z:-1})
  assert.equal(g.player.z,-13)
})
