// Coordinates are in world pixels. All time values are in seconds and angles in radians.
export type Point = { x: number; y: number }
export interface Body extends Point {
  vx: number
  vy: number
  radius: number
}
export interface GameInput {
  moveX: number
  moveY: number
  aimX: number
  aimY: number
  pingHeld: boolean
  hookHeld: boolean
  /** Optional edges preserve clicks shorter than one physics tick. */
  pingPressed?: boolean
  pingReleased?: boolean
  /** Actual press length (seconds) while held or on release, when known. */
  pingDuration?: number
  hookPressed?: boolean
  hookReleased?: boolean
  /** Single tick commands, not continuous fire. */
  dash: boolean
  decoy: boolean
}

export type DepthId = 1 | 2 | 3 | 4 | 5
export const UPGRADES = [
  'harmonic',
  'ricochet',
  'thermal',
  'winch',
  'whisper',
  'nova',
  'siren',
  'siphon',
  'capacitor',
  'titanium',
] as const
export type UpgradeId = (typeof UPGRADES)[number]
export type Lesson = 'move' | 'ping' | 'hook' | 'dash' | 'decoy'

export interface Player extends Body {
  angle: number
  hp: number
  maxHp: number
  pressure: number // remaining reserve, 0–100
  noise: number // 0–1
  thrust: number // 0–1
  invulnerable: number
  boost: number
  dashTime: number
  dashCooldown: number
  pingCooldown: number
  pingInterval: number
  charge: number // 0–1, full after 0.45 s or 0.2925 s with capacitor
  charging: boolean
  hookCooldown: number
  decoys: number
  maxDecoys: number
  decoyCooldown: number // seconds until next charge, 0 when full
  ghostReady: boolean
}
export interface Reflector extends Point {
  id: string
  glow: number // normalized remaining echo intensity, 0–1
}
export interface Anchor extends Reflector {
  kind: 'anchor'
}
export interface Core extends Reflector {
  kind: 'core'
  collected: boolean
}
export interface Crystal extends Reflector {
  kind: 'crystal'
  broken: boolean
}
export interface Gate extends Point {
  radius: number
  open: boolean
}
export interface Projectile extends Body, Reflector {
  alive: boolean
  flight: number // time left as a kinetic projectile
}
export interface Mine extends Projectile {
  kind: 'mine'
  battery: boolean
}
export type Species = 'dart' | 'crab' | 'angler' | 'eel'
export type DartState =
  | 'patrol'
  | 'alerted'
  | 'telegraph'
  | 'attack'
  | 'stunned'
  | 'tethered'
  | 'thrown'
  | 'dead'
export interface Enemy extends Projectile {
  kind: 'enemy'
  species: Species
  armor: boolean
  harmonic: number // 1.4 s vulnerability to kinetic damage
  segments: Point[] // eel spine, head to tail (excludes head)
  state: DartState
  angle: number
  home: Point
  hp: number
  alert: number // remaining pursuit time
  stun: number
  weak: number // time left on exposed weak point
  timer: number // remaining time in current AI action
  targetId: string | null // 'player', buoy id, or null
}
export interface Decoy extends Body {
  id: string
  life: number
  pulseIn: number
}
export interface Medusa extends Reflector {
  kind: 'medusa'
  alive: boolean
}
export interface Kelp extends Point {
  rx: number
  ry: number
}
export interface Vent extends Point {
  width: number // full width, centred on x
  height: number // plume extends up from (x,y)
  state: 'idle' | 'warning' | 'erupting'
  timer: number // seconds remaining in this state, warning lasts 1.6 s
  period: number
}
export interface Searchlight extends Point {
  angle: number
  axis: number
  halfAngle: number
  range: number
  triggered: boolean
}
export interface Arc {
  a: Enemy
  b: Enemy | Mine
}
export interface Shockwave extends Point {
  kind: 'crab' | 'boss'
  angle: number
  halfAngle: number
  radius: number
  maxRadius: number
  hit: boolean
}
export interface BossNode extends Reflector {
  kind: 'node' | 'heart'
  broken: boolean
  active: boolean // currently hookable
}
export interface Orb extends Body {
  life: number
}
export type BossPhase = 1 | 2 | 3
export interface Boss extends Body, Reflector {
  kind: 'boss'
  hp: number
  maxHp: number
  phase: BossPhase
  state: 'patrol' | 'telegraph' | 'charge' | 'chant' | 'stunned' | 'finisher' | 'dissolving'
  angle: number
  timer: number // countdown in current state
  duration: number // total seconds for current state
  segments: Point[] // ten vertebrae excluding head, front to back
  nodes: BossNode[]
  heart: BossNode
  stormRadius: number // from arena centre, active only in phase 3
  orbs: Orb[]
}
export type Target = Anchor | Core | Enemy | Mine | Medusa | BossNode
export interface Tether {
  target: Target
  tension: number // 0–1
  age: number
  length: number // resting cable length
  peeling?: boolean // attached to a resisting crab's shell
  socket?: Enemy // live eel at the other end of a lifted mine or battery
}
export interface Wave extends Point {
  id: number
  kind: 'ping' | 'over' | 'ghost' | 'decoy' | 'ricochet' | 'refract'
  angle: number
  halfAngle: number // PI for full rings
  radius: number // grows past maxRadius while afterglow remains
  maxRadius: number
  speed: number
  age: number
  afterglow: number
  sourceId: string // 'player' or decoy id
}
export type EventType =
  | 'ping'
  | 'over'
  | 'echo'
  | 'fire'
  | 'latch'
  | 'whip'
  | 'slam'
  | 'dash'
  | 'throw'
  | 'pulse'
  | 'core'
  | 'gate'
  | 'hit'
  | 'alarm'
  | 'alert'
  | 'attack'
  | 'crystal'
  | 'explosion'
  | 'defeat'
  | 'thermal'
  | 'nova'
  | 'siren'
  | 'titanium'
  | 'harmonic'
  | 'ricochet'
  | 'siphon'
  | 'capacitor'
  | 'refract'
  | 'heal'
  | 'block'
  | 'armorBreak'
  | 'crabPulse'
  | 'ventWarning'
  | 'eruption'
  | 'growl'
  | 'sirenLight'
  | 'arc'
  | 'overload'
  | 'whale'
  | 'roar'
  | 'chant'
  | 'shock'
  | 'interrupt'
  | 'nodeBreak'
  | 'bossHit'
  | 'finisher'
  | 'heartRip'
  | 'dissolve'
  | 'victory'
export interface GameEvent extends Point {
  type: EventType
  angle: number
  target?: Target['kind'] | 'crystal' | 'rock' | 'boss'
  combo?: number
  amount?: number
}
export interface WorldState {
  depthId: DepthId
  wave: number // 0 for campaign or depth select, 1+ for endless
  width: number
  height: number
  rocks: Point[][]
  player: Player
  anchors: Anchor[]
  cores: Core[]
  enemies: Enemy[]
  mines: Mine[]
  medusae: Medusa[]
  kelp: Kelp[]
  vents: Vent[]
  lights: Searchlight[]
  arcs: Arc[]
  shockwaves: Shockwave[]
  boss: Boss | null
  crystals: Crystal[]
  gate: Gate
  decoys: Decoy[]
  waves: Wave[]
  tether: Tether | null
  upgrades: UpgradeId[]
  tutorial: Record<Lesson, boolean>
  time: number
  score: number
  combo: number // 0 while inactive
  comboTime: number
  collected: number
  status: 'playing' | 'upgrade' | 'gameover' | 'victory'
}
