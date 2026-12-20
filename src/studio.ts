export type MoodId = 'senja' | 'monsoon' | 'midnight' | 'fajar'

export interface MoodPreset {
  id: MoodId
  label: string
  exposure: number
  bloom: number
  hazeScale: number
  skyTint: [number, number, number]
  fogBase: [number, number, number]
  fogSun: [number, number, number]
  sunLight: [number, number, number]
  ambientLight: [number, number, number]
  rayTint: [number, number, number]
  windowBoost: number
  wetness: number
  stormMode: number
}

export const MOODS: Record<MoodId, MoodPreset> = {
  senja: {
    id: 'senja',
    label: 'Senja KLCC',
    exposure: 1.05,
    bloom: 0.54,
    hazeScale: 1.0,
    skyTint: [1.14, 0.92, 0.95],
    fogBase: [0.195, 0.146, 0.268],
    fogSun: [1.78, 0.58, 0.12],
    sunLight: [1.06, 0.48, 0.2],
    ambientLight: [0.21, 0.255, 0.42],
    rayTint: [1.0, 0.65, 0.38],
    windowBoost: 1.08,
    wetness: 0.35,
    stormMode: 0,
  },
  monsoon: {
    id: 'monsoon',
    label: 'Monsoon Ribut',
    exposure: 0.98,
    bloom: 0.48,
    hazeScale: 1.28,
    skyTint: [0.56, 0.74, 1.18],
    fogBase: [0.09, 0.15, 0.26],
    fogSun: [0.46, 0.78, 1.12],
    sunLight: [0.45, 0.72, 1.08],
    ambientLight: [0.17, 0.27, 0.44],
    rayTint: [0.55, 0.85, 1.15],
    windowBoost: 1.45,
    wetness: 0.95,
    stormMode: 1,
  },
  midnight: {
    id: 'midnight',
    label: 'Midnight Neon',
    exposure: 1.08,
    bloom: 0.64,
    hazeScale: 0.92,
    skyTint: [0.34, 0.4, 0.82],
    fogBase: [0.055, 0.075, 0.18],
    fogSun: [0.85, 0.32, 0.95],
    sunLight: [0.58, 0.45, 1.0],
    ambientLight: [0.12, 0.16, 0.34],
    rayTint: [0.75, 0.55, 1.1],
    windowBoost: 1.85,
    wetness: 0.72,
    stormMode: 0,
  },
  fajar: {
    id: 'fajar',
    label: 'Fajar Titiwangsa',
    exposure: 1.08,
    bloom: 0.56,
    hazeScale: 1.06,
    skyTint: [1.18, 1.06, 0.98],
    fogBase: [0.24, 0.28, 0.38],
    fogSun: [1.65, 0.92, 0.45],
    sunLight: [1.18, 0.76, 0.44],
    ambientLight: [0.3, 0.37, 0.5],
    rayTint: [1.08, 0.84, 0.56],
    windowBoost: 0.68,
    wetness: 0.25,
    stormMode: 0,
  },
}

export type EggId = 'klcc-skybridge' | 'menara-kl' | 'merdeka-118' | 'myvi-king' | 'wau-senja'

export interface EggMeta {
  id: EggId
  title: string
  lore: string
  hint: string
}

export const EASTER_EGGS: EggMeta[] = [
  {
    id: 'klcc-skybridge',
    title: 'KLCC Skybridge Thread',
    lore: 'Threaded the stainless double-decker skybridge between Towers 1 & 2!',
    hint: 'Fly close to the Petronas Twin Towers skybridge, or type KLCC.',
  },
  {
    id: 'menara-kl',
    title: 'Menara KL Spire Salute',
    lore: 'Crowned Bukit Nanas beside Menara Kuala Lumpur’s golden pod.',
    hint: 'Soar past Menara KL’s observation deck, or type MENARA.',
  },
  {
    id: 'merdeka-118',
    title: 'Merdeka 118 Summit',
    lore: 'Reached Southeast Asia’s tallest faceted diamond spire at 330m+!',
    hint: 'Climb past 330m altitude or fly near Merdeka 118 (or type MERDEKA).',
  },
  {
    id: 'myvi-king',
    title: 'King of the Road (Myvi)',
    lore: 'Even at 160m above AKLEH, a flying white Perodua Myvi flashes high-beams!',
    hint: 'Spot the glowing Flying Myvi cruising above the highway, or type MYVI.',
  },
  {
    id: 'wau-senja',
    title: 'Wau Bulan Thermal',
    lore: 'Rode the Golden Triangle thermal alongside Kelantan’s soaring moon kites.',
    hint: 'Chain a 3× combo, pull 2 Pecut boosts, or type WAU.',
  },
]

export interface StudioPerf {
  fps: number
  frameMs: number
  drawCalls: number
  triangles: number
  geometries: number
  textures: number
  dpr: number
  qualityTier: 'ULTRA' | 'HIGH' | 'BALANCED'
  easterEggsFound: number
  mood: MoodId
}

export interface StudioTuning {
  mood: MoodId
  exposure: number
  haze: number
  bloom: number
  punch: number
  volume: number
  photoMode: boolean
}

declare global {
  interface Window {
    __STUDIO_PERF__?: StudioPerf
  }
}

const STORAGE_KEY = 'angin-kl-eggs-v1'

export class StudioController {
  open = false
  tuning: StudioTuning = {
    mood: 'senja',
    exposure: MOODS.senja.exposure,
    haze: 1.0,
    bloom: MOODS.senja.bloom,
    punch: 1.0,
    volume: 0.85,
    photoMode: false,
  }
  found = new Set<EggId>()
  private toastTimer = 0
  private hud = document.getElementById('studio-hud')!
  private btn = document.getElementById('studio-btn') as HTMLButtonElement
  private toast = document.getElementById('egg-toast')!
  private photoExit = document.getElementById('photo-exit')!
  private eggCountEl = document.getElementById('egg-count')!
  private eggListEl = document.getElementById('egg-list')!
  private moodBtns = new Map<MoodId, HTMLButtonElement>()
  private slExposure = document.getElementById('sl-exposure') as HTMLInputElement
  private slHaze = document.getElementById('sl-haze') as HTMLInputElement
  private slBloom = document.getElementById('sl-bloom') as HTMLInputElement
  private slPunch = document.getElementById('sl-punch') as HTMLInputElement
  private slVol = document.getElementById('sl-vol') as HTMLInputElement
  private outExposure = document.getElementById('out-exposure') as HTMLOutputElement
  private outHaze = document.getElementById('out-haze') as HTMLOutputElement
  private outBloom = document.getElementById('out-bloom') as HTMLOutputElement
  private outPunch = document.getElementById('out-punch') as HTMLOutputElement
  private outVol = document.getElementById('out-vol') as HTMLOutputElement
  private pfFps = document.getElementById('pf-fps')!
  private pfMs = document.getElementById('pf-ms')!
  private pfDraws = document.getElementById('pf-draws')!
  private pfTris = document.getElementById('pf-tris')!
  private pfDpr = document.getElementById('pf-dpr')!
  private pfTier = document.getElementById('pf-tier')!

  constructor(
    private callbacks: {
      onMood: (mood: MoodId) => void
      onTuning: (tuning: StudioTuning) => void
      onPhotoMode: (active: boolean) => void
      onEggDiscovered: (id: EggId) => void
      onUiClick: () => void
    },
  ) {
    this.loadEggs()
    this.buildMoods()
    this.renderEggList()
    this.bind()
  }

  private loadEggs() {
    try {
      const raw = localStorage.getItem(STORAGE_KEY)
      if (!raw) return
      const arr = JSON.parse(raw)
      if (Array.isArray(arr)) {
        for (const id of arr) {
          if (EASTER_EGGS.some((e) => e.id === id)) this.found.add(id as EggId)
        }
      }
    } catch {
      // Optional storage
    }
  }

  private saveEggs() {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify([...this.found]))
    } catch {
      // Optional storage
    }
  }

  private buildMoods() {
    const root = document.getElementById('studio-moods')!
    root.innerHTML = ''
    for (const preset of Object.values(MOODS)) {
      const b = document.createElement('button')
      b.type = 'button'
      b.className = 'studio-pill' + (preset.id === this.tuning.mood ? ' active' : '')
      b.textContent = preset.label
      b.onclick = () => {
        this.callbacks.onUiClick()
        this.setMood(preset.id)
      }
      root.appendChild(b)
      this.moodBtns.set(preset.id, b)
    }
  }

  private bind() {
    this.btn.onclick = () => {
      this.callbacks.onUiClick()
      this.toggle()
    }
    document.getElementById('studio-close')!.onclick = () => {
      this.callbacks.onUiClick()
      this.setOpen(false)
    }
    document.getElementById('btn-photo')!.onclick = () => {
      this.callbacks.onUiClick()
      this.setPhotoMode(!this.tuning.photoMode)
    }
    document.getElementById('btn-reset-tuning')!.onclick = () => {
      this.callbacks.onUiClick()
      this.setMood('senja')
      this.tuning.haze = 1.0
      this.tuning.punch = 1.0
      this.tuning.volume = 0.85
      this.syncSliders()
      this.callbacks.onTuning(this.tuning)
    }
    const wire = (el: HTMLInputElement, fn: (v: number) => void) => {
      el.addEventListener('input', () => {
        fn(parseFloat(el.value))
        this.syncSliders()
        this.callbacks.onTuning(this.tuning)
      })
    }
    wire(this.slExposure, (v) => (this.tuning.exposure = v))
    wire(this.slHaze, (v) => (this.tuning.haze = v))
    wire(this.slBloom, (v) => (this.tuning.bloom = v))
    wire(this.slPunch, (v) => (this.tuning.punch = v))
    wire(this.slVol, (v) => (this.tuning.volume = v))
    this.syncSliders()
  }

  private syncSliders() {
    this.slExposure.value = String(this.tuning.exposure)
    this.outExposure.textContent = this.tuning.exposure.toFixed(2)
    this.slHaze.value = String(this.tuning.haze)
    this.outHaze.textContent = this.tuning.haze.toFixed(2)
    this.slBloom.value = String(this.tuning.bloom)
    this.outBloom.textContent = this.tuning.bloom.toFixed(2)
    this.slPunch.value = String(this.tuning.punch)
    this.outPunch.textContent = this.tuning.punch.toFixed(2)
    this.slVol.value = String(this.tuning.volume)
    this.outVol.textContent = Math.round(this.tuning.volume * 100) + '%'
  }

  setMood(id: MoodId) {
    const preset = MOODS[id]
    this.tuning.mood = id
    this.tuning.exposure = preset.exposure
    this.tuning.bloom = preset.bloom
    for (const [k, b] of this.moodBtns) b.classList.toggle('active', k === id)
    this.syncSliders()
    this.callbacks.onMood(id)
    this.callbacks.onTuning(this.tuning)
  }

  toggle() {
    this.setOpen(!this.open)
  }

  setOpen(next: boolean) {
    this.open = next
    this.hud.hidden = !next
    this.btn.classList.toggle('active', next)
  }

  setPhotoMode(active: boolean) {
    this.tuning.photoMode = active
    document.body.classList.toggle('photo-mode', active)
    this.photoExit.hidden = !active
    if (active) this.setOpen(false)
    const btn = document.getElementById('btn-photo')
    if (btn) btn.textContent = active ? 'Exit Photo (P)' : 'Photo Mode (P)'
    this.callbacks.onPhotoMode(active)
  }

  discoverEgg(id: EggId) {
    const already = this.found.has(id)
    const meta = EASTER_EGGS.find((e) => e.id === id)
    if (!meta) return
    if (!already) {
      this.found.add(id)
      this.saveEggs()
      this.renderEggList()
    }
    this.callbacks.onEggDiscovered(id)
    this.showToast(
      already ? `${meta.title} · Revisited` : `KL Landmark Egg (${this.found.size}/${EASTER_EGGS.length})`,
      `${meta.title} — ${meta.lore}`,
    )
  }

  private showToast(kicker: string, body: string) {
    window.clearTimeout(this.toastTimer)
    this.toast.innerHTML = `<span class="egg-kicker">${kicker}</span><strong>${body}</strong>`
    this.toast.classList.add('show')
    this.toastTimer = window.setTimeout(() => this.toast.classList.remove('show'), 4500)
  }

  private renderEggList() {
    this.eggCountEl.textContent = `${this.found.size} / ${EASTER_EGGS.length}`
    this.eggListEl.innerHTML = EASTER_EGGS.map((e) => {
      const ok = this.found.has(e.id)
      return `<li class="${ok ? 'found' : ''}"><b>${ok ? '✦ ' + e.title : '✧ Undiscovered'}</b><small>${ok ? e.lore : e.hint}</small></li>`
    }).join('')
  }

  updatePerfDisplay(perf: StudioPerf) {
    if (!this.open) return
    this.pfFps.textContent = String(Math.round(perf.fps))
    this.pfMs.textContent = perf.frameMs.toFixed(1) + 'ms'
    this.pfDraws.textContent = String(perf.drawCalls)
    this.pfTris.textContent = (perf.triangles / 1000).toFixed(1) + 'k'
    this.pfDpr.textContent = perf.dpr.toFixed(2)
    this.pfTier.textContent = perf.qualityTier
  }
}
