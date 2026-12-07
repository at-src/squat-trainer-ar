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
