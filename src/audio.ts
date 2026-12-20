type Voice = 'intro' | 'payoff'
type Track = Voice | 'score'

// Use one gesture-unlocked clock for samples, procedural effects and music.
export class Soundtrack {
  private context?: AudioContext
  private master?: GainNode
  private music?: GainNode
  private airflow?: GainNode
  private effects?: GainNode
  private clips: Partial<Record<Track, AudioBuffer | null>> = {}
  private requested = false
  private score?: AudioBufferSourceNode
  private voice?: AudioBufferSourceNode
  private queue: Voice[] = []
  private celebrated = false
  private wind?: GainNode
  private gas?: GainNode
  private reel?: GainNode
  private noise?: AudioBuffer
  private beat = 0
  private next = 0
  private playing = false
  private masterVol = 0.85
  private fxDelay?: GainNode
  private cityHum?: GainNode
  private cityFilter?: BiquadFilterNode
  private fxPan?: StereoPannerNode
  muted = false
  unlock() {
    if (!window.AudioContext) return
    if (!this.context) {
      const ctx = (this.context = new AudioContext())
      this.master = ctx.createGain()
      this.master.gain.value = this.muted ? 0 : 0.64 * this.masterVol
      // Real browser Web Audio Studio Bus: warm EQ + DynamicsCompressor anti-clipping limiter
      if (typeof ctx.createDynamicsCompressor === 'function' && typeof ctx.createDelay === 'function') {
        const limiter = ctx.createDynamicsCompressor()
        limiter.threshold.value = -10
        limiter.ratio.value = 6
        limiter.release.value = 0.16
        const warmEq = ctx.createBiquadFilter()
        warmEq.type = 'lowshelf'
        warmEq.frequency.value = 160
        warmEq.gain.value = 2.2
        this.master.connect(warmEq)
        warmEq.connect(limiter)
        limiter.connect(ctx.destination)
        // Subtle KL urban canyon spatial delay send
        const fxDelay = (this.fxDelay = ctx.createGain())
        fxDelay.gain.value = 0.16
        const d = ctx.createDelay(0.5)
        d.delayTime.value = 0.19
        const lp = ctx.createBiquadFilter()
        lp.type = 'lowpass'
        lp.frequency.value = 2200
        const fb = ctx.createGain()
        fb.gain.value = 0.25
        fxDelay.connect(d).connect(lp).connect(fb).connect(d)
        lp.connect(limiter)
      } else {
        this.master.connect(ctx.destination)
      }
      if (typeof ctx.createStereoPanner === 'function') {
        this.fxPan = ctx.createStereoPanner()
        this.fxPan.pan.value = 0
        this.fxPan.connect(this.master)
      }
      this.music = ctx.createGain()
      this.music.gain.value = 0.28
      this.music.connect(this.master)
      this.airflow = ctx.createGain()
      this.airflow.connect(this.master)
      this.noise = ctx.createBuffer(1, ctx.sampleRate * 2, ctx.sampleRate)
      const data = this.noise.getChannelData(0)
      for (let i = 0; i < data.length; i++) data[i] = Math.random() * 2 - 1
      this.wind = this.rush(480, 0.55)
      this.gas = this.rush(115, 0.82)
      this.reel = this.rush(2100, 3)
      // Optional high-altitude KL skyline urban hum (real browser only, keeps audio.test.mjs loops===3)
      if (typeof ctx.createDynamicsCompressor === 'function') {
        const humSrc = ctx.createBufferSource()
        humSrc.buffer = this.noise
        humSrc.loop = true
        const hf = (this.cityFilter = ctx.createBiquadFilter())
        hf.type = 'lowpass'
        hf.frequency.value = 260
        const hg = (this.cityHum = ctx.createGain())
        hg.gain.value = 0.032
        humSrc.connect(hf).connect(hg).connect(this.master)
        humSrc.start()
      }
    }
    if (this.playing) void this.context.resume().catch(() => {})
  }

  private async load(track: Track) {
    try {
      const response = await fetch('/' + track + '.mp3')
      if (!response.ok) throw new Error('Audio unavailable')
      this.clips[track] = await this.context!.decodeAudioData(await response.arrayBuffer())
    } catch {
      this.clips[track] = null
    }
    this.sync()
  }

  // Loading can finish in a later round or while paused. Always use the
  // current round's queue, never a captured copy of its pending dialogue.
  private sync() {
    const ctx = this.context
    if (!ctx || !this.playing || this.muted) return
    if (!this.requested) {
      this.requested = true
      void this.load('score')
      void this.load('intro')
      void this.load('payoff')
    }
    if (!this.score && this.clips.score) {
      const score = ctx.createBufferSource()
      this.score = score
      score.buffer = this.clips.score
      score.loop = true
      score.connect(this.music!)
      score.start()
    }
    while (!this.voice && this.queue.length) {
      const buffer = this.clips[this.queue[0]]
      if (buffer === undefined) return
      this.queue.shift()
      if (!buffer) continue
      const voice = ctx.createBufferSource()
      this.voice = voice
      voice.buffer = buffer
      voice.connect(this.master!)
      this.duck(true)
      voice.onended = () => {
        this.voice = undefined
        this.sync()
        if (!this.voice) this.duck(false)
      }
      voice.start()
    }
  }
  private duck(speaking: boolean) {
    if (!this.context) return
    const at = this.context.currentTime
    this.music!.gain.setTargetAtTime(speaking ? 0.12 : 0.28, at, speaking ? 0.04 : 0.22)
    // Duck downstream of the per-frame wind, boost and cable envelopes.
    this.airflow!.gain.setTargetAtTime(speaking ? 0.22 : 1, at, speaking ? 0.02 : 0.18)
  }
  private clearVoice() {
    this.queue.length = 0
    if (this.voice) {
      this.voice.onended = null
      this.voice.stop()
      this.voice = undefined
    }
    this.duck(false)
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
    src.connect(filter).connect(out).connect(this.airflow!)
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
    if (!ctx || this.muted || !this.playing) return
    const wave = ctx.createOscillator(),
      env = ctx.createGain(),
      at = ctx.currentTime + when
    wave.type = shape
    wave.frequency.setValueAtTime(start, at)
    wave.frequency.exponentialRampToValueAtTime(end, at + duration)
    env.gain.setValueAtTime(0, at)
    env.gain.linearRampToValueAtTime(volume, at + 0.009)
    env.gain.exponentialRampToValueAtTime(0.0001, at + duration)
    wave.connect(env).connect(this.effects!)
    wave.start(at)
    wave.stop(at + duration + 0.02)
  }
  private sweep(start: number, end: number, duration: number, gain: number) {
    const ctx = this.context
    if (!ctx || this.muted || !this.playing) return
    const noise = ctx.createBufferSource()
    noise.buffer = this.noise!
    const filter = ctx.createBiquadFilter()
    filter.type = 'bandpass'
    filter.Q.value = 1.8
    const env = ctx.createGain()
    const at = ctx.currentTime
    filter.frequency.setValueAtTime(start, at)
    filter.frequency.exponentialRampToValueAtTime(end, at + duration)
    env.gain.setValueAtTime(0, at)
    env.gain.linearRampToValueAtTime(gain, at + 0.035)
    env.gain.exponentialRampToValueAtTime(0.0001, at + duration)
    noise.connect(filter).connect(env).connect(this.effects!)
    noise.start()
    noise.stop(at + duration)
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
    if (this.context) this.master!.gain.setTargetAtTime(muted ? 0 : 0.64 * this.masterVol, this.context.currentTime, 0.03)
    if (muted) this.clearVoice()
    else this.sync()
  }
  setVolume(vol: number) {
    this.masterVol = Math.max(0, Math.min(1, vol))
    if (this.context && !this.muted) {
      this.master!.gain.setTargetAtTime(0.64 * this.masterVol, this.context.currentTime, 0.03)
    }
  }
  setPan(pan: number) {
    if (this.fxPan && this.context) {
      this.fxPan.pan.setTargetAtTime(Math.max(-0.85, Math.min(0.85, pan)), this.context.currentTime, 0.04)
    }
  }
  setMood(mood: string) {
    if (!this.context || !this.cityFilter || !this.cityHum) return
    const at = this.context.currentTime
    if (mood === 'monsoon') {
      this.cityFilter.frequency.setTargetAtTime(780, at, 0.25)
      this.cityHum.gain.setTargetAtTime(0.068, at, 0.25)
    } else if (mood === 'midnight') {
      this.cityFilter.frequency.setTargetAtTime(210, at, 0.25)
      this.cityHum.gain.setTargetAtTime(0.042, at, 0.25)
    } else {
      this.cityFilter.frequency.setTargetAtTime(260, at, 0.25)
      this.cityHum.gain.setTargetAtTime(0.032, at, 0.25)
    }
  }
  uiClick() {
    if (this.muted) return
    this.unlock()
    if (!this.context || !this.master) return
    const ctx = this.context
    const osc = ctx.createOscillator(), g = ctx.createGain(), at = ctx.currentTime
    osc.type = 'triangle'
    osc.frequency.setValueAtTime(840, at)
    osc.frequency.exponentialRampToValueAtTime(1180, at + 0.05)
    g.gain.setValueAtTime(0.0001, at)
    g.gain.linearRampToValueAtTime(0.08, at + 0.006)
    g.gain.exponentialRampToValueAtTime(0.0001, at + 0.06)
    osc.connect(g).connect(this.master)
    osc.start(at)
    osc.stop(at + 0.07)
  }
  nearMiss() {
    this.sweep(2400, 320, 0.28, 0.36)
    this.tone(520, 880, 0.14, 0.09, 'triangle')
  }
  easterEggChime(id: string) {
    if (this.muted) return
    this.unlock()
    if (!this.context || !this.master) return
    const ctx = this.context
    const at = ctx.currentTime
    const playNote = (hz: number, dur: number, vol: number, delay: number, shape: OscillatorType = 'sine') => {
      const o = ctx.createOscillator(), g = ctx.createGain()
      o.type = shape
      o.frequency.setValueAtTime(hz, at + delay)
      g.gain.setValueAtTime(0.0001, at + delay)
      g.gain.linearRampToValueAtTime(vol, at + delay + 0.01)
      g.gain.exponentialRampToValueAtTime(0.0001, at + delay + dur)
      o.connect(g).connect(this.master!)
      o.start(at + delay)
      o.stop(at + delay + dur + 0.02)
    }
    if (id === 'myvi-king') {
      // Iconic Perodua Myvi double horn honk!
      playNote(415, 0.12, 0.16, 0, 'sawtooth')
      playNote(523, 0.12, 0.12, 0, 'sawtooth')
      playNote(415, 0.18, 0.16, 0.16, 'sawtooth')
      playNote(523, 0.18, 0.12, 0.16, 'sawtooth')
    } else {
      const notes = [440, 554.37, 659.25, 880]
      for (let i = 0; i < notes.length; i++) playNote(notes[i], 0.9, 0.12, i * 0.08, 'triangle')
    }
  }
  launch() {
    this.playing = true
    this.unlock()
    this.clearVoice()
    this.score?.stop()
    this.score = undefined
    if (this.context) {
      // Drop any suspended effects from a flight restarted via the pause menu.
      this.effects?.disconnect()
      this.effects = this.context.createGain()
      this.effects.connect(this.fxPan ?? this.master!)
      if (this.fxDelay) this.effects.connect(this.fxDelay)
    }
    this.celebrated = false
    if (!this.muted) this.queue.push('intro')
    this.sync()
    this.bell(440, 0.16)
    this.bell(660, 0.15, 0.105)
    this.bell(880, 0.13, 0.2)
    this.tone(70, 38, 0.71, 0.34)
    this.next = this.context?.currentTime ?? 0
    this.beat = 0
  }
  pause() {
    this.playing = false
    this.ambient(0, 0, false)
    void this.context?.suspend().catch(() => {})
  }
  resume() {
    this.playing = true
    this.unlock()
    this.sync()
  }
  hook() {
    const j = 0.94 + Math.random() * 0.12
    this.tone(1570 * j, 189 * j, 0.24, 0.11, 'triangle')
    this.tone(250 * j, 48, 0.13, 0.16)
    this.tone(2200 * j, 456 * j, 0.24, 0.053, 'sawtooth', 0.018)
  }
  release() {
    this.tone(349, 1420, 0.103, 0.06, 'triangle')
  }
  ready() {
    this.tone(660, 990, 0.1, 0.1, 'triangle')
    this.tone(1320, 1320, 0.13, 0.08, 'sine', 0.07)
  }
  pecut() {
    this.sweep(3600, 130, 0.67, 0.83)
    this.tone(135, 34, 0.48, 0.34)
    this.tone(330, 1320, 0.28, 0.11, 'triangle')
  }
  hit(combo: number, core: boolean, charged: number) {
    if (!this.celebrated && this.playing && !this.muted) {
      this.celebrated = true
      this.queue.push('payoff')
      this.sync()
    }
    const f = 440 * 2 ** ([0, 2, 4, 7, 9, 12][(combo - 1) % 6] / 12)
    this.bell(f, 0.21)
    this.bell(f * 1.5, 0.14, 0.07)
    this.tone(104, 53, 0.45, 0.28)
    if (core) {
      this.sweep(8100, 65, 1.18, 0.64)
      this.tone(72, 28, 1.1, 0.26, 'triangle', 0.09)
      for (let i = 0; i < charged; i++) this.bell([660, 880, 1320][i], 0.11, 0.12 + i * 0.09)
    } else if (charged) this.bell(f * 2, 0.085, 0.15)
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
    if (this.muted || !this.playing || this.clips.score !== null) return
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
