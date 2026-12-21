import * as T from 'three'
import { TAU, sites, stones, maskFor, distance, at, practice, focusTarget } from './world.js'
import {
  group, box, drum, gem, arc, glow, bake, buildHero, buildBoss, buildValley, randomSource,
} from './models.js'

function rune(scene, site, offset, index) {
  const p = at(site, offset)
  const base = group(scene, p.x, 0, p.z)
  drum(base, '#674b68', 0, .127, 0, .669, .721, .242, 8)
  drum(base, '#fff7c1', 0, .253, 0, .613, .661, .081, 8)
  drum(base, '#3f4164', 0, .32, 0, .475, .475, .086, 8)
  bake(base)
  const dark = gem(base, '#373457', 0, .911, 0, .286, .51, true)
  const active = group(base)
  gem(active, site.color, 0, .911, 0, .29, .53)
  glow(active, site.color, 0, 1.11, 0, 2.75)
  arc(active, site.color, 0, .048, 0, .893, .066)
  const reach = arc(base, '#fffde1', 0, .05, 0, 1.08, .046, Math.PI * 1.66)
  // A numbered stone must be readable from every direction, including the entry bridge.
  const canvas = document.createElement('canvas')
  canvas.width = canvas.height = 96
  const ctx = canvas.getContext('2d')
  ctx.fillStyle = '#212646'
  ctx.strokeStyle = '#ffedb3'
  ctx.lineWidth = 5
  ctx.beginPath()
  ctx.arc(48, 48, 43, 0, TAU)
  ctx.fill()
  ctx.stroke()
  ctx.fillStyle = '#fff4cc'
  ctx.font = 'bold 58px sans-serif'
  ctx.textAlign = 'center'
  ctx.fillText(String(index + 1), 48, 68)
  const map = new T.CanvasTexture(canvas)
  map.colorSpace = T.SRGBColorSpace
  const label = new T.Sprite(new T.SpriteMaterial({ map, depthTest: false, transparent: true }))
  label.renderOrder = 3
  label.position.set(0, 1.97, 0)
  label.scale.setScalar(.897)
  base.add(label)
  return { base, dark, active, reach, p, label }
}

function buildLighting(scene) {
  scene.background = new T.Color('#ffe1bb')
  scene.fog = new T.FogExp2('#ffdcc8', .023)
  scene.add(new T.HemisphereLight('#fff9f0', '#adc1f5', 1.81))
  const sun = new T.DirectionalLight('#ffe8bb', 2.15)
  sun.position.set(-20, 31, 13)
  sun.castShadow = true
  const shadow = sun.shadow
  shadow.mapSize.set(1536, 1536)
  Object.assign(shadow.camera, { left: -35, bottom: -35, top: 35, right: 35, near: .4, far: 92 })
  shadow.normalBias = .04
  shadow.bias = -.00035
  scene.add(sun)
}

function buildWarnings(scene) {
  const attacks = {}
  for (const type of ['wave', 'fan', 'bloom', 'rush']) {
    const warning = group(scene)
    attacks[type] = warning
    if (type === 'rush') {
      for (const s of [-1, 1]) box(warning, '#fb2137', 4.2, .055, s * 1.12, 8.4, .025, .133, false)
      for (let i = 0; i < 4; i++) {
        for (const s of [-1, 1]) {
          box(warning, '#ff6a3e', 1.67 + i * 2, .07, s * .31, .97, .036, .148, false)
            .rotation.y = s * .76
        }
      }
    } else if (type === 'wave') {
      arc(warning, '#ff3541', 0, .061, 0, 2.15, .133)
      arc(warning, '#fa5154', 0, .061, 0, 2.57, .039)
    } else {
      const n = type === 'fan' ? 5 : 14
      for (let i = 0; i < n; i++) {
        const ray = group(warning)
        ray.rotation.y = type === 'fan' ? (i - 2) * .34 : TAU * i / n
        box(ray, '#ff2938', 2.4, .064, 0, 4.56, .027, .098, false)
      }
    }
    bake(warning)
  }
  return attacks
}

function drawEffects(scene) {
  // Fixed pools avoid allocating temporary GPU resources every time a bolt fires.
  const sparks = new T.InstancedMesh(new T.OctahedronGeometry(), new T.MeshBasicMaterial(), 100)
  const bolts = new T.InstancedMesh(new T.DodecahedronGeometry(.29), new T.MeshBasicMaterial({ color: '#ff2157' }), 42)
  sparks.frustumCulled = bolts.frustumCulled = false
  scene.add(sparks, bolts)
  const rings = Array.from({ length: 3 }, () => group(scene))
  rings.forEach(r => {
    arc(r, '#ff2d46', 0, .142, 0, 1, .063)
    arc(r, '#fff2ae', 0, .147, 0, .963, .02)
  })
  const temp = new T.Object3D(), tint = new T.Color()
  return g => {
    sparks.count = Math.min(100, g.sparks.length)
    for (let i = 0; i < sparks.count; i++) {
      const s = g.sparks[i]
      temp.position.set(s.x, s.y, s.z)
      temp.scale.setScalar(s.life * .237)
      temp.updateMatrix()
      sparks.setMatrixAt(i, temp.matrix)
      sparks.setColorAt(i, tint.set(s.color))
    }
    sparks.instanceMatrix.needsUpdate = true
    if (sparks.instanceColor) sparks.instanceColor.needsUpdate = true
    temp.scale.setScalar(1)
    bolts.count = Math.min(42, g.bolts.length)
    for (let i = 0; i < bolts.count; i++) {
      const s = g.bolts[i]
      temp.position.set(s.x, .519, s.z)
      temp.updateMatrix()
      bolts.setMatrixAt(i, temp.matrix)
    }
    bolts.instanceMatrix.needsUpdate = true
    rings.forEach((r, i) => {
      const o = g.rings[i]
      r.visible = !!o
      if (o) {
        r.position.set(o.x, 0, o.z)
        r.scale.set(o.r + .18, 1, o.r + .18)
      }
    })
  }
}

function buildFocusEffects(scene) {
  const training = group(scene, practice.x, 0, practice.z)
  drum(training, '#58466e', 0, .12, 0, .82, .94, .24, 8)
  drum(training, '#387568', 0, .36, 0, .67, .75, .24, 8)
  drum(training, '#71677b', 0, .81, 0, .21, .39, .72, 7)
  const stone = group(training, 0, 1.37, 0)
  gem(stone, '#adfdd0', 0, 0, 0, .42, .61)
  glow(stone, '#83ffcf', 0, 0, 0, 2.1, .53)
  arc(training, '#b4ffdf', 0, .045, 0, 1.13, .04)

  const torus = arc(scene, '#d4f9ff', 0, .065, 0, 1.22, .09, TAU * .9)
  // Screen-facing lock marker. The hole leaves the target visible.
  const diamond = new T.Mesh(new T.RingGeometry(.117, .182, 4).rotateZ(Math.PI / 4),
    new T.MeshBasicMaterial({ color: '#dcfeff', side: T.DoubleSide, depthTest: false }))
  diamond.renderOrder = 4
  scene.add(diamond)
  const opening = arc(scene, '#ffdb79', 0, .054, 0, 1.59, .108)
  const guard = group(scene)
  arc(guard, '#9deaff', 0, .12, 0, .97, .11, Math.PI * .89)
  arc(guard, '#e6fffe', 0, .155, 0, 1.06, .04, Math.PI * .89)

  return (g, camera, intro, time) => {
    const target = focusTarget(g), b = g.boss, p = g.player
    training.visible = !intro
    stone.rotation.y = time * .62
    stone.rotation.z = g.practiceFlash > 0 ? g.practiceFlash * 1.65 : 0
    const locked = !intro && g.locked && !!target
    torus.visible = diamond.visible = locked
    if (locked) {
      torus.position.set(target.x, .064, target.z)
      torus.rotation.y = time * 1.22
      diamond.position.set(target.x, b ? 3.46 : 2.29, target.z)
      diamond.quaternion.copy(camera.quaternion)
      diamond.scale.setScalar(b ? 1.35 : 1)
    }
    opening.visible = !intro && b?.phase === 'rest'
    if (opening.visible) {
      opening.position.set(b.x, .094, b.z)
      opening.scale.setScalar(1 + .066 * Math.sin(time * 8))
    }
    guard.visible = !intro && p.guard
    if (guard.visible) {
      guard.position.set(p.x, .47, p.z)
      guard.rotation.y = p.angle + Math.PI * .04
      guard.rotation.x = .55
    }
  }
}

export function createView(canvas) {
  const renderer = new T.WebGLRenderer({ canvas, antialias: true, powerPreference: 'low-power' })
  const scene = new T.Scene()
  const camera = new T.PerspectiveCamera(47, 1, .15, 130)
  const touch = matchMedia('(pointer: coarse)').matches
  renderer.shadowMap.enabled = !touch
  renderer.shadowMap.type = T.PCFShadowMap
  buildLighting(scene)
  const ripples = buildValley(scene)
  const hero = buildHero(scene)
  const hGlow = glow(scene, '#6effff', 0, 0, 0, 2.6, .79)
  const shadow = drum(scene, '#364560', 0, .044, 0, .472, .472, .008, 17, false)
  const bosses = sites.map((s, i) => i ? buildBoss(scene, i) : null)
  const puzzles = sites.map((s, i) => i ? stones.map((p, j) => rune(scene, s, p, j)) : [])
  const attacks = buildWarnings(scene)
  const effects = drawEffects(scene)
  const focusEffects = buildFocusEffects(scene)
  const edge = arc(scene, '#ff654e', 0, .055, 0, 7.73, .012)
  const rand = randomSource()
  const wisps = new T.InstancedMesh(new T.OctahedronGeometry(.043), new T.MeshBasicMaterial({ color: '#fff5ab' }), 173)
  const matrix = new T.Matrix4()
  for (let i = 0; i < wisps.count; i++) {
    const s = sites[i % 4]
    const x = s.x + rand() * 22 - 11, y = .56 + rand() * 3.2, z = s.z + rand() * 22 - 11
    // Keep the title camera's foreground clear.
    wisps.setMatrixAt(i, matrix.makeTranslation(x, y, Math.abs(x) < 4 && z > 0 ? -z : z))
  }
  scene.add(wisps)
  const target = new T.Vector3()
  let width = 0, height = 0
  let lastScreen = '', range = 16.2
  const reduceMotion = matchMedia('(prefers-reduced-motion: reduce)').matches

  function resize() {
    const w = canvas.clientWidth, h = canvas.clientHeight
    if (w === width && h === height) return
    width = w
    height = h
    camera.aspect = w / Math.max(h, 1)
    renderer.setPixelRatio(Math.min(devicePixelRatio, touch ? 1.55 : 1.85, Math.sqrt(2600000 / (w * h))))
    renderer.setSize(w, h, false)
    camera.updateProjectionMatrix()
  }

  function draw(g, screen, time, dt) {
    resize()
    const intro = screen === 'title' || screen === 'victory'
    const p = g.player
    const t = reduceMotion ? 0 : time
    const portrait = camera.aspect <= .95
    const first = lastScreen !== screen
    lastScreen = screen
    const smooth = first || reduceMotion ? 1 : 1 - Math.exp(-dt * 8)
    if (intro) {
      const sway = Math.sin(t * .32)
      camera.position.set(portrait ? 1.4 + sway * .32 : 2.8 + sway * .37, portrait ? 2.67 : 2.4, portrait ? 7.06 : 6.49)
      camera.lookAt(portrait ? 0 : -1.68, portrait ? 1.54 : 1.27, .25)
      scene.fog.density = .047
    } else {
      // Track just behind the hero. Combat deliberately widens only as needed so
      // the opponent and the attack cues fit on a portrait screen.
      const yaw = g.cameraYaw
      const rearX = Math.sin(yaw), rearZ = Math.cos(yaw)
      const subject = g.locked ? focusTarget(g) : g.boss
      const span = subject ? distance(subject, p) : 0
      const pan = subject ? (g.locked ? .45 : .33) : 0
      const far = Math.max(portrait ? Math.min(14.1, 9.7 / Math.sqrt(camera.aspect)) : 9.4,
        subject ? 8 + span * (portrait ? .93 : .67) : 0)
      range += (Math.min(far, 29) - range) * smooth
      const lead = subject ? .25 : 1.6
      const middleX = p.x + ((subject?.x ?? p.x) - p.x) * pan - rearX * lead
      const middleZ = p.z + ((subject?.z ?? p.z) - p.z) * pan - rearZ * lead
      if (first) target.set(middleX, .56, middleZ)
      target.x += (middleX - target.x) * smooth
      target.z += (middleZ - target.z) * smooth
      camera.position.set(target.x + rearX * range * .79, range * .64 + .78, target.z + rearZ * range * .79)
      camera.lookAt(target)
      scene.fog.density = .0094
    }
    const x = intro ? 0 : p.x, z = intro ? 1.1 : p.z
    const bob = !intro && p.moving ? Math.abs(Math.sin(time * 13)) * .085 : Math.sin(t * 2.72) * .031
    hero.actor.position.set(x, .052 + bob + (p.dash > 0 ? .09 : 0), z)
    hero.actor.rotation.y = intro ? .20 + Math.sin(t * .93) * .19 : p.angle
    hero.actor.scale.setScalar(intro ? (portrait ? 1.16 : 1.37) : 1)
    hero.body.children[0].material.emissive.setHex(p.immunity > .37 ? 0x8f1d22 : 0)
    hero.scarf.rotation.x = Math.sin(t * 4.63) * .15 + .09
    const swing = Math.min(1, p.swingAge / Math.max(p.swingTotal, .01))
    hero.staff.rotation.x = p.guard ? -.99 : p.swing > 0 ? Math.sin(swing * Math.PI) * (p.combo === 3 ? 1.8 : 1.27) : -.09
    hero.staff.rotation.z = p.guard ? -.43 : p.swing > 0 ? (p.combo === 2 ? 1 : -1) * Math.sin(swing * Math.PI) * .63 : 0
    hero.feet[0].rotation.x = !intro && p.moving ? Math.sin(time * 13) * .84 : 0
    hero.feet[1].rotation.x = -hero.feet[0].rotation.x
    hero.sweep.visible = !intro && p.swing > .065 && swing > .26
    hero.sweep.position.set(x, 0, z)
    hero.sweep.rotation.y = p.angle + (p.combo === 2 ? -1 : 1) * (swing * 2.8 - 1.4)
    hero.sweep.scale.setScalar((p.combo === 3 ? 1.23 : 1) * (.82 + swing * .27))
    shadow.position.set(x, .041, z)
    hGlow.visible = p.immunity > 0 && !intro
    hGlow.position.set(x, 1, z)
    ripples.position.x = Math.sin(t * .76) * .373
    wisps.position.set(Math.sin(t * .55), Math.sin(t * 1.16) * .31, Math.sin(t * .31))
    const boss = g.boss
    for (let i = 1; i <= 3; i++) {
      const { actor, body } = bosses[i]
      actor.visible = !intro && !!boss && g.area === i
      if (actor.visible) {
        actor.position.set(boss.x, 1.365 + Math.sin(t * 4.73) * .15, boss.z)
        actor.rotation.y = Math.atan2(x - boss.x, z - boss.z)
        actor.scale.setScalar(boss.phase === 'wake' ? Math.max(.01, 1 - boss.wait / 1.6) : 1)
        body.rotation.z = boss.flash ? -.32 : boss.phase === 'warn' ? .22 : boss.phase === 'rest' ? -.15 : 0
        body.children[0].material.emissive.setHex(boss.flash ? 0xff8953 : boss.phase === 'rest' ? 0x79601d : boss.phase === 'warn' ? 0x711521 : 0)
      }
      puzzles[i].forEach(({ base, dark, active, reach, p: pos, label }, j) => {
        const done = !!(g.solved & maskFor(i))
        base.visible = !intro && !(boss && i === g.area)
        if (!base.visible) return
        const on = done || !!(g.lights[i] & (1 << j))
        active.visible = on
        dark.visible = !on
        dark.rotation.y = t * .92
        active.rotation.y = t * 2.48
        active.position.y = Math.sin(t * 2.7 + j) * .046 + .049
        reach.visible = !done && g.area === i && distance(p, pos) < 2.6
        reach.rotation.y = t * 3.11
        label.visible = i === 1 && !done && g.area === i && !on
      })
    }
    edge.visible = !!boss
    if (boss) edge.position.set(sites[g.area].x, .055, sites[g.area].z)
    for (const [kind, warning] of Object.entries(attacks)) {
      warning.visible = boss?.phase === 'warn' && boss.kind === kind
      if (warning.visible) {
        warning.position.set(boss.x, 0, boss.z)
        warning.rotation.y = -boss.aim
      }
    }
    focusEffects(g, camera, intro, t)
    effects(g)
    renderer.render(scene, camera)
  }
  return draw
}
