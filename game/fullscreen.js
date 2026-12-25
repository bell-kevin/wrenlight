// Full screen for phones.
//
// On a phone, the tap that starts, continues or resumes the game goes full
// screen, upright or sideways, and full screen stays when the phone turns.
// Turning a phone sideways also asks: the Fullscreen standard lets a page ask
// while the user is rotating the device. Where a browser refuses that, the
// first tap after turning sideways asks again as the finger lifts (browsers
// only count a touch as the player's own action once it ends), and the tap
// still reaches the game. A player who leaves full screen is left alone until
// they turn the phone or start playing again.
//
// iPhone Safari has no full screen for pages (only for videos), so nothing
// happens there; adding the game to the Home Screen hides Safari's bars.

/**
 * The rules, apart from the browser, so tests can drive them.
 * @param {{ phone: () => boolean, sideways: () => boolean, isFull: () => boolean, enter: () => Promise<boolean> }} env
 */
export function makeController(env) {
  // Set when the player left full screen: don't fight them.
  let declined = false
  // Set while a request is on its way, so two events don't both ask, and the
  // full screen change it brings isn't taken for the player leaving.
  let asking = false

  function ask() {
    if (asking || declined || env.isFull() || !env.phone()) return
    asking = true
    env.enter().then(() => { asking = false })
  }

  return {
    /** The phone turned, sideways or upright. Full screen stays either way. */
    onTurn() {
      declined = false
      if (env.sideways()) ask()
    },
    /** A tap ended. */
    onTap() { if (env.sideways()) ask() },
    /** The tap that starts, continues or resumes the game. */
    onStart() {
      declined = false
      ask()
    },
    /** The browser entered or left full screen. */
    onChange() {
      if (!env.isFull() && !asking) declined = true
    },
  }
}

let controller = null

/** Call from the tap that starts, continues or resumes the game. */
export function startFullscreen() {
  controller?.onStart()
}

export function setupFullscreen() {
  const root = document.documentElement
  const request = root.requestFullscreen ?? root.webkitRequestFullscreen
  if (typeof request !== 'function' || document.fullscreenEnabled === false) return
  const isFull = () => !!(document.fullscreenElement ?? document.webkitFullscreenElement)
  const coarse = matchMedia('(any-pointer: coarse)')
  // Phones only: a finger for a pointer and a short side of 600 px or less.
  const phone = () => Math.min(screen.width, screen.height) <= 600 && coarse.matches
  const sideways = () => {
    const type = screen.orientation?.type
    return type ? type.startsWith('landscape') : matchMedia('(orientation: landscape)').matches
  }
  const c = controller = makeController({
    phone,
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
