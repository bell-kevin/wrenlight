// Small, flat-shaded meshes. Static pieces share a single vertex-colored draw call per group.
import * as T from 'three'
import { mergeGeometries } from '../vendor/geometry.js'
import { sites, TAU } from './world.js'

const shapes = new Map()
const surfaces = new Map()
function shape(key, build) {
  if (!shapes.has(key)) shapes.set(key, build())
  return shapes.get(key)
}
function surface(color, lit) {
  const key = color + (lit ? 'lit' : 'flat')
  if (!surfaces.has(key)) surfaces.set(key, lit
    ? new T.MeshStandardMaterial({ color, flatShading: true, roughness: .93 })
    : new T.MeshBasicMaterial({ color }))
  return surfaces.get(key)
}
export function group(parent, x = 0, y = 0, z = 0) {
  const g = new T.Group()
  g.position.set(x, y, z)
  parent.add(g)
  return g
}
function part(parent, geometry, color, x, y, z, w, h, d, lit = true) {
  const item = new T.Mesh(geometry, surface(color, lit))
  item.position.set(x, y, z)
  item.scale.set(w, h, d)
  item.castShadow = item.receiveShadow = lit
  parent.add(item)
  return item
}
export function box(g, c, x, y, z, w, h, d, lit) {
  return part(g, shape('cube', () => new T.BoxGeometry()), c, x, y, z, w, h, d, lit)
}
export function oval(g, c, x, y, z, w, h, d, lit, detail = 0) {
  const geo = shape('oval' + detail, () => new T.DodecahedronGeometry(1, detail))
  return part(g, geo, c, x, y, z, w, h, d, lit)
}
export function gem(g, c, x, y, z, r, h, lit = false) {
  return part(g, shape('gem', () => new T.OctahedronGeometry(1)), c, x, y, z, r, h, r, lit)
}
export function drum(g, c, x, y, z, top, bottom, h, sides = 10, lit) {
  const ratio = top / bottom
  const geo = shape('drum' + ratio + ',' + sides, () => new T.CylinderGeometry(ratio, 1, 1, sides))
  return part(g, geo, c, x, y, z, bottom, h, bottom, lit)
}
export function arc(g, c, x, y, z, outer, width, length = TAU) {
  const geo = shape('arc' + width + ',' + length, () => new T.RingGeometry(1 - width, 1, 64, 1, 0, length))
  const item = part(g, geo, c, x, y, z, outer, outer, 1, false)
  item.rotation.x = -Math.PI / 2
  return item
}

// Bake transforms relative to the parent. Avoid merging dynamic shapes or translucent materials.
export function bake(g) {
  const batches = [[], []]
  g.updateWorldMatrix(true, true)
  const inv = g.matrixWorld.clone().invert()
  g.traverse(o => {
    if (!o.isMesh) return
    const geo = o.geometry.index ? o.geometry.toNonIndexed() : o.geometry.clone()
    geo.deleteAttribute('uv')
    geo.applyMatrix4(new T.Matrix4().multiplyMatrices(inv, o.matrixWorld))
    const rgb = new Float32Array(geo.attributes.position.count * 3)
    for (let i = 0; i < rgb.length; i += 3) o.material.color.toArray(rgb, i)
    geo.setAttribute('color', new T.BufferAttribute(rgb, 3))
    batches[o.material.isMeshBasicMaterial ? 1 : 0].push(geo)
  })
  g.clear()
  batches.forEach((batch, i) => {
    if (!batch.length) return
    const material = i ? new T.MeshBasicMaterial({ vertexColors: true })
      : new T.MeshStandardMaterial({ vertexColors: true, flatShading: true, roughness: .95 })
    const mesh = new T.Mesh(mergeGeometries(batch), material)
    mesh.castShadow = mesh.receiveShadow = !i
    g.add(mesh)
    for (const geo of batch) geo.dispose()
  })
}

let glowMap
export function glow(g, c, x, y, z, size, opacity = .7) {
  if (!glowMap) {
    const canvas = document.createElement('canvas')
    canvas.width = canvas.height = 64
    const ctx = canvas.getContext('2d')
    const radial = ctx.createRadialGradient(32, 32, 0, 32, 32, 32)
    radial.addColorStop(0, '#fff')
    radial.addColorStop(.35, '#ffffff55')
    radial.addColorStop(1, '#ffffff00')
    ctx.fillStyle = radial
    ctx.fillRect(0, 0, 64, 64)
    glowMap = new T.CanvasTexture(canvas)
  }
  const light = new T.Sprite(new T.SpriteMaterial({
    map: glowMap, color: c, opacity, depthWrite: false, blending: T.AdditiveBlending,
  }))
  light.position.set(x, y, z)
  light.scale.set(size, size, 1)
  g.add(light)
  return light
}

export function buildHero(root) {
  const actor = group(root)
  const body = group(actor)
  const plum = '#372652', gold = '#ffb840', white = '#fff1c7', red = '#f54827'
  const feet = []
  for (const sign of [-1, 1]) {
    const foot = group(actor, sign * .16, .27)
    oval(foot, plum, 0, -.12, .036, .127, .17, .18)
    feet.push(foot)
  }
  drum(body, '#277d83', 0, .52, 0, .19, .36, .52)
  drum(body, gold, 0, .29, 0, .345, .36, .07)
  drum(body, '#24304a', 0, .50, 0, .29, .31, .10)
  gem(body, gold, 0, .51, .31, .072, .09)
  for (const sign of [-1, 1]) {
    oval(body, '#27526b', sign * .32, .59, .02, .143, .215, .15).rotation.z = sign * .4
    oval(body, plum, sign * .39, .45, .06, .118, .14, .139)
  }
  // Hood with a two-tone feather crest and a dark face under the brim.
  oval(body, '#f5bd5b', 0, 1.19, -.06, .546, .536, .534, true, 1)
  oval(body, white, 0, 1.18, .085, .525, .485, .535, true, 1)
  oval(body, '#2f2044', 0, 1.146, .363, .416, .348, .295, true, 1)
  for (const sign of [-1, 1]) {
    oval(body, '#fff7c1', sign * .153, 1.18, .637, .043, .077, .027, false)
    oval(body, '#ffc457', sign * .246, 1.087, .592, .052, .018, .031, false)
    const feather = oval(body, white, sign * .435, 1.4, -.13, .125, .314, .168)
    feather.rotation.z = -sign * .78
    feather.rotation.x = -.45
    oval(body, gold, sign * .449, 1.393, -.046, .116, .17, .11).rotation.z = -sign * .8
  }
  gem(body, gold, 0, 1.53, .424, .072, .161)
  oval(body, red, 0, .837, .018, .471, .155, .455, true, 1)
  gem(body, gold, 0, .814, .451, .097, .122)
  const scarf = group(actor, -.13, .84, -.227)
  box(scarf, red, -.21, .02, -.376, .27, .074, .87).rotation.y = .51
  box(scarf, '#d12532', -.519, .063, -.854, .256, .057, .485).rotation.y = .74
  box(scarf, gold, -.571, .095, -.915, .26, .024, .069).rotation.y = .74
  const staff = group(actor, .456, .56, .088)
  drum(staff, '#6c3f39', 0, .136, 0, .041, .042, 1.14)
  drum(staff, gold, 0, .654, 0, .124, .053, .15)
  gem(staff, '#fffbe3', 0, .861, 0, .116, .22)
  glow(staff, '#ffcf4d', 0, .861, 0, 1.42)
  staff.rotation.z = -.2
  bake(body)
  const sweep = group(root)
  arc(sweep, '#fffeb9', 0, .23, 0, 2.65, .079, TAU * .82)
  arc(sweep, '#ffce58', 0, .25, 0, 2.28, .028, TAU * .55)
  return { actor, body, feet, scarf, staff, sweep }
}

export function buildBoss(root, id) {
  const actor = group(root)
  const body = group(actor)
  const hue = ['','#fa6e39','#37bfc1','#a15ad7'][id]
  const shadow = '#242441', armor = '#484063', bone = '#ffdda0'
  oval(body, shadow, 0, 0, 0, .85, .91, .76, true, 1)
  oval(body, armor, 0, -.19, -.08, .96, .69, .77)
  for (const s of [-1, 1]) {
    oval(body, hue, s * .39, .24, .37, .511, .61, .42).rotation.z = -.55 * s
    oval(body, shadow, s * .331, .154, .612, .33, .318, .31)
    oval(body, '#ff4054', s * .31, .145, .897, .153, .065, .058, false).rotation.z = s * .42
    oval(body, armor, s * .788, -.48, .1, .257, .486, .44).rotation.z = s * .38
    for (let i = -1; i <= 1; i++) gem(body, bone, s * .925 + i * .143, -.79, .32, .089, .28, true)
    if (id === 1) {
      for (let i = 0; i <= 8; i++) {
        const a = i / 1.82
        oval(body, i % 2 ? '#f1b875' : bone, s * (.867 + .45 * Math.sin(a)),
          .604 + .428 * Math.cos(a), .047 + i * .065, .26 - i * .019, .242 - i * .017, .25 - i * .019)
      }
    } else {
      for (let i = 0; i < 4; i++) {
        const feather = gem(body, i % 2 ? hue : armor, s * (.82 + i * .153),
          .085 + i * .244, -.196, .303, .84, true)
        feather.rotation.z = -s * 1.12
      }
    }
    if (id === 2) {
      // The owl reads as a bird even at the edge of a phone's viewport.
      gem(body, '#ded19b', s * .61, .75, .5, .21, .48, true).rotation.z = -s * .49
      oval(body, '#e3f2a7', s * .35, .20, .886, .15, .13, .061, false)
      oval(body, shadow, s * .35, .20, .938, .059, .081, .031, false)
    }
    if (id === 3) {
      gem(body, bone, s * .49, 1.006, .195, .158, .571, true).rotation.z = -s * .43
    }
  }
  const snout = gem(body, id === 2 ? '#e9a850' : bone, 0, -.075, id === 2 ? 1.04 : .846, id === 2 ? .24 : .181, .28, true)
  if (id === 2) snout.rotation.x = -.45
  gem(body, '#ff456b', 0, .617, .788, .151, .27)
  if (id === 3) gem(body, '#ffffc4', 0, 1.207, .048, .236, .695)
  bake(body)
  glow(actor, '#ff4864', 0, .32, .99, 2, .43)
  return { actor, body }
}

// A fixed seed keeps the hedges, stones, and wildflowers in the same places across saves.
export function randomSource() {
  let s = 42
  return () => ((s = Math.imul(1664525, s) + 1013904223 >>> 0) / 4294967296)
}

function tree(g, x, z, size, palette, pine) {
  const t = group(g, x, 0, z)
  t.scale.setScalar(size)
  drum(t, '#533c51', 0, .84, 0, .114, .218, 1.68, 7)
  if (pine) {
    for (let i = 0; i < 3; i++) {
      drum(t, palette[i], 0, 1.57 + i * .72, 0, .036, 1.1 - i * .21, 1.8, 8)
    }
  } else {
    oval(t, palette[0], 0, 1.779, 0, 1.25, .972, 1.105)
    oval(t, palette[1], -.523, 2.063, -.093, .96, .83, .94)
    oval(t, palette[2], .335, 2.524, .06, 1.03, .9, .914)
    oval(t, palette[1], .95, 1.961, .157, .881, .712, .803)
  }
}

// Small visual landmarks live outside the walkable strips and island circles.
const routeStone = ['','#a55e50','#526a81','#705279']
const routeTrim = ['','#f5be77','#b3dcdb','#e2a3cd']

function routeEmblem(base, id, x, y, z, size, color) {
  if (id === 1) {
    gem(base, color, x, y, z, size, size * 1.03)
    for (let i = 0; i < 8; i++) {
      const a = i * TAU / 8
      box(base, color, x + Math.cos(a) * size * 1.48, y + Math.sin(a) * size * 1.48,
        z, size * .58, size * .15, size * .12, false).rotation.z = a
    }
  } else if (id === 2) {
    // Chisel the moon out of a deliberately coarse polygon, not a texture.
    const moon = part(base, shape('crescent', () => {
      const outline = new T.Shape()
      outline.moveTo(.62, .79)
      outline.lineTo(-.11, .99)
      outline.lineTo(-.77, .61)
      outline.lineTo(-1, 0)
      outline.lineTo(-.77, -.61)
      outline.lineTo(-.11, -.99)
      outline.lineTo(.62, -.79)
      outline.lineTo(.14, -.72)
      outline.lineTo(-.30, -.37)
      outline.lineTo(-.40, 0)
      outline.lineTo(-.30, .37)
      outline.lineTo(.14, .72)
      outline.closePath()
      return new T.ExtrudeGeometry(outline, { depth: .2, bevelEnabled: false })
    }), color, x, y, z, size, size, size, false)
    moon.rotation.z = -.29
  } else {
    gem(base, color, x, y, z, size * .34, size * 1.52)
    gem(base, color, x, y, z, size * 1.13, size * .34)
    for (const a of [-1, 1]) {
      gem(base, color, x + a * size * .82, y + size * .89, z, size * .18, size * .25)
    }
  }
}

function bridge(root, angle, id) {
  const { color: c } = sites[id]
  const deck = group(root)
  deck.rotation.y = angle
  for (let i = 0; i < 14; i++) {
    box(deck, i % 3 === 0 ? '#ac6e4c' : '#c9875a', 0, -.109, -8.49 - i * .473, 3.34, .227, .44)
  }
  for (const s of [-1, 1]) {
    box(deck, '#663f47', s * 1.6, .43, -11.5, .136, .18, 5.72)
    for (let i = 0; i < 4; i++) {
      const z = -8.647 - i * 1.897
      box(deck, '#50304a', s * 1.6, .155, z, .262, 1.137, .262)
      box(deck, '#e7ab69', s * 1.6, .747, z, .312, .103, .312)
      gem(deck, c, s * 1.6, .983, z, .138, .231)
    }
    // Wayfinding pylons stay out past the rail; no invisible wall or roof.
    const x = s * 2.01, z = -9.36
    box(deck, '#3f415e', x, -.21, z, .89, 1.2, .94)
    box(deck, routeStone[id], x, .99, z, .53, 1.44, .53)
    box(deck, routeTrim[id], x, 1.67, z, .70, .15, .69)
    drum(deck, '#3d3851', x, 1.86, z, .25, .43, .35, 4).rotation.y = Math.PI / 4
    routeEmblem(deck, id, x, 2.21, z + .04, .26, c)
  }
  // The inlaid chevrons make the approach readable in either camera mode.
  for (let i = 0; i < 3; i++) for (const s of [-1, 1]) {
    box(deck, routeTrim[id], s * .19, .012, -9.46 - i * .947, .07, .012, .53, false)
      .rotation.y = s * -.75
  }
  bake(deck)
}

function shrineBackdrop(island, id, r, color) {
  // The landmark sits on a small outboard plinth. The playable shore radius,
  // rune positions, camera clearance above the bridge, and saves stay untouched.
  const direction = sites[id]
  const bearing = Math.atan2(direction.x, direction.z)
  const margin = group(island)
  margin.rotation.y = bearing
  const plinth = group(margin, 0, 0, r + .69)
  drum(plinth, '#3b4561', 0, -.48, 0, 1.29, 1.14, .95, 6)
  const style = routeStone[id], trim = routeTrim[id]
  box(plinth, style, 0, .1, 0, 2.25, .22, 1.48)
  switch (id) {
    case 1:
      // An orchard sundial, with the morning side picked out in pale copper.
      for (const s of [-1, 1]) {
        drum(plinth, style, s * .73, .83, 0, .25, .39, 1.32, 6)
        drum(plinth, trim, s * .73, 1.57, 0, .24, .36, .16, 6)
      }
      box(plinth, '#6a3d48', 0, 2.0, .04, 1.62, .8, .30)
      routeEmblem(plinth, id, 0, 2.29, -.14, .51, color)
      break
    case 2:
      // A moon observatory in the water: asymmetric slate and a mint crescent.
      for (let i = 0; i < 3; i++) {
        const h = 1.13 + i * .61
        drum(plinth, i === 1 ? trim : style, i * .68 - .68, h / 2, .22 - i * .18, .27, .40, h, 5)
      }
      routeEmblem(plinth, id, .14, 2.46, -.20, .64, color)
      break
    case 3:
      // A split-stone stele with a tall four-ray star.
      for (const s of [-1, 1]) {
        box(plinth, style, s * .64, 1.0, .13, .44, 1.98, .76).rotation.z = -s * .23
        gem(plinth, trim, s * .79, 1.95, .14, .27, .53, true)
      }
      routeEmblem(plinth, id, 0, 2.34, -.23, .65, color)
      break
  }
}


export function buildValley(scene) {
  const rand = randomSource()
  const stone = '#7e8292'
  const foliage = [
    ['#185d62', '#20957d', '#61bd87'], ['#ac3745', '#e65831', '#ff993c'],
    ['#1b5374', '#188c98', '#5fd6af'], ['#683571', '#ac4481', '#f06e99'],
  ]
  const grass = ['#5bba83', '#c88845', '#41999b', '#8870ac']
  const lawns = ['#7bcb7a', '#e8ad56', '#58b9b1', '#a184b1']
  const flowers = ['#ffbc2c', '#f74443', '#72ffed', '#ff83b3']
  sites.forEach(({ x, z, radius: r, color }, id) => {
    const island = group(scene, x, 0, z)
    drum(island, '#384b6d', 0, -1.31, 0, r - .1, r - .42, 1.96, 36)
    drum(island, grass[id], 0, -.18, 0, r, r - .06, .35, 36)
    drum(island, lawns[id], 0, -.048, 0, r - .68, r - .36, .1, 36)
    if (id) {
      drum(island, '#73738d', 0, -.025, 0, 2.267, 2.267, .082, 12)
      arc(island, color, 0, .029, 0, 1.925, .028)
      arc(island, color, 0, .029, 0, 1.765, .009)
      shrineBackdrop(island, id, r, color)
      for (let j = 0; j < 8; j++) {
        const a = j * Math.PI / 4
        box(island, color, 1.495 * Math.sin(a), .028, 1.495 * Math.cos(a), .154, .01, .154, false)
          .rotation.y = a + Math.PI / 4
      }
    } else {
      for (let k = 0; k < 3; k++) {
        const trail = group(island)
        trail.rotation.y = (1 - k) * Math.PI / 2
        for (let j = 0; j < 12; j++) {
          const flag = drum(trail, j % 3 ? '#dac58f' : '#e8d3a3', rand() * .41 - .2,
            -.042, -2.42 - j * .531, .69, .72, .114, 7)
          flag.scale.z *= .59
          flag.rotation.y = rand() * .4 - .2
        }
      }
      drum(island, '#f3da9b', 0, -.079, 0, 2.579, 2.53, .176, 16)
      drum(island, '#ecac67', 0, -.071, 0, 2.259, 2.25, .178, 16)
      arc(island, '#fff4b6', 0, .021, 0, 1.995, .019)
    }
    for (let i = 0; i < 58; i++) {
      const a = i * TAU / 58
      const xx = Math.sin(a) * r, zz = Math.cos(a) * r
      if (Math.min(Math.abs(xx), Math.abs(zz)) < 2.1) continue
      oval(island, rand() < .4 ? stone : '#536083', xx, -.737, zz,
        .569 + rand() * .65, .41 + rand() * .52, .751 + rand() * .42)
      if (i % 3 === 1 && zz < (id ? 1.2 : 3.2)) {
        tree(island, xx * .985, zz * .985, .64 + rand() * .698, foliage[id], id === 2 || i % 2)
      } else {
        oval(island, foliage[id][1], xx * .94, .113, zz * .94, .41, .281, .47)
      }
    }
    for (let i = 0; i < 150; i++) {
      const a = rand() * TAU, rr = (r - 2.7) * Math.sqrt(rand()) + 2.31
      const xx = Math.sin(a) * rr, zz = Math.cos(a) * rr
      if (!id && (Math.min(Math.abs(xx), Math.abs(zz)) < 1.07 || rr < 2.75)) continue
      if (i % 4 === 0) {
        oval(island, i % 8 ? '#fffeed' : flowers[id], xx, .125, zz, .097, .132, .095, false)
        oval(island, flowers[id], xx + .181, .086, zz + .135, .111, .091, .083)
      } else {
        gem(island, grass[id], xx, .063, zz, .075, .19, true).rotation.z = -.54
        gem(island, foliage[id][2], xx - .116, .055, zz, .065, .129, true).rotation.z = .39
      }
    }
    bake(island)
  })
  for (let i = 1; i <= 3; i++) bridge(scene, (2 - i) * Math.PI / 2, i)
  // Distant islets have no playable floor.
  const shore = group(scene)
  for (let i = 0; i < 65; i++) {
    const x = rand() * 90 - 45, z = rand() * 67 - 47
    if (sites.some(s => Math.hypot(x - s.x, z - s.z) < s.radius + 6)) continue
    const w = 2.5 + rand() * 5.8
    const h = .3 + rand() * 6.5
    drum(shore, '#335677', x, h / 2 - 1.72, z, w * .48, w, h + 1.5, 8)
    drum(shore, '#346477', x, h - .88, z, w * .48, w * .51, .43, 8)
    const grove = group(shore, x, h - .72, z)
    for (let j = 0; j < 5; j++) {
      tree(grove, (rand() - .5) * w * .67, (rand() - .5) * w * .68, .61 + rand() * 1.14, foliage[2], true)
    }
  }
  bake(shore)
  for (const m of shore.children) m.castShadow = false
  const water = new T.Mesh(new T.PlaneGeometry(340, 340), new T.MeshStandardMaterial({
    color: '#267f96', roughness: .56,
  }))
  water.rotation.x = -Math.PI / 2
  water.position.y = -1.02
  water.receiveShadow = true
  scene.add(water)
  const ripples = group(scene)
  for (let i = 0; i < 640; i++) {
    box(ripples, i % 6 ? '#4db9c6' : '#bcfff6', rand() * 76 - 38, -.994,
      rand() * 52 - 38, rand() * .85 + .21, .012, .055, false)
  }
  bake(ripples)
  return ripples
}
