import assert from 'node:assert/strict'
import test from 'node:test'
import { makeController } from '../game/fullscreen.js'

// A pretend phone that can be turned, and whose browser may or may not allow
// full screen from a rotation without a tap.
function phone(allowOnTurn) {
  const p = { sideways: false, full: false, tapping: false, turning: false, asks: 0 }
  p.c = makeController({
    sideways: () => p.sideways,
    isFull: () => p.full,
    enter: async () => {
      p.asks++
      const ok = p.tapping || (allowOnTurn && p.turning)
      if (ok) {
        p.full = true
        queueMicrotask(() => p.c.onChange())
      }
      return ok
    },
    leave: async () => {
      p.full = false
      queueMicrotask(() => p.c.onChange())
    },
  })
  return p
}

const settle = () => new Promise(r => setTimeout(r, 0))

async function turn(p, sideways) {
  p.sideways = sideways
  p.turning = true
  p.c.onTurn()
  p.c.onTurn() // Browsers send more than one event for one turn.
  p.turning = false
  await settle()
}

async function tap(p) {
  p.tapping = true
  p.c.onTap()
  p.tapping = false
  await settle()
}

test('turning sideways goes full screen where the browser allows it, and upright leaves it', async () => {
  const p = phone(true)
  await turn(p, true)
  assert.equal(p.full, true)
  assert.equal(p.asks, 1, 'asks once, even with two rotation events')
  await turn(p, false)
  assert.equal(p.full, false)
})

test('where turning alone is refused, the first tap sideways goes full screen', async () => {
  const p = phone(false)
  await turn(p, true)
  assert.equal(p.full, false)
  await tap(p)
  assert.equal(p.full, true)
  await turn(p, false)
  assert.equal(p.full, false)
})

test('taps while upright never go full screen', async () => {
  const p = phone(false)
  await tap(p)
  assert.equal(p.full, false)
  assert.equal(p.asks, 0)
})

test('a player who leaves full screen sideways is left alone until they turn again', async () => {
  const p = phone(false)
  await turn(p, true)
  await tap(p)
  assert.equal(p.full, true)
  p.full = false // The player swipes out of full screen.
  p.c.onChange()
  await tap(p)
  assert.equal(p.full, false, 'not forced back in')
  await turn(p, false)
  await turn(p, true)
  await tap(p)
  assert.equal(p.full, true, 'a fresh turn sideways goes full screen again')
})
