import assert from 'node:assert/strict'
import test from 'node:test'
import { makeController } from '../game/fullscreen.js'

// A pretend phone that can be turned, and whose browser may or may not allow
// full screen from a rotation without a tap.
function phone(allowOnTurn, isPhone = true) {
  const p = { sideways: false, full: false, tapping: false, turning: false, asks: 0 }
  p.c = makeController({
    phone: () => isPhone,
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

async function start(p) {
  p.tapping = true
  p.c.onStart()
  p.tapping = false
  await settle()
}

async function swipeOut(p) {
  p.full = false
  p.c.onChange()
  await settle()
}

test('the tap that starts the game goes full screen, upright too', async () => {
  const p = phone(false)
  await start(p)
  assert.equal(p.full, true)
})

test('full screen stays when the phone turns either way', async () => {
  const p = phone(false)
  await start(p)
  await turn(p, true)
  assert.equal(p.full, true)
  await turn(p, false)
  assert.equal(p.full, true)
  assert.equal(p.asks, 1, 'no more asks once full screen')
})

test('turning sideways goes full screen where the browser allows it', async () => {
  const p = phone(true)
  await turn(p, true)
  assert.equal(p.full, true)
  assert.equal(p.asks, 1, 'asks once, even with two rotation events')
})

test('where turning alone is refused, the first tap sideways goes full screen', async () => {
  const p = phone(false)
  await turn(p, true)
  assert.equal(p.full, false)
  await tap(p)
  assert.equal(p.full, true)
})

test('taps while upright, before starting, never go full screen', async () => {
  const p = phone(false)
  await tap(p)
  assert.equal(p.full, false)
  assert.equal(p.asks, 0)
})

test('a player who leaves full screen is left alone until they turn or start again', async () => {
  const p = phone(false)
  await start(p)
  await turn(p, true)
  await swipeOut(p)
  await tap(p)
  assert.equal(p.full, false, 'not forced back in by a tap')
  await turn(p, false)
  await turn(p, true)
  await tap(p)
  assert.equal(p.full, true, 'a fresh turn sideways goes full screen again')
  await swipeOut(p)
  await start(p)
  assert.equal(p.full, true, 'starting again goes full screen again')
})

test('computers never go full screen by themselves', async () => {
  const p = phone(true, false)
  await start(p)
  await turn(p, true)
  await tap(p)
  assert.equal(p.full, false)
  assert.equal(p.asks, 0)
})
