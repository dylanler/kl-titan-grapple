import * as T from 'three'
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js'
import { route, rng } from './route'

const amber = new T.Color(3.8, 1.45, 0.058),
  white = new T.Color(5, 4.5, 2.3)
const pink = new T.Color(5, 0.083, 0.39)
const dark = new T.Color(0.016, 0.008, 0.048)
const violet = new T.Color(0.146, 0.031, 0.32)
const rand = rng(60)
const mat = new T.MeshBasicMaterial({ vertexColors: true, side: T.DoubleSide })
class Sculpture {
  shapes: T.BufferGeometry[] = []
  add(g: T.BufferGeometry, p: number[], c: T.Color, rotation = 0) {
    if (g.index) g = g.toNonIndexed()
    g.deleteAttribute('uv')
    g.deleteAttribute('normal')
    g.rotateZ(rotation)
    g.translate(p[0], p[1], p[2])
    const a = new Float32Array(g.attributes.position.count * 3)
    for (let i = 0; i < a.length; i += 3) c.toArray(a, i)
    g.setAttribute('color', new T.BufferAttribute(a, 3))
    this.shapes.push(g)
  }
  mesh() {
    return new T.Mesh(mergeGeometries(this.shapes), mat)
  }
}

function wauRing() {
  const g = new Sculpture()
  const edge = new T.Color(1.5, 0.39, 0.015)
  // Wide ink outlines flank the gold from either approach, even against the sun.
  g.add(new T.RingGeometry(13.85, 15.6, 80), [0, 0, 0], dark)
  g.add(new T.RingGeometry(16.8, 18.8, 80), [0, 0, 0], dark)
  for (const [r, w, color] of [
    [16.2, 0.72, edge],
    [16.1, 0.39, amber],
    [15.6, 0.18, white],
    [17.75, 0.135, amber],
  ] as const) {
    g.add(new T.TorusGeometry(r, w, 6, 80), [0, 0, r === 16.1 ? 0.63 : 0], color)
  }
  for (let i = 0; i < 24; i++) {
    const a = (i * Math.PI) / 12
    const r = i % 3 === 0 ? 17.3 : 16.7
    const w = i % 3 === 0 ? 2.42 : 0.55
    g.add(
      new T.OctahedronGeometry(1).scale(w * 0.61, w, w * 0.35),
      [-r * Math.sin(a), r * Math.cos(a), 0.95],
      amber,
      a,
    )
  }
  const wing = new T.Shape()
  wing.moveTo(1, 17)
  wing.lineTo(11, 22)
  wing.lineTo(9, 18)
  wing.lineTo(1.8, 15.6)
  wing.closePath()
  for (const s of [-1, 1]) g.add(new T.ShapeGeometry(wing).scale(s, 1, 1), [0, 0, 0.6], amber)
  g.add(new T.OctahedronGeometry(1).scale(3.4, 4.3, 1.2), [0, 18.3, 1.3], amber)
  g.add(new T.OctahedronGeometry(1).scale(1.4, 2.2, 0.87), [0, 18.3, 2.2], white)
  return g.mesh()
}

function stormTitan() {
  const g = new Sculpture()
  const rock = (x: number, y: number, z: number, r: number, w: number, c = dark, rot = 0) => {
    const geo = new T.DodecahedronGeometry(1)
    geo.scale(r, w, r * 0.68)
    g.add(geo, [x, y, z], c, rot)
  }
  // A turbulent cloud mantle surrounds the mask, arms and exposed core.
  for (let i = 0; i < 64; i++) {
    const a = rand() * Math.PI * 2,
      r = 12 + rand() * 15
    const tone = rand() * 0.45 + 0.06
    rock(
      Math.sin(a) * r,
      Math.cos(a) * r * 0.75 + 4,
      -9 - rand() * 5,
      4 + rand() * 8,
      3 + rand() * 7,
      dark.clone().lerp(violet, tone),
    )
  }
  rock(0, 0, 0, 17, 17)
  rock(0, 14, 4, 10.1, 10.6)
  for (const s of [-1, 1]) {
    rock(s * 16, 7, 0, 10, 8)
    rock(s * 21, 1, 0, 6.6, 10, dark, s * 0.45)
    rock(s * 24, -7, 5, 7.2, 9.5, dark, -s * 0.27)
    rock(s * 22, -12, 11, 6.1, 6.6)
    for (let i = 0; i < 4; i++)
      rock(s * (18 + i * 2.4), -13, 14, 1.8, 3.3, violet.clone().multiplyScalar(0.49))
    g.add(new T.ConeGeometry(4.3, 16, 6), [s * 10, 22, 4], dark, -s * 0.56)
    g.add(new T.ConeGeometry(2.4, 9, 6), [s * 13, 26, 4], violet, -s * 0.56)
    g.add(new T.OctahedronGeometry(1).scale(4, 1.27, 1.42), [s * 4, 14, 10.39], pink, s * 0.31)
    g.add(new T.OctahedronGeometry(1).scale(9, 2.28, 2), [s * 10, 4.9, 9], violet, s * 0.17)
    for (let i = 0; i < 4; i++) {
      const dx = s * (i % 2 ? 20 : 14)
      g.add(
        new T.BoxGeometry(0.28, 10, 0.3),
        [dx + s * i * 2, 13 - i * 7, 12],
        new T.Color(2.2, 0.27, 5),
        s * (i % 2 ? 0.72 : -0.84),
      )
    }
  }
  for (let i = 0; i < 3; i++)
    g.add(
      new T.OctahedronGeometry(1).scale(7 - i * 2, 8 - i * 2, 1.88),
      [0, 0, 11 + i * 1.61],
      [pink, violet, white][i],
    )
  const titan = g.mesh()
  // Spinning shards frame the strike point, leaving the mask and fists readable.
  const crown = new Sculpture()
  for (let i = 0; i < 8; i++) {
    const a = i * Math.PI / 4
    const size = i % 2 ? 1.4 : 2.9
    crown.add(new T.OctahedronGeometry(1).scale(0.91, size, 0.52),
      [-10 * Math.sin(a), 10 * Math.cos(a), 0], i % 2 ? white : pink, a)
  }
  const dial = crown.mesh()
  dial.position.z = 16
  titan.add(dial)
  return titan
}

export type Target = { mesh: T.Mesh; core: boolean; center: T.Vector3; active: boolean }
export function createTargets(scene: T.Scene) {
  const model = wauRing(),
    titan = stormTitan()
  const objects: Target[] = []
  const count = Math.ceil(route.getLength() / 187)
  for (let i = 1; i <= count; i++) {
    const k = (i === count ? i - 0.34 : i) / count,
      core = i % 5 === 4
    const center = route.getPointAt(k)
    const mesh = (core ? titan : model).clone()
    mesh.position.copy(center)
    mesh.lookAt(center.clone().sub(route.getTangentAt(k)))
    scene.add(mesh)
    objects.push({ mesh, core, center, active: true })
  }
  return objects
}
