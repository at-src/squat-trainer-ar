import {Interactable} from "SpectaclesInteractionKit.lspkg/Components/Interaction/Interactable/Interactable"
import {RepTracker, RepRecord, HeadSample, TracePoint, describeSet, idealRepTrace, sampleTrace, traceDuration} from "./RepTracker"
import {SquatTrainerUI, ChartRep} from "./SquatTrainerUI"
import {buildBox} from "./MeshShapes"
import {GhostFigure, STANDING_HIP_Y} from "./GhostFigure"
import {newColorBuilder, appendRing, glowMaterial, addGlowObject, scaleColor} from "./GlowShapes"
import {FeedbackFx} from "./FeedbackFx"

export type GhostMode = "last" | "ideal"

@component
export class SquatTrainerMain extends BaseScriptComponent {
  @ui.label("Squat Trainer: reads head height, counts reps, drives bar, ghost and chart")
  @ui.separator
  @ui.group_start("Scene")
  @input
  @hint("Object whose world position is the user's head (the camera)")
  head: SceneObject

  @input
  @hint("UI module with prompt, rep HUD, buttons and chart")
  ui: SquatTrainerUI

  @input
  @hint("Target bar object; the bar mesh and drag handle are built on it")
  targetBar: SceneObject

  @input
  @hint("Ghost root object; the see-through figure is built under it")
  ghost: SceneObject

  @input
  @hint("Unlit material cloned for the bar")
  baseMaterial: Material

  @input
  @hint("Vertex color material cloned for the ghost (drawn additive)")
  ghostMaterial: Material
  @ui.group_end

  @ui.group_start("Layout (cm)")
  @input
  @hint("Distance of the bar in front of the start position")
  @widget(new SliderWidget(60, 200, 5))
  barDistanceCm: number = 150

  @input
  @hint("Bar width")
  @widget(new SliderWidget(20, 120, 1))
  barWidthCm: number = 42

  @input
  @hint("Bar thickness")
  @widget(new SliderWidget(1, 10, 0.5))
  barThicknessCm: number = 4

  @input
  @hint("Horizontal offset of the HUD and buttons from the bar center (to the right)")
  @widget(new SliderWidget(-30, 30, 0.5))
  hudOffsetXCm: number = -2.5

  @input
  @hint("Height of the HUD center relative to the standing head")
  @widget(new SliderWidget(-45, 10, 0.5))
  hudOffsetYCm: number = -14.5

  @input
  @hint("Height of the button row relative to the standing head")
  @widget(new SliderWidget(-45, 10, 0.5))
  buttonsOffsetYCm: number = -1.5

  @input
  @hint("Height of the miniature ghost figure")
  @widget(new SliderWidget(20, 100, 1))
  ghostHeightCm: number = 42

  @input
  @hint("Gap between the right end of the bar and the ghost platform")
  @widget(new SliderWidget(0, 20, 0.5))
  ghostGapCm: number = 2

  @input
  @hint("How far the ghost platform sits above the bar")
  @widget(new SliderWidget(-10, 20, 0.5))
  ghostAboveBarCm: number = 0.5

  @input
  @hint("Radius of the glowing platform under the ghost")
  @widget(new SliderWidget(3, 15, 0.5))
  platformRadiusCm: number = 7

  @input
  @hint("Eye height of a standing user; the ghost's feet sit this far below the calibrated head")
  @widget(new SliderWidget(120, 200, 1))
  ghostEyeHeightCm: number = 165

  @input
  @hint("Distance of the summary chart in front of the start position")
  @widget(new SliderWidget(80, 250, 5))
  chartDistanceCm: number = 150

  @input
  @hint("How far below standing head height the chart center sits (chest height)")
  @widget(new SliderWidget(0, 80, 1))
  chartBelowHeadCm: number = 29.5

  @input
  @hint("How far below eye level the start prompt sits")
  @widget(new SliderWidget(0, 60, 1))
  promptBelowEyeCm: number = 18
  @ui.group_end

  @ui.group_start("Look")
  @input
  @hint("Bar color before the target is reached")
  @widget(new ColorWidget())
  barColor: vec4 = new vec4(0.25, 0.9, 0.85, 1)

  @input
  @hint("Bar color once the target depth is reached")
  @widget(new ColorWidget())
  barReachedColor: vec4 = new vec4(0.35, 1, 0.45, 1)

  @input
  @hint("Color of the shallow-rep pulse on the bar")
  @widget(new ColorWidget())
  shallowColor: vec4 = new vec4(1, 0.6, 0.2, 1)

  @input
  @hint("Color of the glowing ring on the floor where the user stood at calibration")
  @widget(new ColorWidget())
  floorRingColor: vec4 = new vec4(0.25, 0.9, 0.85, 1)

  @input
  @hint("Ghost tint when replaying the last rep")
  @widget(new ColorWidget())
  ghostLastColor: vec4 = new vec4(0.2, 0.9, 1, 1)

  @input
  @hint("Ghost tint when showing the ideal rep")
  @widget(new ColorWidget())
  ghostIdealColor: vec4 = new vec4(0.3, 1, 0.45, 1)

  @input
  @hint("Turn the side-on ghost to face toward the bar (left) instead of away")
  ghostFacesLeft: boolean = true

  @input
  @hint("Smallest target depth the bar can be dragged to")
  @widget(new SliderWidget(5, 40, 1))
  minTargetCm: number = 10

  @input
  @hint("Largest target depth the bar can be dragged to")
  @widget(new SliderWidget(40, 120, 1))
  maxTargetCm: number = 80

  @input
  @hint("Seconds the calibration confirmation stays visible")
  @widget(new SliderWidget(0.5, 5, 0.1))
  confirmSeconds: number = 1.5
  @ui.group_end

  readonly tracker = new RepTracker()
  ghostMode: GhostMode = "last"
  barIsGreen = false
  ghostDropCm = 0
  draggingBar = false

  private simulated = false
  private barMaterial: Material
  private barInteractable: Interactable
  private dragStartPointY = 0
  private dragStartBarY = 0
  private anchor = vec3.zero()
  private forward = new vec3(0, 0, -1)
  private right = new vec3(1, 0, 0)
  private faceUser = quat.quatIdentity()
  private confirmUntil = -1
  private ghostClock = 0
  private ghostPauseS = 1
  private figure: GhostFigure
  private fx: FeedbackFx

  onAwake(): void {
    this.buildBar()
    this.buildGhost()
    this.fx = new FeedbackFx(this.sceneObject, this.targetBar, this.barMaterial, this.baseMaterial, this.ghostMaterial, this.barWidthCm, this.floorRingColor)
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

  // Feeds one head sample (cm, seconds) into the tracker and refreshes the view.
  feedSample(t: number, pos: vec3): void {
    this.processSample({t, x: pos.x, y: pos.y, z: pos.z})
  }

  // Starts a new set: hides the chart and runs calibration.
  startSet(): void {
    this.tracker.startCalibration()
    this.ui.hideChart()
    this.setSetVisible(false)
    this.ui.setStartLabel("Recalibrate")
    this.ui.setRepCount(0)
    this.ui.setHistory([])
    this.ui.setGauge(0, false)
    this.ui.setLastDepth("Squat to the bar")
    this.ui.setStatus("", false)
    this.placeStartUi()
    this.ui.showPrompt("Stand tall for 2 seconds", false)
    this.confirmUntil = -1
  }

  // Ends the set and shows the summary chart.
  endSet(): void {
    if (!this.tracker.endSet()) return
    this.showSummary()
  }

  toggleGhost(): void {
    this.ghostMode = this.ghostMode === "last" ? "ideal" : "last"
    this.ui.setGhostLabel(this.ghostMode === "last" ? "Ghost: Last" : "Ghost: Ideal")
    this.ghostClock = 0
    this.figure.setTint(this.ghostMode === "last" ? this.ghostLastColor : this.ghostIdealColor)
  }

  // Sets the target depth and moves the bar to match.
  setTargetDepth(cm: number): void {
    this.tracker.setTarget(cm)
    this.ui.setTarget(this.tracker.targetCm, false)
    this.layoutAroundBar()
  }

  private onStart(): void {
    this.ui.onStart.add(() => this.startSet())
    this.ui.onGhostToggle.add(() => this.toggleGhost())
    this.ui.onEndSet.add(() => this.endSet())
    this.ui.setTarget(this.tracker.targetCm, false)
    this.startSet()
  }

  private onUpdate(): void {
    if (!this.simulated) {
      const p = this.head.getTransform().getWorldPosition()
      this.processSample({t: getTime(), x: p.x, y: p.y, z: p.z})
    }
    if (this.tracker.phase === "calibrating") this.placeStartUi()
    this.updateGhost(getDeltaTime())
    this.fx.update(getDeltaTime())
    if (this.confirmUntil >= 0 && getTime() >= this.confirmUntil) {
      this.confirmUntil = -1
      this.ui.hidePrompt()
    }
  }

  private processSample(s: HeadSample): void {
    const events = this.tracker.update(s)
    for (const e of events) {
      if (e.kind === "calibrated") this.onCalibrated()
      else if (e.kind === "repEnded") this.onRepEnded(e.rep)
      else if (e.kind === "setEnded") this.showSummary()
    }
    if (this.tracker.phase === "inRep") {
      const drop = Math.max(0, this.tracker.repMaxDropCm)
      if (this.tracker.leaningNow) this.ui.setStatus("leaning", true)
      else this.ui.setStatus("depth " + Math.round(drop) + " cm", false)
    }
    this.setBarGreen(this.tracker.targetReached)
    if (this.tracker.phase === "inRep" || this.tracker.phase === "standing") {
      const drop = Math.max(0, this.tracker.currentDropCm)
      this.ui.setGauge(drop, drop >= this.tracker.targetCm || (this.tracker.phase === "inRep" && this.tracker.targetReached))
    }
  }

  private onCalibrated(): void {
    this.placeSetContent()
    this.ui.showPrompt("Calibrated. Squat when ready", true)
    this.confirmUntil = getTime() + this.confirmSeconds
    this.setSetVisible(true)
    this.ghostClock = 0
    this.fx.placeFloorRing(new vec3(this.anchor.x, this.tracker.standingHeightCm - this.ghostEyeHeightCm, this.anchor.z))
  }

  private onRepEnded(rep: RepRecord): void {
    this.ui.setRepCount(rep.index)
    this.ui.setHistory(this.tracker.reps.map((r) => r.shallow))
    this.ui.setLastDepth("Last rep " + Math.round(rep.depthCm) + " cm")
    if (rep.shallow) {
      this.ui.showFloat("Too shallow, " + Math.max(1, Math.round(rep.targetCm - rep.depthCm)) + " cm short", false)
      this.fx.play(false, this.shallowColor)
    } else {
      this.ui.showFloat("Good depth " + Math.round(rep.depthCm) + " cm", true)
      this.fx.play(true, this.barReachedColor)
    }
    if (rep.leaning) this.ui.setStatus(rep.shallow ? "leaning, too shallow" : "leaning", true)
    else if (rep.shallow) this.ui.setStatus("too shallow", true)
    else this.ui.setStatus("good depth", false)
    if (this.ghostMode === "last") this.ghostClock = 0
  }

  private showSummary(): void {
    this.setSetVisible(false)
    this.ui.hidePrompt()
    this.ui.setStartLabel("Start")
    const reps = this.tracker.reps
    const analysis = this.tracker.analysis()
    const chart: ChartRep[] = reps.map((r) => ({
      index: r.index,
      depthCm: r.depthCm,
      shallow: r.shallow,
      dropped: analysis.droppedAtRep !== null && r.index >= analysis.droppedAtRep,
    }))
    const standing = this.tracker.standingHeightCm
    const pos = this.anchor.add(this.forward.uniformScale(this.chartDistanceCm)).add(new vec3(0, standing - this.chartBelowHeadCm - this.anchor.y, 0))
    this.ui.placeChart(pos, this.faceUser)
    this.ui.showChart(chart, this.tracker.targetCm, describeSet(reps, analysis), analysis.droppedAtRep !== null)
  }

  // Captures the start pose from the head and places the prompt in front of it.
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
    const c = p.add(this.forward.uniformScale(this.barDistanceCm))
    this.ui.placeButtons(this.at(c, this.hudOffsetXCm, p.y + this.buttonsOffsetYCm), this.faceUser)
  }

  // Places bar, HUD, buttons and ghost around the calibrated standing position.
  private placeSetContent(): void {
    const standing = this.tracker.standingHeightCm
    this.anchor = new vec3(this.anchor.x, standing, this.anchor.z)
    this.layoutAroundBar()
  }

  private layoutAroundBar(): void {
    const standing = this.tracker.standingHeightCm
    const c = this.anchor.add(this.forward.uniformScale(this.barDistanceCm))
    const barY = standing - this.tracker.targetCm
    const bt = this.targetBar.getTransform()
    bt.setWorldPosition(new vec3(c.x, barY, c.z))
    bt.setWorldRotation(this.faceUser)
    this.placeHudAndButtons(barY)
  }

  private placeHudAndButtons(barY: number): void {
    const c = this.anchor.add(this.forward.uniformScale(this.barDistanceCm))
    const head = this.tracker.standingHeightCm
    // HUD and buttons stay at fixed heights relative to the standing head so they remain in view
    // both standing and at the bottom of a squat; the bar and ghost follow the target depth.
    this.ui.placeHud(this.at(c, this.hudOffsetXCm, head + this.hudOffsetYCm), this.faceUser)
    this.ui.placeButtons(this.at(c, this.hudOffsetXCm, head + this.buttonsOffsetYCm), this.faceUser)
    // Miniature ghost stands on its platform just right of the bar end, slightly above it.
    const gt = this.ghost.getTransform()
    gt.setWorldPosition(this.at(c, this.barWidthCm / 2 + this.ghostGapCm + this.platformRadiusCm, barY + this.ghostAboveBarCm))
    gt.setWorldRotation(this.faceUser)
  }

  // Point at horizontal offset x (to the user's right) from c, at world height y.
  private at(c: vec3, x: number, y: number): vec3 {
    const p = c.add(this.right.uniformScale(x))
    return new vec3(p.x, y, p.z)
  }
  // Moves the bar to follow the pointer height on the bar's plane and converts it to a target depth.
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
    const p = bt.getWorldPosition()
    bt.setWorldPosition(new vec3(p.x, standing - target, p.z))
    this.ui.setTarget(target, true)
    this.placeHudAndButtons(standing - target)
  }

  private updateGhost(dt: number): void {
    if (!this.ghost.enabled) return
    let trace: TracePoint[]
    if (this.ghostMode === "ideal") trace = idealRepTrace(this.tracker.targetCm)
    else trace = this.tracker.lastRep ? this.tracker.lastRep.trace : []
    const dur = traceDuration(trace)
    if (dur <= 0) {
      this.ghostDropCm = 0
    } else {
      this.ghostClock += dt
      if (this.ghostClock > dur + this.ghostPauseS) this.ghostClock = 0
      this.ghostDropCm = this.ghostClock > dur ? 0 : Math.max(0, sampleTrace(trace, this.ghostClock))
    }
    this.figure.setDepth(this.ghostDropCm)
  }

  private setSetVisible(visible: boolean): void {
    this.targetBar.enabled = visible
    this.ghost.enabled = visible
    this.ui.setHudVisible(visible)
  }

  private setBarGreen(green: boolean): void {
    if (green === this.barIsGreen) return
    this.barIsGreen = green
    this.fx.setBarRest(green ? this.barReachedColor : this.barColor)
  }

  private buildBar(): void {
    const mesh = buildBox(this.barWidthCm, this.barThicknessCm, this.barThicknessCm)
    const visual = this.targetBar.createComponent("Component.RenderMeshVisual") as RenderMeshVisual
    visual.mesh = mesh
    this.barMaterial = this.baseMaterial.clone()
    this.barMaterial.mainPass.baseColor = this.barColor
    visual.mainMaterial = this.barMaterial
    const collider = this.targetBar.createComponent("Physics.ColliderComponent") as ColliderComponent
    const shape = Shape.createBoxShape()
    shape.size = new vec3(this.barWidthCm + 4, this.barThicknessCm + 8, this.barThicknessCm + 8)
    collider.shape = shape
    this.barInteractable = this.targetBar.createComponent(Interactable.getTypeName()) as Interactable
    this.barInteractable.onDragStart.add((e) => this.onBarDrag(e.interactor.planecastPoint, "start"))
    this.barInteractable.onDragUpdate.add((e) => this.onBarDrag(e.interactor.planecastPoint, "update"))
    this.barInteractable.onDragEnd.add((e) => this.onBarDrag(null, "end"))
  }

  // Builds the side-on human ghost under the ghost root; its feet sit at the root origin.
  private buildGhost(): void {
    this.figure = new GhostFigure(this.ghost, this.ghostMaterial, [this.ghostLastColor, this.ghostIdealColor])
    const ft = this.figure.root.getTransform()
    const s = this.ghostHeightCm / 175
    ft.setLocalScale(new vec3(s, s, s))
    ft.setLocalPosition(new vec3(0, 0.3, 0))
    if (this.ghostFacesLeft) ft.setLocalRotation(quat.angleAxis(Math.PI, vec3.up()))
    // Glowing round platform: dim disc with a bright rim, lying flat under the feet.
    const b = newColorBuilder()
    const up = vec3.up()
    const u = new vec3(1, 0, 0)
    const v = new vec3(0, 0, -1)
    const r = this.platformRadiusCm
    appendRing(b, vec3.zero(), u, v, up, 0, r * 0.8, scaleColor(this.ghostLastColor, 0.12), scaleColor(this.ghostLastColor, 0.3), 32)
    appendRing(b, vec3.zero(), u, v, up, r * 0.8, r, scaleColor(this.ghostLastColor, 0.9), scaleColor(this.ghostLastColor, 0.5), 32)
    addGlowObject(this.ghost, "GhostPlatform", b, glowMaterial(this.ghostMaterial))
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
  }}
