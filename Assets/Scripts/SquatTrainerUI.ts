import {FlexLayout} from "SpectaclesUIKit.lspkg/Scripts/Components/Layout2D/Flex/FlexLayout"
import {FlexItem} from "SpectaclesUIKit.lspkg/Scripts/Components/Layout2D/Flex/FlexItem"
import {FlexAlign, FlexDirection, FlexJustify} from "SpectaclesUIKit.lspkg/Scripts/Components/Layout2D/Flex/FlexTypes"
import {Button} from "SpectaclesUIKit.lspkg/Scripts/Components/Button/Button"
import {BackPlate} from "SpectaclesUIKit.lspkg/Scripts/BackPlate"
import Event, {PublicApi} from "SpectaclesInteractionKit.lspkg/Utils/Event"
import {buildBox, addMeshObject} from "./MeshShapes"
import {GlowMesh} from "./GlowMesh"
import {addGlowObject, glowMaterial, scaleColor} from "./GlowShapes"

// Type scale: one table sets text size and weight together.
type TextRole = "Title1" | "Title2" | "HeadlineXL" | "Headline1"
const TYPE_SCALE: Record<TextRole, {size: number; weight: number}> = {
  Title1: {size: 105, weight: 700},
  Title2: {size: 93, weight: 700},
  HeadlineXL: {size: 62, weight: 700},
  Headline1: {size: 54, weight: 700},
}
// All UI sits about 120 cm away, so sizes are scaled up from the 110 cm reference.
const VIEW_DISTANCE_CM = 120
// Extra size so every label reads easily from where the user stands.
const TEXT_BOOST = 1.3
function applyTextRole(t: Text, role: TextRole): void {
  t.size = TYPE_SCALE[role].size * (VIEW_DISTANCE_CM / 110) * TEXT_BOOST
  ;(t as Text & {weight?: number}).weight = TYPE_SCALE[role].weight
}

const BUTTON_LABEL_Z = 0.08
const LAYOUT_Z_LIFT = 0.02
const CONTENT_Z = 0.6
const GOAL_REPS = 10
const HISTORY_DOTS = 12
// The chart sits farther away (about 150 cm), so its text is scaled up to match.
const CHART_TEXT_SCALE = 1.25

export interface ChartRep {
  index: number
  depthCm: number
  shallow: boolean
  dropped: boolean
}

interface FloatLabel {
  text: Text
  t: number
  color: vec4
}

@component
export class SquatTrainerUI extends BaseScriptComponent {
  @ui.label("Squat Trainer UI: prompt, rep HUD, depth gauge, buttons and summary chart")
  @ui.separator
  @ui.group_start("Palette")
  @input
  @hint("Primary text color")
  @widget(new ColorWidget())
  textColor: vec4 = new vec4(1, 1, 1, 1)

  @input
  @hint("Accent color for progress and neutral highlights")
  @widget(new ColorWidget())
  tealColor: vec4 = new vec4(0.25, 0.9, 0.85, 1)

  @input
  @hint("Color for warnings such as too shallow and leaning")
  @widget(new ColorWidget())
  warnColor: vec4 = new vec4(1, 0.6, 0.2, 1)

  @input
  @hint("Color for good reps and reached depth")
  @widget(new ColorWidget())
  goodColor: vec4 = new vec4(0.35, 1, 0.55, 1)
  @ui.group_end

  @ui.group_start("Layout")
  @input
  @hint("Scale of the prompt, HUD and buttons; 1 is laid out for 120 cm, 1.25 for 150 cm")
  @widget(new SliderWidget(0.5, 2, 0.05))
  uiScale: number = 1.25

  @input
  @hint("Chart bar height in cm per cm of squat depth")
  @widget(new SliderWidget(0.1, 1, 0.05))
  chartScale: number = 0.5

  @input
  @hint("Chart width in cm")
  @widget(new SliderWidget(20, 120, 1))
  chartWidthCm: number = 64

  @input
  @hint("Depth shown at the bottom of the gauge")
  @widget(new SliderWidget(30, 100, 1))
  gaugeMaxCm: number = 55

  @input
  @hint("Gauge height in cm")
  @widget(new SliderWidget(10, 60, 0.5))
  gaugeHeightCm: number = 34

  @input
  @hint("Gauge position relative to the HUD center (x to the right, y up)")
  gaugeOffset: vec2 = new vec2(-26.5, 8)

  @input
  @hint("Seconds a floating feedback label takes to rise and fade")
  @widget(new SliderWidget(0.5, 3, 0.1))
  floatSeconds: number = 1.4

  @input
  @hint("Distance in cm a floating feedback label rises")
  @widget(new SliderWidget(2, 20, 0.5))
  floatRiseCm: number = 8
  @ui.group_end

  @ui.group_start("Materials")
  @input
  @hint("Unlit material cloned for chart bars and the gauge")
  chartMaterial: Material

  @input
  @hint("Vertex color material cloned for the progress ring and history dots (drawn additive)")
  glowSourceMaterial: Material
  @ui.group_end

  private promptRoot: SceneObject
  private hudRoot: SceneObject
  private buttonsRoot: SceneObject
  private chartRoot: SceneObject
  private chartBarsRoot: SceneObject

  private promptText: Text
  private repCountText: Text
  private lastDepthText: Text
  private statusText: Text
  private targetText: Text
  private gaugeText: Text
  private chartTitleText: Text
  private chartSummaryText: Text
  private startLabel: Text
  private ghostLabel: Text

  private ring: GlowMesh
  private ringSegments: {first: number; count: number}[] = []
  private dots: GlowMesh
  private dotRanges: {first: number; count: number}[] = []
  private gaugeFill: SceneObject
  private gaugeFillMat: Material
  private gaugeTargetLine: SceneObject
  private gaugeTargetText: Text
  private gaugeReached = false
  private floats: FloatLabel[] = []

  private _onStart = new Event<void>()
  private _onGhostToggle = new Event<void>()
  private _onEndSet = new Event<void>()

  get onStart(): PublicApi<void> {
    return this._onStart.publicApi()
  }
  get onGhostToggle(): PublicApi<void> {
    return this._onGhostToggle.publicApi()
  }
  get onEndSet(): PublicApi<void> {
    return this._onEndSet.publicApi()
  }

  onAwake(): void {
    this.promptRoot = this.makeRoot("Prompt")
    this.hudRoot = this.makeRoot("RepHud")
    this.buttonsRoot = this.makeRoot("Buttons")
    this.chartRoot = this.makeRoot("SummaryChart")
    this.buildPrompt()
    this.buildHud()
    this.buildButtons()
    this.buildChart()
    this.hudRoot.enabled = false
    this.chartRoot.enabled = false
    const s = new vec3(this.uiScale, this.uiScale, this.uiScale)
    this.promptRoot.getTransform().setLocalScale(s)
    this.hudRoot.getTransform().setLocalScale(s)
    this.buttonsRoot.getTransform().setLocalScale(s)
    this.createEvent("UpdateEvent").bind(() => this.updateFloats(getDeltaTime()))
  }

  // Places each UI group at a world position, all facing the given rotation.
  placePrompt(pos: vec3, rot: quat): void {
    this.place(this.promptRoot, pos, rot)
  }
  placeHud(pos: vec3, rot: quat): void {
    this.place(this.hudRoot, pos, rot)
  }
  placeButtons(pos: vec3, rot: quat): void {
    this.place(this.buttonsRoot, pos, rot)
  }
  placeChart(pos: vec3, rot: quat): void {
    this.place(this.chartRoot, pos, rot)
  }

  showPrompt(message: string, good: boolean): void {
    this.promptRoot.enabled = true
    this.promptText.text = message
    this.promptText.textFill.color = good ? this.goodColor : this.textColor
  }
  hidePrompt(): void {
    this.promptRoot.enabled = false
  }

  setHudVisible(visible: boolean): void {
    this.hudRoot.enabled = visible
  }

  // Shows the rep count in the ring and lights one ring segment per rep toward the goal.
  setRepCount(count: number): void {
    this.repCountText.text = "" + count
    const lit = count >= GOAL_REPS ? GOAL_REPS : count % GOAL_REPS
    const done = count >= GOAL_REPS
    for (let i = 0; i < this.ringSegments.length; i++) {
      const on = i < lit
      this.ring.setColor(this.ringSegments[i], on ? (done ? this.goodColor : this.tealColor) : scaleColor(this.textColor, 0.35))
    }
    this.ring.commit()
  }

  // Colors the history dots: one per rep, green for good and orange for shallow; shows the latest reps.
  setHistory(shallow: boolean[]): void {
    const start = Math.max(0, shallow.length - HISTORY_DOTS)
    for (let i = 0; i < HISTORY_DOTS; i++) {
      const k = start + i
      const color = k < shallow.length ? (shallow[k] ? this.warnColor : this.goodColor) : scaleColor(this.textColor, 0.3)
      this.dots.setColor(this.dotRanges[i], color)
    }
    this.dots.commit()
  }

  setLastDepth(text: string): void {
    this.lastDepthText.text = text
  }

  // Shows a status line; warn selects the warning color.
  setStatus(text: string, warn: boolean): void {
    this.statusText.text = text
    this.statusText.textFill.color = warn ? this.warnColor : this.goodColor
  }

  setTarget(cm: number, dragging: boolean): void {
    this.targetText.text = (dragging ? "Target: " : "Target ") + Math.round(cm) + " cm"
    this.targetText.textFill.color = dragging ? this.goodColor : this.tealColor
    const y = this.gaugeOffset.y - (Math.min(cm, this.gaugeMaxCm) / this.gaugeMaxCm) * this.gaugeHeightCm
    this.gaugeTargetLine.getTransform().setLocalPosition(new vec3(this.gaugeOffset.x, y, CONTENT_Z + 0.1))
    this.gaugeTargetText.getSceneObject().getTransform().setLocalPosition(new vec3(this.gaugeOffset.x - 4.5, y, CONTENT_Z))
    this.gaugeTargetText.text = "" + Math.round(cm)
  }

  // Updates the live depth gauge: fill grows down from the top; orange until the target is reached, then green.
  setGauge(dropCm: number, reached: boolean): void {
    const d = Math.max(0, Math.min(dropCm, this.gaugeMaxCm))
    const h = Math.max(0.001, (d / this.gaugeMaxCm) * this.gaugeHeightCm)
    this.gaugeFill.getTransform().setLocalScale(new vec3(1, h, 1))
    if (reached !== this.gaugeReached) {
      this.gaugeReached = reached
      this.gaugeFillMat.mainPass.baseColor = reached ? this.goodColor : this.warnColor
    }
    const text = Math.round(d) + " cm"
    if (this.gaugeText.text !== text) this.gaugeText.text = text
  }

  // Starts a feedback label that rises from just above the bar and fades out.
  showFloat(message: string, good: boolean): void {
    const f = good ? this.floats[0] : this.floats[1]
    f.text.text = message
    f.t = 0
    f.text.getSceneObject().enabled = true
  }

  setStartLabel(label: string): void {
    this.startLabel.text = label
  }

  setGhostLabel(label: string): void {
    this.ghostLabel.text = label
  }

  // Draws one bar per rep, a target line, and the summary line; warn colors the summary as a warning.
  showChart(reps: ChartRep[], targetCm: number, summary: string, warn: boolean): void {
    this.chartRoot.enabled = true
    const old: SceneObject[] = []
    for (let i = 0; i < this.chartBarsRoot.getChildrenCount(); i++) old.push(this.chartBarsRoot.getChild(i))
    for (const o of old) o.destroy()

    this.chartTitleText.text = reps.length + (reps.length === 1 ? " rep" : " reps") + "  |  target " + Math.round(targetCm) + " cm"
    this.chartSummaryText.text = summary.replace(": ", ":\n")
    this.chartSummaryText.textFill.color = warn ? this.warnColor : this.goodColor

    const n = Math.max(1, reps.length)
    const slot = this.chartWidthCm / n
    const barW = Math.min(5, slot * 0.6)
    const baseY = -14
    const labelScale = (n > 8 ? 0.8 : 1) * CHART_TEXT_SCALE
    for (let i = 0; i < reps.length; i++) {
      const r = reps[i]
      const h = Math.max(0.5, r.depthCm * this.chartScale)
      const x = -this.chartWidthCm / 2 + slot * (i + 0.5)
      const color = r.dropped || r.shallow ? this.warnColor : this.goodColor
      const bar = addMeshObject(this.chartBarsRoot, "ChartBar" + r.index, buildBox(barW, h, 1), this.chartMaterial, color)
      bar.obj.getTransform().setLocalPosition(new vec3(x, baseY + h / 2, CONTENT_Z))
      this.addLabel(this.chartBarsRoot, "ChartValue" + r.index, Math.round(r.depthCm) + "", new vec3(x, baseY + h + 2.5, CONTENT_Z + 0.2), this.textColor, labelScale)
      this.addLabel(this.chartBarsRoot, "ChartRepNum" + r.index, "" + r.index, new vec3(x, baseY - 3, CONTENT_Z + 0.2), scaleColor(this.textColor, 0.7), labelScale)
    }
    const lineY = baseY + targetCm * this.chartScale
    const line = addMeshObject(this.chartBarsRoot, "ChartTargetLine", buildBox(this.chartWidthCm + 4, 0.3, 0.3), this.chartMaterial, this.tealColor)
    line.obj.getTransform().setLocalPosition(new vec3(0, lineY, CONTENT_Z + 0.4))
  }

  hideChart(): void {
    this.chartRoot.enabled = false
  }

  private updateFloats(dt: number): void {
    for (let i = 0; i < this.floats.length; i++) {
      const f = this.floats[i]
      if (f.t < 0) continue
      f.t += dt / this.floatSeconds
      const so = f.text.getSceneObject()
      if (f.t >= 1) {
        f.t = -1
        so.enabled = false
        continue
      }
      so.getTransform().setLocalPosition(new vec3(0, -17 + this.floatRiseCm * f.t, CONTENT_Z + 0.3))
      const a = f.t < 0.7 ? 1 : 1 - (f.t - 0.7) / 0.3
      f.text.textFill.color = new vec4(f.color.x, f.color.y, f.color.z, a)
    }
  }

  private place(root: SceneObject, pos: vec3, rot: quat): void {
    const t = root.getTransform()
    t.setWorldPosition(pos)
    t.setWorldRotation(rot)
  }

  private makeRoot(name: string): SceneObject {
    const o = global.scene.createSceneObject(name)
    o.setParent(this.sceneObject)
    o.createComponent("Component.Canvas")
    return o
  }

  private makeText(parent: SceneObject, name: string, text: string, role: TextRole, widthCm: number, color: vec4, scale: number = 1): Text {
    const so = global.scene.createSceneObject(name)
    so.setParent(parent)
    const t = so.createComponent("Component.Text") as Text
    t.text = text
    t.depthTest = true
    applyTextRole(t, role)
    t.size = t.size * scale
    t.horizontalAlignment = HorizontalAlignment.Center
    t.verticalAlignment = VerticalAlignment.Center
    t.horizontalOverflow = HorizontalOverflow.Overflow
    t.verticalOverflow = VerticalOverflow.Overflow
    t.layoutRect = Rect.create(-widthCm / 2, widthCm / 2, -1.5, 1.5)
    t.textFill.color = color
    return t
  }

  private addLabel(parent: SceneObject, name: string, text: string, pos: vec3, color: vec4, scale: number): Text {
    const t = this.makeText(parent, name, text, "HeadlineXL", 6, color, scale)
    t.getSceneObject().getTransform().setLocalPosition(pos)
    return t
  }

  private addText(parent: SceneObject, name: string, text: string, role: TextRole, widthCm: number, color: vec4, pos: vec3, align: HorizontalAlignment = HorizontalAlignment.Center): Text {
    const t = this.makeText(parent, name, text, role, widthCm, color)
    t.horizontalAlignment = align
    t.getSceneObject().getTransform().setLocalPosition(pos)
    return t
  }

  // Rounded dark plate behind a panel; created before the panel content so it draws first.
  private addBackPlate(parent: SceneObject, name: string, width: number, height: number, center: vec2): void {
    const so = global.scene.createSceneObject(name)
    so.setParent(parent)
    so.getTransform().setLocalPosition(new vec3(center.x, center.y, 0))
    const plate = so.createComponent(BackPlate.getTypeName()) as BackPlate
    plate.style = "dark"
    plate.size = new vec2(width, height)
  }

  // Creates a flex container on a new child object.
  private makeFlex(parent: SceneObject, name: string, direction: FlexDirection, width: number, height: number, gap: number): SceneObject {
    const container = global.scene.createSceneObject(name)
    container.setParent(parent)
    container.getTransform().setLocalPosition(new vec3(0, 0, CONTENT_Z))
    const flex = container.createComponent(FlexLayout.getTypeName()) as FlexLayout
    flex.onInitialized.add(() => {
      flex.width = width
      flex.height = height
      flex.direction = direction
      if (direction === FlexDirection.Row) flex.columnGap = gap
      else flex.rowGap = gap
      flex.justifyContent = FlexJustify.Center
      flex.alignItems = FlexAlign.Center
    })
    return container
  }

  // Adds a sized flex item to a flex container and lets the builder fill it. The container discovers it on start.
  private flexChild(parent: SceneObject, name: string, w: number, h: number, builder: (child: SceneObject) => void): SceneObject {
    const child = global.scene.createSceneObject(name)
    child.setParent(parent)
    child.getTransform().setLocalPosition(new vec3(0, 0, LAYOUT_Z_LIFT))
    const item = child.createComponent(FlexItem.getTypeName()) as FlexItem
    item.overrideWidth = w
    item.overrideHeight = h
    item.flexGrow = 0
    item.flexShrink = 0
    builder(child)
    return child
  }

  private buildPrompt(): void {
    this.promptText = this.makeText(this.promptRoot, "PromptText", "Stand tall for 2 seconds", "Title2", 50, this.textColor)
  }

  // HUD layout (cm, relative to the HUD center): progress ring with the rep count on the left,
  // last depth, target and status on the right, history dots underneath, depth gauge further left.
  private buildHud(): void {
    this.addBackPlate(this.hudRoot, "HudBackPlate", 40, 17, new vec2(0, -2))
    const ringCenter = new vec3(-12, 0.5, CONTENT_Z)
    this.ring = new GlowMesh()
    const gap = 0.08
    const segSweep = (Math.PI * 2) / GOAL_REPS
    for (let i = 0; i < GOAL_REPS; i++) {
      // Segments run clockwise from the top.
      const start = Math.PI / 2 - (i + 1) * segSweep + gap / 2
      this.ringSegments.push(this.ring.addRing(ringCenter, vec3.right(), vec3.up(), vec3.forward(), 4.6, 5.6, scaleColor(this.textColor, 0.35), 6, start, segSweep - gap))
    }
    const glow = glowMaterial(this.glowSourceMaterial)
    addGlowObject(this.hudRoot, "RepRing", this.ring.builder, glow)
    this.repCountText = this.addText(this.hudRoot, "RepCountText", "0", "Title1", 8, this.textColor, new vec3(ringCenter.x, ringCenter.y, CONTENT_Z + 0.1))
    this.repCountText.size = this.repCountText.size * 1.5

    this.lastDepthText = this.addText(this.hudRoot, "LastDepthText", "Squat to the bar", "HeadlineXL", 24, this.textColor, new vec3(7, 4.5, CONTENT_Z))
    this.targetText = this.addText(this.hudRoot, "TargetText", "Target 40 cm", "HeadlineXL", 24, this.tealColor, new vec3(7, 0.5, CONTENT_Z))
    this.statusText = this.addText(this.hudRoot, "StatusText", "", "HeadlineXL", 24, this.goodColor, new vec3(7, -3.5, CONTENT_Z))

    this.dots = new GlowMesh()
    const dotSpacing = 2.9
    for (let i = 0; i < HISTORY_DOTS; i++) {
      const c = new vec3(-((HISTORY_DOTS - 1) * dotSpacing) / 2 + i * dotSpacing, -7.5, CONTENT_Z)
      this.dotRanges.push(this.dots.addRing(c, vec3.right(), vec3.up(), vec3.forward(), 0, 1.0, scaleColor(this.textColor, 0.3), 14))
    }
    addGlowObject(this.hudRoot, "RepHistoryDots", this.dots.builder, glow)

    this.buildGauge()

    for (let i = 0; i < 2; i++) {
      const color = i === 0 ? this.goodColor : this.warnColor
      const t = this.addText(this.hudRoot, i === 0 ? "GoodRepLabel" : "ShallowRepLabel", "", "Title2", 40, color, new vec3(0, -17, CONTENT_Z + 0.3))
      t.getSceneObject().enabled = false
      this.floats.push({text: t, t: -1, color})
    }
  }

  private buildGauge(): void {
    const g = this.gaugeOffset
    const track = addMeshObject(this.hudRoot, "GaugeTrack", buildBox(3, this.gaugeHeightCm, 0.4), this.chartMaterial, scaleColor(this.textColor, 0.25))
    track.obj.getTransform().setLocalPosition(new vec3(g.x, g.y - this.gaugeHeightCm / 2, CONTENT_Z - 0.3))
    // Unit-height fill hanging down from the gauge top; its y scale is the depth.
    const fillRoot = global.scene.createSceneObject("GaugeFill")
    fillRoot.setParent(this.hudRoot)
    fillRoot.getTransform().setLocalPosition(new vec3(g.x, g.y, CONTENT_Z))
    const fill = addMeshObject(fillRoot, "GaugeFillMesh", buildBox(2.4, 1, 0.4), this.chartMaterial, this.warnColor)
    fill.obj.getTransform().setLocalPosition(new vec3(0, -0.5, 0))
    this.gaugeFill = fillRoot
    this.gaugeFillMat = fill.material
    const line = addMeshObject(this.hudRoot, "GaugeTargetLine", buildBox(5, 0.4, 0.4), this.chartMaterial, this.textColor)
    this.gaugeTargetLine = line.obj
    this.gaugeTargetText = this.addText(this.hudRoot, "GaugeTargetText", "40", "Headline1", 5, this.tealColor, new vec3(g.x - 4.5, g.y, CONTENT_Z))
    this.gaugeText = this.addText(this.hudRoot, "GaugeText", "0 cm", "HeadlineXL", 10, this.textColor, new vec3(g.x, g.y + 2.8, CONTENT_Z))
    this.setGauge(0, false)
  }

  private buildButtons(): void {
    this.addBackPlate(this.buttonsRoot, "ButtonsBackPlate", 42, 6.4, new vec2(0, 0))
    const row = this.makeFlex(this.buttonsRoot, "ButtonRow", FlexDirection.Row, 40, 5, 1)
    this.startLabel = this.addButton(row, "StartButton", "Start", 13, 4.6, () => this._onStart.invoke())
    this.ghostLabel = this.addButton(row, "GhostButton", "Ghost: Last", 14, 4.6, () => this._onGhostToggle.invoke())
    this.addButton(row, "EndSetButton", "End set", 10, 4.6, () => this._onEndSet.invoke())
  }

  private addButton(row: SceneObject, name: string, label: string, w: number, h: number, onClick: () => void): Text {
    let labelText: Text
    this.flexChild(row, name + "Item", w, h, (c) => {
      const so = global.scene.createSceneObject(name)
      so.setParent(c)
      const btn = so.createComponent(Button.getTypeName()) as Button
      btn.size = new vec3(w, h, 1)
      btn.onTriggerUp.add(onClick)
      labelText = this.makeText(so, name + "Label", label, "HeadlineXL", w - 0.5, this.textColor)
      labelText.getSceneObject().getTransform().setLocalPosition(new vec3(0, 0, BUTTON_LABEL_Z))
    })
    return labelText
  }

  private buildChart(): void {
    this.addBackPlate(this.chartRoot, "ChartBackPlate", this.chartWidthCm + 10, 40, new vec2(0, 3))
    this.chartTitleText = this.addText(this.chartRoot, "ChartTitleText", "", "HeadlineXL", 70, this.textColor, new vec3(0, 20, CONTENT_Z))
    this.chartSummaryText = this.addText(this.chartRoot, "ChartSummaryText", "", "HeadlineXL", 66, this.warnColor, new vec3(0, 14.5, CONTENT_Z))
    this.chartTitleText.size = this.chartTitleText.size * CHART_TEXT_SCALE
    this.chartSummaryText.size = this.chartSummaryText.size * CHART_TEXT_SCALE
    this.chartBarsRoot = global.scene.createSceneObject("ChartBars")
    this.chartBarsRoot.setParent(this.chartRoot)
  }
}
