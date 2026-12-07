import {FlexLayout} from "SpectaclesUIKit.lspkg/Scripts/Components/Layout2D/Flex/FlexLayout"
import {FlexItem} from "SpectaclesUIKit.lspkg/Scripts/Components/Layout2D/Flex/FlexItem"
import {FlexAlign, FlexDirection, FlexJustify} from "SpectaclesUIKit.lspkg/Scripts/Components/Layout2D/Flex/FlexTypes"
import {Button} from "SpectaclesUIKit.lspkg/Scripts/Components/Button/Button"
import Event, {PublicApi} from "SpectaclesInteractionKit.lspkg/Utils/Event"
import {buildBox, addMeshObject} from "./MeshShapes"

// Type scale: one table sets text size and weight together.
type TextRole = "Title2" | "HeadlineXL" | "Headline1" | "Headline2" | "Subheadline" | "Button" | "Body" | "Caption"
const TYPE_SCALE: Record<TextRole, {size: number; weight: number}> = {
  Title2: {size: 93, weight: 700},
  HeadlineXL: {size: 62, weight: 700},
  Headline1: {size: 54, weight: 700},
  Headline2: {size: 48, weight: 700},
  Subheadline: {size: 41, weight: 700},
  Button: {size: 39, weight: 500},
  Body: {size: 39, weight: 500},
  Caption: {size: 38, weight: 500},
}
function applyTextRole(t: Text, role: TextRole, distanceCm: number = 110): void {
  t.size = TYPE_SCALE[role].size * (distanceCm / 110)
  ;(t as Text & {weight?: number}).weight = TYPE_SCALE[role].weight
}

const BUTTON_LABEL_Z = 0.08
const LAYOUT_Z_LIFT = 0.02

export interface ChartRep {
  index: number
  depthCm: number
  shallow: boolean
  dropped: boolean
}

@component
export class SquatTrainerUI extends BaseScriptComponent {
  @ui.label("Squat Trainer UI: prompt, rep HUD, buttons and summary chart")
  @ui.separator
  @ui.group_start("Settings")
  @input
  @hint("Primary text color")
  @widget(new ColorWidget())
  textColor: vec4 = new vec4(1, 1, 1, 1)

  @input
  @hint("Color for warnings such as too shallow and leaning")
  @widget(new ColorWidget())
  warnColor: vec4 = new vec4(1, 0.75, 0.35, 1)

  @input
  @hint("Color for good reps and confirmations")
  @widget(new ColorWidget())
  goodColor: vec4 = new vec4(0.45, 0.95, 0.55, 1)

  @input
  @hint("Chart bar color for reps at or above the target")
  @widget(new ColorWidget())
  chartBarColor: vec4 = new vec4(0.45, 0.8, 1, 1)

  @input
  @hint("Chart bar height in cm per cm of squat depth")
  @widget(new SliderWidget(0.1, 1, 0.05))
  chartScale: number = 0.5

  @input
  @hint("Chart width in cm")
  @widget(new SliderWidget(20, 120, 1))
  chartWidthCm: number = 70

  @input
  @hint("Unlit material cloned for the chart bars")
  chartMaterial: Material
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
  private chartTitleText: Text
  private chartSummaryText: Text

  private startLabel: Text
  private ghostLabel: Text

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

  setRepCount(count: number): void {
    this.repCountText.text = "Rep " + count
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
    this.targetText.textFill.color = dragging ? this.goodColor : new vec4(1, 1, 1, 0.75)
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
    this.chartSummaryText.text = summary
    this.chartSummaryText.textFill.color = warn ? this.warnColor : this.goodColor

    const n = Math.max(1, reps.length)
    const slot = this.chartWidthCm / n
    const barW = Math.min(5, slot * 0.6)
    const baseY = -12
    for (let i = 0; i < reps.length; i++) {
      const r = reps[i]
      const h = Math.max(0.5, r.depthCm * this.chartScale)
      const x = -this.chartWidthCm / 2 + slot * (i + 0.5)
      const color = r.dropped || r.shallow ? this.warnColor : this.chartBarColor
      const bar = addMeshObject(this.chartBarsRoot, "ChartBar" + r.index, buildBox(barW, h, 1), this.chartMaterial, color)
      bar.obj.getTransform().setLocalPosition(new vec3(x, baseY + h / 2, 0))
      this.addLabel(this.chartBarsRoot, "ChartValue" + r.index, Math.round(r.depthCm) + "", "Headline2", new vec3(x, baseY + h + 2.5, 0.2), this.textColor, 1)
      this.addLabel(this.chartBarsRoot, "ChartRepNum" + r.index, "" + r.index, "Headline2", new vec3(x, baseY - 3, 0.2), new vec4(1, 1, 1, 0.6), 1)
    }
    const lineY = baseY + targetCm * this.chartScale
    const line = addMeshObject(this.chartBarsRoot, "ChartTargetLine", buildBox(this.chartWidthCm + 4, 0.3, 0.3), this.chartMaterial, this.goodColor)
    line.obj.getTransform().setLocalPosition(new vec3(0, lineY, 0.6))
  }

  hideChart(): void {
    this.chartRoot.enabled = false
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
    applyTextRole(t, role, 110 * scale)
    t.horizontalAlignment = HorizontalAlignment.Center
    t.verticalAlignment = VerticalAlignment.Center
    t.horizontalOverflow = HorizontalOverflow.Overflow
    t.verticalOverflow = VerticalOverflow.Overflow
    t.layoutRect = Rect.create(-widthCm / 2, widthCm / 2, -1.5, 1.5)
    t.textFill.color = color
    return t
  }

  private addLabel(parent: SceneObject, name: string, text: string, role: TextRole, pos: vec3, color: vec4, scale: number): Text {
    const t = this.makeText(parent, name, text, role, 6, color, scale)
    t.getSceneObject().getTransform().setLocalPosition(pos)
    return t
  }

  // Creates a flex container on a new child object.
  private makeFlex(parent: SceneObject, name: string, direction: FlexDirection, width: number, height: number, gap: number): SceneObject {
    const container = global.scene.createSceneObject(name)
    container.setParent(parent)
    container.getTransform().setLocalPosition(new vec3(0, 0, LAYOUT_Z_LIFT))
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

  private buildHud(): void {
    const col = this.makeFlex(this.hudRoot, "HudColumn", FlexDirection.Column, 40, 16, 0.4)
    this.flexChild(col, "RepCountItem", 40, 4.5, (c) => {
      this.repCountText = this.makeText(c, "RepCountText", "Rep 0", "Title2", 40, this.textColor)
    })
    this.flexChild(col, "LastDepthItem", 40, 3, (c) => {
      this.lastDepthText = this.makeText(c, "LastDepthText", "Squat down to the bar", "Headline1", 40, this.textColor)
    })
    this.flexChild(col, "StatusItem", 40, 2.6, (c) => {
      this.statusText = this.makeText(c, "StatusText", "", "Headline1", 40, this.goodColor)
    })
    this.flexChild(col, "TargetItem", 40, 2.4, (c) => {
      this.targetText = this.makeText(c, "TargetText", "Target 40 cm", "Headline2", 40, new vec4(1, 1, 1, 0.75))
    })
  }

  private buildButtons(): void {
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
    this.chartTitleText = this.makeText(this.chartRoot, "ChartTitleText", "", "HeadlineXL", 70, this.textColor)
    this.chartTitleText.getSceneObject().getTransform().setLocalPosition(new vec3(0, 26, 0))
    this.chartSummaryText = this.makeText(this.chartRoot, "ChartSummaryText", "", "HeadlineXL", 100, this.warnColor)
    this.chartSummaryText.getSceneObject().getTransform().setLocalPosition(new vec3(0, 21, 0))
    this.chartBarsRoot = global.scene.createSceneObject("ChartBars")
    this.chartBarsRoot.setParent(this.chartRoot)
  }
}
