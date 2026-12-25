// Full screen for phones held sideways.
//
// Turning a phone sideways asks for full screen straight away: the Fullscreen
// standard lets a page ask while the user is rotating the device, and Chrome
// on Android allows it from the orientation change. Where a browser refuses
// that, the first tap after turning sideways asks again as the finger lifts
// (browsers only count a touch as the player's own action once it ends), and
// the tap still reaches the game. Turning the phone upright leaves full
// screen. A player who leaves full screen while still sideways is left alone
// until they turn the phone upright and back.
//
// iPhone Safari has no full screen for pages (only for videos), so nothing
// happens there; adding the game to the Home Screen hides Safari's bars.

/**
 * The rules, apart from the browser, so tests can drive them.
 * @param {{ sideways: () => boolean, isFull: () => boolean, enter: () => Promise<boolean>, leave: () => Promise<void> }} env
 */
export function makeController(env) {
  // Set while full screen is ours, so turning upright only leaves what we entered.
  let automatic = false
  // Set when the player left full screen while sideways: don't fight them.
  let declined = false
  // Set while a request is on its way, so two events don't both ask.
  let asking = false

  function ask() {
    if (asking || declined || env.isFull() || !env.sideways()) return
    asking = true
    automatic = true
    env.enter().then(ok => {
      asking = false
      if (!ok && !env.isFull()) automatic = false
    })
  }

  return {
    /** The phone turned, sideways or upright. */
    onTurn() {
      if (env.sideways()) {
        ask()
      } else {
        declined = false
        if (automatic && env.isFull()) env.leave()
        automatic = false
      }
    },
    /** A tap ended. */
    onTap() { ask() },
    /** The browser entered or left full screen. */
    onChange() {
      if (!env.isFull() && automatic && !asking) {
        automatic = false
        if (env.sideways()) declined = true
      }
    },
  }
}

export function setupFullscreen() {
  const root = document.documentElement
  const request = root.requestFullscreen ?? root.webkitRequestFullscreen
  if (typeof request !== 'function' || document.fullscreenEnabled === false) return
  const isFull = () => !!(document.fullscreenElement ?? document.webkitFullscreenElement)
  const coarse = matchMedia('(any-pointer: coarse)')
  // Phones only: a finger for a pointer and a short side of 600 px or less.
  const sideways = () => {
    const type = screen.orientation?.type
    const landscape = type ? type.startsWith('landscape') : matchMedia('(orientation: landscape)').matches
    return landscape && Math.min(screen.width, screen.height) <= 600 && coarse.matches
  }
  const c = makeController({
    sideways,
    isFull,
    enter: async () => {
      try {
        await request.call(root, { navigationUI: 'hide' })
        return true
      } catch {
        return false
      }
    },
    leave: async () => {
      try {
        await (document.exitFullscreen ?? document.webkitExitFullscreen)?.call(document)
      } catch { /* Already out. */ }
    },
  })
  // Ask during the rotation itself, from both the newer and the older event.
  screen.orientation?.addEventListener('change', () => c.onTurn())
  window.addEventListener('orientationchange', () => c.onTurn())
  matchMedia('(orientation: landscape)').addEventListener('change', () => c.onTurn())
  // The first tap after turning sideways, if the rotation wasn't enough.
  const onLift = e => { if (e.pointerType !== 'mouse') c.onTap() }
  window.addEventListener('pointerup', onLift, true)
  window.addEventListener('touchend', onLift, true)
  document.addEventListener('fullscreenchange', () => c.onChange())
  document.addEventListener('webkitfullscreenchange', () => c.onChange())
}
