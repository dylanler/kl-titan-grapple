// All sound sources are synthesized after a user gesture.
export class Soundtrack {
  private context?: AudioContext
  private master?: GainNode
  private wind?: GainNode
  private gas?: GainNode
  private reel?: GainNode
  private noise?: AudioBuffer
  private beat = 0
  private next = 0
  private playing = false
  muted = false
  unlock() {
    if (!window.AudioContext) return
    if (!this.context) {
      const ctx = (this.context = new AudioContext())
      this.master = ctx.createGain()
      this.master.gain.value = this.muted ? 0 : 0.64
      this.master.connect(ctx.destination)
      this.noise = ctx.createBuffer(1, ctx.sampleRate * 2, ctx.sampleRate)
      const data = this.noise.getChannelData(0)
      for (let i = 0; i < data.length; i++) data[i] = Math.random() * 2 - 1
      this.wind = this.rush(480, 0.55)
      this.gas = this.rush(115, 0.82)
      this.reel = this.rush(2100, 3)
    }
    if (this.context.state === 'suspended') void this.context.resume()
  }
  private rush(frequency: number, q: number) {
    const ctx = this.context!,
      src = ctx.createBufferSource()
    src.buffer = this.noise!
    src.loop = true
    const filter = ctx.createBiquadFilter()
    filter.type = 'bandpass'
    filter.frequency.value = frequency
    filter.Q.value = q
    const out = ctx.createGain()
    out.gain.value = 0
    src.connect(filter).connect(out).connect(this.master!)
    src.start()
    return out
  }
  private tone(
    start: number,
    end: number,
    duration: number,
    volume: number,
    shape: OscillatorType = 'sine',
    when = 0,
  ) {
    const ctx = this.context
    if (!ctx || this.muted) return
    const wave = ctx.createOscillator(),
      env = ctx.createGain(),
      at = ctx.currentTime + when
    wave.type = shape
    wave.frequency.setValueAtTime(start, at)
    wave.frequency.exponentialRampToValueAtTime(end, at + duration)
    env.gain.setValueAtTime(0, at)
    env.gain.linearRampToValueAtTime(volume, at + 0.009)
    env.gain.exponentialRampToValueAtTime(0.0001, at + duration)
    wave.connect(env).connect(this.master!)
    wave.start(at)
    wave.stop(at + duration + 0.02)
  }
  private bell(hz: number, gain: number, offset = 0) {
    for (const [h, a, t] of [
      [1, 1, 1.16],
      [2.01, 0.37, 0.65],
      [2.68, 0.23, 0.32],
      [4.94, 0.11, 0.24],
    ]) {
      this.tone(hz * h, hz * h * 0.997, t, gain * a, 'sine', offset)
    }
  }
  mute(muted: boolean) {
    this.muted = muted
    if (this.context) this.master!.gain.setTargetAtTime(muted ? 0 : 0.64, this.context.currentTime, 0.03)
  }
  launch() {
    this.unlock()
    this.bell(440, 0.16)
    this.bell(660, 0.15, 0.105)
    this.bell(880, 0.13, 0.2)
    this.tone(70, 38, 0.71, 0.34)
    this.next = this.context?.currentTime ?? 0
    this.beat = 0
    this.playing = true
  }
  setPlaying(active: boolean) {
    this.playing = active
    if (!active) this.ambient(0, 0, false)
  }
  hook() {
    this.tone(1570, 189, 0.24, 0.11, 'triangle')
    this.tone(250, 48, 0.13, 0.16)
    this.tone(2200, 456, 0.24, 0.053, 'sawtooth', 0.018)
  }
  release() {
    this.tone(349, 1420, 0.103, 0.06, 'triangle')
  }
  hit(combo: number) {
    const f = 440 * 2 ** ([0, 2, 4, 7, 9, 12][(combo - 1) % 6] / 12)
    this.bell(f, 0.21)
    this.bell(f * 1.5, 0.14, 0.07)
    this.tone(104, 53, 0.45, 0.28)
  }
  cut() {
    this.tone(1222, 53, 0.18, 0.1, 'sawtooth')
  }
  bump() {
    this.tone(184, 29, 0.43, 0.23, 'triangle')
  }
  ambient(speed: number, power: number, attached: boolean) {
    const ctx = this.context
    if (!ctx) return
    const at = ctx.currentTime
    this.wind!.gain.setTargetAtTime(0.0029 * speed, at, 0.15)
    this.gas!.gain.setTargetAtTime(power * 0.65, at, 0.07)
    this.reel!.gain.setTargetAtTime(attached ? 0.085 : 0, at, 0.075)
    if (this.muted || !this.playing) return
    if (this.next < at - 0.1) this.next = at
    // Interlocking metallophone figures over a rising synth bass.
    while (this.next < at + 0.1) {
      const i = this.beat++ % 32,
        delay = Math.max(0, this.next - at)
      const key = [0, -5, 3, -2][Math.floor(i / 8)]
      if (i % 2 === 0) {
        const bass = 55 * 2 ** (key / 12)
        this.tone(bass, bass, 0.39, 0.136, 'triangle', delay)
        this.tone(bass * 2, bass * 2, 0.24, 0.053, 'sine', delay)
      }
      if (i % 4 === 0) this.tone(120, 36, 0.32, 0.25, 'sine', delay)
      const note = [0, 7, 12, 15, 19, 15, 12, 7, 5, 7, 0, 5, 7, 12, 5, 7][Math.floor(i / 2)]
      if (i % 2 === 0 || i % 5 === 0)
        this.bell(220 * 2 ** ((note + (i % 2 ? 12 : 0)) / 12), i % 2 ? 0.024 : 0.055, delay)
      this.next += 0.2025
    }
  }
}
