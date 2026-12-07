// Pure squat rep logic. No Lens Studio APIs are used here, so it can be fed exact head samples.
// Units: centimeters and seconds.

export interface HeadSample {
  t: number
  x: number
  y: number
  z: number
}

export interface TracePoint {
  t: number
  dropCm: number
}

export interface RepRecord {
  index: number
  depthCm: number
  targetCm: number
  shallow: boolean
  leaning: boolean
  durationS: number
  trace: TracePoint[]
}

export interface RepConfig {
  startDropCm: number
  endDropCm: number
  leanCm: number
  calibrationSeconds: number
  calibrationRangeCm: number
  autoEndSeconds: number
  depthDropRatio: number
  baselineReps: number
  defaultTargetCm: number
}

export const DEFAULT_REP_CONFIG: RepConfig = {
  startDropCm: 10,
  endDropCm: 5,
  leanCm: 15,
  calibrationSeconds: 2,
  calibrationRangeCm: 5,
  autoEndSeconds: 8,
  depthDropRatio: 0.8,
  baselineReps: 3,
  defaultTargetCm: 40,
}

export type TrackerPhase = "idle" | "calibrating" | "standing" | "inRep" | "ended"

export type TrackerEvent =
  | {kind: "calibrated"; standingHeightCm: number}
  | {kind: "repStarted"}
  | {kind: "repEnded"; rep: RepRecord}
  | {kind: "setEnded"; auto: boolean}

export interface SetAnalysis {
  baselineCm: number
  droppedAtRep: number | null
  droppedDepthCm: number | null
}

// Finds the first rep after the baseline reps whose depth is below ratio * the baseline average.
export function analyzeSet(
  reps: RepRecord[],
  ratio: number = DEFAULT_REP_CONFIG.depthDropRatio,
  baselineReps: number = DEFAULT_REP_CONFIG.baselineReps,
): SetAnalysis {
  if (reps.length <= baselineReps) {
    return {baselineCm: averageDepth(reps.slice(0, baselineReps)), droppedAtRep: null, droppedDepthCm: null}
  }
  const baseline = averageDepth(reps.slice(0, baselineReps))
  for (let i = baselineReps; i < reps.length; i++) {
    if (reps[i].depthCm < baseline * ratio) {
      return {baselineCm: baseline, droppedAtRep: reps[i].index, droppedDepthCm: reps[i].depthCm}
    }
  }
  return {baselineCm: baseline, droppedAtRep: null, droppedDepthCm: null}
}

function averageDepth(reps: RepRecord[]): number {
  if (reps.length === 0) return 0
  let sum = 0
  for (const r of reps) sum += r.depthCm
  return sum / reps.length
}

// Builds the one-line set summary shown on the chart.
export function describeSet(reps: RepRecord[], analysis: SetAnalysis): string {
  if (reps.length === 0) return "No reps recorded"
  if (analysis.droppedAtRep === null) {
    return "Depth held across " + reps.length + (reps.length === 1 ? " rep" : " reps")
  }
  const before = analysis.droppedAtRep - 1
  const first = before === 1 ? "rep 1" : "reps 1 to " + before
  return (
    "Depth dropped at rep " +
    analysis.droppedAtRep +
    ": " +
    first +
    " hit " +
    Math.round(analysis.baselineCm) +
    " cm, from rep " +
    analysis.droppedAtRep +
    " you stopped at " +
    Math.round(analysis.droppedDepthCm as number) +
    " cm"
  )
}

// Head-drop trace of an ideal rep: down to the target in 2 seconds and back up in 2 seconds.
export function idealRepTrace(targetCm: number): TracePoint[] {
  return [
    {t: 0, dropCm: 0},
    {t: 2, dropCm: targetCm},
    {t: 4, dropCm: 0},
  ]
}

// Linearly interpolates the drop at time t along a trace. Clamps outside the trace.
export function sampleTrace(trace: TracePoint[], t: number): number {
  if (trace.length === 0) return 0
  if (t <= trace[0].t) return trace[0].dropCm
  for (let i = 1; i < trace.length; i++) {
    const a = trace[i - 1]
    const b = trace[i]
    if (t <= b.t) {
      const span = b.t - a.t
      if (span <= 0) return b.dropCm
      return a.dropCm + ((b.dropCm - a.dropCm) * (t - a.t)) / span
    }
  }
  return trace[trace.length - 1].dropCm
}

export function traceDuration(trace: TracePoint[]): number {
  return trace.length === 0 ? 0 : trace[trace.length - 1].t
}

export class RepTracker {
  readonly config: RepConfig
  phase: TrackerPhase = "idle"
  targetCm: number
  standingHeightCm = 0
  reps: RepRecord[] = []

  // Live values for display.
  currentDropCm = 0
  repMaxDropCm = 0
  leaningNow = false

  private calStartT = 0
  private calSamples: HeadSample[] = []
  private prev: HeadSample | null = null
  private anchorX = 0
  private anchorZ = 0
  private repStartT = 0
  private repTrace: TracePoint[] = []
  private repLean = false
  private idleSinceT = 0
  private repReachedTarget = false

  constructor(config: Partial<RepConfig> = {}) {
    this.config = {...DEFAULT_REP_CONFIG, ...config}
    this.targetCm = this.config.defaultTargetCm
  }

  get lastRep(): RepRecord | null {
    return this.reps.length > 0 ? this.reps[this.reps.length - 1] : null
  }

  // True while the current rep has reached the target, or the last finished rep reached it.
  get targetReached(): boolean {
    if (this.phase === "inRep") return this.repReachedTarget
    const last = this.lastRep
    return last !== null && this.phase === "standing" && !last.shallow
  }

  get calibrationProgress(): number {
    if (this.phase !== "calibrating" || this.calSamples.length === 0) return 0
    const last = this.calSamples[this.calSamples.length - 1]
    return Math.min(1, (last.t - this.calStartT) / this.config.calibrationSeconds)
  }

  setTarget(cm: number): void {
    this.targetCm = Math.max(1, cm)
  }

  // Clears reps and begins the stand-still calibration.
  startCalibration(): void {
    this.phase = "calibrating"
    this.reps = []
    this.calSamples = []
    this.prev = null
    this.currentDropCm = 0
    this.repMaxDropCm = 0
    this.leaningNow = false
    this.repReachedTarget = false
  }

  // Ends the current set. Returns false when no set is running.
  endSet(): boolean {
    if (this.phase !== "standing" && this.phase !== "inRep") return false
    this.phase = "ended"
    this.leaningNow = false
    return true
  }

  analysis(): SetAnalysis {
    return analyzeSet(this.reps, this.config.depthDropRatio, this.config.baselineReps)
  }

  // Feeds one head sample and returns the events it caused.
  update(s: HeadSample): TrackerEvent[] {
    const events: TrackerEvent[] = []
    switch (this.phase) {
      case "calibrating":
        this.updateCalibration(s, events)
        break
      case "standing":
        this.updateStanding(s, events)
        break
      case "inRep":
        this.updateInRep(s, events)
        break
      default:
        break
    }
    this.prev = s
    return events
  }

  private updateCalibration(s: HeadSample, events: TrackerEvent[]): void {
    if (this.calSamples.length === 0) {
      this.calStartT = s.t
    }
    this.calSamples.push(s)
    let minY = s.y
    let maxY = s.y
    for (const c of this.calSamples) {
      minY = Math.min(minY, c.y)
      maxY = Math.max(maxY, c.y)
    }
    if (maxY - minY > this.config.calibrationRangeCm) {
      this.calSamples = [s]
      this.calStartT = s.t
      return
    }
    if (s.t - this.calStartT >= this.config.calibrationSeconds) {
      let sy = 0
      for (const c of this.calSamples) {
        sy += c.y
      }
      const n = this.calSamples.length
      this.standingHeightCm = sy / n
      this.phase = "standing"
      this.idleSinceT = s.t
      this.calSamples = []
      events.push({kind: "calibrated", standingHeightCm: this.standingHeightCm})
    }
  }

  private updateStanding(s: HeadSample, events: TrackerEvent[]): void {
    this.currentDropCm = this.standingHeightCm - s.y
    if (this.currentDropCm > this.config.startDropCm) {
      const from = this.prev !== null ? this.prev : s
      this.anchorX = from.x
      this.anchorZ = from.z
      this.repStartT = from.t
      this.repTrace = [{t: 0, dropCm: Math.max(0, this.standingHeightCm - from.y)}]
      this.repMaxDropCm = 0
      this.repLean = false
      this.repReachedTarget = false
      this.phase = "inRep"
      events.push({kind: "repStarted"})
      this.updateInRep(s, events)
      return
    }
    if (this.reps.length > 0 && s.t - this.idleSinceT >= this.config.autoEndSeconds) {
      this.endSet()
      events.push({kind: "setEnded", auto: true})
    }
  }

  private updateInRep(s: HeadSample, events: TrackerEvent[]): void {
    const drop = this.standingHeightCm - s.y
    this.currentDropCm = drop
    this.repTrace.push({t: s.t - this.repStartT, dropCm: drop})
    if (drop > this.repMaxDropCm) this.repMaxDropCm = drop
    if (this.repMaxDropCm >= this.targetCm) this.repReachedTarget = true
    const dx = s.x - this.anchorX
    const dz = s.z - this.anchorZ
    if (Math.sqrt(dx * dx + dz * dz) > this.config.leanCm) this.repLean = true
    this.leaningNow = this.repLean
    if (drop <= this.config.endDropCm) {
      const rep: RepRecord = {
        index: this.reps.length + 1,
        depthCm: this.repMaxDropCm,
        targetCm: this.targetCm,
        shallow: this.repMaxDropCm < this.targetCm,
        leaning: this.repLean,
        durationS: s.t - this.repStartT,
        trace: this.repTrace,
      }
      this.reps.push(rep)
      this.phase = "standing"
      this.idleSinceT = s.t
      this.leaningNow = false
      this.repTrace = []
      events.push({kind: "repEnded", rep})
    }
  }
}
