import * as T from 'three'
import { moodUniforms, panorama, skyGLSL, sun } from './renderer'
import { rng, path } from './route'

export interface Block {
  x: number
  z: number
  w: number
  d: number
  h: number
  base: number
}
type Point = [number, number, number]
type Shape = [number, number][]
const random = rng(86)
const pick = <T>(a: T[]) => a[Math.floor(random() * a.length)]

function glassMap() {
  const c = document.createElement('canvas')
  c.width = c.height = 1024
  const ctx = c.getContext('2d')!
  ctx.fillStyle = '#0c0000'
  ctx.fillRect(0, 0, 1024, 1024)
  for (let y = 0; y < 64; y++) {
    let lit = 0,
      ref = 0,
      next = 0
    const floor = random() * 0.2
    for (let x = 0; x < 64; x++) {
      if (x >= next) {
        next = x + 1 + Math.floor(random() * 6)
        lit = random() < 0.165 ? random() * 0.82 + 0.17 : 0
        ref = random() * 0.25 + 0.53 + floor
      }
      const a = 16 * x,
        b = 16 * y
      const light = lit * (0.45 + random() * 0.55)
      ctx.fillStyle = `rgb(${(ref + random() * 0.14) * 219},${light * 195},${random() * 238})`
      ctx.fillRect(a + 1, b + 1, 15, 13)
      ctx.fillStyle = `rgb(${ref * 248},${light * 255},135)`
      ctx.fillRect(a + 1, b + 2, 14, 2)
      ctx.fillStyle = 'rgb(67,0,0)'
      ctx.fillRect(a + 1, b + 14, 15, 2)
      if (random() < 0.8) {
        ctx.fillStyle = `rgb(94,${light * 70},60)`
        ctx.fillRect(a + 8, b + 1, 1, 13)
      }
    }
  }
  const map = new T.CanvasTexture(c)
  map.wrapS = map.wrapT = T.RepeatWrapping
  map.anisotropy = 4
  return map
}

// In light-aligned coordinates the sun travels down a single column.
// Sweep building heights along the light vector to cache the boundary
// between sunlit air and shadow, including the long sunset shadows.
function sunsetShadows() {
  const size = 1024,
    spacing = 6
  const height = new Float32Array(size * size)
  for (const { x, z, w, d, h } of blocks) {
    const a = Math.ceil((z - d / 2) / spacing + size / 2),
      b = Math.floor((z + d / 2) / spacing + size / 2)
    const center = (x - (z * sun.x) / sun.z) / spacing + size / 2
    for (let j = a; j <= b; j++)
      for (let i = Math.ceil(center - w / (2 * spacing)); i <= center + w / (2 * spacing); i++) {
        const k = j * size + i
        height[k] = Math.max(height[k], h)
      }
  }
  const bytes = new Uint8Array(height.length)
  const fall = (spacing * sun.y) / -sun.z
  for (let j = 0; j < height.length; j++) {
    if (j >= size) height[j] = Math.max(height[j], height[j - size] - fall)
    bytes[j] = Math.round(height[j] / 2.5)
  }
  const texture = new T.DataTexture(bytes, size, size, T.RedFormat)
  texture.magFilter = texture.minFilter = T.LinearFilter
  texture.needsUpdate = true
  return texture
}

function architecture() {
  const shadow = { value: null as T.DataTexture | null }
  return new T.ShaderMaterial({
    side: T.DoubleSide,
    uniforms: {
      shadow,
      windows: { value: glassMap() },
      panorama: { value: panorama },
      sun: { value: sun },
      skyTint: moodUniforms.skyTint,
      fogBase: moodUniforms.fogBase,
      fogSun: moodUniforms.fogSun,
      sunLight: moodUniforms.sunLight,
      ambientLight: moodUniforms.ambientLight,
      hazeScale: moodUniforms.hazeScale,
      windowBoost: moodUniforms.windowBoost,
      wetness: moodUniforms.wetness,
      uTime: moodUniforms.uTime,
    },
    vertexShader: `
      attribute vec4 surface;
      varying vec3 P,N;
      varying vec4 tint;
      varying vec2 vUv;
      void main(){
        P=position;N=normal;tint=surface;vUv=uv;
        gl_Position=projectionMatrix*viewMatrix*vec4(P,1.);
      }`,
    fragmentShader: `
      varying vec3 P,N;
      varying vec4 tint;
      varying vec2 vUv;
      ${skyGLSL}
      uniform sampler2D windows,shadow;
      uniform vec3 fogBase, fogSun, sunLight, ambientLight;
      uniform float hazeScale, windowBoost, wetness, uTime;
      float scatter(vec3 segment){
        float light=0.;
        float jitter=fract(52.982*fract(dot(gl_FragCoord.xy,vec2(.06711,.00584))));
        for(int i=0;i<7;i++){
          vec3 p=cameraPosition+segment*((float(i)+jitter)/7.);
          vec2 uv=vec2(p.x-p.z*sun.x/sun.z,p.z)/6144.+.500488;
          float h=texture2D(shadow,uv).r*637.5;
          light+=smoothstep(h-19.,h+13.,p.y);
        }
        return light/7.;
      }
      void main(){
        vec3 look=P-cameraPosition;
        float dist=length(look);
        if(dist<7.85)discard;
        vec3 ray=look/dist;
        vec3 n=N*sign(dot(-ray,N));
        vec3 refl=reflect(ray,n);
        float sunlight=max(0.,dot(n,sun));
        float height=smoothstep(-65.,280.,P.y);
        float glint=pow(max(0.,dot(refl.xz/max(length(refl.xz),0.0001),normalize(sun.xz))),14.);
        vec3 body=tint.rgb;
        vec3 base=ambientLight*(.4+height*.6)*(.75+n.y*.5-n.x*.2);
        vec3 light=sunLight*(.34+height*1.32);
        vec3 c=body*(base+light*sunlight);
        if(tint.w>0.){
          vec3 room=texture2D(windows,vUv/64.).rgb;
          float facing=1.-abs(dot(n,ray));
          refl.y=abs(refl.y)*.7+.054;
          vec3 env=skySample(normalize(refl));
          vec3 glass=body*(.19+.15*n.x)+env*body*(.26+facing)*(1.41+wetness*.32);
          glass+=sunLight*glint*(.2+height*2.3)*(sunlight+.07);
          glass+=sunLight*0.65*pow(facing,6.);
          c=mix(c*.72,glass,room.r*min(1.,tint.w));
          c+=room.g*room.g*windowBoost*mix(vec3(2.15,.72,.18),vec3(.41,.74,1.),step(.63,room.b));
          if(tint.w>1.5){
            float band=fract(vUv.y);
            float aa=min(.23,fwidth(vUv.y)*.44);
            float bevel=1.-smoothstep(.08-aa,.08+aa,abs(band-.87));
            float aniso=pow(max(0.,1.-abs(dot(normalize(n+vec3(0.,0.35,0.)),ray))),4.)*(0.35+0.65*sunlight);
            vec3 steel=vec3(.62,.66,.74)*(base*1.95+light*(.1+sunlight*.86)+glint*.55+aniso*.42);
            c=mix(c,steel,bevel);
          }
        }
        if(tint.w<-.1){
          float pulse = tint.w < -3.5 ? (.72 + .28 * sin(uTime * 3.8 + P.x * .02)) : 1.0;
          c=body*(-tint.w)*pulse;
        }
        if(P.y<.1){
          vec2 grid=abs(fract(P.xz/82.+.5)-.5)*82.;
          float street=min(grid.x,grid.y);
          c=street<5.?vec3(.041,.047,.075):vec3(.014,.029,.035);
          float puddle=wetness*smoothstep(5.,0.,street)*(.35+.65*pow(1.-abs(ray.y),3.));
          c+=skySample(normalize(vec3(ray.x,abs(ray.y)+.12,ray.z)))*puddle*.38;
          c+=vec3(.78,.24,.04)*(1.-smoothstep(.15,.68,abs(street-4.1)))*(1.+wetness*.45);
          c+=vec3(.34,.19,.054)*step(.88,fract((P.x+P.z)/8.))*(1.-smoothstep(.1,.6,street));
        }
        float toward=pow(max(0.,dot(ray,sun)),5.);
        float haze=1.-exp(-dist*(.00038+.00082*(1.-height))*hazeScale);
        vec3 fog=mix(fogBase,fogSun,toward);
        float low=1.-smoothstep(-4.,174.,P.y);
        fog*=.57+height*.49;
        c=mix(c,fog,min(1.,haze*haze*1.08));
        c+=fogSun*0.27*toward*(.08+haze)*(.07+low*.78);
        c+=fogBase*0.18*haze;
        if(toward>.04){
          float volume=scatter(look);
          c*=1.-.18*toward*(1.-volume);
          c+=fogSun*0.32*volume*volume*toward*haze;
        }
        gl_FragColor=vec4(c,1.);
      }`,
  })
}

// Group static geometry by district for frustum culling and a single draw per district.
class Batch {
  p: number[] = []
  n: number[] = []
  st: number[] = []
  uv: number[] = []
  idx: number[] = []
  quad(a: Point, b: Point, c: Point, d: Point, t: number, style = 0, u = 0, v = 0, w = 1, h = 1) {
    const i = this.p.length / 3
    this.p.push(...a, ...b, ...c, ...d)
    const x = b[0] - a[0],
      y = b[1] - a[1],
      z = b[2] - a[2]
    const X = d[0] - a[0],
      Y = d[1] - a[1],
      Z = d[2] - a[2]
    const nx = y * Z - z * Y,
      ny = z * X - x * Z,
      nz = x * Y - y * X,
      L = Math.hypot(nx, ny, nz) || 1
    for (let j = 0; j < 4; j++) {
      this.n.push(nx / L, ny / L, nz / L)
      this.st.push((t >> 16) / 255, ((t >> 8) & 255) / 255, (t & 255) / 255, style)
    }
    this.uv.push(u, v, u + w, v, u + w, v + h, u, v + h)
    this.idx.push(i, i + 1, i + 2, i, i + 2, i + 3)
  }
  tier(
    x: number,
    z: number,
    y: number,
    h: number,
    s: Shape,
    t: number,
    style = 0,
    scale = 1,
    dx = 0,
    detail = 4,
  ) {
    const len = s.length
    let u = Math.abs(x * 0.21 + z * 0.46)
    for (let i = 0; i < len; i++) {
      const [a, b] = s[i],
        [c, d] = s[(i + 1) % len]
      const w = Math.hypot(a - c, b - d) / detail
      this.quad(
        [a + x, y, b + z],
        [c + x, y, d + z],
        [c * scale + x + dx, y + h, d * scale + z],
        [a * scale + x + dx, y + h, b * scale + z],
        t,
        style,
        u,
        y / detail,
        w,
        h / detail,
      )
      u += w
    }
    for (let i = 1; i < len - 1; i += 2) {
      const pt = (j: number): Point => [s[j % len][0] * scale + x + dx, y + h, s[j % len][1] * scale + z]
      this.quad(pt(0), pt(i), pt(i + 1), pt(i + 2), t, style < 0 ? style : 0)
    }
  }
  box(x: number, y: number, z: number, w: number, h: number, d: number, t: number, style = 0, detail = 4) {
    this.tier(x, z, y, h, rect(w, d), t, style, 1, 0, detail)
  }
  rod(a: Point, b: Point, r: number, t: number, style = 0) {
    const A = new T.Vector3(...a),
      B = new T.Vector3(...b),
      axis = B.clone().sub(A).normalize()
    const X = axis
      .clone()
      .cross(Math.abs(axis.y) > 0.98 ? new T.Vector3(1, 0, 0) : new T.Vector3(0, 1, 0))
      .normalize()
      .multiplyScalar(r)
    const Y = X.clone().cross(axis)
    const point = (p: T.Vector3, i: number): Point =>
      p
        .clone()
        .addScaledVector(X, i % 3 ? 1 : -1)
        .addScaledVector(Y, i < 2 ? -1 : 1)
        .toArray()
    for (let i = 0; i < 4; i++) {
      const j = (i + 1) % 4
      this.quad(point(A, i), point(A, j), point(B, j), point(B, i), t, style)
    }
  }
  flush(scene: T.Scene, mat: T.Material) {
    if (!this.idx.length) return
    const g = new T.BufferGeometry()
    g.setAttribute('position', new T.Float32BufferAttribute(this.p, 3))
    g.setAttribute('normal', new T.Float32BufferAttribute(this.n, 3))
    g.setAttribute('uv', new T.Float32BufferAttribute(this.uv, 2))
    g.setAttribute('surface', new T.Float32BufferAttribute(this.st, 4))
    g.setIndex(this.idx)
    const mesh = new T.Mesh(g, mat)
    mesh.updateMatrix()
    mesh.matrixAutoUpdate = false
    scene.add(mesh)
  }
}

const rect = (w: number, d: number): Shape => [
  [-w / 2, -d / 2],
  [w / 2, -d / 2],
  [w / 2, d / 2],
  [-w / 2, d / 2],
]
function radial(r: number, n = 16, scallop = 1): Shape {
  return Array.from({ length: n }, (_, i) => {
    const a = (i / n) * Math.PI * 2,
      radius = r * (i % 2 ? scallop : 1)
    return [Math.sin(a) * radius, Math.cos(a) * radius]
  })
}
const silver = 0xadc4df,
  steel = 0x536585,
  blue = 0x183153,
  warm = 0xffb348
const blocks: Block[] = []
function footprint(x: number, z: number, w: number, d: number, h: number, base = 0) {
  blocks.push({ x, z, w, d, h, base })
}

function landmarks(g: Batch) {
  // Eight-pointed floor plan, fluted curtain walls, stainless setbacks and spires.
  const Z = -696
  for (const x of [219, 337]) {
    footprint(x, Z, 68, 68, 377)
    const flute = (r: number) => radial(r, 32, 0.88)
    for (const [y, h, r] of [
      [0, 95, 42],
      [95, 72, 39],
      [167, 76, 35],
      [243, 52, 31],
      [295, 38, 27],
      [333, 29, 23],
      [362, 15, 19],
    ]) {
      g.tier(x, Z, y, h, flute(r), 0x34547b, 2)
      g.tier(x, Z, y + h - 4, 4, flute(r + 1), silver)
      g.tier(x, Z, y + h - 7, 1, flute(r + 0.5), steel)
      g.tier(x, Z, y + h - 4.4, 0.5, flute(r + 1), warm, -1.6)
      const side = x + (x === 219 ? -1 : 1) * r * 0.74
      if (y < 295) {
        g.tier(side, Z + 16, y, h, radial(r * 0.45), 0x304564, 2)
        g.tier(side, Z + 16, y + h - 3, 3, radial(r * 0.46), silver)
      }
      for (let i = 0; i < 16; i++) {
        const a = (i * Math.PI) / 8,
          X = x + Math.sin(a) * r * 0.99,
          z = Z + Math.cos(a) * r * 0.99
        g.box(X, y, z, 0.78, h, 0.78, silver)
      }
    }
    for (let j = 0; j < 9; j++) {
      const r = 17 - j * 1.43,
        y = 377 + j * 3.6
      g.tier(x, Z, y, 3.7, radial(r), steel, 0, 0.9)
      g.tier(x, Z, y, 1.05, radial(r + 0.8), silver)
    }
    for (const [y, h, r, s] of [
      [407, 12, 4, 0.8],
      [419, 3, 4, 0.67],
      [422, 13, 2.25, 0.72],
      [435, 17, 1.24, 0.32],
    ]) {
      g.tier(x, Z, y, h, radial(r, 10), silver, 0, s)
    }
    g.box(x, 451, Z, 1.55, 1.55, 1.55, 0xff2411, -5)
    for (const k of [-1, 1]) {
      g.rod([x, 112, Z + 5 * k], [278, 167, Z + 5 * k], 1.3, silver)
      g.rod([x, 129, Z + 5 * k], [278, 167, Z + 5 * k], 0.57, steel)
    }
  }
  footprint(278, Z, 65, 13, 181, 166)
  g.box(278, 166, Z, 118, 15, 12, blue, 2)
  for (const h of [166, 173, 181]) g.box(278, h, Z, 118, 1.6, 14, silver)
  for (let i = 0; i < 8; i++) g.box(243 + i * 10, 166, Z + 6.1, 0.75, 16, 1, silver)
  g.box(278, 24, Z, 219, 48, 88, steel, 2)

  // Menara Kuala Lumpur
  const x = -72,
    z = -879
  footprint(x, z, 28, 28, 330)
  for (const [y, h, r, s, t, m] of [
    [0, 260, 13, 0.64, silver, 0],
    [258, 14, 10, 2, steel, 0],
    [272, 11, 20, 1.5, silver, 0],
    [283, 5, 30, 1.1, silver, 0],
    [288, 19, 34, 0.97, blue, 2],
    [306, 5, 34, 1, silver, 0],
    [311, 9, 32, 0.69, blue, 2],
    [320, 8, 23, 0.51, silver, 0],
    [328, 34, 7, 0.6, steel, 0],
    [361, 30, 3.7, 0.68, silver, 0],
    [391, 30, 1.65, 0.39, silver, 0],
  ])
    g.tier(x, z, y, h, radial(r, 24), t, m, s)
  for (const h of [289, 305, 312, 320, 345, 359])
    g.tier(x, z, h, 1.25, radial(h < 320 ? 34.4 : h > 320 ? 9 : 28, 24), warm, -2)
  for (let y = 365; y < 421; y += 12) g.box(x, y, z, y < 395 ? 5 : 2, 5, 4, 0xb92320)
  g.box(x, 420, z, 2, 2, 2, 0xff2200, -5)
  // Merdeka 118, cut planes and offset needle.
  const mx = 820,
    mz = -1210
  footprint(mx, mz, 80, 80, 518)
  const rings: Point[][] = []
  for (const [y, r, dx] of [
    [0, 54, 0],
    [206, 55, -2],
    [360, 52, 0],
    [464, 44, 4],
    [508, 27, 16],
    [533, 8, 30],
  ]) {
    const ring = radial(r, 7)
    rings.push(ring.map(([a, b], i) => [mx + a + dx, y + (y === 464 ? 22 * Math.sin(i * 1.8) : 0), mz + b]))
  }
  for (let l = 0; l < rings.length - 1; l++)
    for (let i = 0; i < 7; i++) {
      const j = (i + 1) % 7,
        a = rings[l][i],
        b = rings[l][j],
        c = rings[l + 1][j],
        d = rings[l + 1][i]
      g.quad(a, b, c, d, pick([0x203b68, 0x345581, 0x132750]), 1, 0, 0, 12, (d[1] - a[1]) / 4)
      g.rod(a, d, 0.86, silver)
      if (l > 0) g.rod(i % 2 ? a : b, i % 2 ? c : d, 0.88, silver)
    }
  g.tier(mx + 30, mz, 530, 149, radial(6, 8), silver, 0, 0.08)
  g.box(mx + 30, 677, mz, 2, 2, 2, 0xff1500, -4)
  // TRX Exchange 106
  const tx = -511,
    tz = -917
  footprint(tx, tz, 86, 86, 454)
  g.box(tx, 0, tz, 85, 405, 85, 0x223e66, 1)
  for (let i = 0; i <= 14; i++) g.box(tx - 42 + 6 * i, 0, tz + 42, 0.69, 405, 1, steel)
  g.box(tx, 405, tz, 85, 49, 85, silver, 2)
  for (let i = 0; i < 5; i++) {
    const xx = tx - 42.5 + i * 17
    g.rod([xx, 405, tz + 43], [xx + 17, 454, tz + 43], 1.23, silver)
    g.rod([xx, 454, tz + 43], [xx + 17, 405, tz + 43], 1.23, silver)
  }
}

function office(g: Batch, x: number, z: number, h: number, w: number, d: number, near: boolean) {
  if (h > 36) footprint(x, z, w, d, h + 3)
  const hue = pick([0x152442, 0x312842, 0x1e2d4d, 0x152443, 0x233353, 0x2a4367, 0x403e57, 0x101d35, 0x23273b])
  const trim = pick([0x677187, 0x283453, 0x2c364d, 0x151f38, 0x8391a6])
  const type = Math.floor(random() * 8)
  if (type === 6 && near) {
    g.tier(
      x,
      z,
      0,
      h,
      radial(w * 0.5, 12).map(([a, b]) => [a, (b * d) / w]),
      hue,
      2,
    )
    g.tier(
      x,
      z,
      h,
      3,
      radial(w * 0.45, 12).map(([a, b]) => [a, (b * d) / w]),
      trim,
    )
  } else {
    g.box(x, 0, z, w, h, d, hue, (type % 2) + 1, 3.2 + random())
    if (!near) return
    g.box(x, h, z, w + 1, 1.4, d + 1, trim)
    if (h > 110) {
      if (type === 0 || type === 3) {
        for (let j = 0; j <= 6; j++) {
          for (const side of [-1, 1])
            g.box(x - w * 0.5 + (j * w) / 6, 0, z + side * d * 0.5, 1.4, h + 3, 1.4, trim)
        }
      } else if (type === 2 || type === 5) {
        for (let j = 20; j < h; j += 21) g.box(x, j, z, w + 1.35, 1.2, d + 1.35, trim)
      } else {
        g.box(x + w * 0.36, 0, z, w * 0.14, h + 7, d + 3, trim)
      }
      if (random() < 0.35) {
        g.box(x, h - 3, z, w + 1, 0.92, d + 1, pick([warm, 0xff511c, 0x48cdff]), -1.8)
      }
    }
  }
  if (!near) return
  g.box(x, h + 1, z, w * 0.54, h * 0.045, d * 0.54, trim)
  if (h > 88) {
    for (let i = 0; i < 4; i++) {
      const a = x + (random() - 0.5) * w * 0.7,
        b = z + (random() - 0.5) * d * 0.7
      g.box(a, h + 1, b, 4, random() * 5 + 3, 5, 0x28364b)
    }
    if (random() < 0.5) {
      const ht = 9 + random() * 24
      g.box(x, h, z, 0.75, ht, 0.75, steel)
      g.box(x, h + ht, z, 0.91, 0.91, 0.91, 0xff1911, -4)
    }
  }
}

function roads(g: Batch) {
  const coords = (z: number, k: number) =>
    k === 0 ? 45 + 64 * Math.sin(0.004 * z + 0.2) : k * 570 + 87 * Math.sin(0.004 * z)
  for (const k of [-1, 0, 1]) {
    for (let i = -80; i < 80; i++) {
      const z = i * 27,
        x = coords(z, k),
        X = coords(z + 27, k)
      function strip(a: number, b: number, y: number, h: number, t: number, m = 0) {
        g.quad([x + a, y, z], [x + b, y + h, z], [X + b, y + h, z + 27], [X + a, y, z + 27], t, m)
      }
      for (const sign of [-1, 1]) {
        strip(sign * 1, sign * 13, 33, 0, 0x28314a)
        strip(sign * 13, sign * 13, 29, 5, steel)
        strip(sign * 12.6, sign * 13, 34, 0, warm, -0.87)
        strip(sign * 1, sign * 1.32, 33.2, 0, silver)
        for (let j = 0; j < 3; j++) {
          const a = (3.2 + j * 3.75) * sign,
            l = random() * 0.87,
            u = x + (X - x) * l + a,
            v = z + l * 27
          const f = random() * 0.32 + 0.05
          g.quad(
            [u, 33.5, v],
            [u + 0.92, 33.5, v],
            [u + 0.92 + (X - x) * f, 33.5, v + 27 * f],
            [u + (X - x) * f, 33.5, v + 27 * f],
            sign < 0 ? 0xff2709 : 0xffce76,
            -3.5,
          )
        }
      }
      if (i % 2 === 0) g.box(x, 0, z, 11, 33, 5, 0x293047)
    }
  }
}

export function buildCity(scene: T.Scene) {
  const mat = architecture(),
    main = new Batch()
  landmarks(main)
  const special = blocks.slice()
  roads(main)
  main.box(0, -8, 0, 9900, 8, 9900, 0x151728)
  const fixed = [
    [-142, -134, 228, 68, 75],
    [-187, -313, 262, 73, 80],
    [-90, -362, 159, 48, 68],
    [212, -194, 258, 52, 55],
    [285, -340, 204, 67, 72],
    [365, -413, 183, 48, 52],
    [446, -519, 211, 69, 68],
    [116, -619, 176, 53, 54],
    [-326, -482, 197, 60, 68],
  ]
  fixed.forEach(([x, z, h, w, d]) => office(main, x, z, h, w, d, true))
  main.flush(scene, mat)
  for (let a = -5; a < 5; a++)
    for (let b = -5; b < 5; b++) {
      const g = new Batch()
      for (let i = 0; i < 7; i++)
        for (let j = 0; j < 7; j++) {
          const x = (a * 7 + i + 0.32 + random() * 0.36) * 82
          const z = (b * 7 + j + 0.32 + random() * 0.36) * 82
          const range = Math.hypot(x, z)
          if (range > 2960 || range < 120) continue
          if (
            fixed.some(([px, pz, , w, d]) => Math.abs(x - px) < w / 2 + 28 && Math.abs(z - pz) < d / 2 + 28)
          )
            continue
          if (special.some((o) => Math.abs(o.x - x) < o.w / 2 + 42 && Math.abs(o.z - z) < o.d / 2 + 42))
            continue
          if (
            [
              45 + 64 * Math.sin(0.004 * z + 0.2),
              570 + 87 * Math.sin(0.004 * z),
              -570 + 87 * Math.sin(0.004 * z),
            ].some((l) => Math.abs(x - l) < 33)
          )
            continue
          const near = range < 1500
          let h = (27 + random() ** 2.5 * (near ? 215 : 146)) * (range > 2000 ? 0.76 : 1)
          if (near) {
            if (Math.abs(x) < 145 && z < 0 && z > -850) h *= 0.61
            if (z < 0 && z > -1200 && x > 0 && x / -z < 0.96) h *= 0.65
            let best = 99999
            for (const p of path) {
              const d = (p.x - x) ** 2 + (p.z - z) ** 2
              if (d < best) {
                if (d < 66 ** 2) h = Math.min(h, p.y - 65)
                best = d
              }
            }
            if (
              best > 95 ** 2 &&
              best < 225 ** 2 &&
              random() < 0.17 &&
              (z > 0 || x < -260 || x > 475 || z < -950)
            )
              h += 96
          }
          office(g, x, z, h, 28 + random() * 33, 28 + random() * 33, near)
          if (near) g.box(x, 0, z, 69, 9 + random() * 15, 68, 0x1c2540, 1)
        }
      g.flush(scene, mat)
    }
  mat.uniforms.shadow.value = sunsetShadows()
  buildSkyRelics(scene)
  return blocks
}

export const skyRelics = {
  myvi: new T.Group(),
  myviBeams: [] as T.Mesh[],
  kites: [] as T.Group[],
}

function buildSkyRelics(scene: T.Scene) {
  // Flying Perodua Myvi ("King of the Road") cruising above KLCC expressway
  const myvi = skyRelics.myvi
  const bodyMat = new T.MeshBasicMaterial({ color: new T.Color(1.45, 1.48, 1.62) })
  const glassMat = new T.MeshBasicMaterial({ color: new T.Color(0.15, 0.3, 0.55) })
  const beamMat = new T.MeshBasicMaterial({ color: new T.Color(3.6, 4.4, 5.2), transparent: true, opacity: 0.9 })
  const tailMat = new T.MeshBasicMaterial({ color: new T.Color(4.5, 0.25, 0.15) })
  const chassis = new T.Mesh(new T.BoxGeometry(5.2, 2.2, 10.6), bodyMat)
  myvi.add(chassis)
  const cabin = new T.Mesh(new T.BoxGeometry(4.4, 1.9, 5.6), glassMat)
  cabin.position.set(0, 1.85, 0.4)
  myvi.add(cabin)
  const roof = new T.Mesh(new T.BoxGeometry(4.3, 0.3, 5.2), bodyMat)
  roof.position.set(0, 2.85, 0.4)
  myvi.add(roof)
  for (const s of [-1, 1]) {
    const hl = new T.Mesh(new T.BoxGeometry(1.1, 0.55, 0.4), beamMat)
    hl.position.set(s * 1.75, 0.15, -5.35)
    myvi.add(hl)
    const cone = new T.Mesh(new T.ConeGeometry(2.8, 22, 8, 1, true), new T.MeshBasicMaterial({ color: new T.Color(1.6, 2.4, 3.2), transparent: true, opacity: 0.22, blending: T.AdditiveBlending, depthWrite: false, side: T.DoubleSide }))
    cone.rotation.x = Math.PI / 2
    cone.position.set(s * 1.75, 0.15, -16.4)
    myvi.add(cone)
    skyRelics.myviBeams.push(cone)
    const tl = new T.Mesh(new T.BoxGeometry(1.1, 0.55, 0.4), tailMat)
    tl.position.set(s * 1.75, 0.15, 5.35)
    myvi.add(tl)
  }
  myvi.position.set(45, 165, -240)
  scene.add(myvi)

  // Ceremonial Golden Wau Bulan Kites gliding above Petronas KLCC
  const wauGold = new T.MeshBasicMaterial({ color: new T.Color(3.6, 2.1, 0.28), side: T.DoubleSide })
  const wauCrimson = new T.MeshBasicMaterial({ color: new T.Color(2.9, 0.22, 0.28), side: T.DoubleSide })
  for (let i = 0; i < 2; i++) {
    const k = new T.Group()
    const wing = new T.Mesh(new T.BoxGeometry(16, 0.35, 5.2), wauCrimson)
    wing.position.set(0, 0, -2)
    k.add(wing)
    const moon = new T.Mesh(new T.TorusGeometry(5.6, 0.95, 6, 18, Math.PI * 1.15), wauGold)
    moon.rotation.x = Math.PI / 2
    moon.position.set(0, 0, 4.5)
    k.add(moon)
    k.position.set(278, 330 + i * 38, -696)
    scene.add(k)
    skyRelics.kites.push(k)
  }
}

export function updateSkyRelics(t: number) {
  // Myvi cruises along a scenic loop over the Golden Triangle expressway
  const ma = t * 0.16
  const mx = 55 + Math.sin(ma) * 195
  const mz = -340 - Math.cos(ma) * 260
  const my = 165 + Math.sin(t * 0.9) * 12
  skyRelics.myvi.position.set(mx, my, mz)
  skyRelics.myvi.rotation.set(0, -ma - Math.PI / 2, Math.cos(ma) * 0.14)
  // High-beam flash!
  const flash = Math.sin(t * 11) > 0.72 ? 0.42 : 0.16
  for (let i = 0; i < skyRelics.myviBeams.length; i++) {
    ;(skyRelics.myviBeams[i].material as T.MeshBasicMaterial).opacity = flash
  }
  for (let i = 0; i < skyRelics.kites.length; i++) {
    const ka = t * (0.24 + i * 0.06) + i * Math.PI
    const r = 135 + i * 48
    skyRelics.kites[i].position.set(278 + Math.sin(ka) * r, 335 + i * 42 + Math.sin(t * 1.1 + i) * 14, -696 + Math.cos(ka) * r)
    skyRelics.kites[i].rotation.set(0.22, ka + Math.PI / 2, Math.sin(t * 1.4 + i) * 0.25)
  }
}
