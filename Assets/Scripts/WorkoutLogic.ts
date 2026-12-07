// Pure workout logic shared by all exercises: rep grading, streaks, set scoring,
// wall-sit hold timing and lunge side counting. No Lens Studio APIs are used here.
// Units: centimeters and seconds.

import {RepRecord} from "./RepTracker"

export type ExerciseKind = "squat" | "wallsit" | "lunge"
export type Grade = "PERFECT" | "GREAT" | "GOOD" | "TOO SHALLOW"

export const GRADE_POINTS: {[g: string]: number} = {
  PERFECT: 3,
  GREAT: 2,
  GOOD: 1,
  "TOO SHALLOW": 0,
}

export interface GradeConfig {
  // A rep is steady when it takes at least this long from start to finish.
  steadyMinSeconds: number
  // A rep that goes this far past the target is not counted as steady.
  overshootCm: number
}

export const DEFAULT_GRADE_CONFIG: GradeConfig = {
  steadyMinSeconds: 1.2,
  overshootCm: 15,
}

// Grades one rep: shallow below target, GOOD if leaning, PERFECT if at or past target and steady, else GREAT.
export function gradeRep(rep: RepRecord, cfg: GradeConfig = DEFAULT_GRADE_CONFIG): Grade {
  if (rep.depthCm < rep.targetCm) return "TOO SHALLOW"
  if (rep.leaning) return "GOOD"
  const steady = rep.durationS >= cfg.steadyMinSeconds && rep.depthCm <= rep.targetCm + cfg.overshootCm
  return steady ? "PERFECT" : "GREAT"
}

// Tracks consecutive non-shallow reps.
export class StreakCounter {
  current = 0
  best = 0

  reset(): void {
    this.current = 0
    this.best = 0
  }

  // Adds one graded rep and returns the new streak length.
  add(grade: Grade): number {
    if (grade === "TOO SHALLOW") this.current = 0
    else this.current++
    if (this.current > this.best) this.best = this.current
    return this.current
  }
}

export interface SetScore {
  points: number
  letter: string
  averageDepthCm: number
}

// Scores a set: total grade points, a letter from the average points per rep, and the average depth.
export function scoreSet(grades: Grade[], depths: number[]): SetScore {
  let points = 0
  for (const g of grades) points += GRADE_POINTS[g]
  let sum = 0
  for (const d of depths) sum += d
  const avgDepth = depths.length > 0 ? sum / depths.length : 0
  if (grades.length === 0) return {points: 0, letter: "-", averageDepthCm: 0}
  const avg = points / grades.length
  let letter = "D"
  if (avg >= 2.6) letter = "S"
  else if (avg >= 2.0) letter = "A"
  else if (avg >= 1.4) letter = "B"
  else if (avg >= 0.8) letter = "C"
  return {points, letter, averageDepthCm: avgDepth}
}

// Letter grade for a wall-sit hold time.
export function gradeHold(seconds: number): string {
  if (seconds >= 60) return "S"
  if (seconds >= 40) return "A"
  if (seconds >= 25) return "B"
  if (seconds >= 10) return "C"
  return seconds > 0 ? "D" : "-"
}

// Formats seconds as M:SS.T for the racing-style timers.
export function formatRaceTime(seconds: number): string {
  const s = Math.max(0, seconds)
  const tenths = Math.floor(s * 10 + 1e-6)
  const m = Math.floor(tenths / 600)
  const rest = tenths - m * 600
  const sec = Math.floor(rest / 10)
  const t = rest - sec * 10
  return m + ":" + (sec < 10 ? "0" : "") + sec + "." + t
}

// Formats a time difference as "+1.2 s" or "-0.8 s".
export function formatDelta(seconds: number): string {
  const r = Math.round(seconds * 10) / 10
  return (r >= 0 ? "+" : "-") + Math.abs(r).toFixed(1) + " s"
}

export type WallSitPhase = "waiting" | "holding" | "paused" | "done"

export interface WallSitConfig {
  // The hold ends for good when the head rises more than this above its lowest point in the hold.
  riseStopCm: number
}

export const DEFAULT_WALLSIT_CONFIG: WallSitConfig = {riseStopCm: 5}

// Wall-sit hold timer. The timer runs only while the head is at or below the target depth.
// Rising above the target pauses it; rising more than riseStopCm above the lowest held point ends the hold.
export class WallSitTracker {
  readonly config: WallSitConfig
  phase: WallSitPhase = "waiting"
  holdSeconds = 0
  lowestDropCm = 0
  currentDropCm = 0
  private lastT = -1

  constructor(config: Partial<WallSitConfig> = {}) {
    this.config = {...DEFAULT_WALLSIT_CONFIG, ...config}
  }

  reset(): void {
    this.phase = "waiting"
    this.holdSeconds = 0
    this.lowestDropCm = 0
    this.currentDropCm = 0
    this.lastT = -1
  }

  // Feeds the current head drop (cm below standing) at time t. Returns true when the hold has just ended.
  update(t: number, dropCm: number, targetCm: number): boolean {
    const dt = this.lastT < 0 ? 0 : Math.max(0, t - this.lastT)
    this.lastT = t
    this.currentDropCm = dropCm
    if (this.phase === "done") return false
    const below = dropCm >= targetCm
    if (this.phase === "waiting") {
      if (below) {
        this.phase = "holding"
        this.lowestDropCm = dropCm
      }
      return false
    }
    if (dropCm > this.lowestDropCm) this.lowestDropCm = dropCm
    if (dropCm < this.lowestDropCm - this.config.riseStopCm) {
      this.phase = "done"
      return true
    }
    if (this.phase === "holding" && below) this.holdSeconds += dt
    this.phase = below ? "holding" : "paused"
    return false
  }

  // Ends the hold now (End set button). Returns true if it was running.
  finish(): boolean {
    if (this.phase === "done") return false
    this.phase = "done"
    return true
  }
}

export type LungeSide = "left" | "right"

// Counts lunge reps per side. The side is chosen with the LEFT and RIGHT buttons before each side.
export class LungeCounter {
  side: LungeSide = "left"
  left = 0
  right = 0
  leftDepths: number[] = []
  rightDepths: number[] = []
  sides: LungeSide[] = []

  reset(): void {
    this.side = "left"
    this.left = 0
    this.right = 0
    this.leftDepths = []
    this.rightDepths = []
    this.sides = []
  }

  setSide(side: LungeSide): void {
    this.side = side
  }

  // Records a finished rep on the current side.
  add(depthCm: number): LungeSide {
    if (this.side === "left") {
      this.left++
      this.leftDepths.push(depthCm)
    } else {
      this.right++
      this.rightDepths.push(depthCm)
    }
    this.sides.push(this.side)
    return this.side
  }

  static average(values: number[]): number {
    if (values.length === 0) return 0
    let s = 0
    for (const v of values) s += v
    return s / values.length
  }
}

// Countdown sequence shown after calibration. Returns the label for time since start, or null when finished.
export const COUNTDOWN_STEP_S = 0.8
export const COUNTDOWN_GO_S = 0.7
export function countdownLabel(elapsed: number): string | null {
  if (elapsed < 0) return "3"
  if (elapsed < COUNTDOWN_STEP_S) return "3"
  if (elapsed < 2 * COUNTDOWN_STEP_S) return "2"
  if (elapsed < 3 * COUNTDOWN_STEP_S) return "1"
  if (elapsed < 3 * COUNTDOWN_STEP_S + COUNTDOWN_GO_S) return "GO"
  return null
}

// ---- Ghost replay timing ----

export interface ReplayPoint {
  t: number
  dropCm: number
}

// Head drop at which a descent counts as started and the ghost replay restarts from t = 0.
export const GHOST_TRIGGER_CM = 4
// Ideal tempo: down, hold at the bottom, up (seconds).
export const IDEAL_DOWN_S = 1.5
export const IDEAL_HOLD_S = 0.3
export const IDEAL_UP_S = 1.2

function ease(u: number): number {
  const c = Math.max(0, Math.min(1, u))
  return 0.5 - 0.5 * Math.cos(Math.PI * c)
}

// Ideal rep replay with t = 0 at the start of the descent: eased down to the target, a short hold, eased back up.
export function idealReplay(targetCm: number): ReplayPoint[] {
  const pts: ReplayPoint[] = []
  const n = 15
  for (let i = 0; i <= n; i++) pts.push({t: (IDEAL_DOWN_S * i) / n, dropCm: targetCm * ease(i / n)})
  pts.push({t: IDEAL_DOWN_S + IDEAL_HOLD_S, dropCm: targetCm})
  for (let i = 1; i <= n; i++) pts.push({t: IDEAL_DOWN_S + IDEAL_HOLD_S + (IDEAL_UP_S * i) / n, dropCm: targetCm * (1 - ease(i / n))})
  return pts
}

// Replay of the user's previous rep, time-aligned to its own descent trigger: t = 0 is when that rep's head
// drop passed the trigger, so the ghost reaches its bottom at the same time after the trigger as the user did.
// trace times start at the rep start; leadS is the time from the trigger to the rep start.
export function lastRepReplay(trace: {t: number; dropCm: number}[], leadS: number): ReplayPoint[] {
  const pts: ReplayPoint[] = [{t: 0, dropCm: Math.min(GHOST_TRIGGER_CM, trace.length > 0 ? trace[0].dropCm : 0)}]
  for (const p of trace) pts.push({t: p.t + Math.max(0, leadS), dropCm: Math.max(0, p.dropCm)})
  const end = pts[pts.length - 1]
  if (end.dropCm > 0) pts.push({t: end.t + 0.2, dropCm: 0})
  return pts
}

export function replayDuration(pts: ReplayPoint[]): number {
  return pts.length > 0 ? pts[pts.length - 1].t : 0
}

// Time at which the replay is deepest.
export function replayBottomTime(pts: ReplayPoint[]): number {
  let best = 0
  let bt = 0
  for (const p of pts) {
    if (p.dropCm > best) {
      best = p.dropCm
      bt = p.t
    }
  }
  return bt
}

// Drop at time t, linear between points; 0 before the start and after the end.
export function sampleReplay(pts: ReplayPoint[], t: number): number {
  if (pts.length === 0 || t < 0 || t > pts[pts.length - 1].t) return 0
  for (let i = 1; i < pts.length; i++) {
    const a = pts[i - 1]
    const b = pts[i]
    if (t <= b.t) {
      const span = b.t - a.t
      const k = span > 1e-6 ? (t - a.t) / span : 1
      return a.dropCm + (b.dropCm - a.dropCm) * k
    }
  }
  return pts[pts.length - 1].dropCm
}
// Intro demo for the wall sit: slide down to the target over 1.2 s and hold.
export function wallSitDemo(targetCm: number): ReplayPoint[] {
  const pts: ReplayPoint[] = []
  for (let i = 0; i <= 12; i++) pts.push({t: 0.1 * i, dropCm: targetCm * ease(i / 12)})
  pts.push({t: 3.2, dropCm: targetCm})
  return pts
}