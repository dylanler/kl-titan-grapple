import * as T from 'three'
import type { Block } from './city'
import type { Target } from './targets'

const clamp = T.MathUtils.clamp
const wrap = (a: number) => Math.atan2(Math.sin(a), Math.cos(a))
export interface Input {
  cables: boolean[]
  steer: number
  climb: number
  boost: boolean
  slash: boolean
}
export type Event =
  | { type: 'hook'; point: T.Vector3 }
  | { type: 'hit'; point: T.Vector3; core: boolean; points: number }
  | { type: 'release' | 'cut' | 'bump' | 'reset' }

export class Flight {
  readonly position = new T.Vector3()
  readonly velocity = new T.Vector3()
  readonly anchors: (T.Vector3 | null)[] = [null, null]
  private rest = [0, 0]
  private cooldown = [0, 0]
  private direction = new T.Vector3()
  private delta = new T.Vector3()
  private offset = new T.Vector3()
  private tensionTime = 0
  private slashTime = 0
  private invulnerable = 0
  private streakTime = 0
  private recovering = false
  gas = 100
  boosting = false
  bank = 0
  yaw = 0
  score = 0
  combo = 0
  rings = 0
  cores = 0
  private blocks: Block[]
  private targets: Target[]
  private emit: (e: Event) => void
  constructor(blocks: Block[], targets: Target[], emit: (e: Event) => void) {
    this.blocks = blocks
    this.targets = targets
    this.emit = emit
    this.reset()
  }
  reset() {
    this.position.set(0, 200, 0)
    this.velocity.set(4, -1, -41)
    this.yaw = 0.083
    this.bank = 0
    this.anchors.fill(null)
    this.cooldown.fill(0)
    this.gas = 100
    this.recovering = this.boosting = false
    this.score = this.combo = this.rings = this.cores = 0
    this.streakTime = this.slashTime = this.invulnerable = this.tensionTime = 0
    this.targets.forEach((t) => (t.active = true))
  }

  // Pick a building face ahead on the appropriate side, biased toward high anchors.
  private acquire(i: number) {
    const s = i * 2 - 1,
      p = this.position
    let best = Infinity,
      point: T.Vector3 | undefined
    const sin = Math.sin(this.yaw),
      cos = Math.cos(this.yaw)
    for (const block of this.blocks) {
      const { x, z, w, d, h, base } = block
      const dx = x - p.x,
        dz = z - p.z
      if (Math.abs(dx) > 490 || Math.abs(dz) > 490) continue
      const lateral = s * (dx * cos + dz * sin),
        ahead = dx * sin - dz * cos
      if (lateral < 25 || ahead < 22 || h < p.y - 140 || h - base < 22) continue
      const y = clamp(p.y + 68, base + 3, h - 2)
      const cost = Math.hypot(lateral - 98, ahead - 129) + Math.max(0, p.y + 44 - y) * 2.35
      if (cost < best) {
        best = cost
        const k = 1 - Math.min((w * 0.5) / Math.abs(dx), (d * 0.5) / Math.abs(dz))
        point = new T.Vector3(p.x + dx * k, y, p.z + dz * k)
      }
    }
    if (point) {
      this.anchors[i] = point
      this.rest[i] = point.distanceTo(p)
      this.emit({ type: 'hook', point })
    } else this.cooldown[i] = 0.17
  }
  private letGo(i: number) {
    this.anchors[i] = null
    this.cooldown[i] = 0.14
    this.emit({ type: 'release' })
  }

  // Each cable is a unilateral distance constraint. A powered reel shortens
  // its rest length, but a slack cable never pushes the runner away.
  private swing(i: number, dt: number) {
    const anchor = this.anchors[i]
    if (!anchor) return
    const d = this.delta.subVectors(anchor, this.position)
    const distance = d.length()
    if (distance < 34 || d.dot(this.direction) < -0.26 * distance) {
      this.letGo(i)
      return
    }
    d.divideScalar(distance)
    const radial = this.velocity.dot(d)
    const facing = clamp(d.dot(this.direction) * 1.75, 0, 1)
    const reel = clamp(22 + this.tensionTime * 9, 22, 41) * facing
    this.rest[i] = Math.max(33, Math.min(this.rest[i] - dt * reel, distance))
    const stretch = distance - this.rest[i]
    const tangentSq = Math.max(0, this.velocity.lengthSq() - radial * radial)
    // Centripetal acceleration holds the arc. Spring and damping absorb
    // the shock of a new catch while preserving tangential momentum.
    const tension = clamp(tangentSq / distance + 23 * stretch + 6 * (reel - radial), 0, 124)
    this.velocity.addScaledVector(d, (tension + 10 * facing) * dt)
    if (stretch > 4) this.rest[i] = distance - 4
  }

  private collide() {
    const p = this.position,
      vel = this.velocity
    for (const b of this.blocks) {
      if (
        p.y > b.h + 1.45 ||
        p.y < b.base - 1.6 ||
        Math.abs(p.x - b.x) > b.w * 0.5 + 1.5 ||
        Math.abs(p.z - b.z) > b.d * 0.5 + 1.5
      )
        continue
      const dx = p.x - b.x,
        dz = p.z - b.z,
        overX = b.w * 0.5 + 1.51 - Math.abs(dx),
        overZ = b.d * 0.5 + 1.51 - Math.abs(dz)
      if (p.y > b.h - 6) {
        p.y = b.h + 1.52
        vel.y = Math.max(vel.y, 18)
      } else if (overX < overZ) {
        p.x += Math.sign(dx) * overX
        vel.x = Math.sign(dx) * Math.max(19, Math.abs(vel.x) * 0.68)
      } else {
        p.z += Math.sign(dz) * overZ
        vel.z = Math.sign(dz) * Math.max(19, Math.abs(vel.z) * 0.68)
      }
      if (this.invulnerable <= 0) {
        this.invulnerable = 0.68
        this.combo = 0
        this.anchors.fill(null)
        this.emit({ type: 'bump' })
      }
    }
    if (p.y < 48) {
      p.y = 48
      vel.y = Math.max(vel.y, 25)
    }
    if (p.y > 460) vel.y = Math.min(0, vel.y)
    if (Math.hypot(p.x, p.z) > 2180) {
      p.set(0, 200, 0)
      vel.set(4, -1, -41)
      this.anchors.fill(null)
      this.yaw = 0.083
      this.emit({ type: 'reset' })
    }
  }

  private collect(t: Target, cut: boolean) {
    t.active = false
    if (t.core) this.cores++
    else this.rings++
    this.combo = Math.min(12, this.combo + 1)
    this.streakTime = 8
    const style = this.anchors.filter(Boolean).length * 100
    const points = ((t.core ? 650 : cut ? 250 : 100) + style) * this.combo
    this.score += points
    this.gas = Math.min(100, this.gas + (t.core ? 55 : 23))
    this.velocity.addScaledVector(this.direction, (t.core ? 22 : 9) + this.combo * 0.75)
    this.emit({ type: 'hit', point: t.center, core: t.core, points })
  }

  step(dt: number, input: Input) {
    const p = this.position,
      v = this.velocity
    this.slashTime -= dt
    this.streakTime -= dt
    this.invulnerable -= dt
    if (this.streakTime <= 0) this.combo = 0
    if (input.slash && this.slashTime <= 0) {
      this.slashTime = 0.46
      this.emit({ type: 'cut' })
    }
    const cut = this.slashTime > 0.13
    this.boosting = input.boost && !this.recovering && this.gas > 0
    this.gas = clamp(this.gas + dt * (this.boosting ? -27 : 11), 0, 100)
    if (this.gas === 0) this.recovering = true
    if (this.gas > 22 || !input.boost) this.recovering = false
    this.direction.set(Math.sin(this.yaw), 0, -Math.cos(this.yaw))
    for (let i = 0; i < 2; i++) {
      this.cooldown[i] -= dt
      if (input.cables[i]) {
        if (!this.anchors[i] && this.cooldown[i] <= 0) this.acquire(i)
      } else if (this.anchors[i]) this.letGo(i)
    }
    const attached = this.anchors.some(Boolean)
    this.tensionTime = attached ? this.tensionTime + dt : 0

    // Mild forward guidance keeps the next ring in sight when coasting.
    let closest = 310,
      aim = 0,
      climb = -2.5
    for (const t of this.targets) {
      const diff = this.offset.subVectors(t.center, p)
      const range = diff.length()
      if (!t.active) {
        if (range > 690) t.active = true
        continue
      }
      if (range < (cut ? (t.core ? 38 : 28) : 17.5)) {
        if (!t.core || cut) this.collect(t, cut)
        else if (range < 12 && this.invulnerable <= 0) {
          this.invulnerable = 1
          v.multiplyScalar(0.53)
          this.combo = 0
          this.emit({ type: 'bump' })
        }
      }
      if (range < closest && range > 20 && diff.dot(this.direction) > 0.54 * range) {
        aim = wrap(Math.atan2(diff.x, -diff.z) - this.yaw)
        climb = clamp(diff.y * 0.32, -14, 14)
        closest = range
      }
    }
    const speed = Math.hypot(v.x, v.z)
    const steering = input.steer !== 0 ? input.steer * 1.4 : attached ? 0 : clamp(aim * 1.43, -0.56, 0.56)
    this.yaw += steering * dt
    this.direction.set(Math.sin(this.yaw), 0, -Math.cos(this.yaw))
    const drag = 0.0048 * speed * speed
    const thrust = 8.4 + (this.boosting ? 54 : 0) + (attached ? 3 : 0)
    const forward = clamp(speed + (thrust - drag) * dt, 24, 104)
    v.x = this.direction.x * forward
    v.z = this.direction.z * forward

    // Gravity, speed-dependent lift from the suit, and vertical air drag.
    const lift = attached ? 4 : clamp(forward * 0.45, 8, 19)
    const control = input.climb ? input.climb * 48 : attached ? 0 : climb * 1.6
    v.y += (-18 + lift + control - v.y * (attached ? 0.65 : 1.6)) * dt
    for (let i = 0; i < 2; i++) this.swing(i, dt)
    v.y = clamp(v.y, -42, 39)
    p.addScaledVector(v, dt)
    this.collide()
    const angle = Math.atan2(v.x, -v.z)
    const turn = wrap(angle - this.yaw)
    this.yaw += turn
    this.bank = T.MathUtils.damp(this.bank, clamp((steering + turn / dt) * 0.59, -0.95, 0.95), 4, dt)
  }
}
