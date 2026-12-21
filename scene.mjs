// Small perspective renderer. The ground, vertical models and sky have separate
// painters so a transparent shadow can never obscure a character or a rune.
import { beacon, clamp, shrines } from './game.mjs'

const tau = Math.PI * 2
const {sin, cos, abs, floor, max, min} = Math
const hash = i => { const n = sin(47.17 * i + 3.71) * 4112; return n - floor(n) }
const stone = ['#36505b', '#213747', '#59717a', '#7f9490']
const gold = ['#d78a39', '#93532d', '#ffce68', '#fff2ac']
const dark = ['#243044', '#132135', '#3c4c5b', '#637a78']
const ivory = ['#e8e0ba', '#b7b69b', '#fff1c9', '#fffbe3']
const coral = ['#ee603d', '#ac3632', '#ff9257', '#ffc16f']
const lands = [
  {top: '#86b575', mid: '#5a9061', shade: '#366951', road: '#d7bb80', edge: '#a99865'},
  {top: '#426c55', mid: '#37604e', shade: '#25463f', road: '#64806c', edge: '#2d5146'},
  {top: '#45798c', mid: '#386577', shade: '#254557', road: '#708e98', edge: '#315265'},
  {top: '#95604f', mid: '#805044', shade: '#5b373b', road: '#ac7855', edge: '#65403d'},
]

export class Scene {
  constructor(canvas) {
    this.ctx = canvas.getContext('2d', {alpha: false})
    this.canvas = canvas
  }

  resize(w, h, scale = 1) {
    this.w = w
    this.h = h
    this.canvas.width = Math.round(w * scale)
    this.canvas.height = Math.round(h * scale)
    this.ctx.setTransform(scale, 0, 0, scale, 0, 0)
  }

  project(x, y, z) {
    const dz = z - this.cz
    const depth = this.dist - dz * this.cosPitch - y * this.sinPitch
    const k = this.focal / max(0.35, depth)
    return [this.w * 0.5 + (x - this.cx) * k,
      this.cy - (y * this.cosPitch - dz * this.sinPitch) * k, k]
  }

  shape(color, pts, seam = false) {
    const c = this.ctx
    c.fillStyle = color
    c.beginPath()
    c.moveTo(pts[0][0], pts[0][1])
    for (let i = 1; i < pts.length; i++) c.lineTo(pts[i][0], pts[i][1])
    c.closePath()
    c.fill()
    if (seam) {
      c.lineWidth = 0.65
      c.strokeStyle = color
      c.stroke()
    }
  }

  poly(color, ...coords) {
    this.shape(color, coords.map(p => this.project(...p)))
  }

  circle(color, x, y, r) {
    this.ctx.fillStyle = color
    this.ctx.beginPath()
    this.ctx.arc(x, y, r, 0, tau)
    this.ctx.fill()
  }

  glow(color, x, y, r) {
    const g = this.ctx.createRadialGradient(x, y, 0, x, y, r)
    g.addColorStop(0, color + '9c')
    g.addColorStop(1, color + '00')
    this.circle(g, x, y, r)
  }

  ring(x, y, z, rx, rz, n, angle = 0) {
    return Array.from({length: n}, (_, i) => {
      const a = i * tau / n + angle
      return this.project(x + rx * sin(a), y, z + rz * cos(a))
    })
  }

  ground(color, x, z, rx, rz = rx, n = 10) {
    this.shape(color, this.ring(x, 0.01, z, rx, rz, n))
  }

  outline(color, x, z, radius, width, start = 0, span = tau) {
    const c = this.ctx
    c.beginPath()
    for (let i = 0; i <= 40; i++) {
      const a = start + span * i / 40
      const [px, py] = this.project(x + radius * sin(a), 0.04, z + radius * cos(a))
      if (i) c.lineTo(px, py)
      else c.moveTo(px, py)
    }
    c.lineWidth = width
    c.strokeStyle = color
    c.stroke()
  }

  // A tapered prism with back faces culled in screen space.
  solid(palette, x, y, z, rx, rz, h, cap = 1, sides = 6, angle = 0) {
    const low = this.ring(x, y, z, rx, rz, sides, angle)
    const high = this.ring(x, y + h, z, rx * cap, rz * cap, sides, angle)
    for (let i = 0; i < sides; i++) {
      const j = (i + 1) % sides
      const a = low[i], b = low[j], d = high[i]
      if ((b[0] - a[0]) * (d[1] - a[1]) >= (d[0] - a[0]) * (b[1] - a[1])) continue
      const s = sin((i + 0.5) * tau / sides + angle)
      this.shape(palette[s > 0.45 ? 2 : s < -0.48 ? 1 : 0], [a,b,high[j],d], true)
    }
    if (cap > 0 && this.dist * this.sinPitch > y + h) this.shape(palette[3], high, true)
  }

  sky(t, valley) {
    const {ctx: c, w, h} = this
    const g = c.createLinearGradient(0, 0, 0, h * 0.56)
    g.addColorStop(0, valley ? '#142d46' : '#152138')
    g.addColorStop(0.48, valley ? '#3e8389' : '#355063')
    g.addColorStop(0.8, valley ? '#ffca86' : '#81717d')
    g.addColorStop(1, valley ? '#ffe59f' : '#c07e6e')
    c.fillStyle = g
    c.fillRect(0, 0, w, h)
    for (let i = 0; i < 64; i++) {
      this.circle('#fff2c699', hash(i) * w, hash(i + 59) * h * 0.36, 0.5 + hash(i + 9))
    }
    const sx = w * 0.68, sy = h * 0.412
    this.glow('#ffbf65', sx, sy, h * 0.27)
    this.circle('#fff9cd', sx, sy, h * 0.068)
    for (let i = 1; i <= 16; i++) {
      const x = w * hash(i) + 8 * sin(t / 3 + i)
      const y = h * (0.3 + hash(i + 8) * 0.15)
      const l = h * (0.1 + hash(i + 2) * 0.24)
      this.shape('#fff4ce4a', [[x-l,y], [x,y-4], [x+l*0.2,y], [x,y+1]])
    }
    for (let j = 0; j < 3; j++) {
      const step = h * (0.13 + 0.045 * j)
      for (let i = -1; i < w / step + 1; i++) {
        const x = i * step + 0.04 * j * h
        const y = h * (0.32 + 0.07 * j + hash(i + j * 7) * 0.09)
        const right = [x + step * 1.4, h * 0.65]
        this.shape(['#cb9874', '#618583', '#326068'][j], [[x-step*1.45,h*0.65],[x,y],right])
        this.shape(['#e3b077','#98a481','#50796f'][j], [[x,y], [x+step*0.27,h*0.65],right])
      }
    }
    c.fillStyle = valley ? '#518d8f' : '#263e50'
    c.fillRect(0, h * 0.585, w, h)
    for (let i = 0; i < 36; i++) {
      c.fillStyle = '#ffedbb50'
      c.fillRect(hash(i) * w + 8 * sin(t * 1.5 + i), h * (0.59 + hash(72+i)*0.36), hash(i+5)*70, 2)
    }
    // A migrating flock along the western ridge.
    for (let i = 0; i < 6; i++) {
      const x = w * (0.23 + 0.035 * i) + h * 0.025 * sin(t * 0.6)
      const y = h * (0.4 - hash(i) * 0.06)
      const r = h * (0.006 + hash(i + 42) * 0.007)
      const dy = r * (0.45 + 0.42 * sin(t * 4 + i))
      this.shape('#2a4753', [[x-r,y-dy],[x,y],[x+r,y-dy],[x,y+r*0.3]])
    }
  }

  terrain(g) {
    const valley = !g.stage
    const land = lands[g.shrine + 1]
    const size = valley ? 14 : 7.8
    const front = valley ? 11 : size
    const back = valley ? -15 : -size
    for (const side of [-1,1]) {
      const x = size * side
      this.poly(land.shade, [x,0,back],[x,0,front],[x,-10,front],[x,-10,back])
    }
    this.poly(land.shade, [-size,0,front],[size,0,front],[size,-10,front],[-size,-10,front])
    this.poly(land.mid, [-size,0,back],[size,0,back],[size,0,front],[-size,0,front])
    for (let i = 0; i < (valley ? 95 : 35); i++) {
      const x = (hash(i) - 0.5) * (size * 2 - 3)
      const z = back + 1 + hash(i + 211) * (front - back - 2)
      const [px, py, k] = this.project(x, 0, z)
      if (px < -2*k || px > this.w + 2*k || py > this.h + k) continue
      this.ground(i % 3 ? land.top + '78' : land.shade + '52', x, z, 0.4 + 1.5*hash(i+71), 0.77, 5)
    }
    if (valley) {
      for (const s of [...shrines, beacon]) {
        const n = 12, len = Math.hypot(s.x, s.z)
        const dx = s.z / len, dz = -s.x / len
        this.poly(land.edge,[dx,0,dz],[-dx,0,-dz],[s.x-dx,0,s.z-dz],[s.x+dx,0,s.z+dz])
        for (let i = 1; i <= n; i++) {
          this.ground(land.road, s.x*i/n, s.z*i/n, 0.88 + hash(i)*0.18, 0.74, 7)
          this.ground('#fff2b56b', s.x*i/n+dx*0.4, s.z*i/n+dz*0.4, 0.17, 0.10, 5)
        }
      }
      this.ground(land.road, 0, 0, 1.75)
      this.outline('#ffefae', 0, 0, 1.34, 2)
      for (const s of [...shrines, beacon]) {
        this.ground(land.edge, s.x, s.z, 2)
        this.ground(land.road, s.x, s.z, 1.8)
        this.outline('#fff1b0', s.x, s.z, 1.55, 2)
      }
    } else {
      this.ground(land.edge, 0, 0, 7.5, 7.5, 12)
      this.ground(land.road, 0, 0, 7.2, 7.2, 12)
      this.ground(land.mid, 0, 0, 6.83, 6.83, 12)
      this.outline('#fff4c257', 0, 0, 6.48, 2)
      this.outline('#fff4c257', 0, 0, 1.2, 2)
      if (g.shrine === 1 && g.tiles.length) this.outline('#e0eaff9d',0,0,3.6,2)
    }
  }

  tree(x, z, s, warm) {
    const leaves = warm ? ['#de7240','#ae4d36','#f69c48','#ffca5a'] :
      ['#167063','#17474b','#32916d','#78b771']
    this.solid(['#6c483c','#473536','#906340','#b77c4e'], x, 0, z, s*0.24,s*0.2,s*2.1,0.6,5)
    for (let i = 0; i < 3; i++) {
      const r = s * (1.34 - i * 0.29)
      this.solid(leaves,x,s*(1.04+i*0.8),z,r,r,s*1.6,0,7,i*0.4)
    }
  }

  arch(x, z, color, t, lit) {
    for (const side of [-1,1]) {
      const a = x + side * 1.65
      this.solid(stone,a,0,z,0.69,0.64,0.48,0.92,4,0.78)
      this.solid(stone,a,0.48,z,0.5,0.5,2.45,0.78,4,0.78)
      this.solid(gold,a,2.55,z,0.48,0.48,0.16,1,4,0.78)
      this.solid(stone,a,2.93,z,0.49,0.47,0.85,0,4,0.78)
      this.poly(stone[0],[a,2.2,z],[a,3.05,z],[x,4.14,z],[x,3.4,z])
      this.poly(stone[2],[a,3.05,z],[a,3.05,z-0.42],[x,4.14,z-0.42],[x,4.14,z])
      this.poly(lit ? color : stone[1],[a,2.33,z],[a,2.48,z],[x,3.59,z],[x,3.44,z])
    }
    if (lit) {
      this.poly(color+'55',[x-1.3,0,z],[x-1.3,2.4,z],[x,3.45,z],[x+1.3,2.4,z],[x+1.3,0,z])
      this.gem(x, 1.73 + sin(t * 2) * 0.16, z, color, 0.58)
    }
  }

  gem(x, y, z, color, size) {
    const [px, py, k] = this.project(x, y, z)
    const r = size * k
    this.glow(color,px,py,3*r)
    this.shape(color,[[px,py-r*1.35],[px+r*0.7,py],[px,py+r*1.35],[px-r*0.7,py]])
    this.shape('#fffad6',[[px,py-r*1.35],[px,py+r*0.18],[px-r*0.7,py]])
  }

  bird(p, t, intro) {
    const {x,z} = p
    const walk = p.moving ? sin(14*t) : 0
    const h = (p.dash ? 0.24 : 0) + abs(walk)*0.12 + 0.025*sin(3*t)
    const facing = p.az > 0.25
    const wing = 0.78 + (p.dash ? 0.65 : 0)
    if (p.safe && floor(t*12)%2) this.ctx.globalAlpha = 0.52
    for (const i of [-1,1]) {
      this.solid(dark,x+i*0.17,h,z+i*walk*0.17,0.135,0.18,0.46,0.85,5)
    }
    this.solid(dark,x,h+0.22,z,0.48,0.36,0.82,0.6,7)
    for (const i of [-1,1]) {
      const edge = x + i * wing
      this.poly(ice(i),[x+i*0.24,h+1,z],[edge,h+0.38,z+0.15],[x+i*0.33,h+0.54,z+0.25])
      this.poly(ice(-i),[x+i*0.25,h+0.88,z],[edge-i*0.15,h+0.24,z+0.25],[x+i*0.26,h+0.52,z+0.29])
    }
    if (!facing) {
      this.poly(coral[1],[x-0.29,h+1,z+0.12],[x+0.36,h+1,z+0.12],
        [x+0.48,h+0.12,z+0.52],[x-0.6,h+0.08,z+0.57])
      this.poly(coral[0],[x-0.3,h+1,z+0.12],[x+0.34,h+1,z+0.12],[x-0.6,h+0.08,z+0.57])
      this.poly(gold[3],[x,h+0.8,z+0.26],[x+0.1,h+0.58,z+0.36],[x,h+0.36,z+0.47],[x-0.1,h+0.58,z+0.36])
    }
    this.solid(coral,x,h+0.95,z,0.46,0.42,0.18,1,8)
    this.solid(ivory,x,h+1.12,z,0.4,0.4,0.48,1.2,8)
    this.solid(ivory,x,h+1.60,z,0.48,0.48,0.21,0.52,8)
    this.solid(gold,x,h+1.53,z,0.48,0.48,0.061,1.04,8)
    if (intro) {
      this.poly(gold[3],[x,h+1.4,z+0.5],[x+0.083,h+1.58,z+0.5],[x,h+1.73,z+0.5],[x-0.083,h+1.58,z+0.5])
    }
    for (const i of [-1,1]) {
      this.poly(ice(i),[x+0.45*i,h+1.5,z],[x+0.62*i,h+1.94,z],[x+0.1*i,h+1.71,z])
    }
    if (facing || abs(p.ax) > 0.45) {
      const dx = p.ax * 0.29
      for (const i of [-1,1]) {
        if (!facing && i * p.ax < 0) continue
        this.solid(dark,x+dx+i*0.14,h+1.32,z+0.4,0.061,0.05,0.20,1,6)
      }
      this.poly(gold[0],[x+dx-0.09,h+1.36,z+0.51],[x+dx+0.09,h+1.36,z+0.51],[x+dx,h+1.22,z+0.59])
    }
    const wave = sin(t*3.5) * 0.09
    this.poly(coral[0],[x-0.2,h+1.1,z+0.39],[x-0.78,h+0.98,z+0.4],
      [x-1.34,h+1.2+wave,z+0.4],[x-1.17,h+1.02+wave,z+0.4],[x-1.34,h+0.93+wave,z+0.4],
      [x-0.72,h+0.77,z+0.43],[x-0.18,h+0.94,z+0.43])
    if (!intro) {
      this.poly('#fffbdc',[x+0.46,h+0.62,z+0.27],[x+1.1,h+1.46,z+0.27],[x+0.66,h+0.61,z+0.27])
      this.solid(gold,x+0.55,h+0.57,z+0.29,0.19,0.09,0.1,1,5)
    }
    this.ctx.globalAlpha = 1
    function ice(i) { return i > 0 ? ivory[3] : ivory[0] }
  }

  guardian(b, t, index) {
    const {x,z} = b
    const h = 0.4 + sin(t * 3) * 0.18
    const color = b.flash ? '#ffffff' : b.mode === 'windup' ? '#ff6c49' : shrines[index].color
    for (const i of [-1,1]) {
      for (let j = 0; j <= index; j++) {
        const y = h+1.6-j*0.39
        this.poly(j%2 ? stone[0] : dark[0],[x,y,z],[x+i*2.1,y+0.6+0.32*cos(t*5),z],[x+i*1.2,y-0.42,z])
      }
      this.solid(gold,x+0.68*i,h+1.6,z,0.24,0.25,0.8,0,5)
    }
    this.solid(dark,x,h,z,0.35,0.35,1.7,2.8,7)
    this.solid(stone,x,h+1.7,z,1,1,0.43,0.55,7)
    this.gem(x,h+1.25,z+0.88,color,0.5)
  }

  draw(g, t, intro = false) {
    const {ctx: c, w, h} = this
    const p = g.player, valley = !g.stage
    const pitch = intro ? 0.28 : valley ? 0.86 : 1.06
    this.cosPitch = cos(pitch)
    this.sinPitch = sin(pitch)
    this.focal = h * (intro ? 1 : 1.08)
    this.cx = intro ? 0 : p.x * (valley ? 1 : 0.59)
    this.cz = intro ? 5 : valley ? p.z - 0.9 : p.z * 0.56
    this.dist = intro ? 7 : max(valley ? 14 : 17, min(25, 10.5 * h / w))
    this.cy = h * (intro ? 0.742 : valley ? 0.525 : 0.51)
    this.sky(t, valley)
    this.terrain(g)
    const objects = []
    const add = (x, z, draw, shadow = 0) => {
      const [px, py, k] = this.project(x, 0, z)
      if (px < -k*3 || px > w + k*3 || py < 0 || py > h + k*5) return
      if (shadow) this.ground('#15283e55', x, z, shadow, shadow*0.7)
      objects.push({z, draw, x})
    }
    if (valley) {
      for (let i = intro ? 22 : 0; i < 58; i++) {
        const x = i < 22 ? (i - 10.5) * 1.22 : (i % 2 ? -1 : 1) * (12.4 + hash(i))
        const z = i < 22 ? -14 + hash(i) : -12 + floor((i-22)/2) * 1.32
        const s = 0.7 + hash(161+i) * 1.1
        add(x,z,()=>this.tree(x,z,s,i%5===3),s)
      }
      if (intro) {
        // Trees frame the prologue regardless of the aspect ratio.
        const span = max(1.95, w * 3.35 / h)
        for (const dir of [-1,1]) {
          for (let i = 0; i < 4; i++) {
            const x = dir * (span + i*0.58 + sin(i) * 0.48)
            const z = 3.5 - i*1.74
            add(x,z,()=>this.tree(x,z,0.85+i*0.08,dir>0 && i===2),0.8)
          }
        }
      }
      for (let i = 0; i < 145; i++) {
        const x = (hash(i+212)-0.5)*24, z = hash(i+987)*22-12
        if (abs(x)<1.2 || abs(z+abs(x)/3) < 1.3) continue
        const size = 0.11 + 0.25*hash(i+9)
        add(x,z,()=>{
          this.poly('#36704e',[x-size,0,z],[x-size*1.5,size*1.6,z],[x,0,z],[x+size,size,z],[x+size,0,z])
          const [a,b,k] = this.project(x,size,z)
          this.circle(['#ffdd6d','#fff8cc','#fe8c52'][i%3],a,b,k*size*0.4)
        })
      }
      if (!intro) shrines.forEach(({x,z,color},i) => {
        add(x,z,()=>this.arch(x,z,color,t,!g.cleared[i]))
      })
      if (intro) {
        for (const i of [-1,1]) {
          const x = i * 4.2
          add(x,-9,()=>this.arch(x,-9,shrines[i+1].color,t,true))
        }
      } else {
        const {x,z} = beacon
        add(x,z,()=>{
          this.solid(stone,x,0,z,0.85,0.85,0.72,0.72)
          this.solid(gold,x,0.72,z,0.72,0.72,0.16)
          this.gem(x,1.53+sin(t*2)*0.1,z,g.cleared.every(Boolean)?beacon.color:'#8eada9',0.42)
        },0.98)
      }
    } else {
      const color = shrines[g.shrine].color
      for (const side of [-1,1]) {
        for (let i = 0; i < 5; i++) {
          const x = side*7.57, z = -7.5+i*3.75
          add(x,z,()=>{
            this.solid(stone,x,0,z,0.53,0.53,1.86,0.77,6)
            this.solid(gold,x,1.86,z,0.47,0.47,0.2)
            this.gem(x,2.72+0.15*sin(t*2+i),z,color,0.33)
          })
        }
      }
      g.tiles.forEach(tile=>{
        const {x,z,lit,order} = tile
        this.ground('#182c37',x,z,1.23,1.23,8)
        this.ground(lit ? color : '#45616b',x,z,1.05,1.05,8)
        this.outline(lit ? '#fffbca' : color,x,z,0.91,2)
        const [px,py,k] = this.project(x,0,z)
        if (lit) this.glow(color,px,py,k*1.6)
        c.fillStyle = lit ? '#173147' : '#fffed9'
        c.textAlign = 'center'
        c.textBaseline = 'middle'
        c.font = 'bold ' + max(15,k*0.8) + 'px system-ui'
        c.fillText(g.shrine===0 ? order : lit ? '◆' : '◇', px, py)
      })
    }
    if (g.boss && !g.delay) {
      const b = g.boss
      if (b.mode === 'windup') {
        this.ground('#f2434780',b.x,b.z,3.5,3.5,32)
        this.outline('#ff744e',b.x,b.z,3.5,3)
        this.outline('#ffdc90',b.x,b.z,3.5*(1-b.timer/0.86),3)
      }
      add(b.x,b.z,()=>this.guardian(b,t,g.shrine),1.12)
      for (const s of g.shots) {
        add(s.x,s.z,()=>{
          const [x,y,k] = this.project(s.x,0.52,s.z)
          this.circle('#ff553c',x,y,k*0.23)
          this.circle('#fff29d',x,y,k*0.13)
        })
      }
    }
    if (p.swing > 0.14) {
      const a = (0.41-p.swing) * tau / 0.27
      this.outline('#ffeca0',p.x,p.z,2.66,6,a,3.55)
      this.outline('#ffffff',p.x,p.z,2.48,2,a+0.55,3.24)
    }
    if (p.dash) this.ground('#fffde78c',p.x-p.ax,p.z-p.az,0.7)
    this.ground('#182e435e',p.x,p.z,0.76,0.39)
    objects.sort((a,b)=>a.z-b.z)
    for (const obj of objects) {
      // Keep the hero readable behind a foreground tree or portal.
      const close = !intro && obj.z > p.z && obj.z-p.z < 4.5 && abs(obj.x-p.x) < 1.86
      if (close && valley) c.globalAlpha = 0.43
      obj.draw()
      if (close) c.globalAlpha = 1
    }
    this.bird(p,t,intro)
    for (let i=0; i<38; i++) {
      const x = hash(88+i)*w + sin(t+i)*9
      const y = h*((hash(11+i)+1 - (t*0.02)%1)%1)
      const r = hash(i+133)*1.8+0.5
      c.globalAlpha = (0.58 + 0.41*sin(t*1.5+i)) * (intro ? 1 : 0.6)
      this.circle('#ffef98',x,y,r)
    }
    c.globalAlpha = 1
    if (!intro && valley) this.markers(g)
  }

  markers(g) {
    const {ctx:c,w,h} = this
    const targets = g.cleared.every(Boolean) ? [beacon] : shrines.filter((_,i)=>!g.cleared[i])
    const top = min(h * 0.32, w <= 680 && h > 500 ? 156 : 110)
    const bottom = max(top + 15, h - min(h * 0.28, 155))
    for (const s of targets) {
      const [px,py] = this.project(s.x,s===beacon ? 2.6 : 4.64,s.z)
      const full = w >= 740 && px > 80 && px < w - 80 && py >= top && py <= bottom
      c.font = 'bold 13px system-ui'
      c.textAlign = 'center'
      c.textBaseline = 'middle'
      const label = full ? s.name : s === beacon ? '★' : String(shrines.indexOf(s)+1)
      const a = full ? c.measureText(label).width*0.5+13 : 15
      const x = clamp(px,a+10,w-a-10)
      const y = clamp(py,top,bottom)
      const dx = px-x, dy = py-y
      const angle = Math.hypot(dx,dy)>3 ? Math.atan2(dy,dx) : Math.PI/2
      c.save()
      c.translate(x,y)
      c.rotate(angle)
      this.shape(s.color,[[6,-15],[24,0],[6,15]])
      c.restore()
      c.fillStyle = '#152936ed'
      c.beginPath()
      c.roundRect(x-a,y-14,2*a,28,14)
      c.fill()
      c.fillStyle = s.color
      c.fillText(label,x,y)
    }
  }
}
