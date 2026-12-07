import {Interactable} from "SpectaclesInteractionKit.lspkg/Components/Interaction/Interactable/Interactable"
import {RepTracker, RepRecord, HeadSample, describeSet} from "./RepTracker"
import {SquatTrainerUI, ChartRep, SummaryData, EXERCISE_NAMES} from "./SquatTrainerUI"
import {GhostFigure, STANDING_HIP_Y} from "./GhostFigure"
import {FeedbackFx} from "./FeedbackFx"
import {NEON, NeonMesh, addMesh, appendRing, glowMaterial, scaled} from "./NeonKit"
import {
  ExerciseKind,
  Grade,
  LungeSide,
  StreakCounter,
  WallSitTracker,
  LungeCounter,
  gradeRep,
  scoreSet,
  gradeHold,
  formatRaceTime,
  formatDelta,
  countdownLabel,
  COUNTDOWN_STEP_S,
  COUNTDOWN_GO_S,
  GHOST_TRIGGER_CM,
  ReplayPoint,
  idealReplay,
  wallSitDemo,
  lastRepReplay,
  replayDuration,
  replayBottomTime,
  sampleReplay,
} from "./WorkoutLogic"

export type GhostMode = "last" | "ideal"

const GOAL_REPS = 10
const INTRO_SECONDS = 3
const IDLE_CUE_S = 5
// A next rep that starts without the head coming back within this many cm of standing gets a STAND FULLY cue.
const STAND_FULLY_CM = 2.5

export const INTRO_TEXT: {[k: string]: string} = {
  squat: "FEET SHOULDER WIDTH, SIT BACK UNTIL YOUR HEAD PASSES THE LINE",
  wallsit: "BACK ON A WALL, SLIDE DOWN TO THE LINE AND HOLD",
  lunge: "STEP FORWARD, LOWER YOUR BACK KNEE. PINCH LEFT OR RIGHT.",
}

export const GRADE_COLORS: {[g: string]: vec4} = {
  PERFECT: NEON.magenta,
  GREAT: NEON.cyan,
  GOOD: NEON.white,
  "TOO SHALLOW": NEON.amber,
}


// Phase lock: going down, the ghost's depth is the user's progress toward the reference depth times that depth
// (so it never leads or lags); coming up, it is the user's ascent fraction times the depth the ghost reached.
function lockedGhostDepth(drop: number, s: {lockRef: number; lockMax: number; lockBottom: number}): number {
  if (drop >= s.lockMax) {
    s.lockMax = drop
    const progress = s.lockRef > 0 ? Math.min(1, drop / s.lockRef) : 0
    s.lockBottom = progress * s.lockRef
    return s.lockBottom
  }
  const ascent = s.lockMax > 0 ? Math.max(0, drop / s.lockMax) : 0
  return ascent * s.lockBottom
}
@component
export class SquatTrainerMain extends BaseScriptComponent {
  @ui.label("Squat Trainer: reads head height, runs squat, wall sit and lunge sets, drives the target line, ghost and summary")
  @ui.separator
  @ui.group_start("Scene")
  @input
  @hint("Object whose world position is the user's head (the camera)")
  head: SceneObject

  @input
  @hint("UI module with start panel, countdown, workout panel and summary")
  ui: SquatTrainerUI

  @input
  @hint("Target line object; the neon line and drag handle are built on it")
  targetBar: SceneObject

  @input
  @hint("Ghost root object; the hologram figure is built under it")
  ghost: SceneObject

  @input
  @hint("Unlit material (kept for compatibility; not used by the neon look)")
  baseMaterial: Material

  @input
  @hint("Vertex color material cloned for the ghost, line and effects (drawn additive)")
  ghostMaterial: Material
  @ui.group_end

  @ui.group_start("Layout (cm)")
  @input
  @hint("Distance of the target line in front of the start position")
  @widget(new SliderWidget(60, 200, 5))
  barDistanceCm: number = 150

  @input
  @hint("Target line width")
  @widget(new SliderWidget(20, 120, 1))
  barWidthCm: number = 42

  @input
  @hint("Height of the target line's grab area")
  @widget(new SliderWidget(1, 10, 0.5))
  barThicknessCm: number = 4

  @input
  @hint("Horizontal offset of the workout panel center from the line center (to the right)")
  @widget(new SliderWidget(-30, 30, 0.5))
  hudOffsetXCm: number = -10

  @input
  @hint("Height of the workout panel center relative to the standing head")
  @widget(new SliderWidget(-45, 10, 0.5))
  hudOffsetYCm: number = -16

  @input
  @hint("Height of the hologram ghost figure")
  @widget(new SliderWidget(20, 100, 1))
  ghostHeightCm: number = 46

  @input
  @hint("Gap between the right end of the line and the ghost platform")
  @widget(new SliderWidget(0, 20, 0.5))
  ghostGapCm: number = 2

  @input
  @hint("How far the ghost platform sits above the line (negative is below)")
  @widget(new SliderWidget(-10, 20, 0.5))
  ghostAboveBarCm: number = -3

  @input
  @hint("Radius of the glowing platform under the ghost")
  @widget(new SliderWidget(3, 15, 0.5))
  platformRadiusCm: number = 7

  @input
  @hint("Eye height of a standing user; the floor ring sits this far below the calibrated head")
  @widget(new SliderWidget(120, 200, 1))
  ghostEyeHeightCm: number = 165

  @input
  @hint("Distance of the summary panel in front of the start position")
  @widget(new SliderWidget(80, 250, 5))
  chartDistanceCm: number = 150

  @input
  @hint("How far below standing head height the summary panel center sits")
  @widget(new SliderWidget(0, 80, 1))
  chartBelowHeadCm: number = 21

  @input
  @hint("How far below eye level the start panel and countdown sit")
  @widget(new SliderWidget(0, 60, 1))
  promptBelowEyeCm: number = 10
  @ui.group_end

  @ui.group_start("Look")
  @input
  @hint("Color of the glowing ring on the floor where the user stood at calibration")
  @widget(new ColorWidget())
  floorRingColor: vec4 = new vec4(0, 0.898, 1, 1)

  @input
  @hint("Ghost tint when replaying the last rep")
  @widget(new ColorWidget())
  ghostLastColor: vec4 = new vec4(0, 0.898, 1, 1)

  @input
  @hint("Ghost tint when showing the ideal rep")
  @widget(new ColorWidget())
  ghostIdealColor: vec4 = new vec4(1, 0.176, 0.584, 1)

  @input
  @hint("Turn the side-on ghost to face toward the line (left) instead of away")
  ghostFacesLeft: boolean = true

  @input
  @hint("Smallest target depth the line can be dragged to")
  @widget(new SliderWidget(5, 40, 1))
  minTargetCm: number = 10

  @input
  @hint("Largest target depth the line can be dragged to")
  @widget(new SliderWidget(40, 120, 1))
  maxTargetCm: number = 80

  @input
  @hint("Seconds standing still after a rep before the set ends by itself (lunges use at least 20 s)")
  @widget(new SliderWidget(3, 120, 1))
  autoEndSeconds: number = 8

  @input
  @hint("Default lunge target depth (head drop)")
  @widget(new SliderWidget(10, 60, 1))
  lungeTargetCm: number = 30
  @ui.group_end

  readonly tracker = new RepTracker()
  readonly wallSit = new WallSitTracker()
  readonly lunge = new LungeCounter()
  readonly streak = new StreakCounter()
  grades: Grade[] = []
  exercise: ExerciseKind = "squat"
  ghostMode: GhostMode = "last"
  barIsGreen = false
  ghostDropCm = 0
  draggingBar = false
  setNumber = 0
  setTimeS = 0
  lastSummary: SummaryData | null = null

  private simulated = false
  private sessionBests: {[k: string]: number} = {}
  private waitingForPick = false
  private introActive = false
  private introStartT = 0
  private lastCalibProgress = 0
  private holdStillUntil = 0
  private cueMax = 0
  private cueMaxT = 0
  private cueBottomSeen = false
  private slowDownUntil = 0
  private standFullyUntil = 0
  private depthDropUntil = 0
  private minSinceRepEnd = 0
  private lastActivityT = 0
  private countingDown = false
  private countdownStartT = 0
  private setRunning = false
  private setStartT = 0
  private lastT = 0
  private prevDrop = 0
  private wallDepthSum = 0
  private wallDepthN = 0
  private targets: {[k: string]: number} = {}
  private barInteractable: Interactable
  private dragStartPointY = 0
  private dragStartBarY = 0
  private anchor = vec3.zero()
  private forward = new vec3(0, 0, -1)
  private right = new vec3(1, 0, 0)
  private faceUser = quat.quatIdentity()
  private replay: ReplayPoint[] = []
  private replayStartT = 0
  private descending = false
  private descentT = 0
  private lastLeadS = 0
  lockRef = 0
  lockMax = 0
  lockBottom = 0
  private lockGhost = 0
  private prevSampleDrop = 0
  private ghostHistory: {t: number; d: number}[] = [{t: 0, d: 0}]
  private figure: GhostFigure
  private echoes: GhostFigure[] = []
  private fx: FeedbackFx

  onAwake(): void {
    this.tracker.config.autoEndSeconds = this.autoEndSeconds
    this.targets = {squat: this.tracker.targetCm, wallsit: this.tracker.targetCm, lunge: this.lungeTargetCm}
    this.buildBar()
    this.buildGhost()
    this.fx = new FeedbackFx(this.sceneObject, this.targetBar, this.ghostMaterial, this.barWidthCm, this.floorRingColor)
    this.targetBar.enabled = false
    this.ghost.enabled = false
    this.createEvent("OnStartEvent").bind(() => this.onStart())
    this.createEvent("UpdateEvent").bind(() => this.onUpdate())
  }

  // Turns simulated head input on or off. While on, the camera height is not read and samples come from feedSample.
  setSimulated(on: boolean): void {
    this.simulated = on
  }

  get isSimulated(): boolean {
    return this.simulated
  }

  get isCountingDown(): boolean {
    return this.countingDown
  }

  get isSetRunning(): boolean {
    return this.setRunning
  }

  // Feeds one head sample (cm, seconds) into the trainer and refreshes the view.
  feedSample(t: number, pos: vec3): void {
    this.processSample({t, x: pos.x, y: pos.y, z: pos.z})
  }

  // Picks the exercise and restarts calibration for it.
  selectExercise(kind: ExerciseKind): void {
    this.targets[this.exercise] = this.tracker.targetCm
    this.exercise = kind
    // Lunges need longer pauses to switch sides, so they get a longer idle window before the set auto-ends.
    this.tracker.config.autoEndSeconds = kind === "lunge" ? Math.max(20, this.autoEndSeconds) : this.autoEndSeconds
    this.tracker.setTarget(this.targets[kind])
    this.ui.setTarget(this.tracker.targetCm, false)
    this.startSet()
  }

  // Lunges: chooses which leg the next reps count for.
  setLungeSide(side: LungeSide): void {
    this.lunge.setSide(side)
    this.ui.setLungeCounts(this.lunge.left, this.lunge.right, side)
  }

  // Starts a new set: shows the start panel with the picker and runs calibration.
  // With waitForPick, calibration waits until an exercise is pinched on the picker.
  startSet(waitForPick: boolean = false): void {
    this.waitingForPick = waitForPick
    this.tracker.startCalibration()
    this.countingDown = false
    this.setRunning = false
    this.wallSit.reset()
    this.lunge.reset()
    this.streak.reset()
    this.grades = []
    this.prevDrop = 0
    this.wallDepthSum = 0
    this.wallDepthN = 0
    this.ui.hideChart()
    this.ui.hideCountdown()
    this.setSetVisible(false)
    this.targetBar.enabled = false
    this.ui.setPicked(this.exercise)
    this.ui.setPickerVisible(true)
    this.introActive = false
    this.lastCalibProgress = 0
    this.holdStillUntil = 0
    this.ui.setCalibration(0)
    this.placeStartUi()
    if (waitForPick) this.ui.showPrompt("PINCH AN EXERCISE TO START", "THEN STAND TALL TO CALIBRATE")
    else this.ui.showPrompt("STAND TALL, LOOK AT THE LINE", "HOLD STILL FOR 2 SECONDS")
  }

  // Ends the set and shows the summary.
  endSet(): void {
    if (this.countingDown) return
    if (this.exercise === "wallsit") {
      if (!this.setRunning) return
      this.wallSit.finish()
      this.tracker.endSet()
      this.finishSet()
      return
    }
    if (!this.tracker.endSet()) return
    this.finishSet()
  }

  toggleGhost(): void {
    this.ghostMode = this.ghostMode === "last" ? "ideal" : "last"
    this.ui.setGhostLabel(this.ghostMode === "last" ? "GHOST: LAST" : "GHOST: IDEAL")
    this.replay = []
    this.figure.setTint(this.ghostMode === "last" ? this.ghostLastColor : this.ghostIdealColor)
    for (const e of this.echoes) e.setTintIndex(this.ghostMode === "last" ? 0 : 1)
  }

  // Sets the target depth and moves the line to match.
  setTargetDepth(cm: number): void {
    this.tracker.setTarget(cm)
    this.ui.setTarget(this.tracker.targetCm, false)
    this.layoutAroundBar()
  }

  // World corners of the workout panel, for view checks.
  workoutPanelCorners(): vec3[] {
    return this.ui.workoutGlass.worldCorners()
  }

  private onStart(): void {
    this.ui.onStart.add(() => this.startSet())
    this.ui.onNewSet.add(() => this.startSet(true))
    this.ui.onGhostToggle.add(() => this.toggleGhost())
    this.ui.onEndSet.add(() => this.endSet())
    this.ui.onPick.add((k) => this.selectExercise(k))
    this.ui.onLungeSide.add((s) => this.setLungeSide(s))
    this.ui.setTarget(this.tracker.targetCm, false)
    this.startSet(true)
  }

  private onUpdate(): void {
    if (!this.simulated) {
      const p = this.head.getTransform().getWorldPosition()
      this.processSample({t: getTime(), x: p.x, y: p.y, z: p.z})
    }
    if (this.tracker.phase === "calibrating") this.placeStartUi()
    this.updateGhost(getDeltaTime())
    this.fx.update(getDeltaTime())
  }

  private processSample(s: HeadSample): void {
    this.lastT = s.t
    if (this.waitingForPick) return
    if (this.introActive) {
      this.updateIntro(s.t)
      return
    }
    if (this.countingDown) {
      this.updateCountdown(s.t)
      return
    }
    if (this.exercise === "wallsit" && this.setRunning) {
      this.updateWallSit(s)
      return
    }
    const events = this.tracker.update(s)
    for (const e of events) {
      if (e.kind === "calibrated") this.onCalibrated(s.t)
      else if (e.kind === "repEnded") this.onRepEnded(e.rep)
      else if (e.kind === "setEnded") this.finishSet()
    }
    if (this.tracker.phase === "calibrating") {
      const p = this.tracker.calibrationProgress
      this.ui.setCalibration(p)
      // A reset of the calibration (progress fell back) means the head moved too much.
      if (p + 0.05 < this.lastCalibProgress) this.holdStillUntil = s.t + 1.2
      this.lastCalibProgress = p
      if (s.t < this.holdStillUntil) this.ui.showPrompt("HOLD STILL", "YOUR HEAD MOVED, CALIBRATION RESTARTED")
      else this.ui.showPrompt("STAND TALL, LOOK AT THE LINE", p > 0 ? "CALIBRATING  " + Math.round(p * 100) + "%" : "HOLD STILL FOR 2 SECONDS")
      return
    }
    if (!this.setRunning) return
    this.ui.setTimer(formatRaceTime(s.t - this.setStartT))
    if (this.tracker.phase === "inRep") {
      const drop = Math.max(0, this.tracker.repMaxDropCm)
      if (this.tracker.leaningNow) this.ui.setStatus("LEANING", true)
      else this.ui.setStatus("DEPTH " + Math.round(drop) + " CM", false)
    }
    this.setBarGreen(this.tracker.targetReached)
    if (this.tracker.phase === "inRep" || this.tracker.phase === "standing") {
      const drop = Math.max(0, this.tracker.currentDropCm)
      this.ui.setGauge(drop, drop >= this.tracker.targetCm || (this.tracker.phase === "inRep" && this.tracker.targetReached))
      this.checkCrossing(drop)
      this.trackDescent(s.t, drop)
      this.updateCues(s.t, drop)
    }
    if (this.ghost.enabled) this.refreshGhostPose()
  }

  // Intro card: 3 s with one how-to sentence while the ghost demonstrates a rep, then the countdown.
  private updateIntro(t: number): void {
    if (this.ghost.enabled) this.refreshGhostPose()
    if (t - this.introStartT < INTRO_SECONDS) return
    this.introActive = false
    this.replay = []
    this.ghost.enabled = false
    this.ui.hidePrompt()
    this.countingDown = true
    this.countdownStartT = t
    this.updateCountdown(t)
  }

  // Live coaching cue on the workout panel for squats and lunges, from the tracker state.
  private updateCues(t: number, drop: number): void {
    if (!this.setRunning || this.exercise === "wallsit") return
    const target = this.tracker.targetCm
    const name = this.exercise === "lunge" ? "LUNGE" : "SQUAT"
    const legPrefix = this.exercise === "lunge" ? (this.lunge.side === "left" ? "LEFT LEG: " : "RIGHT LEG: ") : ""
    if (drop > this.cueMax + 0.5) {
      this.cueMax = drop
      this.cueMaxT = t
    }
    const inRep = this.descending || this.tracker.phase === "inRep"
    if (inRep) {
      this.lastActivityT = t
      const rising = drop < this.cueMax - 1.5
      if (rising && !this.cueBottomSeen) {
        this.cueBottomSeen = true
        if (this.cueMaxT - this.descentT < 0.6 && this.cueMax >= GHOST_TRIGGER_CM * 2) this.slowDownUntil = t + 1.5
      }
      const stalled = t - this.cueMaxT > 0.35
      if (this.tracker.leaningNow) this.ui.setGuidance("KEEP YOUR CHEST UP", "none", true)
      else if (t < this.standFullyUntil) this.ui.setGuidance("STAND FULLY", "up", true)
      else if (t < this.slowDownUntil) this.ui.setGuidance("SLOW DOWN", "none", true)
      else if (this.cueMax >= target && (rising || stalled)) this.ui.setGuidance("GOOD, NOW STAND", "up")
      else if (this.cueMax < target && (rising || stalled)) this.ui.setGuidance("GO LOWER", "down", true)
      else this.ui.setGuidance(legPrefix + "DOWN TO THE LINE", "down")
      return
    }
    if (t < this.depthDropUntil) this.ui.setGuidance("DEPTH DROPPING, REST?", "none", true)
    else if (this.exercise === "lunge" && (this.lunge.side === "left" ? this.lunge.left : this.lunge.right) >= 5) this.ui.setGuidance("SWITCH LEGS", "none", true)
    else if (t - this.lastActivityT > IDLE_CUE_S) this.ui.setGuidance(legPrefix + name + " WHEN READY", "down")
    else this.ui.setGuidance(legPrefix + name + " TO THE LINE", "none")
  }

  // Wall-sit cue: lower until at the line, hold, back down if risen.
  private wallSitCue(t: number): void {
    const w = this.wallSit
    if (w.phase === "waiting") {
      if (t - this.lastActivityT > IDLE_CUE_S) this.ui.setGuidance("SLIDE DOWN WHEN READY", "down")
      else this.ui.setGuidance("LOWER", "down")
    } else if (w.phase === "holding") this.ui.setGuidance("HOLD", "none")
    else if (w.phase === "paused") this.ui.setGuidance("BACK DOWN", "down", true)
  }

  // Pulses the line when the head drops through it.
  private checkCrossing(drop: number): void {
    const target = this.tracker.targetCm
    if (this.prevDrop < target && drop >= target) this.fx.pulse(NEON.lime)
    this.prevDrop = drop
  }

  private onCalibrated(t: number): void {
    this.placeSetContent()
    this.ui.setCalibration(1)
    this.introActive = true
    this.introStartT = t
    this.ui.showIntro(this.exercise, INTRO_TEXT[this.exercise], "CALIBRATED  ·  WATCH THE GHOST")
    this.ghost.enabled = true
    this.replay = this.exercise === "wallsit" ? wallSitDemo(this.tracker.targetCm) : idealReplay(this.tracker.targetCm)
    this.replayStartT = t
    this.targetBar.enabled = true
    this.setBarGreen(false)
    this.fx.setLineRest(NEON.cyan)
    this.fx.placeFloorRing(new vec3(this.anchor.x, this.tracker.standingHeightCm - this.ghostEyeHeightCm, this.anchor.z))
  }

  private updateCountdown(t: number): void {
    const elapsed = t - this.countdownStartT
    const label = countdownLabel(elapsed)
    if (label === null) {
      this.beginWorkout(t)
      return
    }
    const k = label === "GO" ? (elapsed - 3 * COUNTDOWN_STEP_S) / COUNTDOWN_GO_S : (elapsed % COUNTDOWN_STEP_S) / COUNTDOWN_STEP_S
    this.ui.setCountdown(label, Math.max(0, Math.min(1, k)))
  }

  private beginWorkout(t: number): void {
    this.countingDown = false
    this.setRunning = true
    this.setStartT = t
    this.setNumber++
    this.ui.hideCountdown()
    this.ui.setExercise(this.exercise, this.setNumber)
    this.setSetVisible(true)
    this.replay = []
    this.descending = false
    this.lastLeadS = 0
    this.prevDrop = 0
    this.ui.setTimer(formatRaceTime(0))
    this.lastActivityT = t
    this.minSinceRepEnd = 0
    this.standFullyUntil = 0
    this.slowDownUntil = 0
    this.depthDropUntil = 0
    const nm = this.exercise === "lunge" ? "LUNGE" : "SQUAT"
    if (this.exercise === "wallsit") this.ui.setGuidance("LOWER", "down")
    else this.ui.setGuidance((this.exercise === "lunge" ? (this.lunge.side === "left" ? "LEFT LEG: " : "RIGHT LEG: ") : "") + nm + " TO THE LINE", "down")
    this.ui.setStreak(0, false)
    this.ui.setGauge(0, false)
    if (this.exercise === "wallsit") {
      this.ui.setHoldSeconds(0)
      this.ui.setLastDepth("SINK BELOW THE LINE")
      this.ui.setStatus("TIMER RUNS WHILE BELOW", false)
      const best = this.storedFloat("best_hold_s")
      this.ui.setDelta(best > 0 ? "SESSION BEST " + formatRaceTime(best) : "NO SESSION BEST YET", true)
    } else {
      this.ui.setRepCount(0)
      this.ui.setLastDepth(this.exercise === "lunge" ? "LUNGE TO THE LINE" : "SQUAT TO THE LINE")
      this.ui.setStatus("", false)
      if (this.exercise === "lunge") this.ui.setLungeCounts(0, 0, this.lunge.side)
    }
  }

  private updateWallSit(s: HeadSample): void {
    const drop = Math.max(0, this.tracker.standingHeightCm - s.y)
    const before = this.wallSit.phase
    const ended = this.wallSit.update(s.t, drop, this.tracker.targetCm)
    const w = this.wallSit
    if (drop > GHOST_TRIGGER_CM) this.lastActivityT = s.t
    this.wallSitCue(s.t)
    this.ui.setGauge(drop, w.phase === "holding")
    this.checkCrossing(drop)
    this.setBarGreen(w.phase === "holding")
    if (w.phase === "holding") {
      this.wallDepthSum += drop
      this.wallDepthN++
    }
    this.ui.setHoldSeconds(w.holdSeconds)
    this.ui.setTimer(formatRaceTime(w.holdSeconds))
    const best = this.storedFloat("best_hold_s")
    if (best > 0 && w.phase !== "waiting") this.ui.setDelta(formatDelta(w.holdSeconds - best), w.holdSeconds >= best)
    if (w.phase === "holding") {
      this.ui.setStatus("HOLDING", false)
      this.ui.setLastDepth("DEPTH " + Math.round(drop) + " CM")
    } else if (w.phase === "paused") {
      this.ui.setStatus("PAUSED  ·  GO LOWER", true)
    }
    if (before === "waiting" && w.phase === "holding") this.fx.sparkle(NEON.lime)
    if (ended) {
      this.tracker.endSet()
      this.finishSet()
    }
  }

  private onRepEnded(rep: RepRecord): void {
    const grade = gradeRep(rep)
    this.grades.push(grade)
    const before = this.streak.current
    const n = this.streak.add(grade)
    let count = rep.index
    if (this.exercise === "lunge") {
      const side = this.lunge.add(rep.depthCm)
      count = this.lunge.left + this.lunge.right
      this.ui.setLungeCounts(this.lunge.left, this.lunge.right, side)
    }
    this.ui.setRepCount(count)
    this.ui.bumpCounter(count === GOAL_REPS)
    this.ui.setStreak(n, n > before)
    this.ui.setLastDepth("LAST " + Math.round(rep.depthCm) + " CM")
    const color = GRADE_COLORS[grade]
    let detail = Math.round(rep.depthCm) + " CM"
    if (rep.shallow) detail = Math.max(1, Math.round(rep.targetCm - rep.depthCm)) + " CM SHORT"
    else if (rep.leaning) detail += "  ·  LEANING"
    this.ui.showGrade(grade, detail, color)
    this.fx.pulse(color)
    if (!rep.shallow) this.fx.sparkle(color)
    if (rep.leaning) this.ui.setStatus(rep.shallow ? "LEANING, TOO SHALLOW" : "LEANING", true)
    else if (rep.shallow) this.ui.setStatus("TOO SHALLOW", true)
    else this.ui.setStatus("GOOD DEPTH", false)
    // Time from this rep's descent trigger to its start, so the next last-rep replay is aligned to the trigger too.
    if (this.descending) this.lastLeadS = Math.max(0, this.lastT - rep.durationS - this.descentT)
    this.lastActivityT = this.lastT
    this.minSinceRepEnd = 99
    this.descending = false
    this.lockGhost = 0
    if (this.tracker.analysis().droppedAtRep !== null) this.depthDropUntil = this.lastT + 3
  }

  // Ends the running set: stops the timer, scores it, updates the session bests and shows the summary panel.
  private finishSet(): void {
    if (!this.setRunning) return
    this.setRunning = false
    this.setTimeS = this.exercise === "wallsit" ? this.wallSit.holdSeconds : Math.max(0, this.lastT - this.setStartT)
    this.setSetVisible(false)
    this.targetBar.enabled = false
    const name = EXERCISE_NAMES[this.exercise]
    let data: SummaryData
    if (this.exercise === "wallsit") {
      const hold = this.wallSit.holdSeconds
      const best = this.storedFloat("best_hold_s")
      const pb = hold > 0 && hold > best
      if (pb) this.storeFloat("best_hold_s", hold)
      const avg = this.wallDepthN > 0 ? this.wallDepthSum / this.wallDepthN : 0
      data = {
        exercise: this.exercise,
        title: "SET " + this.setNumber + " COMPLETE  ·  " + name,
        gradeLetter: gradeHold(hold),
        stats: [
          {label: "HOLD TIME", value: formatRaceTime(hold)},
          {label: "SESSION BEST", value: best > 0 ? formatRaceTime(best) : "--"},
          {label: "VS SESSION BEST", value: best > 0 ? formatDelta(hold - best) : "--", color: best > 0 ? (hold >= best ? NEON.lime : NEON.red) : NEON.white},
          {label: "AVG DEPTH", value: Math.round(avg) + " CM"},
        ],
        reps: [],
        targetCm: this.tracker.targetCm,
        summary: hold > 0 ? "HELD " + hold.toFixed(1) + " S BELOW THE LINE" : "NO HOLD BELOW THE LINE",
        warn: hold <= 0,
        personalBest: pb,
      }
    } else {
      const reps = this.tracker.reps
      const analysis = this.tracker.analysis()
      const score = scoreSet(this.grades, reps.map((r) => r.depthCm))
      const key = "best_points_" + this.exercise
      const best = this.storedFloat(key)
      const pb = reps.length > 0 && score.points > best
      if (pb) this.storeFloat(key, score.points)
      const chart: ChartRep[] = reps.map((r, i) => ({
        index: r.index,
        depthCm: r.depthCm,
        shallow: r.shallow,
        dropped: analysis.droppedAtRep !== null && r.index >= analysis.droppedAtRep,
        label: this.exercise === "lunge" ? (this.lunge.sides[i] === "right" ? "R" : "L") : undefined,
      }))
      const stats =
        this.exercise === "lunge"
          ? [
              {label: "REPS", value: "" + reps.length},
              {label: "LEFT / RIGHT", value: this.lunge.left + " / " + this.lunge.right},
              {label: "SET TIME", value: formatRaceTime(this.setTimeS)},
              {label: "AVG DEPTH", value: Math.round(score.averageDepthCm) + " CM"},
            ]
          : [
              {label: "REPS", value: "" + reps.length},
              {label: "BEST STREAK", value: "x" + this.streak.best, color: NEON.magenta},
              {label: "SET TIME", value: formatRaceTime(this.setTimeS)},
              {label: "AVG DEPTH", value: Math.round(score.averageDepthCm) + " CM"},
            ]
      data = {
        exercise: this.exercise,
        title: "SET " + this.setNumber + " COMPLETE  ·  " + name,
        gradeLetter: score.letter,
        stats,
        reps: chart,
        targetCm: this.tracker.targetCm,
        summary: describeSet(reps, analysis).toUpperCase(),
        warn: analysis.droppedAtRep !== null,
        personalBest: pb,
      }
    }
    this.lastSummary = data
    const standing = this.tracker.standingHeightCm
    const pos = this.anchor.add(this.forward.uniformScale(this.chartDistanceCm)).add(new vec3(0, standing - this.chartBelowHeadCm - this.anchor.y, 0))
    this.ui.placeChart(pos, this.faceUser)
    this.ui.showSummary(data)
  }

  // Bests are kept in memory for this session only (saving between sessions is out of scope).
  private storedFloat(key: string): number {
    return this.sessionBests[key] !== undefined ? this.sessionBests[key] : 0
  }

  private storeFloat(key: string, value: number): void {
    this.sessionBests[key] = value
  }

  // Captures the start pose from the head and places the start panel in front of it.
  private placeStartUi(): void {
    const t = this.head.getTransform()
    const p = t.getWorldPosition()
    let f = t.forward.uniformScale(-1)
    f = new vec3(f.x, 0, f.z)
    if (f.length < 0.001) f = new vec3(0, 0, -1)
    this.forward = f.normalize()
    this.right = this.forward.cross(vec3.up()).normalize()
    this.faceUser = quat.lookAt(this.forward.uniformScale(-1), vec3.up())
    this.anchor = p
    this.ui.placePrompt(p.add(this.forward.uniformScale(this.barDistanceCm)).add(new vec3(0, -this.promptBelowEyeCm, 0)), this.faceUser)
  }

  // Places the line, panel and ghost around the calibrated standing position.
  private placeSetContent(): void {
    const standing = this.tracker.standingHeightCm
    this.anchor = new vec3(this.anchor.x, standing, this.anchor.z)
    this.layoutAroundBar()
  }

  private layoutAroundBar(): void {
    const standing = this.tracker.standingHeightCm
    const barY = standing - this.tracker.targetCm
    const c = this.anchor.add(this.forward.uniformScale(this.barDistanceCm))
    const bt = this.targetBar.getTransform()
    bt.setWorldPosition(new vec3(c.x, barY, c.z))
    bt.setWorldRotation(this.faceUser)
    this.placeAroundLine(barY)
  }

  private placeAroundLine(barY: number): void {
    const c = this.anchor.add(this.forward.uniformScale(this.barDistanceCm))
    const head = this.tracker.standingHeightCm
    // The panel stays at a fixed height relative to the standing head so it remains in view
    // both standing and at the bottom of a squat; the line, its label and the ghost follow the target depth.
    // For shallow targets (lunges) the panel moves up so its bottom edge stays 4 cm above the line.
    const panelY = Math.min(head + this.hudOffsetYCm + 12, Math.max(head + this.hudOffsetYCm, barY + 4 + this.ui.workoutGlass.height / 2))
    this.ui.placeHud(this.at(c, this.hudOffsetXCm, panelY), this.faceUser)
    this.ui.placeTargetTag(this.at(c, -this.barWidthCm / 2 - 1.5, barY), this.faceUser)
    this.ui.placeGrade(this.at(c, 0, barY + 2).add(this.forward.uniformScale(-3)), this.faceUser)
    const gt = this.ghost.getTransform()
    gt.setWorldPosition(this.at(c, this.barWidthCm / 2 + this.ghostGapCm + this.platformRadiusCm, barY + this.ghostAboveBarCm))
    gt.setWorldRotation(this.faceUser)
  }

  // Point at horizontal offset x (to the user's right) from c, at world height y.
  private at(c: vec3, x: number, y: number): vec3 {
    const p = c.add(this.right.uniformScale(x))
    return new vec3(p.x, y, p.z)
  }

  // Moves the line to follow the pointer height on its plane and converts it to a target depth.
  private onBarDrag(point: vec3 | null, phase: "start" | "update" | "end"): void {
    if (phase === "end") {
      this.draggingBar = false
      this.ui.setTarget(this.tracker.targetCm, false)
      this.layoutAroundBar()
      return
    }
    if (point === null) return
    const bt = this.targetBar.getTransform()
    if (phase === "start") {
      this.dragStartPointY = point.y
      this.dragStartBarY = bt.getWorldPosition().y
      this.draggingBar = true
    }
    const standing = this.tracker.standingHeightCm
    const wantedY = this.dragStartBarY + (point.y - this.dragStartPointY)
    const target = Math.round(Math.min(this.maxTargetCm, Math.max(this.minTargetCm, standing - wantedY)))
    this.tracker.setTarget(target)
    this.targets[this.exercise] = target
    const p = bt.getWorldPosition()
    bt.setWorldPosition(new vec3(p.x, standing - target, p.z))
    this.ui.setTarget(target, true)
    this.placeAroundLine(standing - target)
  }

  // The ghost stands still between reps. Each time the user starts a descent the replay restarts from t = 0,
  // on the same clock as the head samples, so the ghost goes down together with the user.
  private updateGhost(dt: number): void {
    if (!this.ghost.enabled) return
    this.refreshGhostPose()
    this.figure.update(dt)
  }

  private refreshGhostPose(): void {
    if (!this.introActive) {
      // During a set the ghost is phase-locked to the user's current rep (see lockGhost).
      this.ghostDropCm = this.descending ? this.lockGhost : 0
      this.figure.setDepth(this.ghostDropCm)
      this.ghostHistory.push({t: this.lastT, d: this.ghostDropCm})
      while (this.ghostHistory.length > 2 && this.ghostHistory[1].t < this.lastT - 0.3) this.ghostHistory.shift()
      for (let i = 0; i < this.echoes.length; i++) {
        const want = this.lastT - 0.1 * (i + 1)
        let d = this.ghostHistory[0].d
        for (const h of this.ghostHistory) {
          if (h.t > want) break
          d = h.d
        }
        this.echoes[i].setDepth(d)
      }
      return
    }
    if (this.replay.length === 0) {
      this.ghostDropCm = 0
    } else {
      const gt = this.lastT - this.replayStartT
      if (gt > replayDuration(this.replay)) {
        this.replay = []
        this.ghostDropCm = 0
      } else {
        this.ghostDropCm = Math.max(0, sampleReplay(this.replay, gt))
      }
    }
    this.figure.setDepth(this.ghostDropCm)
    // Trail: the two dim echoes play the same replay a moment later.
    for (let i = 0; i < this.echoes.length; i++) {
      const gt = this.lastT - this.replayStartT - 0.08 * (i + 1)
      this.echoes[i].setDepth(this.replay.length > 0 ? Math.max(0, sampleReplay(this.replay, gt)) : 0)
    }
  }

  // Watches the head drop: passing the trigger starts a descent (and the ghost replay); rising back above half the
  // trigger while standing ends it. Records when the user's rep was deepest so the next last-rep replay matches it.
  private trackDescent(t: number, drop: number): void {
    const increasing = drop > this.prevSampleDrop
    this.prevSampleDrop = drop
    if (!this.descending) {
      this.minSinceRepEnd = Math.min(this.minSinceRepEnd, drop)
      if (drop >= GHOST_TRIGGER_CM && increasing && (this.tracker.phase === "standing" || this.tracker.phase === "inRep")) {
        this.descending = true
        this.descentT = t
        this.cueMax = drop
        this.cueMaxT = t
        this.cueBottomSeen = false
        if (this.tracker.reps.length > 0 && this.minSinceRepEnd > STAND_FULLY_CM) this.standFullyUntil = t + 2
        // Reference depth for the ghost: the previous rep's depth (last mode) or the target (ideal mode).
        const last = this.tracker.lastRep
        this.lockRef = this.ghostMode === "last" && last ? last.depthCm : this.tracker.targetCm
        this.lockMax = 0
        this.lockBottom = 0
      } else {
        this.lockGhost = 0
        return
      }
    }
    this.lockGhost = lockedGhostDepth(drop, this)
    if (this.tracker.phase === "standing" && drop < GHOST_TRIGGER_CM / 2) {
      this.descending = false
      this.lockGhost = 0
    }
  }
  private startGhostReplay(t: number): void {
    if (this.exercise !== "squat") return
    const last = this.tracker.lastRep
    if (this.ghostMode === "last" && last && last.trace.length > 1) this.replay = lastRepReplay(last.trace, this.lastLeadS)
    else this.replay = idealReplay(this.tracker.targetCm)
    this.replayStartT = t
  }

  // Ghost replay timing, for tests: seconds from the trigger to the replay's bottom, and whether it is playing.
  get ghostReplayBottomS(): number {
    return replayBottomTime(this.replay)
  }

  get ghostReplaying(): boolean {
    return this.replay.length > 0
  }

  private setSetVisible(visible: boolean): void {
    this.ghost.enabled = visible && this.exercise === "squat"
    this.ui.setHudVisible(visible)
  }

  private setBarGreen(green: boolean): void {
    if (green === this.barIsGreen) return
    this.barIsGreen = green
    this.fx.setLineRest(green ? NEON.lime : NEON.cyan)
  }

  private buildBar(): void {
    const collider = this.targetBar.createComponent("Physics.ColliderComponent") as ColliderComponent
    const shape = Shape.createBoxShape()
    shape.size = new vec3(this.barWidthCm + 4, this.barThicknessCm + 8, this.barThicknessCm + 8)
    collider.shape = shape
    this.barInteractable = this.targetBar.createComponent(Interactable.getTypeName()) as Interactable
    this.barInteractable.onDragStart.add((e) => this.onBarDrag(e.interactor.planecastPoint, "start"))
    this.barInteractable.onDragUpdate.add((e) => this.onBarDrag(e.interactor.planecastPoint, "update"))
    this.barInteractable.onDragEnd.add((e) => this.onBarDrag(null, "end"))
  }

  // Builds the side-on hologram ghost under the ghost root; its feet sit at the root origin.
  private buildGhost(): void {
    this.figure = new GhostFigure(this.ghost, this.ghostMaterial, [this.ghostLastColor, this.ghostIdealColor])
    const ft = this.figure.root.getTransform()
    const s = this.ghostHeightCm / 175
    ft.setLocalScale(new vec3(s, s, s))
    ft.setLocalPosition(new vec3(0, 0.3, 0))
    if (this.ghostFacesLeft) ft.setLocalRotation(quat.angleAxis(Math.PI, vec3.up()))
    // One dim trail echo, so the figure is two draw calls in total.
    for (let i = 0; i < 1; i++) {
      const k = 0.35
      const echo = new GhostFigure(this.ghost, this.ghostMaterial, [scaled(this.ghostLastColor, k), scaled(this.ghostIdealColor, k)], false)
      echo.root.name = "GhostTrail" + i
      const et = echo.root.getTransform()
      et.setLocalScale(new vec3(s, s, s))
      et.setLocalPosition(new vec3(0, 0.3, -0.2 * (i + 1)))
      et.setLocalRotation(ft.getLocalRotation())
      this.echoes.push(echo)
    }
    // Glowing round platform: dim disc with a bright rim, lying flat under the feet.
    const b = new NeonMesh()
    const r = this.platformRadiusCm
    appendRing(b, 0, 0, 0, r * 0.8, scaled(this.ghostLastColor, 0.1), scaled(this.ghostLastColor, 0.28), 32)
    appendRing(b, 0, 0, r * 0.8, r, scaled(this.ghostLastColor, 0.9), scaled(this.ghostLastColor, 0.4), 32)
    const platform = addMesh(this.ghost, "GhostPlatform", b, glowMaterial(this.ghostMaterial))
    platform.getTransform().setLocalRotation(quat.angleAxis(-Math.PI / 2, vec3.right()))
  }

  // The ghost figure, for tests that pose it and read its bounds.
  get ghostFigure(): GhostFigure {
    return this.figure
  }

  // Hip height of the ghost in body cm, for tests.
  get ghostHipY(): number {
    return this.figure.pose.hipY
  }

  get ghostStandingHipY(): number {
    return STANDING_HIP_Y
  }
}
