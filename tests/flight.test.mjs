import test from 'node:test'
import assert from 'node:assert/strict'
import { Vector3 } from 'three'
import { Flight } from '../src/flight.ts'
import { route } from '../src/route.ts'

const towers = [-1, 1].map((s) => ({ x: s * 140, z: -165, w: 54, d: 55, base: 0, h: 280 }))

function run(flight, frames, controls = {}) {
  const inputs = { steer: 0, climb: 0, cables: [false, false], boost: false, slash: false, ...controls }
  for (let i = 0; i < frames; i++) flight.step(0.01, inputs)
}

test('each cable attaches to its own face and can release independently', () => {
  const f = new Flight(towers, [], () => {})
  run(f, 50, { cables: [true, true] })
  assert.ok(f.anchors[0].x < 0 && f.anchors[1].x > 0)
  const left = f.anchors[0]
  run(f, 1, { cables: [true, false] })
  assert.equal(f.anchors[0], left)
  assert.equal(f.anchors[1], null)
  const velocity = f.velocity.clone()
  run(f, 1)
  assert.deepEqual(f.anchors, [null, null])
  assert.ok(f.velocity.distanceTo(velocity) < 1)
})

test('holding opposite grapples bends the path in opposite directions', () => {
  const left = new Flight(towers, [], () => {})
  const right = new Flight(towers, [], () => {})
  run(left, 160, { cables: [true, false] })
  run(right, 160, { cables: [false, true] })
  assert.ok(left.velocity.x < 0 && right.velocity.x > 0)
  assert.ok(left.position.x < right.position.x)
})

test('boost accelerates, consumes the tank, then recovers', () => {
  const f = new Flight([], [], () => {})
  run(f, 120, { boost: true })
  assert.ok(f.velocity.length() > 72)
  assert.ok(f.gas < 70)
  run(f, 255, { boost: true })
  assert.ok(!f.boosting && f.gas < 2)
  run(f, 940)
  assert.equal(f.gas, 100)
})

test('cores require a slash, combo rewards stack, and collected targets stay inactive', () => {
  const targets = [false, true].map((core) => ({ active: true, core, center: new Vector3(0, 200, -15) }))
  const f = new Flight([], targets, () => {})
  run(f, 1)
  assert.equal(f.score, 100)
  assert.equal(f.cores, 0)
  run(f, 20, { slash: true })
  assert.equal(f.score, 1400)
  assert.equal(f.combo, 2)
  assert.equal(f.cores, 1)
  run(f, 830)
  assert.equal(f.combo, 0)
  f.reset()
  assert.ok(targets.every((t) => t.active))
  assert.equal(f.score, 0)
})

test('the opening approach can chain three rings and the skybridge core', () => {
  const count = Math.ceil(route.getLength() / 187)
  const targets = [1, 2, 3, 4].map((i) => ({
    active: true,
    core: i === 4,
    center: route.getPointAt(i / count),
  }))
  const f = new Flight([], targets, () => {})
  run(f, 1)
  assert.equal(f.score, 0)
  run(f, 1650, { slash: true })
  assert.equal(f.rings, 3)
  assert.equal(f.cores, 1)
  assert.equal(f.combo, 4)
})
