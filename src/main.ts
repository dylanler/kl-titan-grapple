import './style.css'
import * as T from 'three'
import { View, panorama } from './renderer'
import { buildCity, skyRelics, updateSkyRelics } from './city'
import { Runner } from './runner'
import { Effects } from './effects'
import { createTargets } from './targets'
import { Flight, type Input } from './flight'
import { Soundtrack } from './audio'
import { StudioController, type EggId } from './studio'

const view = new View()
const { camera, scene } = view
const blocks = buildCity(scene)
const runner = new Runner(scene)
const fx = new Effects(scene)
const targets = createTargets(scene)
const sound = new Soundtrack()
const $ = (id: string) => document.getElementById(id)!
const panel = $('panel') as HTMLDialogElement
const coarse = matchMedia('(pointer: coarse)')
const reducedMotion = matchMedia('(prefers-reduced-motion: reduce)')
const keys = new Set<string>()
const held = new Map<number, string>()
const pending = new Set<string>()
const input: Input = { cables: [false, false], steer: 0, climb: 0, boost: false, slash: false }
const stick = new T.Vector2(),
  drag = new T.Vector2()
let finger = -1
let mouse = 0
let mode: 'menu' | 'flying' | 'paused' = 'menu'
let time = 1,
  bank = 0,
  boost = 0,
  flash = 0,
  cameraHeading = 0,
  cameraPitch = 0
let demo = 1,
  elapsed = 0,
  roll = 0,
  rollSide = 1,
  kick = 0,
  noticeTime = 0,
  accumulator = 0,
  animating = true,
  nearMissCd = 0,
  perfAccum = 0,
  chantBuffer = '',
  lightningFlash = 0
const _klccPos = new T.Vector3(278, 174, -696)
const _menaraPos = new T.Vector3(-72, 295, -879)
const _merdekaPos = new T.Vector3(820, 420, -1210)
const _raycaster = new T.Raycaster()
const _ndc = new T.Vector2()

const studio = new StudioController({
  onMood(mood) {
    sound.setMood(mood)
    view.applyTuning(studio.tuning)
  },
  onTuning(tuning) {
    sound.setVolume(tuning.volume)
    view.applyTuning(tuning)
  },
  onPhotoMode() {
    // Handled cleanly via body.photo-mode CSS class
  },
  onEggDiscovered(id: EggId) {
    sound.easterEggChime(id)
    flash = Math.max(flash, 0.24)
    kick = Math.max(kick, 0.55)
    if (id === 'myvi-king') fx.hook(skyRelics.myvi.position)
    else if (id === 'wau-senja') fx.hook(skyRelics.kites[0]?.position ?? game.position)
  },
  onUiClick() {
    sound.uiClick()
  },
})
view.applyTuning(studio.tuning)
let best = 0
try {
  best = Number(localStorage.getItem('angin-best')) || 0
  sound.mute(localStorage.getItem('angin-muted') === '1')
} catch {
  /* Storage may be disabled in private browsing. */
}
const pad = (x: number) => String(x).padStart(6, '0')
$('best').textContent = pad(best)
function notify(s: string) {
  $('notice').textContent = s
  noticeTime = 1.16
}
const game = new Flight(blocks, targets, (event) => {
  switch (event.type) {
      case 'hook':
      fx.hook(event.point)
      sound.setPan(Math.max(-0.75, Math.min(0.75, (event.point.x - game.position.x) * 0.008)))
      sound.hook()
      break
    case 'release':
      sound.release()
      break
    case 'ready':
      sound.ready()
      break
    case 'pecut':
      roll = 1
      rollSide = game.bank < 0 ? 1 : -1
      kick = 1
      sound.pecut()
      if (game.launches >= 2 && !studio.found.has('wau-senja')) studio.discoverEgg('wau-senja')
      break
    case 'cut':
      fx.cut()
      sound.cut()
      break
    case 'reset':
      notify('Back in KLCC')
      break
    case 'bump':
      notify(event.lostCharges ? 'Impact · Petir lost' : 'Impact')
      roll = kick = 0
      flash = 0.35
      sound.bump()
      break
    case 'hit':
      sound.hit(game.combo, event.core, event.core && !event.timed ? 0 : event.charged)
      fx.impact(event.point, event.core, event.charged, camera.quaternion)
      fx.cut()
      flash = event.core ? 0.21 : 0.18
      if (event.core) kick = 0.84
      let label = event.core ? 'Storm core' : 'Wau ring'
      if (event.core && event.charged) label = event.timed ? 'Petir ×' + event.charged : 'Assist'
      else if (event.charged) label = 'Petir ' + game.charges + '/3'
      notify(`${label}   +${event.points}`)
      if (game.combo >= 3 && !studio.found.has('wau-senja')) studio.discoverEgg('wau-senja')
      if (game.score > best) {
        best = game.score
        $('best').textContent = pad(best)
        try {
          localStorage.setItem('angin-best', String(best))
        } catch {
          /* Optional */
        }
      }
  }
})

const bearing = new T.Vector3(),
  headingInverse = new T.Quaternion(),
  screen = new T.Vector3()
function renderBearing() {
  let nearest = Infinity,
    found = false
  headingInverse.copy(camera.quaternion).invert()
  const widget = $('bearing')
  for (const t of targets) {
    if (!t.active) continue
    const range = t.center.distanceTo(game.position)
    if (range < nearest) {
      nearest = range
      bearing.copy(t.center).sub(camera.position).applyQuaternion(headingInverse)
    }
    if (range < 540) {
      screen.copy(t.center).project(camera)
      if (screen.z < 1 && Math.abs(screen.x) < 0.94 && Math.abs(screen.y) < 0.93) {
        found = true
        break
      }
    }
  }
  widget.hidden = found || !Number.isFinite(nearest)
  if (widget.hidden) return
  const angle = Math.atan2(bearing.x, bearing.y - bearing.z * 0.23)
  const left = 50 + Math.sin(angle) * 38
  const top = 49 - Math.cos(angle) * 28
  widget.style.left = left + '%'
  widget.style.top = top + '%'
  widget.querySelector('span')!.style.transform = 'rotate(' + angle + 'rad)'
  widget.querySelector('b')!.textContent = Math.round(nearest) + ' M'
}
const cue = $('cue')
const cueText = cue.querySelector('span')!
const cueMeter = cue.querySelector('i')!
const charges = $('petir').querySelectorAll('i')
function showCue(state: string, text: string, amount = 0) {
  cue.hidden = false
  if (cue.dataset.state !== state) cue.dataset.state = state
  if (cueText.textContent !== text) cueText.textContent = text
  cueMeter.style.transform = 'scaleX(' + amount + ')'
}
function renderCue() {
  const attached = game.anchors.some(Boolean)
  $('hud').classList.toggle('ready', game.ready)
  $('petir').hidden = !game.charges
  charges.forEach((pip, i) => pip.classList.toggle('charged', game.charges > i))
  const strike = game.strikeCue
  $('hud').classList.toggle('strike', strike)
  if (strike) showCue('strike', coarse.matches ? 'Tap Slash' : 'Tap F · Slash')
  else if (game.ready) showCue('ready', 'Release!', game.chargeProgress)
  else if (attached && game.chargeProgress > 0)
    showCue('swing', game.launches ? 'Hold' : 'Release on cyan', game.chargeProgress)
  else if (attached && !game.launches) showCue('retry', 'Late · Rehook')
  else if (game.rush > 0) showCue('rush', game.charges ? 'Pecut' : 'Pecut · Catch a ring', game.rush)
  else if (!game.launches && elapsed < 5 && elapsed > 0.45 && !noticeTime)
    showCue('learn', coarse.matches ? 'Hold L or R · Swing' : 'Hold Q or E · Swing')
  else cue.hidden = true
}
function updateReading(id: string, value: string) {
  const el = $(id)
  if (el.textContent !== value) el.textContent = value
}
function renderHud() {
  renderBearing()
  renderCue()
  for (let i = 0; i < 2; i++) {
    $('key-' + i).classList.toggle('active', !!game.anchors[i])
  }
  const gas = Math.round(game.gas)
  updateReading('gas', gas + '%')
  const bar = $('gas-bar').firstElementChild as HTMLElement
  bar.style.transform = 'scaleX(' + game.gas / 100 + ')'
  bar.style.background = gas < 24 ? '#ff7548' : ''
  updateReading('score', pad(game.score))
  updateReading('speed', Math.round(game.velocity.length() * 3.6).toString())
  updateReading('altitude', Math.round(game.position.y) + ' M')
  updateReading('combo', game.combo > 1 ? '×' + game.combo : '')
  $('combo').style.setProperty('--life', String(game.comboLife))
  updateReading('rings', String(game.rings))
  updateReading('cores', String(game.cores))
  $('notice').style.opacity = String(Math.min(1, noticeTime * 3))
}

function clear() {
  keys.clear()
  pending.clear()
  held.clear()
  mouse = 0
  finger = -1
  stick.set(0, 0)
  document.querySelectorAll('.pressed').forEach((e) => e.classList.remove('pressed'))
}
function isHeld(k: string) {
  for (const v of held.values()) if (v === k) return true
  return false
}
function readInput() {
  const down = (k: string) => keys.has(k) || pending.has(k) || isHeld(k)
  input.cables[0] = down('KeyQ') || !!(mouse & 1)
  input.cables[1] = down('KeyE') || !!(mouse & 2)
  input.steer =
    stick.x || Number(down('KeyD') || down('ArrowRight')) - Number(down('KeyA') || down('ArrowLeft'))
  input.climb = stick.y || Number(down('KeyS') || down('ArrowDown')) - Number(down('KeyW') || down('ArrowUp'))
  input.slash = down('KeyF') || down('ShiftLeft') || down('ShiftRight')
  input.boost = down('Space')
}
function setMode(next: typeof mode) {
  mode = next
  document.body.dataset.mode = mode
  clear()
  accumulator = 0
  if (mode !== 'flying') sound.pause()
  animating = mode !== 'paused'
  if (animating) previous = performance.now()
}
function start() {
  panel.close()
  game.reset()
  fx.reset()
  elapsed = roll = kick = 0
  demo = 1
  boost = bank = flash = noticeTime = cameraHeading = cameraPitch = 0
  setMode('flying')
  sound.launch()
  renderHud()
}
function showPanel(guide: boolean) {
  $('panel-title').textContent = guide ? 'Controls' : 'Flight paused'
  $('guide').hidden = !guide
  $('paused').hidden = guide
  $('summary').textContent =
    `${pad(game.score)} pts  ·  ${game.rings} ring${game.rings === 1 ? '' : 's'}  ·  ${game.cores} core${game.cores === 1 ? '' : 's'}  ·  ${game.launches} Pecut`
  if (!panel.open) panel.showModal()
  $(guide ? 'got-it' : 'resume').focus({ preventScroll: true })
}
function pause() {
  if (mode !== 'flying') return
  game.cancelInputs()
  setMode('paused')
  showPanel(false)
}
function resume() {
  panel.close()
  setMode('flying')
  sound.resume()
}
function dismiss() {
  if (mode === 'paused') {
    if (!$('guide').hidden) showPanel(false)
    else resume()
  } else panel.close()
}
function audioIcon() {
  const on = !sound.muted,
    btn = $('audio')
  btn.title = (on ? 'Mute' : 'Unmute') + ' audio (M)'
  btn.setAttribute('aria-label', btn.title)
  btn.querySelector('use')!.setAttribute('href', on ? '#sound' : '#mute')
}
function toggleAudio() {
  sound.unlock()
  sound.mute(!sound.muted)
  if (!sound.muted) sound.release()
  try {
    localStorage.setItem('angin-muted', sound.muted ? '1' : '0')
  } catch {
    /* Optional */
  }
  audioIcon()
}
audioIcon()
$('start').onclick = start
$('break').onclick = pause
$('resume').onclick = resume
$('restart').onclick = start
$('back').onclick = () => {
  panel.close()
  setMode('menu')
  game.reset()
  fx.reset()
  roll = kick = 0
  demo = 1
  boost = bank = flash = 0
}
$('controls').onclick = $('help').onclick = () => showPanel(true)
$('got-it').onclick = $('close-panel').onclick = dismiss
panel.addEventListener('cancel', (e) => {
  e.preventDefault()
  dismiss()
})
panel.addEventListener('click', (e) => {
  if (e.target !== panel) return
  const r = panel.getBoundingClientRect()
  if (e.clientX < r.left || e.clientX > r.right || e.clientY < r.top || e.clientY > r.bottom) dismiss()
})
$('audio').onclick = toggleAudio
if (!document.fullscreenEnabled) $('fullscreen').style.display = 'none'
$('fullscreen').onclick = async () => {
  if (document.fullscreenElement) await document.exitFullscreen()
  else await document.documentElement.requestFullscreen()
}
document.addEventListener('fullscreenchange', () => {
  const full = !!document.fullscreenElement
  const btn = $('fullscreen')
  btn.querySelector('use')!.setAttribute('href', full ? '#shrink' : '#expand')
  btn.title = full ? 'Exit fullscreen' : 'Fullscreen'
  btn.setAttribute('aria-label', btn.title)
})
window.addEventListener('keydown', (e) => {
  if (e.ctrlKey || e.metaKey || e.altKey) return
  if (e.code === 'F2' && !e.repeat) {
    e.preventDefault()
    studio.toggle()
    return
  }
  const inInput =
    e.target instanceof HTMLInputElement ||
    e.target instanceof HTMLTextAreaElement ||
    e.target instanceof HTMLSelectElement
  if (inInput) {
    if (e.code === 'Escape' && !e.repeat) {
      studio.setOpen(false)
      ;(e.target as HTMLElement).blur()
    }
    return
  }
  if (e.code === 'KeyP' && !e.repeat && !panel.open) {
    e.preventDefault()
    studio.setPhotoMode(!studio.tuning.photoMode)
    return
  }
  if (e.code === 'Escape' && !e.repeat) {
    if (studio.tuning.photoMode) {
      studio.setPhotoMode(false)
      e.preventDefault()
      return
    }
    if (studio.open) {
      studio.setOpen(false)
      e.preventDefault()
      return
    }
  }
  if (e.code === 'KeyM' && !e.repeat) toggleAudio()
  // Secret KL landmark chants (KLCC, MENARA, MERDEKA, MYVI, WAU)
  if (!e.repeat && e.key.length === 1 && /[a-z]/i.test(e.key)) {
    chantBuffer = (chantBuffer + e.key.toUpperCase()).slice(-8)
    if (chantBuffer.endsWith('KLCC')) {
      studio.discoverEgg('klcc-skybridge')
      chantBuffer = ''
    } else if (chantBuffer.endsWith('MENARA')) {
      studio.discoverEgg('menara-kl')
      chantBuffer = ''
    } else if (chantBuffer.endsWith('MERDEKA')) {
      studio.discoverEgg('merdeka-118')
      chantBuffer = ''
    } else if (chantBuffer.endsWith('MYVI')) {
      studio.discoverEgg('myvi-king')
      chantBuffer = ''
    } else if (chantBuffer.endsWith('WAU')) {
      studio.discoverEgg('wau-senja')
      chantBuffer = ''
    }
  }
  if (panel.open) {
    if (e.code === 'KeyP' && !e.repeat && mode === 'paused' && $('guide').hidden) resume()
    return
  }
  if (
    mode === 'menu' &&
    (e.code === 'Enter' || e.code === 'Space') &&
    !(e.target instanceof HTMLButtonElement)
  ) {
    e.preventDefault()
    if (!e.repeat) start()
    return
  }
  if (mode !== 'flying') return
  if (e.code === 'Escape') {
    if (!e.repeat) pause()
    e.preventDefault()
    return
  }
  if (e.code === 'Space' || e.code.startsWith('Arrow')) e.preventDefault()
  if (e.repeat) return
  pending.add(e.code)
  keys.add(e.code)
})
window.addEventListener('keyup', (e) => keys.delete(e.code))
window.addEventListener('blur', () => {
  clear()
  pause()
})
document.addEventListener('visibilitychange', () => {
  if (document.hidden) pause()
})
window.addEventListener('contextmenu', (e) => e.preventDefault())
view.renderer.domElement.addEventListener('mousedown', (e) => {
  if (e.button === 0 && (mode === 'menu' || studio.tuning.photoMode)) {
    const rect = view.renderer.domElement.getBoundingClientRect()
    _ndc.set(((e.clientX - rect.left) / rect.width) * 2 - 1, -((e.clientY - rect.top) / rect.height) * 2 + 1)
    _raycaster.setFromCamera(_ndc, camera)
    if (_raycaster.intersectObject(skyRelics.myvi, true).length > 0) {
      studio.discoverEgg('myvi-king')
      return
    }
    for (const k of skyRelics.kites) {
      if (_raycaster.intersectObject(k, true).length > 0) {
        studio.discoverEgg('wau-senja')
        return
      }
    }
  }
  if (mode === 'flying' && !studio.tuning.photoMode && (e.button === 0 || e.button === 2)) {
    mouse = e.buttons
    pending.add(e.button === 0 ? 'KeyQ' : 'KeyE')
  }
})
window.addEventListener('mouseup', (e) => (mouse &= e.buttons))
window.addEventListener('pointerdown', (e) => {
  if (e.pointerType === 'mouse' || mode !== 'flying') return
  const el = e.target as HTMLElement
  if (el.dataset.code) {
    e.preventDefault()
    el.setPointerCapture(e.pointerId)
    held.set(e.pointerId, el.dataset.code)
    pending.add(el.dataset.code)
    el.classList.add('pressed')
  } else if (el.id === 'world' && finger === -1) {
    e.preventDefault()
    drag.set(e.clientX, e.clientY)
    finger = e.pointerId
  }
})
window.addEventListener('pointermove', (e) => {
  if (finger === e.pointerId) {
    stick.set((e.clientX - drag.x) / 72, (drag.y - e.clientY) / 72).clampScalar(-1, 1)
  }
})
function endTouch(e: PointerEvent) {
  if (finger === e.pointerId) {
    stick.set(0, 0)
    finger = -1
  }
  const code = held.get(e.pointerId)
  if (e.type === 'pointercancel' && code) {
    pending.delete(code)
    if (code === 'KeyQ' || code === 'KeyE') game.cancelRelease()
  }
  held.delete(e.pointerId)
  ;(e.target as HTMLElement).classList.remove('pressed')
}
window.addEventListener('pointerup', endTouch)
window.addEventListener('pointercancel', endTouch)

const introAnchors = [new T.Vector3(), new T.Vector3()]
const camLocal = new T.Vector3(),
  camFlight = new T.Vector3(),
  axis = new T.Vector3(0, 1, 0)
const lerp = T.MathUtils.lerp
function pose(dt: number) {
  const { position, velocity } = game
  const menu = mode === 'menu'
  const speed = velocity.length()
  const aspect = camera.aspect,
    portrait = aspect <= 0.8
  const drift = Math.sin(time * 0.32)
  bank = T.MathUtils.damp(bank, game.bank, 6.5, dt)
  boost = T.MathUtils.damp(boost, game.boosting ? 1 : 0, 5, dt)
  const introYaw = portrait ? -0.192 + drift * 0.025 : aspect < 1.18 ? -0.141 + drift * 0.02 : drift * 0.019
  if (menu) {
    position.set(8 * Math.sin(0.23 * time), 200 + 2 * Math.sin(0.44 * time), 14 * Math.cos(0.31 * time))
    introAnchors[0].set(-139, 355, -130)
    introAnchors[1].set(195, 275, -119)
  }
  const d = demo * demo * (3 - 2 * demo)
  const heading = -game.yaw
  const diff = heading - cameraHeading
  cameraHeading += Math.atan2(Math.sin(diff), Math.cos(diff)) * (1 - Math.exp(-dt * 7))
  cameraPitch = T.MathUtils.damp(cameraPitch, Math.atan2(velocity.y, speed) * 0.57, 4.6, dt)
  const z = portrait ? 5.35 : 4.35 + Math.max(0, 1.45 - aspect) * 1.15
  const heroX = portrait ? -0.38 : -Math.max(0.99, 0.78 * aspect)
  const introFov = portrait ? 69 : 58
  const introPitch = portrait ? 0.022 : -0.095
  const pulse = reducedMotion.matches ? 0 : kick * studio.tuning.punch
  const fov = lerp(65, 79, Math.min(1, speed / 108)) + boost * 11 * studio.tuning.punch + pulse * 9
  camera.fov = lerp(fov, introFov, d)
  camera.updateProjectionMatrix()
  camLocal
    .set(
      heroX + 0.056 * Math.sin(time * 0.57),
      portrait ? 0.76 : 1.264 + Math.sin(time * 0.93) * 0.049,
      z + 0.12 * Math.sin(0.61 * time),
    )
    .applyAxisAngle(axis, introYaw)
  camFlight
    .set(-bank * 0.47, 1.69 - Math.sin(cameraPitch) * 6, 6.48 + boost * 0.91)
    .applyAxisAngle(axis, cameraHeading)
  camera.position.copy(camFlight.lerp(camLocal, d)).add(position)
  camera.rotation.set(
    lerp(-0.08 + cameraPitch, introPitch, d),
    lerp(cameraHeading, introYaw, d),
    lerp(-bank * 0.141, 0.007 * drift, d),
    'YXZ',
  )
  runner.root.position.copy(position)
  const spin = reducedMotion.matches ? 0 : rollSide * Math.PI * 2 * roll * roll * (3 - 2 * roll)
  runner.root.rotation.set(
    lerp(-0.41 + velocity.y * 0.009 - boost * 0.29 - pulse * 0.48, -0.3 + 0.031 * Math.sin(time), d),
    heading + (introYaw - heading - 0.44 + 0.071 * drift) * d,
    lerp(-bank * 0.56 + spin, -0.244 + 0.022 * Math.cos(time * 0.86), d),
    'YXZ',
  )
  const anchors = menu ? introAnchors : game.anchors
  runner.update(time, d, bank, boost, !!anchors[0], !!anchors[1])
  for (const target of targets) {
    const dist = position.distanceTo(target.center)
    const object = target.mesh
    object.visible = !menu && target.active && dist < 615
    if (!object.visible) continue
    const scale = Math.min(1, (615 - dist) / 140)
    object.scale.setScalar(scale)
    if (target.core) {
      object.lookAt(position)
      object.position.y = target.center.y + Math.sin(time * 1.7) * 2.8
      const dial = object.children[0]
      dial.rotation.z += dt * (dist < 150 ? 2 : 0.64)
      dial.scale.setScalar(1 + Math.sin(time * 6) * 0.086)
    } else object.rotation.z = Math.sin(time * 1.6) * 0.15
  }
  const power = Math.max(boost, game.rush)
  view.stepMood(dt)
  updateSkyRelics(time)
  // Subtle Monsoon Ribut lightning glint
  if (studio.tuning.mood === 'monsoon') {
    lightningFlash = Math.max(0, lightningFlash - dt * 2.8)
    if (Math.sin(time * 0.71) * Math.sin(time * 2.93) > 0.96 && lightningFlash <= 0.01) {
      lightningFlash = 0.28
    }
  } else {
    lightningFlash = 0
  }
  // KL landmark proximity Easter eggs & high-speed tower near-miss rush
  if (!menu) {
    nearMissCd = Math.max(0, nearMissCd - dt)
    if (!studio.found.has('klcc-skybridge') && position.distanceToSquared(_klccPos) < 110 * 110) {
      studio.discoverEgg('klcc-skybridge')
    }
    if (!studio.found.has('menara-kl') && position.distanceToSquared(_menaraPos) < 130 * 130) {
      studio.discoverEgg('menara-kl')
    }
    if (!studio.found.has('merdeka-118') && (position.y >= 330 || position.distanceToSquared(_merdekaPos) < 220 * 220)) {
      studio.discoverEgg('merdeka-118')
    }
    if (!studio.found.has('myvi-king') && position.distanceToSquared(skyRelics.myvi.position) < 145 * 145) {
      studio.discoverEgg('myvi-king')
    }
    if (nearMissCd <= 0 && speed > 52) {
      for (let i = 0; i < blocks.length; i++) {
        const b = blocks[i]
        if (position.y > b.h + 12 || position.y < b.base) continue
        const dx = Math.abs(position.x - b.x) - b.w * 0.5
        const dz = Math.abs(position.z - b.z) - b.d * 0.5
        if (dx > 1.8 && dx < 11 && dz < 8 || dz > 1.8 && dz < 11 && dx < 8) {
          nearMissCd = 2.4
          kick = Math.max(kick, 0.35)
          sound.nearMiss()
          notify('Angin Tipis · Near Miss!')
          break
        }
      }
    }
  }
  fx.update(time, dt, runner, camera, anchors, power, d, velocity, game.ready, game.rush)
  view.draw(time, Math.min(1, power + 0.24 * d + Math.max(0, speed - 59) * 0.014), Math.max(flash, lightningFlash))
  if (!menu) {
    renderHud()
    sound.setPan(game.bank * 0.55)
    sound.ambient(speed, boost, game.anchors.some(Boolean))
  }
}

view.renderer.domElement.addEventListener('webglcontextlost', (e) => {
  e.preventDefault()
  animating = false
})
view.renderer.domElement.addEventListener('webglcontextrestored', () => {
  view.resize(scale)
  animating = mode !== 'paused'
  dirty = true
})

let previous = performance.now(),
  scale = 1,
  slow = 0,
  fast = 0
let dirty = true
window.addEventListener('resize', () => {
  view.resize(scale)
  dirty = true
})
let perfBooted = false
const tick = (now: number) => {
  requestAnimationFrame(tick)
  const delta = (now - previous) / 1000
  previous = now
  if (!panorama.image || (!animating && !dirty)) return
  dirty = false
  const dt = animating ? Math.max(0, Math.min(0.05, delta)) : 0
  if (animating) {
    time += dt
    if (mode === 'flying') {
      demo = Math.max(0, demo - dt * 1.21)
      elapsed += dt
      roll = Math.max(0, roll - dt / 0.63)
      kick = T.MathUtils.damp(kick, 0, 6, dt)
      flash = T.MathUtils.damp(flash, 0, 12, dt)
      noticeTime = Math.max(0, noticeTime - dt)
      readInput()
      accumulator += dt
      while (accumulator >= 0.01) {
        game.step(0.01, input)
        pending.clear()
        accumulator -= 0.01
      }
      slow = delta > 0.022 ? slow + (delta > 0.08 ? 4 : 1) : Math.max(0, slow - 1)
      fast = delta < 0.015 ? fast + 1 : 0
      if ((slow >= 12 && scale > 0.62) || (fast > 180 && scale < 0.99)) {
        scale = T.MathUtils.clamp(scale + (slow >= 12 ? -0.14 : 0.1), 0.62, 1)
        view.resize(scale)
        slow = fast = 0
      }
    } else if (scale < 0.99) {
      scale = 1
      view.resize(scale)
    }
  }
  pose(dt)
  perfAccum += dt
  if (!perfBooted || perfAccum >= 0.25) {
    perfBooted = true
    perfAccum = 0
    const perf = view.updatePerf(delta > 0 ? delta : 1 / 60, scale, studio.found.size)
    studio.updatePerfDisplay(perf)
  }
}
requestAnimationFrame(tick)
