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

const swing = { cables: [true, true] }
function windUp(f) {
  for (let i = 0; i < 240 && !f.ready; i++) run(f, 1, swing)
  assert.ok(f.ready)
}

test('Pecut requires a manual final release, adds momentum once, and ends on re-grapple', () => {
  const events = []
  const f = new Flight(towers, [], e => events.push(e.type))
  windUp(f)
  run(f, 10, { cables: [true, false] })
  assert.equal(f.launches, 0)
  const speed = f.velocity.length()
  run(f, 1)
  assert.ok(f.velocity.length() > speed + 28)
  assert.equal(f.rush, 1)
  run(f, 20)
  assert.deepEqual(events, ['hook', 'hook', 'ready', 'release', 'release', 'pecut'])
  run(f, 1, swing)
  assert.equal(f.rush, 0)
  f.reset()
  windUp(f)
  f.cancelRelease()
  run(f, 1)
  assert.equal(f.launches, 0)
})

test('release grace covers both edges of the cue, but not taps, late releases or automatic drops', () => {
  const f = new Flight(towers, [], () => {})
  windUp(f)
  run(f, 44, swing)
  assert.ok(!f.ready)
  run(f, 1)
  assert.equal(f.launches, 1)
  f.reset()
  for (let i = 0; i < 240 && f.chargeProgress < 0.96; i++) run(f, 1, swing)
  assert.ok(!f.ready)
  run(f, 1)
  assert.equal(f.launches, 1)
  for (const duration of [2, 190, 420]) {
    f.reset()
    run(f, duration, swing)
    run(f, 1)
    assert.equal(f.launches, 0)
  }
})

test('Pecut rings bank up to three charges, spent together on an extended core slash', () => {
  const targets = Array.from({ length: 5 }, (_, i) => ({
    center: new Vector3(0, 0, -900), core: i === 4, active: true,
  }))
  const f = new Flight(towers, targets, () => {})
  windUp(f)
  run(f, 1)
  for (const t of targets.slice(0, 4)) {
    t.center.copy(f.position)
    run(f, 1)
  }
  assert.equal(f.charges, 3)
  assert.equal(f.score, 3500)
  targets[4].center.copy(f.position)
  targets[4].center.z -= 58
  run(f, 1)
  assert.equal(f.cores, 0)
  run(f, 1, { slash: true })
  assert.equal(f.cores, 1)
  assert.equal(f.score, 3500 + 1700 * 5)
  assert.equal(f.charges, 0)
  assert.equal(f.slashRange, 38)
  f.reset()
  assert.equal(f.rush, 0)
  assert.equal(f.launches, 0)
})

test('impact breaks the lightning bank and a buffered slash fires as cooldown ends', () => {
  const core = { active: true, core: true, center: new Vector3(0, 200, -3) }
  const events = []
  const f = new Flight([], [core], e => events.push(e.type))
  f.charges = 2
  run(f, 1)
  assert.equal(f.charges, 0)
  run(f, 1, { slash: true })
  run(f, 36)
  run(f, 1, { slash: true })
  run(f, 12)
  assert.deepEqual(events, ['bump', 'cut', 'hit', 'cut'])
})

test('a tap during cooldown cannot upgrade a held auto-repeat to timed Petir', () => {
  const core = { active: false, core: true, center: new Vector3() }
  const hits = []
  const f = new Flight([], [core], e => { if (e.type === 'hit') hits.push(e) })
  run(f, 53, { slash: true })
  run(f, 1)
  f.charges = 3
  core.center.copy(f.position)
  core.active = true
  run(f, 1, { slash: true })
  assert.equal(hits[0].timed, false)
})

test('clearing inputs on pause discards queued taps and releasing slash stops auto-repeat', () => {
  const events = []
  const f = new Flight([], [], e => events.push(e.type))
  run(f, 37, { slash: true })
  run(f, 15)
  assert.deepEqual(events, ['cut'])
  run(f, 1, { slash: true })
  run(f, 37)
  run(f, 1, { slash: true })
  f.cancelInputs()
  run(f, 12)
  assert.deepEqual(events, ['cut', 'cut'])
})

test('only a fresh press earns full Petir on the same three-charge skybridge line', () => {
  // The four building faces used along the opening line.
  const blocks = [
    { x: -142, z: -134, w: 68, d: 75, h: 231, base: 0 },
    { x: 212, z: -194, w: 52, d: 55, h: 261, base: 0 },
    { x: 219, z: -696, w: 68, d: 68, h: 377, base: 0 },
    { x: 285, z: -340, w: 67, d: 72, h: 207, base: 0 },
  ]
  const count = Math.ceil(route.getLength() / 187)
  const targets = [1, 2, 3, 4].map(i => ({
    active: true,
    core: i === 4,
    center: route.getPointAt(i / count),
  }))
  for (const assist of [false, true]) {
    const hits = []
    const f = new Flight(blocks, targets, e => {
      if (e.type === 'hit') hits.push(e)
    })
    for (let tick = 0; tick < 970; tick++) {
      const both = (tick >= 10 && tick < 135) || (tick >= 545 && tick < 655)
      if (tick === 900) assert.ok(f.strikeCue)
      run(f, 1, {
        cables: [both, both || (tick >= 285 && tick < 415)],
        slash: [235, 475, 740].includes(tick) || (assist ? tick >= 790 : tick === 900),
        boost: tick >= 790,
      })
    }
    assert.equal(f.launches, 3)
    assert.equal(f.charges, 0)
    assert.deepEqual(hits.map(e => e.charged), [1, 1, 1, 3])
    assert.equal(hits[3].timed, !assist)
    assert.equal(hits[3].points, assist ? 3800 : 6800)
    assert.equal(f.score, assist ? 6800 : 9800)
  }
})
