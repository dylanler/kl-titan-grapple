import * as T from 'three'
import type { Runner } from './runner'
import { rng } from './route'

const cyan = new T.Color(0.031, 1.12, 3.4)
const amber = new T.Color(4.1, 0.95, 0.074)
const petir = new T.Color(0.06, 3.1, 3.8)
const storm = new T.Color(4, 0.16, 1.3)
const rand = rng(2351)
const dummy = new T.Vector3()

function cable() {
  const m = new T.Mesh(
    new T.PlaneGeometry(1, 1),
    new T.ShaderMaterial({
      uniforms: {
        from: { value: new T.Vector3() },
        to: { value: new T.Vector3() },
        size: { value: new T.Vector2() },
        time: { value: 0 },
        ready: { value: 0 },
      },
      transparent: true,
      side: T.DoubleSide,
      depthWrite: false,
      vertexShader: `
      uniform vec3 from,to;
      uniform vec2 size;
      varying vec2 st;
      void main(){
        vec4 a=projectionMatrix*viewMatrix*vec4(from,1.);
        vec4 b=projectionMatrix*viewMatrix*vec4(to,1.);
        vec4 p=mix(a,b,uv.y);
        vec2 axis=normalize((b.xy/b.w-a.xy/a.w)*size);
        p.xy+=vec2(-axis.y,axis.x)*(uv.x-.5)*vec2(2.)*mix(5.7,1.8,uv.y)*p.w/size;
        st=uv;
        gl_Position=p;
      }`,
      fragmentShader: `
      varying vec2 st;
      uniform float time,ready;
      void main(){
        float a=st.x-.5;
        vec3 c=vec3(.007,.014,.036)+vec3(.125,.12,.13)*smoothstep(.1,.2,a);
        float shine=1.-smoothstep(.015,.108,abs(a-.138));
        c+=vec3(1.2,.56,.16)*shine;
        float streak=fract(sqrt(st.y)*3.-time*1.24);
        c+=vec3(1.,.53,.13)*smoothstep(.88,1.,streak)*(.35+shine);
        c+=ready*vec3(.06,2.1,3.4)*(.55+shine+streak*streak);
        gl_FragColor=vec4(c,1.-smoothstep(.28,.46,abs(a)));
      }`,
    }),
  )
  m.frustumCulled = false
  m.renderOrder = 2
  return m
}

function plume() {
  const m = new T.Mesh(
    new T.PlaneGeometry(1, 1, 1, 24),
    new T.ShaderMaterial({
      uniforms: {
        origin: { value: new T.Vector3() },
        dir: { value: new T.Vector3() },
        time: { value: 0 },
        side: { value: 0 },
        power: { value: 0 },
      },
      blending: T.AdditiveBlending,
      transparent: true,
      side: T.DoubleSide,
      depthWrite: false,
      vertexShader: `
      varying vec2 st;
      uniform vec3 origin,dir;
      uniform float time,side,power;
      void main(){
        st=uv;
        vec4 p=viewMatrix*vec4(origin+dir*uv.y,1.);
        p.x+=side*uv.y*uv.y*.18+(uv.x-.5)*(.39+.22*uv.y)*(.77+power*.3);
        p.x+=sin(uv.y*21.-time*15.)*.012*uv.y;
        gl_Position=projectionMatrix*p;
      }`,
      fragmentShader: `
      varying vec2 st;
      uniform float time,power;
      void main(){
        float d=abs(st.x-.5)*2.;
        // MSAA edge samples can extrapolate past the jet tip and poison HDR bloom.
        float y=clamp(st.y,0.,1.);
        float glow=exp(-d*d*5.)*pow(1.-y,1.3);
        float flame=exp(-d*d*28./(1.04-y))*(1.-y)*(.94+.16*sin(y*46.-time*35.));
        vec3 c=vec3(.012,.34,2.5)*glow+vec3(.24,2.4,5.)*flame;
        c+=vec3(2.,3.,3.)*flame*flame;
        gl_FragColor=vec4(c,.65+.46*power);
      }`,
    }),
  )
  m.frustumCulled = false
  m.renderOrder = 3
  return m
}

const pool = 670
class Sparks {
  private geo = new T.BufferGeometry()
  private pos = new Float32Array(pool * 3)
  private colors = new Float32Array(pool * 3)
  private vel = new Float32Array(pool * 3)
  private age = new Float32Array(pool)
  private width = new Float32Array(pool)
  private scale = new Float32Array(pool)
  private n = 0
  mesh: T.Points
  constructor() {
    this.geo.setAttribute('position', new T.BufferAttribute(this.pos, 3))
    this.geo.setAttribute('glow', new T.BufferAttribute(this.colors, 3))
    this.geo.setAttribute('diameter', new T.BufferAttribute(this.scale, 1))
    this.mesh = new T.Points(
      this.geo,
      new T.ShaderMaterial({
        blending: T.AdditiveBlending,
        transparent: true,
        depthWrite: false,
        vertexShader: `
        varying vec3 tint;
        attribute vec3 glow;
        attribute float diameter;
        void main(){
          tint=glow;
          vec4 pos=modelViewMatrix*vec4(position,1.);
          gl_Position=projectionMatrix*pos;
          gl_PointSize=clamp(diameter*780./(-pos.z),0.,36.);
          if(diameter<=0.)gl_Position.w=-1.;
        }`,
        fragmentShader: `
        varying vec3 tint;
        void main(){
          float v=length(gl_PointCoord-.5)*2.;
          gl_FragColor=vec4(tint,exp(-v*v*6.));
        }`,
      }),
    )
    this.mesh.frustumCulled = false
  }
  emit(p: T.Vector3, velocity: T.Vector3, color: T.Color, life: number, w: number) {
    const i = this.n++ % pool
    p.toArray(this.pos, i * 3)
    velocity.toArray(this.vel, i * 3)
    color.toArray(this.colors, i * 3)
    this.age[i] = life
    this.width[i] = w
  }
  burst(p: T.Vector3, count: number, scale: number, c = amber) {
    for (let i = 0; i < count; i++) {
      dummy.randomDirection().multiplyScalar((rand() * 0.95 + 0.05) * scale * 11)
      this.emit(p, dummy, c, 0.18 + rand() * 0.66, (0.07 + rand() * 0.43) * scale)
    }
  }
  reset() {
    this.age.fill(0)
    this.scale.fill(0)
  }
  update(dt: number) {
    for (let i = 0; i < pool; i++) {
      if (this.age[i] <= 0) continue
      this.age[i] -= dt
      this.scale[i] = this.width[i] * Math.min(1, Math.max(0, this.age[i] * 5))
      for (let j = 0; j < 3; j++) this.pos[i * 3 + j] += this.vel[i * 3 + j] * dt
    }
    this.geo.attributes.position.needsUpdate = true
    this.geo.attributes.glow.needsUpdate = true
    this.geo.attributes.diameter.needsUpdate = true
  }
}

function slash() {
  const geo = new T.PlaneGeometry(1, 1, 76, 1)
  const pos = geo.attributes.position
  for (let i = 0; i < pos.count; i++) {
    const u = geo.attributes.uv.getX(i),
      v = geo.attributes.uv.getY(i)
    const r = 1.96 + 0.23 * v * Math.sin(u * Math.PI),
      a = (u - 0.5) * 3.94
    pos.setXYZ(i, r * Math.sin(a), r * Math.cos(a), 0)
  }
  const mesh = new T.Mesh(
    geo,
    new T.MeshBasicMaterial({
      side: T.DoubleSide,
      color: new T.Color(4, 2.2, 0.43),
      blending: T.AdditiveBlending,
      transparent: true,
      depthWrite: false,
    }),
  )
  return mesh
}

// A pair of swept wau wings. Gold inlays and a cut diamond at each tip
// echo the kite on the launch screen. Both wings share one draw call.
function wau() {
  const vertices: number[] = [], colors: number[] = []
  for (const side of [-1, 1]) {
    function facet(x: number, y: number, u: number, v: number, a: number, b: number, tint: T.Color) {
      for (const [h, k] of [[x, y], [u, v], [a, b]]) {
        vertices.push(h * side, k, h * h * 0.095)
        colors.push(tint.r, tint.g, tint.b)
      }
    }
    for (let i = 0; i < 4; i++) {
      const y = 0.59 - 0.225 * i
      const x = 3.68 - i * 0.6
      const tip = 1.54 - i * 0.68
      facet(0.34, y, x, tip, x * 0.66, tip - 0.45, cyan)
      facet(0.34, y, x, tip, x - 0.24, tip - 0.17, petir)
      facet(0.43, y - 0.14, x * 0.66, tip - 0.45, 0.92, y - 0.15, amber)
    }
    for (const s of [-1, 1]) {
      facet(3.1, 0.82, 3.1 + s * 0.21, 0.44, 3.1, 0.59, amber)
      facet(3.1, 0.23, 3.1 + s * 0.21, 0.44, 3.1, 0.32, petir)
    }
  }
  const geo = new T.BufferGeometry()
  geo.setAttribute('position', new T.Float32BufferAttribute(vertices, 3))
  geo.setAttribute('color', new T.Float32BufferAttribute(colors, 3))
  return new T.Mesh(geo, new T.MeshBasicMaterial({
    vertexColors: true, transparent: true, side: T.DoubleSide, depthWrite: false,
    blending: T.AdditiveBlending,
  }))
}

// A broken halo with three lightning forks. Local Z points back at the pilot.
function thunderclap() {
  const vertices: number[] = []
  function vertex(angle: number, radius: number, z = 0) {
    vertices.push(Math.cos(angle) * radius, Math.sin(angle) * radius, z)
  }
  for (let i = 0; i < 36; i++) {
    const a = i * Math.PI / 18
    vertex(a, 1)
    vertex(a + 0.16, 1)
    vertex(a + 0.06, i % 3 ? 0.97 : 0.83)
    vertex(a, 1.03)
    vertex(a + 0.08, 1.04)
    vertex(a + 0.056, i % 3 ? 1.08 : 1.32)
  }
  const lightning = rng(739)
  for (let i = 0; i < 3; i++) {
    const base = i * Math.PI * 2 / 3
    let a = base, r = 0
    for (let j = 0; j < 18; j++) {
      const z = j / 18, next = (j + 1) / 18
      const b = base + (lightning() - 0.5) * 0.62
      const radius = Math.sin(next * Math.PI) * (0.29 + lightning() * 0.17)
      const width = 0.022 * (1 - z) + 0.004
      vertex(a, r, z)
      vertex(a, r + width, z)
      vertex(b, radius, next)
      vertex(a, r + width, z)
      vertex(b, radius + width, next)
      vertex(b, radius, next)
      a = b
      r = radius
    }
  }
  const geo = new T.BufferGeometry()
  geo.setAttribute('position', new T.Float32BufferAttribute(vertices, 3))
  return new T.Mesh(geo, new T.MeshBasicMaterial({
    color: petir, transparent: true, side: T.DoubleSide, depthWrite: false,
    blending: T.AdditiveBlending,
  }))
}
export class Effects {
  private cables = [cable(), cable()]
  private flames = [plume(), plume()]
  private arcs = [slash(), slash()]
  private wings = wau()
  private halo = thunderclap()
  private haloLife = 0
  private radius = 0
  private sparks = new Sparks()
  private motes: T.LineSegments
  private slashLife = 0
  private offset = new T.Vector3()
  private d = new T.Vector3()
  private v = new T.Vector3()
  constructor(scene: T.Scene) {
    const g = new T.BufferGeometry(),
      pos = [],
      rgb = []
    for (let i = 0; i < 270; i++) {
      const a = rand() * Math.PI * 2,
        r = 1.5 + rand() * 14,
        x = r * Math.cos(a),
        y = r * Math.sin(a),
        z = -rand() * 34
      const length = rand() ** 3 * 0.8 + 0.055,
        color = rand() < 0.6 ? [1.8, 0.65, 0.12] : [0.48, 0.64, 0.82]
      pos.push(x, y, z, x, y, z + length)
      rgb.push(0, 0, 0, ...color)
    }
    g.setAttribute('position', new T.Float32BufferAttribute(pos, 3))
    g.setAttribute('color', new T.Float32BufferAttribute(rgb, 3))
    this.motes = new T.LineSegments(
      g,
      new T.LineBasicMaterial({
        vertexColors: true,
        blending: T.AdditiveBlending,
        transparent: true,
        opacity: 0.74,
        depthWrite: false,
      }),
    )
    this.motes.frustumCulled = false
    scene.add(...this.cables, ...this.flames, ...this.arcs, this.sparks.mesh, this.motes, this.wings, this.halo)
  }
  reset() {
    this.slashLife = this.haloLife = 0
    this.sparks.reset()
  }
  cut() {
    this.slashLife = 0.31
  }
  impact(point: T.Vector3, core: boolean, charged: number, facing: T.Quaternion) {
    if (core) {
      // Blow fragments out from the rim so the next gate stays visible.
      for (let i = 0; i < 42; i++) {
        const angle = (i + rand()) * Math.PI * 2 / 42
        this.d.set(Math.cos(angle), Math.sin(angle), 0).applyQuaternion(facing)
        this.offset.copy(point).addScaledVector(this.d, 8 + rand() * 5)
        this.v.copy(this.d).multiplyScalar(22 + rand() * 38)
        const color = charged && i % 3 === 0 ? petir : storm
        this.sparks.emit(this.offset, this.v, color, 0.2 + rand() * 0.27, 0.35 + rand() * 0.55)
      }
    } else {
      for (let i = 0; i < 60; i++) {
        const angle = (i + rand()) * Math.PI / 30
        this.d.set(Math.cos(angle), Math.sin(angle), 0).applyQuaternion(facing)
        this.offset.copy(point).addScaledVector(this.d, 10 + rand() * 3)
        this.v.copy(this.d).multiplyScalar(13 + rand() * 14)
        this.sparks.emit(this.offset, this.v, charged && i % 3 === 0 ? petir : amber,
          .18 + rand() * .21, .22 + rand() * .32)
      }
    }
    if (!core && !charged) return
    this.haloLife = 0.54
    this.radius = core ? 43 + charged * 6 : 22
    this.halo.position.copy(point)
    this.halo.material.color.copy(charged ? petir : amber)
  }
  hook(point: T.Vector3) {
    this.sparks.burst(point, 62, 3.4)
  }
  update(
    t: number,
    dt: number,
    runner: Runner,
    camera: T.PerspectiveCamera,
    anchors: (T.Vector3 | null)[],
    power: number,
    demo: number,
    velocity: T.Vector3,
    ready: boolean,
    rush: number,
  ) {
    this.haloLife = Math.max(0, this.haloLife - dt)
    this.halo.visible = this.haloLife > 0
    if (this.halo.visible) {
      const fade = this.haloLife / 0.54
      const radius = this.radius * (1 - fade * fade * 0.8)
      const distance = this.halo.position.distanceTo(runner.root.position)
      this.halo.lookAt(runner.root.position)
      this.halo.rotateZ(fade * 0.64)
      this.halo.scale.set(radius, radius, distance)
      this.halo.material.opacity = 0.76 * fade * fade
    }
    this.wings.visible = rush > 0
    if (rush > 0) {
      const age = 1 - rush
      const open = Math.min(1, age * 14)
      const extent = Math.min(1, rush * 1.7)
      this.wings.position.copy(runner.root.position)
      this.wings.quaternion.copy(camera.quaternion)
      this.wings.rotateZ(-runner.root.rotation.z * 0.1)
      this.wings.scale.set(0.1 + open * extent, extent, extent)
      this.wings.material.opacity = open * (0.12 + 0.74 * rush ** 4) * extent
    }
    this.slashLife = Math.max(0, this.slashLife - dt)
    this.motes.position.copy(camera.position)
    this.motes.quaternion.copy(camera.quaternion)
    const pos = this.motes.geometry.attributes.position
    for (let j = 0; j < pos.count; j += 2) {
      const dz = dt * (demo > 0 ? 5.7 : velocity.length() * 0.51)
      const offset = pos.getZ(j) > -0.17 ? -34 : dz
      pos.setZ(j, pos.getZ(j) + offset)
      pos.setZ(j + 1, pos.getZ(j + 1) + offset)
    }
    pos.needsUpdate = true
    for (let i = 0; i < 2; i++) {
      const s = i * 2 - 1,
        anchor = anchors[i],
        rope = this.cables[i],
        jet = this.flames[i],
        arc = this.arcs[i]
      const start = runner.exhaust[i]
      rope.visible = !!anchor
      if (anchor) {
        const u = rope.material.uniforms
        u.time.value = t
        u.ready.value = ready ? 1 : 0
        u.size.value.set(innerWidth, innerHeight)
        u.from.value.copy(runner.hands[i])
        u.to.value.copy(anchor)
        if (demo < 0.1) this.sparks.burst(anchor, 1, 1.8)
      }
      const params = jet.material.uniforms
      params.time.value = t
      params.side.value = s
      params.origin.value.copy(start)
      params.power.value = power
      const length = 0.74 + 0.88 * power + demo * 0.45
      this.d
        .set(-0.21 * demo + (0.19 + 0.24 * demo) * s, -0.82, 0.62)
        .multiplyScalar(length)
        .applyQuaternion(camera.quaternion)
      params.dir.value.copy(this.d)
      for (let j = 0; j < Math.ceil(dt * 93); j++) {
        this.offset.copy(start).addScaledVector(this.d, rand() * 0.51)
        this.v
          .randomDirection()
          .multiplyScalar(0.42 + rand() * 0.54)
          .addScaledVector(this.d, 2.7)
        if (demo < 0.4) this.v.addScaledVector(velocity, 0.6)
        this.sparks.emit(this.offset, this.v, cyan, 0.2 + rand() * 0.32, 0.027 + rand() * 0.051)
      }
      arc.visible = this.slashLife > 0
      if (arc.visible) {
        arc.position.copy(runner.root.position)
        arc.quaternion.copy(runner.root.quaternion)
        arc.rotateZ(s * (0.73 + this.slashLife * 4))
        arc.rotateX(0.77)
        arc.scale.setScalar(1.74 - this.slashLife * 3)
        arc.material.opacity = this.slashLife * 3.4
      }
    }
    this.sparks.update(dt)
  }
}
