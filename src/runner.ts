import * as T from 'three'
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js'
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js'
import { rng } from './route'

type P = [number, number, number]
const v = (p: P) => new T.Vector3(...p)
const up = new T.Vector3(0, 1, 0)
const gold = 0xf3a32e,
  orange = 0xe8760c,
  ink = 0x0d1020,
  slate = 0x242e48,
  cloth = 0x171d32,
  steel = 0x536480,
  carbon = 0x090b16
const red = 0xc70b19,
  bright = 0x20e9ff
const armor = new T.ShaderMaterial({
  side: T.DoubleSide,
  vertexShader: `
    attribute vec4 paint;
    varying vec4 color;
    varying vec3 N,D;
    void main(){
      N=normalize(mat3(modelMatrix)*normal);
      vec4 world=modelMatrix*vec4(position,1.);
      D=cameraPosition-world.xyz;
      color=paint;
      gl_Position=projectionMatrix*viewMatrix*world;
    }`,
  fragmentShader: `
    varying vec4 color;
    varying vec3 N,D;
    void main(){
      vec3 n=normalize(N);
      vec3 eye=normalize(D);
      vec3 L=normalize(vec3(-.55,.46,-.77));
      float rim=pow(max(0.,1.-abs(dot(eye,n))),3.);
      float mainLight=max(dot(n,L),0.);
      float bounce=max(0.,dot(n,normalize(vec3(.69,-.65,.3))));
      vec3 c=color.rgb;
      vec3 light=vec3(.61,.67,1.)*(.44+.3*n.y)+vec3(2.,1.08,.37)*mainLight+vec3(.15,.64,1.)*bounce*.75;
      vec3 spec=vec3(.42,.58,1.)*pow(max(dot(reflect(-eye,n),vec3(.1,.99,0.)),0.),13.)*.22;
      c=c*light+spec*color.a;
      c+=rim*vec3(1.,.49,.09)*smoothstep(-.18,.5,dot(n,L))*(.63+color.a);
      c+=rim*vec3(.074,.32,.6)*bounce;
      if(color.a<0.)c=color.rgb*(-color.a);
      gl_FragColor=vec4(c,1.);
    }`,
})

class Kit {
  parts: T.BufferGeometry[] = []
  add(geo: T.BufferGeometry, p: P, c: number, finish = 1, rot?: P | T.Quaternion) {
    if (geo.index) geo = geo.toNonIndexed()
    geo.deleteAttribute('uv')
    if (rot)
      geo.applyQuaternion(
        rot instanceof T.Quaternion ? rot : new T.Quaternion().setFromEuler(new T.Euler(...rot)),
      )
    geo.translate(...p)
    const k = new T.Color(c),
      colors = []
    for (let i = 0; i < geo.attributes.position.count; i++) colors.push(k.r, k.g, k.b, finish)
    geo.setAttribute('paint', new T.Float32BufferAttribute(colors, 4))
    this.parts.push(geo)
  }
  ball(p: P, size: P, c: number, finish = 0.35, rot?: P) {
    this.add(new T.SphereGeometry(1, 14, 10).scale(...size), p, c, finish, rot)
  }
  box(p: P, size: P, c: number, rot?: P, finish = 1) {
    this.add(new RoundedBoxGeometry(...size, 1, Math.min(...size) * 0.18), p, c, finish, rot)
  }
  tube(a: P, b: P, r: number, s: number, c: number, finish = 1, sides = 10) {
    const axis = v(b).sub(v(a))
    const len = axis.length()
    this.add(
      new T.CylinderGeometry(s, r, len, sides),
      v(a).lerp(v(b), 0.5).toArray(),
      c,
      finish,
      new T.Quaternion().setFromUnitVectors(up, axis.normalize()),
    )
  }
  segment(a: P, b: P, steps: number[][]) {
    for (const [i, j, r, s, c, f] of steps)
      this.tube(v(a).lerp(v(b), i).toArray(), v(a).lerp(v(b), j).toArray(), r, s, c, f)
  }
  mesh() {
    return new T.Mesh(mergeGeometries(this.parts), armor)
  }
}

function body() {
  const b = new Kit()
  const rand = rng(193)
  // Flight suit and layered cuirass
  b.ball([0, 0.026, 0.014], [0.239, 0.171, 0.16], cloth)
  b.segment(
    [0, 0, 0],
    [0, 0.63, -0.21],
    [
      [0.03, 0.48, 0.159, 0.19, ink],
      [0.28, 0.34, 0.18, 0.186, steel],
      [0.37, 0.47, 0.187, 0.2, slate],
      [0.48, 0.83, 0.206, 0.26, cloth],
      [0.82, 1, 0.26, 0.154, slate],
    ],
  )
  for (const side of [-1, 1]) {
    const s = side
    b.box([s * 0.127, 0.424, 0.037], [0.196, 0.34, 0.102], slate, [-0.32, 0.11 * s, -s * 0.19])
    b.box([s * 0.163, 0.415, 0.095], [0.064, 0.423, 0.047], ink, [-0.32, 0.16 * s, -s * 0.29])
    b.box([s * 0.194, 0.517, 0.068], [0.07, 0.071, 0.051], gold, [-0.32, 0.16 * s, -s * 0.29])
    b.box([s * 0.12, 0.23, 0.127], [0.108, 0.07, 0.06], steel, [-0.2, 0, 0])
    b.box([s * 0.095, 0.47, 0.108], [0.17, 0.037, 0.023], gold, [-0.35, 0, s * 0.55])
    b.box([s * 0.084, 0.399, 0.128], [0.106, 0.023, 0.023], orange, [-0.35, 0, s * 0.58])
    b.box([s * 0.16, 0.085, 0.06], [0.109, 0.129, 0.17], carbon, [0, s * 0.29, 0])
    b.box([s * 0.16, 0.095, 0.15], [0.106, 0.062, 0.03], steel, [0, s * 0.29, 0])
  }
  b.box([0, 0.424, 0.079], [0.189, 0.315, 0.086], ink, [-0.32, 0, 0])
  b.box([0, 0.435, 0.132], [0.105, 0.105, 0.018], gold, [-0.32, 0, 0.7854])
  b.box([0, 0.435, 0.143], [0.064, 0.064, 0.019], carbon, [-0.32, 0, 0.7854])
  b.box([0, 0.435, 0.155], [0.031, 0.031, 0.019], bright, [-0.32, 0, 0.7854], -3)
  b.tube([0, 0.607, -0.205], [0, 0.805, -0.273], 0.113, 0.111, 0x9d4e32)
  b.tube([0, 0.033, 0], [0, 0.124, -0.017], 0.228, 0.207, carbon)
  b.box([0, 0.069, 0.191], [0.235, 0.098, 0.048], steel)
  b.box([0, 0.069, 0.216], [0.169, 0.067, 0.016], ink)
  for (let j = -1; j < 2; j++) b.box([0.043 * j, 0.068, 0.228], [0.022, 0.044, 0.012], gold)
  // Head, comms and wind-swept hair
  b.ball([0, 0.817, -0.27], [0.169, 0.198, 0.163], 0xa5522f)
  b.ball([0, 0.874, -0.256], [0.184, 0.184, 0.193], carbon)
  b.ball([0, 0.807, -0.207], [0.18, 0.125, 0.162], ink)
  for (const s of [-1, 1]) {
    b.ball([0.164 * s, 0.807, -0.253], [0.041, 0.061, 0.048], 0xb06743)
    b.box([0.168 * s, 0.853, -0.272], [0.034, 0.057, 0.164], ink, [0.2, 0, 0])
    b.box([0.185 * s, 0.862, -0.311], [0.012, 0.021, 0.115], gold, [0.2, 0, 0])
    b.tube([0.154 * s, 0.823, -0.25], [0.196 * s, 0.823, -0.248], 0.058, 0.055, slate)
    b.tube([0.192 * s, 0.823, -0.25], [0.2 * s, 0.823, -0.248], 0.044, 0.04, gold)
    b.tube([0.2 * s, 0.823, -0.25], [0.202 * s, 0.823, -0.248], 0.032, 0.029, ink)
  }
  for (let i = 0; i < 72; i++) {
    const angle = rand() * 2 * Math.PI,
      el = rand() * 2.23
    const sx = Math.cos(angle) * Math.sin(el),
      sz = Math.sin(angle) * Math.sin(el),
      sy = Math.cos(el)
    const a: P = [sx * 0.145, 0.89 + sy * 0.155, -0.255 + sz * 0.15]
    const mid: P = [a[0] * 1.14 - 0.019, a[1] + sy * 0.044, a[2] + sz * 0.034 + 0.043]
    const end: P = [
      a[0] * 1.27 - 0.09 * rand(),
      a[1] + sy * (0.043 + 0.065 * rand()) + 0.052 * rand() - 0.035,
      a[2] + 0.09 + rand() * 0.13,
    ]
    const c = [0x0b0c1b, 0x11152a, 0x151628, 0x211929][i % 4]
    b.tube(a, mid, 0.048, 0.041, c, 0.13, 5)
    b.tube(mid, end, 0.043, 0.001, c, 0.09, 5)
  }
  for (let j = 0; j < 4; j++) {
    const t = new T.TorusGeometry(0.171 + 0.014 * j, 0.056 - j * 0.004, 7, 21)
    b.add(t, [0, 0.712 - j * 0.031, -0.214 + j * 0.011], [0xfd1315, red, 0x9b0616, red][j], 0.09, [
      1.27 + j * 0.07,
      0.089,
      j * 0.08,
    ])
  }
  b.ball([-0.145, 0.662, -0.078], [0.091, 0.091, 0.082], red)
  return b.mesh()
}

function arm(s: number) {
  const b = new Kit()
  const elbow: P = [s * 0.319, -0.115, 0.018],
    wrist: P = [s * 0.65, 0.02, -0.11]
  b.ball([0, 0, 0], [0.139, 0.136, 0.142], cloth)
  b.segment([0, 0, 0], elbow, [
    [0, 0.94, 0.115, 0.08, cloth, 0.2],
    [0.1, 0.46, 0.135, 0.119, slate],
    [0.35, 0.43, 0.133, 0.128, gold],
    [0.46, 0.53, 0.113, 0.11, ink],
    [0.67, 0.75, 0.099, 0.094, 0x7b3d27],
    [0.87, 0.93, 0.09, 0.09, steel],
  ])
  b.box([s * 0.082, 0.048, 0.01], [0.19, 0.096, 0.244], slate, [0, 0, -0.24 * s])
  b.box([s * 0.151, 0.044, 0.01], [0.048, 0.101, 0.247], gold, [0, 0, -0.24 * s])
  b.ball(elbow, [0.088, 0.089, 0.093], ink)
  b.segment(elbow, wrist, [
    [0, 0.94, 0.072, 0.065, cloth],
    [0.12, 0.22, 0.099, 0.105, steel],
    [0.22, 0.68, 0.107, 0.09, slate],
    [0.38, 0.43, 0.106, 0.109, gold],
    [0.68, 0.76, 0.091, 0.089, carbon],
    [0.76, 0.85, 0.088, 0.077, gold],
    [0.85, 1, 0.066, 0.062, carbon],
  ])
  b.box([0.49 * s, -0.03, 0.047], [0.205, 0.074, 0.068], ink, [0, 0.29 * s, 0.36 * s])
  b.box([0.49 * s, -0.017, 0.079], [0.119, 0.02, 0.01], bright, [0, 0.29 * s, 0.36 * s], -1.7)
  b.ball(wrist, [0.094, 0.082, 0.078], ink)
  for (let i = 0; i < 4; i++) {
    b.box([(0.653 + i * 0.017) * s, -0.011 + i * 0.017, -0.069], [0.073, 0.032, 0.046], cloth, [
      0,
      0,
      0.55 * s,
    ])
  }
  return b.mesh()
}

function leg(s: number) {
  const b = new Kit()
  const knee: P = [s * 0.147, -0.432, -0.111],
    foot: P = [s * 0.193, -0.84, 0.201]
  b.ball([0, 0, 0], [0.131, 0.147, 0.134], cloth)
  b.segment([0, 0, 0], knee, [
    [0, 0.96, 0.128, 0.092, cloth, 0.21],
    [0.21, 0.31, 0.131, 0.124, ink],
    [0.31, 0.35, 0.124, 0.124, orange],
    [0.55, 0.68, 0.114, 0.119, carbon],
    [0.73, 0.94, 0.104, 0.11, slate],
  ])
  b.ball(knee, [0.111, 0.11, 0.114], carbon)
  b.box([s * 0.158, -0.395, -0.181], [0.175, 0.2, 0.13], slate, [0.46, 0, 0.25 * s])
  b.segment(knee, foot, [
    [0, 1, 0.091, 0.07, ink],
    [0.085, 0.155, 0.108, 0.109, gold],
    [0.156, 0.58, 0.113, 0.089, slate],
    [0.58, 0.66, 0.09, 0.089, carbon],
    [0.66, 0.89, 0.088, 0.071, slate],
    [0.89, 0.96, 0.079, 0.077, steel],
  ])
  b.box([s * 0.19, -0.864, 0.13], [0.174, 0.182, 0.306], carbon, [0.7, -0.08 * s, 0])
  b.box([s * 0.19, -0.921, 0.172], [0.183, 0.063, 0.35], slate, [0.7, -0.08 * s, 0])
  b.box([s * 0.19, -0.942, 0.196], [0.16, 0.039, 0.318], carbon, [0.7, -0.08 * s, 0])
  for (let i = 0; i < 5; i++)
    b.box(
      [s * 0.19, -0.968 - 0.03 * i, 0.161 + 0.034 * i],
      [0.136, 0.034, 0.02],
      i === 3 ? orange : slate,
      [0.7, 0, 0],
    )
  return b.mesh()
}
function turbine(s: number) {
  const b = new Kit()
  b.box([0, 0, 0], [0.178, 0.268, 0.347], ink)
  b.box([0, 0.09, 0.013], [0.187, 0.129, 0.38], steel)
  b.box([0, 0.095, 0.02], [0.19, 0.14, 0.23], slate)
  b.box([0.09 * s, 0.008, 0], [0.038, 0.221, 0.309], slate)
  for (let j = 0; j < 3; j++)
    b.box([0.111 * s, 0.04, -0.074 + j * 0.07], [0.012, 0.072, 0.029], gold, [0.37, 0, 0])
  const start: P = [0, 0.126, -0.174],
    end: P = [0, -0.164, 0.273]
  b.segment(start, end, [
    [0, 0.7, 0.091, 0.122, slate],
    [0.29, 0.39, 0.105, 0.119, gold],
    [0.39, 0.66, 0.12, 0.126, ink],
    [0.67, 0.73, 0.133, 0.13, steel],
    [0.73, 0.85, 0.117, 0.107, carbon],
    [0.85, 0.91, 0.119, 0.129, gold],
    [0.91, 0.98, 0.13, 0.13, slate],
    [0.98, 1, 0.108, 0.101, bright, -4],
    [1, 1.04, 0.078, 0.057, 0xffffff, -7],
  ])
  return b.mesh()
}

function fabric() {
  const c = document.createElement('canvas')
  c.width = 1024
  c.height = 128
  const ct = c.getContext('2d')!
  ct.fillStyle = '#ed0c23'
  ct.fillRect(0, 0, 1024, 128)
  ct.fillStyle = '#ffbd38'
  for (let i = 0; i < 2; i++) {
    ct.fillRect(0, 5 + i * 116, 1024, 3)
    for (let x = 0; x < 1040; x += 21) {
      const y = 12 + i * 104
      ct.beginPath()
      ct.moveTo(x - 5, y)
      ct.lineTo(x, y - 4)
      ct.lineTo(x + 5, y)
      ct.lineTo(x, y + 4)
      ct.fill()
    }
  }
  function lozenge(x: number, y: number, w: number, h: number) {
    ct.beginPath()
    ct.moveTo(x - w, y)
    ct.lineTo(x, y - h)
    ct.lineTo(x + w, y)
    ct.lineTo(x, y + h)
    ct.closePath()
    ct.stroke()
  }
  ct.strokeStyle = '#ffbc26'
  ct.lineWidth = 5
  for (let i = 0; i < 7; i++) {
    const x = 70 + i * 152
    lozenge(x, 64, 54, 40)
    lozenge(x, 64, 31, 27)
    lozenge(x + 76, 64, 16, 12)
    ct.fillRect(x - 8, 56, 16, 16)
  }
  const map = new T.CanvasTexture(c)
  map.colorSpace = T.SRGBColorSpace
  return map
}
const woven = fabric()
class Scarf {
  geom = new T.PlaneGeometry(1, 1, 48, 6)
  mesh = new T.Mesh(
    this.geom,
    new T.ShaderMaterial({
      side: T.DoubleSide,
      uniforms: { map: { value: woven } },
      vertexShader: `
      varying vec2 st;
      varying vec3 norm;
      void main(){
        st=uv;norm=normalize(mat3(modelMatrix)*normal);
        gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);
      }`,
      fragmentShader: `
      varying vec2 st;
      varying vec3 norm;
      uniform sampler2D map;
      void main(){
        vec3 color=texture2D(map,st).rgb;
        float a=dot(normalize(norm),normalize(vec3(.62,.77,.05)));
        color*=.53+.58*(a+.37)+.48*abs(a);
        color+=vec3(.21,.009,.006)*(1.-abs(a));
        gl_FragColor=vec4(color,1.);
      }`,
    }),
  )
  constructor(private tail: boolean) {
    this.mesh.frustumCulled = false
  }
  update(t: number, demo: number, bank: number) {
    const att = this.geom.attributes.position
    for (let i = 0; i <= 48; i++) {
      for (let j = 0; j <= 6; j++) {
        const q = j / 6 - 0.5
        const u = (i / 48) * (this.tail ? 0.74 : 1) * (i === 48 ? 0.94 + Math.abs(q) * 0.12 : 1)
        const wave = Math.sin(u * 10 - t * 3 + (this.tail ? 1.25 : 0))
        const fold = 1.07 * u + Math.sin(u * 9.12 - t * 2.92) * 0.65 + 0.23 * q
        const w = (1 - 0.39 * u) * q * (this.tail ? 0.147 : 0.231)
        const x = -0.157 - u * (0.88 + demo * 0.52) + u * (Math.sin(t * 1.5 - 5 * u) * 0.3 + bank * 0.76)
        const y =
          0.676 +
          u * (this.tail ? 0.061 : 0.26) +
          u * (0.172 * wave + 0.06 * Math.sin(4 * u + t)) +
          0.114 * Math.sin(4 * u)
        const z = -0.1 + u * (2.1 - demo * 0.89) + u * 0.18 * Math.sin(8 * u - t * 2)
        att.setXYZ(j * 49 + i, x + w * 0.24 * Math.cos(fold), y + w * Math.cos(fold), z + w * Math.sin(fold))
      }
    }
    att.needsUpdate = true
    this.geom.computeVertexNormals()
  }
}

export class Runner {
  root = new T.Group()
  arms = [arm(-1), arm(1)]
  legs = [leg(-1), leg(1)]
  jets = [turbine(-1), turbine(1)]
  scarves = [new Scarf(false), new Scarf(true)]
  hands = [new T.Vector3(), new T.Vector3()]
  exhaust = [new T.Vector3(), new T.Vector3()]
  constructor(scene: T.Scene) {
    this.root.add(body())
    this.scarves.forEach((s) => this.root.add(s.mesh))
    for (let i = 0; i < 2; i++) {
      const s = i * 2 - 1
      this.arms[i].position.set(s * 0.244, 0.544, -0.15)
      this.legs[i].position.set(s * 0.127, -0.039, 0)
      this.jets[i].position.set(s * 0.296, 0.04, 0.081)
      this.jets[i].rotation.z = s * 0.19
      this.root.add(this.arms[i], this.legs[i], this.jets[i])
    }
    scene.add(this.root)
    this.root.rotation.order = 'YXZ'
  }
  update(t: number, demo: number, bank: number, boost: number, left: boolean, right: boolean) {
    for (let i = 0; i < 2; i++) {
      const s = i * 2 - 1,
        attached = i ? right : left
      const wave = Math.sin(t * 2.7 + i * 3.14)
      this.arms[i].rotation.z = s * (attached ? 0.46 : 0.04) + demo * 0.34 + wave * 0.069
      this.arms[i].rotation.y = s * ((attached ? 0.36 : -0.05) + 0.12 * wave)
      this.legs[i].rotation.x = (i ? -1.21 : 0.035) * (0.32 + demo * 0.68) - 0.3 * boost + 0.12 * wave
      this.legs[i].rotation.z = s * (0.14 + 0.1 * wave)
      this.scarves[i].update(t, demo, bank)
    }
    this.root.updateMatrixWorld(true)
    for (let i = 0; i < 2; i++) {
      this.arms[i].localToWorld(this.hands[i].set((i * 2 - 1) * 0.637, 0.017, -0.095))
      this.jets[i].localToWorld(this.exhaust[i].set(0, -0.166, 0.274))
    }
  }
}
