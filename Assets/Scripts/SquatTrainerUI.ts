import Event, {PublicApi} from "SpectaclesInteractionKit.lspkg/Utils/Event"
import {
  NEON,
  NeonMesh,
  NeonButton,
  GlassPanel,
  PanelAnimator,
  MonoDigits,
  Burst,
  Range,
  addMesh,
  appendRing,
  appendSoftRing,
  appendGlowBand,
  appendGlowRail,
  appendGlowDot,
  appendQuad,
  appendSparks,
  glowMaterial,
  makeText,
  mix,
  scaled,
  withAlpha,
  easeOutBack,
  easeOutCubic,
  elasticBump,
  clamp01,
} from "./NeonKit"
import {ExerciseKind, LungeSide} from "./WorkoutLogic"

const GOAL_REPS = 10
const CALIB_SEGMENTS = 24
const RING_SEGMENTS = 40
// Workout panel layout (cm, panel coordinates: x along the arc, y up, origin at the panel center).
const PANEL_W = 60
const PANEL_H = 38
const SUMMARY_W = 74
const SUMMARY_H = 46
const START_W = 60
const START_H = 30
const RING_X = -10
const RING_Y = -3
const RING_OUTER = 9.4
const RING_INNER = 7.4
const GAUGE_X = -26
const GAUGE_TOP = 11.5
const GAUGE_BOTTOM = -12.5
const RIGHT_X = 14

export interface ChartRep {
  index: number
  depthCm: number
  shallow: boolean
  dropped: boolean
  label?: string
}

export interface SummaryData {
  exercise: ExerciseKind
  title: string
  gradeLetter: string
  stats: {label: string; value: string; color?: vec4}[]
  reps: ChartRep[]
  targetCm: number
  summary: string
  warn: boolean
  personalBest: boolean
}

export const EXERCISE_NAMES: {[k: string]: string} = {
  squat: "SQUAT",
  wallsit: "WALL SIT",
  lunge: "LUNGE",
}

@component
export class SquatTrainerUI extends BaseScriptComponent {
  @ui.label("Squat Trainer UI: start panel with exercise picker, countdown, curved neon workout panel, grade popups and summary")
  @ui.separator
  @ui.group_start("Layout")
  @input
  @hint("Radius of the panel curve; equal to the viewing distance wraps panels around the user")
  @widget(new SliderWidget(60, 400, 5))
  curveRadiusCm: number = 150

  @input
  @hint("Depth shown at the bottom of the gauge rail")
  @widget(new SliderWidget(30, 100, 1))
  gaugeMaxCm: number = 55

  @input
  @hint("Chart bar height in cm per cm of depth")
  @widget(new SliderWidget(0.1, 1, 0.05))
  chartScale: number = 0.3

  @input
  @hint("Seconds a grade word takes to rise and fade")
  @widget(new SliderWidget(0.3, 2, 0.05))
  floatSeconds: number = 0.6

  @input
  @hint("Distance in cm a grade word rises")
  @widget(new SliderWidget(2, 20, 0.5))
  floatRiseCm: number = 10
  @ui.group_end

  @ui.group_start("Materials")
  @input
  @hint("Unlit material (kept for compatibility; not used by the neon look)")
  chartMaterial: Material

  @input
  @hint("Vertex color material cloned for all glass, glow and neon meshes")
  glowSourceMaterial: Material
  @ui.group_end

  // Panels and roots
  private startPanel: GlassPanel
  private startAnim: PanelAnimator
  private workoutPanel: GlassPanel
  private workoutAnim: PanelAnimator
  private summaryPanel: GlassPanel
  private summaryAnim: PanelAnimator
  private countdownRoot: SceneObject
  private gradeRoot: SceneObject
  private targetTagRoot: SceneObject
  private glow: Material

  // Start panel
  private promptText: Text
  private calibText: Text
  private headerText: Text
  private introTitle: Text
  private calibRing: NeonMesh
  private calibSegs: Range[] = []
  private calibRingRoot: SceneObject
  private guidanceText: Text
  private hintArrow: SceneObject
  private hintMesh: NeonMesh
  private hintKind: string = ""
  private hintT = 0
  private calibMesh: NeonMesh
  private calibFill: Range
  private calibFillObj: SceneObject
  private pickButtons: {[k: string]: NeonButton} = {}

  // Countdown
  private countdownText: Text
  private countdownRingObj: SceneObject
  private countdownRingMesh: NeonMesh
  private countdownSparks: Burst
  private countdownLabel = ""

  // Workout panel
  private repCountText: Text
  private ringCaptionText: Text
  private lungeCountsText: Text
  private repsLabelText: Text
  private lastDepthText: Text
  private statusText: Text
  private targetText: Text
  private setLabelText: Text
  private streakText: Text
  private deltaText: Text
  private gaugeText: Text
  private timer: MonoDigits
  private ringMesh: NeonMesh
  private ringSegs: Range[] = []
  private ringGlowObj: SceneObject
  private ringShock: Burst
  private ringFlash: Burst
  private gaugeMarker: SceneObject
  private gaugeTrail: SceneObject
  private gaugeNotch: SceneObject
  private gaugeNotchLit: SceneObject
  private trailY = GAUGE_TOP
  private markerY = GAUGE_TOP
  private countBumpT = 1
  private streakBumpT = 1
  private buttons: NeonButton[] = []
  private restartButton: NeonButton
  private ghostButton: NeonButton
  private endButton: NeonButton
  private leftButton: NeonButton
  private rightButton: NeonButton
  private exercise: ExerciseKind = "squat"

  // Grade popup
  private gradeText: Text
  private gradeDetailText: Text
  private gradeT = 1
  private gradeColor: vec4 = NEON.white

  // Summary
  private summaryTitleText: Text
  private summaryGradeText: Text
  private statLabels: Text[] = []
  private statValues: Text[] = []
  private chartTitleText: Text
  private chartSummaryText: Text
  private chartBarsRoot: SceneObject
  private pbBanner: SceneObject
  private pbT = 0
  private newSetButton: NeonButton

  private _onStart = new Event<void>()
  private _onNewSet = new Event<void>()
  private _onGhostToggle = new Event<void>()
  private _onEndSet = new Event<void>()
  private _onPick = new Event<ExerciseKind>()
  private _onLungeSide = new Event<LungeSide>()

  get onStart(): PublicApi<void> {
    return this._onStart.publicApi()
  }
  // NEW SET on the summary: back to the start panel to pick the next exercise.
  get onNewSet(): PublicApi<void> {
    return this._onNewSet.publicApi()
  }
  get onGhostToggle(): PublicApi<void> {
    return this._onGhostToggle.publicApi()
  }
  get onEndSet(): PublicApi<void> {
    return this._onEndSet.publicApi()
  }
  get onPick(): PublicApi<ExerciseKind> {
    return this._onPick.publicApi()
  }
  get onLungeSide(): PublicApi<LungeSide> {
    return this._onLungeSide.publicApi()
  }

  onAwake(): void {
    this.glow = glowMaterial(this.glowSourceMaterial)
    this.buildStartPanel()
    this.buildCountdown()
    this.buildWorkoutPanel()
    this.buildGrade()
    this.buildTargetTag()
    this.buildSummary()
    this.createEvent("UpdateEvent").bind(() => this.update(getDeltaTime()))
  }

  // ---- Placement ----

  placePrompt(pos: vec3, rot: quat): void {
    this.place(this.startPanel.root, pos, rot)
    this.place(this.countdownRoot, pos, rot)
  }
  placeHud(pos: vec3, rot: quat): void {
    this.place(this.workoutPanel.root, pos, rot)
  }
  placeChart(pos: vec3, rot: quat): void {
    this.place(this.summaryPanel.root, pos, rot)
  }
  // Grade popups rise from just above the target line center.
  placeGrade(pos: vec3, rot: quat): void {
    this.place(this.gradeRoot, pos, rot)
  }
  // The target label rides at the left end of the target line.
  placeTargetTag(pos: vec3, rot: quat): void {
    this.place(this.targetTagRoot, pos, rot)
  }

  get workoutGlass(): GlassPanel {
    return this.workoutPanel
  }

  // ---- Start panel ----

  showPrompt(message: string, sub: string): void {
    this.startAnim.show()
    this.promptText.horizontalOverflow = HorizontalOverflow.Overflow
    this.promptText.size = Math.round(2.4 * 43.886)
    this.promptText.text = message
    this.calibText.text = sub
  }
  hidePrompt(): void {
    this.startAnim.hide()
  }
  setCalibration(progress: number): void {
    const k = clamp01(progress)
    if (this.calibRing) {
      const lit = Math.round(k * CALIB_SEGMENTS)
      for (let i = 0; i < CALIB_SEGMENTS; i++) this.calibRing.setRangeColor(this.calibSegs[i], i < lit ? (k >= 1 ? NEON.lime : mix(NEON.cyan, NEON.magenta, i / CALIB_SEGMENTS)) : NEON.clear)
      this.calibRing.commit()
    }
    this.calibFillObj.getTransform().setLocalScale(new vec3(Math.max(0.001, k), 1, 1))
  }
  setPicked(kind: ExerciseKind): void {
    this.exercise = kind
    for (const k in this.pickButtons) this.pickButtons[k].setSelected(k === kind)
  }

  // Start panel modes: picker (buttons shown) or intro card (exercise title and one how-to sentence).
  setPickerVisible(visible: boolean): void {
    for (const k in this.pickButtons) this.pickButtons[k].root.enabled = visible
    this.headerText.getSceneObject().enabled = visible
    this.introTitle.getSceneObject().enabled = !visible
    this.calibRingRoot.enabled = visible
  }

  showIntro(kind: ExerciseKind, sentence: string, sub: string): void {
    this.startAnim.show()
    this.setPickerVisible(false)
    this.introTitle.text = "HOW TO " + EXERCISE_NAMES[kind]
    // The how-to sentence wraps inside the card on up to two lines.
    this.promptText.horizontalOverflow = HorizontalOverflow.Wrap
    this.promptText.layoutRect = Rect.create(-26, 26, -3.2, 3.2)
    this.promptText.size = Math.round(1.9 * 43.886)
    this.promptText.text = sentence
    this.calibText.text = sub
  }

  // Guidance line on the workout panel: one short instruction, with an optional bobbing arrow on the depth rail.
  setGuidance(text: string, arrow: "down" | "up" | "none", warn: boolean = false): void {
    if (this.guidanceText.text !== text) this.guidanceText.text = text
    this.guidanceText.textFill.color = warn ? NEON.amber : NEON.lime
    if (arrow !== this.hintKind) {
      this.hintKind = arrow
      this.hintArrow.enabled = arrow !== "none"
      this.hintArrow.getTransform().setLocalRotation(arrow === "up" ? quat.angleAxis(Math.PI, vec3.forward()) : quat.quatIdentity())
    }
  }

  get guidance(): string {
    return this.guidanceText.text
  }

  // ---- Countdown ----

  // Shows one countdown step. label is "3", "2", "1" or "GO"; k is the progress through that step (0..1).
  setCountdown(label: string, k: number): void {
    this.countdownRoot.enabled = true
    if (label !== this.countdownLabel) {
      this.countdownLabel = label
      this.countdownText.text = label
      if (label === "GO") this.countdownSparks.play(NEON.lime)
    }
    const go = label === "GO"
    const color = go ? NEON.lime : NEON.cyan
    // Number: scales 150% to 100% while fading in.
    const s = 1.5 - 0.5 * easeOutCubic(k / 0.45)
    this.countdownText.getSceneObject().getTransform().setLocalScale(new vec3(s, s, 1))
    const a = clamp01(k / 0.3)
    this.countdownText.textFill.color = go ? withAlpha(NEON.lime, a) : withAlpha(NEON.white, a)
    // Ring: shrinks around the number through the step.
    const rs = go ? 1 + 0.6 * easeOutCubic(k) : 1.3 - 0.45 * k
    this.countdownRingObj.getTransform().setLocalScale(new vec3(rs, rs, 1))
    this.countdownRingMesh.tintRange(this.countdownRingMesh.all, color, go ? 1 - k : 0.4 + 0.6 * a)
    this.countdownRingMesh.commit()
  }
  hideCountdown(): void {
    this.countdownRoot.enabled = false
    this.countdownLabel = ""
  }

  // ---- Workout panel ----

  setHudVisible(visible: boolean): void {
    if (visible) {
      this.workoutAnim.show()
      this.targetTagRoot.enabled = true
    } else {
      this.workoutAnim.hide()
      this.targetTagRoot.enabled = false
      this.gradeRoot.enabled = false
    }
  }

  // Switches the panel's labels and buttons for the chosen exercise.
  setExercise(kind: ExerciseKind, setNumber: number): void {
    this.exercise = kind
    this.setLabelText.text = "SET " + setNumber + "  ·  " + EXERCISE_NAMES[kind]
    const lunge = kind === "lunge"
    const wall = kind === "wallsit"
    this.restartButton.root.enabled = !lunge
    this.ghostButton.root.enabled = kind === "squat"
    this.leftButton.root.enabled = lunge
    this.rightButton.root.enabled = lunge
    this.lungeCountsText.getSceneObject().enabled = lunge
    this.ringCaptionText.getSceneObject().enabled = !lunge
    this.ringCaptionText.text = wall ? "GOAL 60 S" : "GOAL " + GOAL_REPS
    this.repsLabelText.text = wall ? "SECONDS" : "REPS"
    this.deltaText.getSceneObject().enabled = wall
    this.streakText.getSceneObject().enabled = !wall
    this.streakText.text = ""
    this.deltaText.text = ""
  }

  // Shows the rep count in the ring and fills the ring toward the goal, shifting cyan to magenta.
  setRepCount(count: number): void {
    this.repCountText.text = "" + count
    this.setRingProgress(count / GOAL_REPS)
  }

  // Wall sit: shows whole held seconds in the ring, filling toward 60 s.
  setHoldSeconds(seconds: number): void {
    const s = "" + Math.floor(seconds)
    if (this.repCountText.text !== s) this.repCountText.text = s
    this.setRingProgress(seconds / 60)
  }

  setRingProgress(fraction: number): void {
    const lit = Math.round(clamp01(fraction) * RING_SEGMENTS)
    const done = fraction >= 1
    for (let i = 0; i < RING_SEGMENTS; i++) {
      const c = i < lit ? (done ? mix(NEON.magenta, NEON.white, 0.15) : mix(NEON.cyan, NEON.magenta, i / (RING_SEGMENTS - 1))) : scaled(NEON.white, 0.3)
      this.ringMesh.setRangeColor(this.ringSegs[i], c)
    }
    this.ringMesh.commit()
    this.ringGlowObj.enabled = done
  }

  // Elastic bump of the counter plus a shockwave ring; at the goal the ring flashes.
  bumpCounter(goal: boolean): void {
    this.countBumpT = 0
    this.ringShock.play(goal ? NEON.magenta : mix(NEON.cyan, NEON.magenta, 0.5))
    if (goal) {
      this.ringFlash.play(NEON.white)
      this.workoutPanel.flash()
    }
  }

  // Shows "xN STREAK" for 2 or more; grows slightly when it increases.
  setStreak(n: number, increased: boolean): void {
    this.streakText.text = n >= 2 ? "x" + n + " STREAK" : ""
    if (increased && n >= 2) this.streakBumpT = 0
  }

  setTimer(text: string): void {
    this.timer.set(text)
  }

  // Wall sit: difference to the session's best hold, green when ahead and red when behind.
  setDelta(text: string, ahead: boolean): void {
    this.deltaText.text = text
    this.deltaText.textFill.color = text === "" ? NEON.white : ahead ? NEON.lime : NEON.red
  }

  setLungeCounts(left: number, right: number, side: LungeSide): void {
    this.lungeCountsText.text = "L " + left + "   ·   R " + right
    this.leftButton.setSelected(side === "left")
    this.rightButton.setSelected(side === "right")
  }

  setLastDepth(text: string): void {
    this.lastDepthText.text = text
  }

  // Status line; warn uses amber.
  setStatus(text: string, warn: boolean): void {
    this.statusText.text = text
    this.statusText.textFill.color = warn ? NEON.amber : NEON.cyan
  }

  setTarget(cm: number, dragging: boolean): void {
    this.targetText.text = Math.round(cm) + " CM"
    this.targetText.textFill.color = dragging ? NEON.lime : NEON.cyan
    this.workoutPanel.place(this.gaugeNotch, GAUGE_X, this.gaugeY(cm), 0.5)
    this.workoutPanel.place(this.gaugeNotchLit, GAUGE_X, this.gaugeY(cm), 0.55)
  }

  // Live depth on the gauge rail: the marker follows the head, a short trail lags behind it.
  setGauge(dropCm: number, reached: boolean): void {
    this.markerY = this.gaugeY(dropCm)
    this.gaugeNotchLit.enabled = reached
    this.gaugeNotch.enabled = !reached
    const text = Math.round(Math.max(0, dropCm)) + ""
    if (this.gaugeText.text !== text) this.gaugeText.text = text
  }

  setGhostLabel(label: string): void {
    this.ghostButton.setText(label)
  }

  setStartLabel(label: string): void {
    this.restartButton.setText(label)
  }

  // ---- Grade popup ----

  showGrade(word: string, detail: string, color: vec4): void {
    this.gradeRoot.enabled = true
    this.gradeText.text = word
    this.gradeDetailText.text = detail
    this.gradeColor = color
    this.gradeT = 0
    this.applyGrade()
  }

  // ---- Summary ----

  showSummary(d: SummaryData): void {
    this.summaryAnim.show()
    this.summaryTitleText.text = d.title
    this.summaryGradeText.text = d.gradeLetter
    this.summaryGradeText.textFill.color = d.gradeLetter === "S" ? NEON.magenta : d.gradeLetter === "A" ? NEON.cyan : d.gradeLetter === "B" ? NEON.lime : NEON.amber
    for (let i = 0; i < this.statLabels.length; i++) {
      const s = i < d.stats.length ? d.stats[i] : null
      this.statLabels[i].text = s ? s.label : ""
      this.statValues[i].text = s ? s.value : ""
      this.statValues[i].textFill.color = s && s.color ? s.color : NEON.white
    }
    this.pbBanner.enabled = d.personalBest
    this.pbT = 0
    this.drawChart(d.reps, d.targetCm)
    this.chartTitleText.text = d.reps.length > 0 ? "DEPTH PER REP  ·  TARGET " + Math.round(d.targetCm) + " CM" : ""
    this.chartSummaryText.text = d.summary
    this.chartSummaryText.textFill.color = d.warn ? NEON.amber : NEON.lime
  }

  hideChart(): void {
    this.summaryAnim.hide()
  }

  // ---- Frame update ----

  private update(dt: number): void {
    this.startAnim.update(dt)
    this.workoutAnim.update(dt)
    this.summaryAnim.update(dt)
    this.workoutPanel.update(dt)
    this.countdownSparks.update(dt)
    this.ringShock.update(dt)
    this.ringFlash.update(dt)
    for (const b of this.buttons) b.update(dt)
    if (this.workoutAnim.visible) this.updateGauge(dt)
    if (this.countBumpT < 1) {
      this.countBumpT = Math.min(1, this.countBumpT + dt / 0.55)
      const s = elasticBump(this.countBumpT, 0.3)
      this.repCountText.getSceneObject().getTransform().setLocalScale(new vec3(s, s, 1))
    }
    if (this.streakBumpT < 1) {
      this.streakBumpT = Math.min(1, this.streakBumpT + dt / 0.4)
      const s = elasticBump(this.streakBumpT, 0.15)
      this.streakText.getSceneObject().getTransform().setLocalScale(new vec3(s, s, 1))
    }
    if (this.gradeT < 1) {
      this.gradeT = Math.min(1, this.gradeT + dt / this.floatSeconds)
      this.applyGrade()
      if (this.gradeT >= 1) this.gradeRoot.enabled = false
    }
    if (this.pbBanner.enabled) {
      this.pbT += dt
      const s = 1 + 0.04 * Math.sin(this.pbT * 5)
      this.pbBanner.getTransform().setLocalScale(new vec3(s, s, 1))
    }
  }

  private updateGauge(dt: number): void {
    // Trail end eases toward the marker, leaving a short streak behind fast moves.
    const k = 1 - Math.exp(-dt * 6)
    this.trailY += (this.markerY - this.trailY) * k
    this.workoutPanel.place(this.gaugeMarker, GAUGE_X, this.markerY, 0.7)
    if (this.hintArrow.enabled) {
      this.hintT += dt
      const bob = Math.sin(this.hintT * 6) * 0.8 * (this.hintKind === "up" ? -1 : 1)
      this.workoutPanel.place(this.hintArrow.getParent(), GAUGE_X + 3.4, this.markerY - bob, 0.6)
    }
    const len = this.trailY - this.markerY
    const t = this.gaugeTrail.getTransform()
    this.workoutPanel.place(this.gaugeTrail, GAUGE_X, this.markerY, 0.6)
    t.setLocalScale(new vec3(1, Math.abs(len) < 0.05 ? 0.05 : len, 1))
  }

  private applyGrade(): void {
    const t = this.gradeT
    const pop = 0.6 + 0.4 * easeOutBack(t / 0.25)
    const y = this.floatRiseCm * easeOutCubic(t)
    const tr = this.gradeText.getSceneObject().getTransform()
    tr.setLocalPosition(new vec3(0, y + 2.2, 0.5))
    tr.setLocalScale(new vec3(pop, pop, 1))
    this.gradeDetailText.getSceneObject().getTransform().setLocalPosition(new vec3(0, y - 1, 0.5))
    const a = t < 0.5 ? 1 : 1 - (t - 0.5) / 0.5
    this.gradeText.textFill.color = withAlpha(this.gradeColor, a)
    this.gradeDetailText.textFill.color = withAlpha(NEON.white, a * 0.9)
  }

  private gaugeY(dropCm: number): number {
    const d = Math.max(0, Math.min(dropCm, this.gaugeMaxCm))
    return GAUGE_TOP - (d / this.gaugeMaxCm) * (GAUGE_TOP - GAUGE_BOTTOM)
  }

  private place(root: SceneObject, pos: vec3, rot: quat): void {
    const t = root.getTransform()
    t.setWorldPosition(pos)
    t.setWorldRotation(rot)
  }

  private label(parent: SceneObject, name: string, text: string, emCm: number, color: vec4, widthCm: number = 20): Text {
    return makeText(parent, name, text, {emCm, color, spacing: 0.12, widthCm})
  }

  private button(parent: SceneObject, name: string, text: string, w: number, h: number, accent: vec4, onPress: () => void): NeonButton {
    const b = new NeonButton(parent, name, text, w, h, this.glowSourceMaterial, accent, 1.45, onPress)
    this.buttons.push(b)
    return b
  }

  private makeRoot(name: string): SceneObject {
    const o = global.scene.createSceneObject(name)
    o.setParent(this.sceneObject)
    o.createComponent("Component.Canvas")
    return o
  }

  // ---- Builders ----

  private buildStartPanel(): void {
    const p = new GlassPanel(this.sceneObject, "Prompt", START_W, START_H, this.curveRadiusCm, this.glowSourceMaterial, NEON.cyan, NEON.magenta)
    this.startPanel = p
    this.startAnim = new PanelAnimator(p.root, p.body)
    const header = this.label(p.body, "PickerHeader", "CHOOSE YOUR EXERCISE", 1.5, scaled(NEON.white, 0.8), 40)
    p.place(header.getSceneObject(), 0, 10.5)
    this.headerText = header
    this.introTitle = makeText(p.body, "IntroTitle", "", {emCm: 3.4, color: NEON.cyan, spacing: 0.2, widthCm: 50})
    p.place(this.introTitle.getSceneObject(), 0, 7.5)
    this.introTitle.getSceneObject().enabled = false
    const kinds: ExerciseKind[] = ["squat", "wallsit", "lunge"]
    const names = ["PickSquatButton", "PickWallSitButton", "PickLungeButton"]
    for (let i = 0; i < 3; i++) {
      const kind = kinds[i]
      const b = this.button(p.body, names[i], EXERCISE_NAMES[kind], 16, 5.6, NEON.cyan, () => this._onPick.invoke(kind))
      p.place(b.root, (i - 1) * 18, 4.5, 0.5)
      this.pickButtons[kind] = b
    }
    this.promptText = makeText(p.body, "PromptText", "STAND TALL", {emCm: 2.4, color: NEON.white, spacing: 0.08, widthCm: 54})
    p.place(this.promptText.getSceneObject(), 0, -3.5)
    // Calibration progress: dim track with a cyan-to-magenta fill growing from the left.
    const track = new NeonMesh()
    appendGlowBand(track, 40, 0.5, 0.6, scaled(NEON.white, 0.25))
    const trackObj = addMesh(p.body, "CalibTrack", track, this.glow)
    p.place(trackObj, 0, -8.5, 0.5)
    const fillRoot = global.scene.createSceneObject("CalibFill")
    fillRoot.setParent(p.body)
    p.place(fillRoot, -20, -8.5, 0.55)
    this.calibMesh = new NeonMesh()
    this.calibFill = appendQuad(this.calibMesh, 0, -0.45, 40, 0.45, NEON.cyan, NEON.cyan)
    appendQuad(this.calibMesh, 0, 0.45, 40, 1.6, scaled(NEON.cyan, 0.35), NEON.clear)
    appendQuad(this.calibMesh, 0, -1.6, 40, -0.45, NEON.clear, scaled(NEON.cyan, 0.35))
    this.calibFillObj = fillRoot
    const fill = addMesh(fillRoot, "CalibFillMesh", this.calibMesh, this.glow)
    fill.getTransform().setLocalPosition(new vec3(0, 0, 0))
    // The bar is replaced by a 2 s fill ring; the bar objects stay hidden.
    trackObj.enabled = false
    fillRoot.enabled = false
    const ringRoot = global.scene.createSceneObject("CalibRing")
    ringRoot.setParent(p.body)
    p.place(ringRoot, 0, -8.8, 0.5)
    this.calibRing = new NeonMesh()
    appendRing(this.calibRing, 0, 0, 2.2, 2.9, scaled(NEON.white, 0.12), scaled(NEON.white, 0.12), 48)
    const sw = (Math.PI * 2) / CALIB_SEGMENTS
    for (let i = 0; i < CALIB_SEGMENTS; i++) {
      this.calibSegs.push(appendRing(this.calibRing, 0, 0, 2.0, 3.1, NEON.clear, NEON.clear, 2, Math.PI / 2 - (i + 1) * sw + 0.02, sw - 0.04))
    }
    addMesh(ringRoot, "CalibRingMesh", this.calibRing, this.glow)
    this.calibRingRoot = ringRoot
    this.setCalibration(0)
    this.calibText = this.label(p.body, "CalibText", "", 1.5, NEON.cyan, 44)
    p.place(this.calibText.getSceneObject(), 0, -12)
  }

  private buildCountdown(): void {
    this.countdownRoot = this.makeRoot("Countdown")
    this.countdownRingMesh = new NeonMesh()
    appendSoftRing(this.countdownRingMesh, 11, 1.4, NEON.white, 64)
    appendRing(this.countdownRingMesh, 0, 0, 10.7, 11.3, NEON.white, NEON.white, 64)
    this.countdownRingObj = addMesh(this.countdownRoot, "CountdownRing", this.countdownRingMesh, this.glow)
    this.countdownText = makeText(this.countdownRoot, "CountdownText", "3", {emCm: 13, color: NEON.white, widthCm: 30})
    this.countdownText.getSceneObject().getTransform().setLocalPosition(new vec3(0, 0, 0.5))
    const sparks = new NeonMesh()
    appendSparks(sparks, 28, 16, 16, 1.6, 7)
    this.countdownSparks = new Burst(this.countdownRoot, "CountdownSparks", sparks, this.glow, 0.7, new vec2(0.5, 0.5), new vec2(1.8, 1.8))
    this.countdownRoot.enabled = false
  }

  private buildWorkoutPanel(): void {
    const p = new GlassPanel(this.sceneObject, "WorkoutPanel", PANEL_W, PANEL_H, this.curveRadiusCm, this.glowSourceMaterial, NEON.cyan, NEON.magenta)
    this.workoutPanel = p
    this.workoutAnim = new PanelAnimator(p.root, p.body)
    const b = p.body

    // Buttons along the top strip.
    this.restartButton = this.button(b, "StartButton", "RESTART", 13, 5, NEON.cyan, () => this._onStart.invoke())
    p.place(this.restartButton.root, -11, 14.5, 0.5)
    this.leftButton = this.button(b, "LungeLeftButton", "LEFT", 13, 5, NEON.cyan, () => this._onLungeSide.invoke("left"))
    p.place(this.leftButton.root, -11, 14.5, 0.5)
    this.ghostButton = this.button(b, "GhostButton", "GHOST: LAST", 16, 5, NEON.cyan, () => this._onGhostToggle.invoke())
    p.place(this.ghostButton.root, 5, 14.5, 0.5)
    this.rightButton = this.button(b, "LungeRightButton", "RIGHT", 16, 5, NEON.cyan, () => this._onLungeSide.invoke("right"))
    p.place(this.rightButton.root, 5, 14.5, 0.5)
    this.endButton = this.button(b, "EndSetButton", "END SET", 13, 5, NEON.magenta, () => this._onEndSet.invoke())
    p.place(this.endButton.root, 21, 14.5, 0.5)
    this.leftButton.root.enabled = false
    this.rightButton.root.enabled = false

    // Depth gauge: glowing rail, target notch, live marker with a trail.
    const rail = new NeonMesh()
    appendGlowRail(rail, 0, GAUGE_BOTTOM, GAUGE_TOP, 0.35, 1.0, scaled(NEON.cyan, 0.55), 0.25)
    const railObj = addMesh(b, "GaugeTrack", rail, this.glow)
    p.place(railObj, GAUGE_X, 0, 0.4)
    const notch = new NeonMesh()
    appendGlowBand(notch, 4.5, 0.35, 0.7, scaled(NEON.white, 0.7))
    this.gaugeNotch = addMesh(b, "GaugeNotch", notch, this.glow)
    const notchLit = new NeonMesh()
    appendGlowBand(notchLit, 5.5, 0.5, 1.4, NEON.lime)
    this.gaugeNotchLit = addMesh(b, "GaugeNotchLit", notchLit, this.glow)
    this.gaugeNotchLit.enabled = false
    const trail = new NeonMesh()
    appendQuad(trail, -0.6, 0, 0.6, 1, NEON.cyan, NEON.clear)
    this.gaugeTrail = addMesh(b, "GaugeTrail", trail, this.glow)
    const marker = new NeonMesh()
    appendGlowDot(marker, 0, 0, 0.8, 1.2, NEON.white)
    appendGlowDot(marker, 0, 0, 0.5, 2.0, scaled(NEON.cyan, 0.8))
    this.gaugeMarker = addMesh(b, "GaugeMarker", marker, this.glow)
    this.gaugeText = this.label(b, "GaugeText", "0", 2.2, NEON.white, 8)
    p.place(this.gaugeText.getSceneObject(), GAUGE_X, 14.6)
    const depthLabel = this.label(b, "GaugeLabel", "DEPTH", 1.2, scaled(NEON.white, 0.7), 8)
    p.place(depthLabel.getSceneObject(), GAUGE_X, -15.3)

    // Progress ring with the hero rep counter.
    const ringRoot = global.scene.createSceneObject("RepRingRoot")
    ringRoot.setParent(b)
    p.place(ringRoot, RING_X, RING_Y, 0.4)
    this.ringMesh = new NeonMesh()
    appendRing(this.ringMesh, 0, 0, RING_INNER - 0.8, RING_INNER, NEON.clear, scaled(NEON.cyan, 0.12), 64)
    const sweep = (Math.PI * 2) / RING_SEGMENTS
    for (let i = 0; i < RING_SEGMENTS; i++) {
      // Clockwise from the top, with a hairline gap between segments.
      const start = Math.PI / 2 - (i + 1) * sweep + 0.012
      this.ringSegs.push(appendRing(this.ringMesh, 0, 0, RING_INNER, RING_OUTER, scaled(NEON.white, 0.3), scaled(NEON.white, 0.3), 3, start, sweep - 0.024))
    }
    addMesh(ringRoot, "RepRing", this.ringMesh, this.glow)
    const ringGlow = new NeonMesh()
    appendSoftRing(ringGlow, RING_OUTER + 0.6, 1.6, scaled(NEON.magenta, 0.7), 64)
    this.ringGlowObj = addMesh(ringRoot, "RepRingGoalGlow", ringGlow, this.glow)
    this.ringGlowObj.enabled = false
    const shock = new NeonMesh()
    appendSoftRing(shock, RING_OUTER, 0.9, NEON.white, 64)
    this.ringShock = new Burst(ringRoot, "RepShockwave", shock, this.glow, 0.5, new vec2(1, 1), new vec2(1.6, 1.6))
    const flash = new NeonMesh()
    appendRing(flash, 0, 0, RING_INNER - 0.3, RING_OUTER + 0.3, NEON.white, NEON.white, 64)
    this.ringFlash = new Burst(ringRoot, "RepRingFlash", flash, this.glow, 0.6, new vec2(1, 1), new vec2(1.08, 1.08))
    this.repCountText = makeText(ringRoot, "RepCountText", "0", {emCm: 7.5, color: NEON.white, widthCm: 14})
    this.repCountText.getSceneObject().getTransform().setLocalPosition(new vec3(0, 0.9, 0.3))
    this.repsLabelText = this.label(ringRoot, "RepsLabel", "REPS", 1.3, scaled(NEON.white, 0.75), 12)
    this.repsLabelText.getSceneObject().getTransform().setLocalPosition(new vec3(0, -4, 0.3))
    this.ringCaptionText = this.label(b, "RingCaptionText", "GOAL 10", 1.5, NEON.cyan, 20)
    p.place(this.ringCaptionText.getSceneObject(), RING_X, -15.3)
    this.lungeCountsText = this.label(b, "LungeCountsText", "L 0   ·   R 0", 1.7, NEON.white, 22)
    p.place(this.lungeCountsText.getSceneObject(), RING_X, -15.3)
    this.lungeCountsText.getSceneObject().enabled = false

    // Right column: set label, racing timer, streak, last depth and status.
    this.setLabelText = this.label(b, "SetLabelText", "SET 1  ·  SQUAT", 1.4, scaled(NEON.white, 0.8), 30)
    p.place(this.setLabelText.getSceneObject(), RIGHT_X, 8.3)
    this.timer = new MonoDigits(b, "SetTimer", "0:00.0", 5.4, NEON.white)
    p.place(this.timer.root, RIGHT_X, 3)
    this.streakText = makeText(b, "StreakText", "", {emCm: 2.3, color: NEON.magenta, spacing: 0.1, widthCm: 28})
    p.place(this.streakText.getSceneObject(), RIGHT_X, -3.8)
    this.deltaText = makeText(b, "BestDeltaText", "", {emCm: 2.3, color: NEON.lime, spacing: 0.06, widthCm: 28})
    p.place(this.deltaText.getSceneObject(), RIGHT_X, -3.8)
    this.deltaText.getSceneObject().enabled = false
    this.lastDepthText = this.label(b, "LastDepthText", "SQUAT TO THE LINE", 1.3, scaled(NEON.white, 0.85), 30)
    p.place(this.lastDepthText.getSceneObject(), RIGHT_X, -7.6)
    this.statusText = this.label(b, "StatusText", "", 1.2, NEON.cyan, 30)
    p.place(this.statusText.getSceneObject(), RIGHT_X, -16.3)
    // Guidance: the one instruction that matters right now, large.
    this.guidanceText = makeText(b, "GuidanceText", "", {emCm: 2.1, color: NEON.lime, spacing: 0.06, widthCm: 30})
    p.place(this.guidanceText.getSceneObject(), RIGHT_X, -12)
    // Hint arrow: a chevron beside the depth rail, pointing down or up and bobbing.
    const hintRoot = global.scene.createSceneObject("HintArrowRoot")
    hintRoot.setParent(b)
    p.place(hintRoot, GAUGE_X + 3.6, 0, 0.6)
    this.hintMesh = new NeonMesh()
    this.hintMesh.add([-1.6, 1.4, 0, 0, 0, 1, 0.65, 1, 0, 1, 0, -0.2, 0, 0, 0, 1, 0.65, 1, 0, 1, 1.6, 1.4, 0, 0, 0, 1, 0.65, 1, 0, 1, -1.6, 0.6, 0, 0, 0, 1, 0, 0, 0, 0, 0, -1.0, 0, 0, 0, 1, 0, 0, 0, 0, 1.6, 0.6, 0, 0, 0, 1, 0, 0, 0, 0], [0, 4, 1, 0, 3, 4, 1, 4, 5, 1, 5, 2])
    this.hintArrow = addMesh(hintRoot, "HintArrow", this.hintMesh, this.glow)
    this.hintArrow.enabled = false
  }

  private buildGrade(): void {
    this.gradeRoot = this.makeRoot("GradeFloat")
    this.gradeText = makeText(this.gradeRoot, "GradeText", "", {emCm: 3.6, color: NEON.white, spacing: 0.1, widthCm: 40})
    this.gradeDetailText = makeText(this.gradeRoot, "GradeDetailText", "", {emCm: 1.5, color: NEON.white, spacing: 0.1, widthCm: 40})
    this.gradeRoot.enabled = false
  }

  private buildTargetTag(): void {
    this.targetTagRoot = this.makeRoot("TargetTag")
    this.targetText = makeText(this.targetTagRoot, "TargetText", "40 CM", {emCm: 1.8, color: NEON.cyan, spacing: 0.08, widthCm: 9, align: HorizontalAlignment.Right})
    this.targetText.getSceneObject().getTransform().setLocalPosition(new vec3(-4.5, 0, 0.3))
    this.targetTagRoot.enabled = false
  }

  private buildSummary(): void {
    const p = new GlassPanel(this.sceneObject, "SummaryChart", SUMMARY_W, SUMMARY_H, this.curveRadiusCm, this.glowSourceMaterial, NEON.magenta, NEON.cyan)
    this.summaryPanel = p
    this.summaryAnim = new PanelAnimator(p.root, p.body)
    const b = p.body
    this.summaryTitleText = this.label(b, "SummaryTitleText", "SET COMPLETE", 1.6, scaled(NEON.white, 0.85), 40)
    p.place(this.summaryTitleText.getSceneObject(), -10, 19.5)
    this.newSetButton = this.button(b, "NewSetButton", "NEW SET", 14, 5, NEON.lime, () => this._onNewSet.invoke())
    p.place(this.newSetButton.root, 26, 19, 0.5)
    // Big set grade on the left.
    this.summaryGradeText = makeText(b, "SummaryGradeText", "-", {emCm: 10, color: NEON.cyan, widthCm: 14})
    p.place(this.summaryGradeText.getSceneObject(), -27, 9.5)
    const gl = this.label(b, "SummaryGradeLabel", "GRADE", 1.3, scaled(NEON.white, 0.7), 12)
    p.place(gl.getSceneObject(), -27, 2.5)
    // Four stats in a row.
    for (let i = 0; i < 4; i++) {
      const x = -12 + i * 13.5
      const v = makeText(b, "StatValue" + i, "", {emCm: 3.2, color: NEON.white, widthCm: 13})
      p.place(v.getSceneObject(), x, 11.5)
      const l = this.label(b, "StatLabel" + i, "", 1.2, scaled(NEON.white, 0.7), 13)
      p.place(l.getSceneObject(), x, 7.3)
      this.statValues.push(v)
      this.statLabels.push(l)
    }
    // Session best banner: magenta pill outline with bright caps text.
    this.pbBanner = global.scene.createSceneObject("PersonalBestBanner")
    this.pbBanner.setParent(b)
    p.place(this.pbBanner, 8, 2.8, 0.6)
    const pbRoot = global.scene.createSceneObject("PersonalBestBody")
    pbRoot.setParent(this.pbBanner)
    const pbm = new NeonMesh()
    appendGlowBand(pbm, 30, 3.2, 1.6, scaled(NEON.magenta, 0.35))
    addMesh(pbRoot, "PersonalBestGlow", pbm, this.glow)
    const pbText = makeText(pbRoot, "PersonalBestText", "SESSION BEST", {emCm: 2.0, color: NEON.white, spacing: 0.25, widthCm: 30})
    pbText.getSceneObject().getTransform().setLocalPosition(new vec3(0, 0, 0.3))
    this.pbBanner.enabled = false
    // Chart: title, depth-drop summary and bars.
    this.chartTitleText = this.label(b, "ChartTitleText", "", 1.2, scaled(NEON.white, 0.7), 60)
    p.place(this.chartTitleText.getSceneObject(), 0, -1.6)
    this.chartSummaryText = this.label(b, "ChartSummaryText", "", 1.2, NEON.lime, 66)
    p.place(this.chartSummaryText.getSceneObject(), 0, -4.6)
    this.chartBarsRoot = global.scene.createSceneObject("ChartBars")
    this.chartBarsRoot.setParent(b)
  }

  // Draws one glowing bar per rep (bright top, dim base), the value above and the rep number below, plus a target line.
  private drawChart(reps: ChartRep[], targetCm: number): void {
    const old: SceneObject[] = []
    for (let i = 0; i < this.chartBarsRoot.getChildrenCount(); i++) old.push(this.chartBarsRoot.getChild(i))
    for (const o of old) o.destroy()
    if (reps.length === 0) return
    const width = 60
    const n = Math.max(1, reps.length)
    const slot = width / n
    const barW = Math.min(3.4, slot * 0.55)
    const baseY = -19.5
    // Bars and the target line share one scale that keeps the tallest bar below the summary text.
    let maxDepth = targetCm
    for (const r of reps) maxDepth = Math.max(maxDepth, r.depthCm)
    const scale = Math.min(this.chartScale, 10.5 / Math.max(1, maxDepth))
    const labelEm = n > 10 ? 1.1 : 1.3
    for (let i = 0; i < reps.length; i++) {
      const r = reps[i]
      const h = Math.max(0.5, r.depthCm * scale)
      const x = -width / 2 + slot * (i + 0.5)
      const c = r.dropped || r.shallow ? NEON.amber : mix(NEON.cyan, NEON.magenta, reps.length > 1 ? i / (reps.length - 1) : 0)
      const m = new NeonMesh()
      appendQuad(m, -barW / 2, 0, barW / 2, h, scaled(c, 0.2), c)
      appendQuad(m, -barW / 2, h - 0.3, barW / 2, h, NEON.white, NEON.white, 0.02)
      const bar = addMesh(this.chartBarsRoot, "ChartBar" + r.index, m, this.glow)
      this.summaryPanel.place(bar, x, baseY, 0.5)
      const v = makeText(this.chartBarsRoot, "ChartValue" + r.index, Math.round(r.depthCm) + "", {emCm: labelEm, color: NEON.white, widthCm: slot})
      this.summaryPanel.place(v.getSceneObject(), x, baseY + h + 1.3, 0.6)
      const num = makeText(this.chartBarsRoot, "ChartRepNum" + r.index, r.label !== undefined ? r.label : "" + r.index, {emCm: labelEm * 0.9, color: scaled(NEON.white, 0.6), widthCm: slot})
      this.summaryPanel.place(num.getSceneObject(), x, baseY - 1.3, 0.6)
    }
    const line = new NeonMesh()
    appendGlowBand(line, width + 2, 0.2, 0.5, scaled(NEON.cyan, 0.9))
    const lineObj = addMesh(this.chartBarsRoot, "ChartTargetLine", line, this.glow)
    lineObj.getTransform().setLocalPosition(new vec3(0, baseY + targetCm * scale, 0.8))
  }
}
