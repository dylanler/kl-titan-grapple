import test from 'node:test'
import assert from 'node:assert/strict'
import { setImmediate as flush } from 'node:timers/promises'
import { Soundtrack } from '../src/audio.ts'

// Log Web Audio scheduling without needing recordings or an audio device.
function fixture(t, response = async url => ({ ok: true, arrayBuffer: async () => url })) {
  const clips = []
  const loops = []
  let tones = 0
  const param = {
    setTargetAtTime(target) { this.target = target },
    setValueAtTime() {}, exponentialRampToValueAtTime() {}, linearRampToValueAtTime() {},
  }
  const node = () => ({
    gain: { ...param }, frequency: { ...param }, Q: {},
    connect(to) {
      this.output = to
      return to
    },
    disconnect() {},
    start() {
      if (typeof this.buffer === 'string') clips.push(this)
      else if (this.loop) loops.push(this)
    },
    stop() { this.stopped = true },
  })
  let suspended = false
  class Context {
    currentTime = 0
    sampleRate = 100
    createGain = node
    createBiquadFilter = node
    createBufferSource = node
    createBuffer() { return { getChannelData: () => new Float32Array(200) } }
    createOscillator() {
      tones++
      return node()
    }
    async decodeAudioData(bytes) { return bytes }
    async suspend() { suspended = true }
    async resume() { suspended = false }
  }
  globalThis.window = { AudioContext: Context }
  globalThis.AudioContext = Context
  t.mock.method(globalThis, 'fetch', response)
  t.after(() => {
    delete globalThis.window
    delete globalThis.AudioContext
  })
  return {
    sound: new Soundtrack(), clips,
    tracks: () => clips.map(c => c.buffer),
    // Each noise loop passes through a filter and a per-frame gain before the shared bus.
    airflow: () => loops.map(src => src.output.output.output.gain.target),
    suspended: () => suspended,
    tones: () => tones,
  }
}

test('wind, boost and cable noise duck through both voices and recover on end or mute', async t => {
  const { sound, airflow, clips } = fixture(t)
  sound.launch()
  await flush()
  sound.ambient(130, 1, true)
  assert.deepEqual(airflow(), [0.22, 0.22, 0.22])
  sound.hit(1, false, 1)
  clips[1].onended()
  sound.ambient(110, 1, false)
  assert.deepEqual(airflow(), [0.22, 0.22, 0.22])
  clips[2].onended()
  assert.deepEqual(airflow(), [1, 1, 1])
  sound.launch()
  sound.mute(true)
  assert.deepEqual(airflow(), [1, 1, 1])
})

test('voice lines wait their turn, pause preserves the loop and restart clears old sources', async t => {
  const { sound, clips, tracks, suspended, tones } = fixture(t)
  assert.equal(fetch.mock.callCount(), 0)
  sound.launch()
  await flush()
  assert.deepEqual(tracks(), ['/score.mp3', '/intro.mp3'])
  assert.ok(clips[0].loop)
  const count = tones()
  sound.ambient(44, 1, true)
  assert.equal(tones(), count)
  sound.hit(1, false, 1)
  sound.hit(2, false, 0)
  assert.equal(clips.length, 2)
  sound.pause()
  assert.ok(suspended())
  sound.resume()
  assert.ok(!suspended())
  clips[1].onended()
  assert.deepEqual(tracks(), ['/score.mp3', '/intro.mp3', '/payoff.mp3'])
  sound.pause()
  sound.launch()
  assert.ok(clips[0].stopped && clips[2].stopped)
  assert.deepEqual(tracks().slice(3), ['/score.mp3', '/intro.mp3'])
  clips[4].onended()
  sound.hit(1, true, 3)
  sound.hit(2, false, 0)
  assert.deepEqual(tracks().slice(5), ['/payoff.mp3'])
  assert.equal(fetch.mock.callCount(), 3)
})

test('silent launch skips intro, mute drops dialogue, and late loads wait for resume', async t => {
  const { sound, clips, tracks } = fixture(t)
  sound.mute(true)
  sound.launch()
  assert.equal(fetch.mock.callCount(), 0)
  sound.mute(false)
  sound.hit(1, false, 0)
  sound.pause()
  await flush()
  assert.equal(clips.length, 0)
  sound.resume()
  assert.deepEqual(tracks(), ['/score.mp3', '/payoff.mp3'])
  sound.mute(true)
  assert.ok(clips[1].stopped)
  sound.mute(false)
  sound.hit(2, false, 0)
  assert.equal(clips.length, 2)
})

test('procedural beat starts only after score load fails', async t => {
  const { sound, tones, clips } = fixture(t, async () => ({ ok: false }))
  sound.launch()
  const count = tones()
  sound.ambient(44, 1, true)
  assert.equal(tones(), count)
  await flush()
  sound.ambient(44, 1, true)
  assert.ok(tones() > count)
  assert.equal(clips.length, 0)
})
