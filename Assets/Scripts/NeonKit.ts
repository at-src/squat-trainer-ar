// Neon glass visual kit built with MeshBuilder: easing curves, recolorable vertex-color meshes,
// curved rounded glass panels with gradient borders and outer glow, glow lines and rails, rings,
// spark bursts, pinchable neon buttons and a monospaced timer.
// Specs is additive, so panels are dark translucent glass and all emphasis comes from thin bright strokes.

import {Interactable} from "SpectaclesInteractionKit.lspkg/Components/Interaction/Interactable/Interactable"

export const NEON = {
  cyan: new vec4(0, 0.898, 1, 1),
  magenta: new vec4(1, 0.176, 0.584, 1),
  lime: new vec4(0.651, 1, 0, 1),
  amber: new vec4(1, 0.702, 0, 1),
  white: new vec4(1, 1, 1, 1),
  red: new vec4(1, 0.25, 0.3, 1),
  glass: new vec4(0.063, 0.094, 0.125, 0.72),
  glassDeep: new vec4(0.063, 0.094, 0.125, 0.82),
  clear: new vec4(0, 0, 0, 0),
}

export function withAlpha(c: vec4, a: number): vec4 {
  return new vec4(c.x, c.y, c.z, a)
}

export function scaled(c: vec4, k: number): vec4 {
  return new vec4(c.x * k, c.y * k, c.z * k, c.w * k)
}

export function mix(a: vec4, b: vec4, t: number): vec4 {
  return new vec4(a.x + (b.x - a.x) * t, a.y + (b.y - a.y) * t, a.z + (b.z - a.z) * t, a.w + (b.w - a.w) * t)
}

// ---- Easing ----

export function clamp01(t: number): number {
  return t < 0 ? 0 : t > 1 ? 1 : t
}

export function easeOutCubic(t: number): number {
  const u = 1 - clamp01(t)
  return 1 - u * u * u
}

export function easeOutBack(t: number): number {
  const c1 = 1.70158
  const c3 = c1 + 1
  const u = clamp01(t) - 1
  return 1 + c3 * u * u * u + c1 * u * u
}

// Elastic scale bump: rises to 1 + amount quickly, then settles back to 1 with a damped wobble.
export function elasticBump(t: number, amount: number): number {
  if (t <= 0 || t >= 1) return 1
  if (t < 0.2) return 1 + amount * Math.sin((t / 0.2) * (Math.PI / 2))
  const u = (t - 0.2) / 0.8
  return 1 + amount * Math.exp(-4 * u) * Math.cos(u * Math.PI * 2.5) * (1 - u)
}

// ---- Materials ----

// Additive vertex-color glow: black is invisible, so faded vertices disappear.
export function glowMaterial(vertexColorSource: Material): Material {
  const m = vertexColorSource.clone()
  m.mainPass.blendMode = BlendMode.Add
  m.mainPass.depthWrite = false
  m.mainPass.twoSided = true
  return m
}

// Translucent dark glass using the vertex alpha.
export function glassMaterial(vertexColorSource: Material): Material {
  const m = vertexColorSource.clone()
  m.mainPass.blendMode = BlendMode.Normal
  m.mainPass.depthWrite = false
  m.mainPass.twoSided = true
  return m
}

// ---- Recolorable vertex-color mesh ----

export interface Range {
  first: number
  count: number
}

const STRIDE = 10

// A vertex-colored mesh (position, normal, color) that remembers its vertex data so colors can be
// rewritten later: fade the whole mesh, tint it, or recolor single ranges (ring segments, chart bars).
export class NeonMesh {
  readonly builder: MeshBuilder
  private base: number[] = []
  private cur: number[] = []
  private scratch: number[] = new Array(STRIDE)
  private dirty = false

  constructor() {
    this.builder = new MeshBuilder([
      {name: "position", components: 3},
      {name: "normal", components: 3, normalized: true},
      {name: "color", components: 4},
    ])
    this.builder.topology = MeshTopology.Triangles
    this.builder.indexType = MeshIndexType.UInt16
  }

  get vertexCount(): number {
    return this.base.length / STRIDE
  }

  // Appends interleaved vertices and indices relative to the first new vertex. Returns the vertex range.
  add(verts: number[], idx: number[]): Range {
    const first = this.vertexCount
    this.builder.appendVerticesInterleaved(verts)
    for (const v of verts) {
      this.base.push(v)
      this.cur.push(v)
    }
    const shifted: number[] = []
    for (const i of idx) shifted.push(i + first)
    this.builder.appendIndices(shifted)
    return {first, count: verts.length / STRIDE}
  }

  // Sets every vertex in the range to one color.
  setRangeColor(r: Range, c: vec4): void {
    for (let i = r.first; i < r.first + r.count; i++) this.writeColor(i, c.x, c.y, c.z, c.w)
  }

  // Sets the range to its built colors multiplied by k (k = 0 hides an additive range).
  scaleRange(r: Range, k: number): void {
    for (let i = r.first; i < r.first + r.count; i++) {
      const o = i * STRIDE
      this.writeColor(i, this.base[o + 6] * k, this.base[o + 7] * k, this.base[o + 8] * k, this.base[o + 9] * k)
    }
  }

  // Sets the range to its built colors multiplied component-wise by c, then by k.
  tintRange(r: Range, c: vec4, k: number): void {
    for (let i = r.first; i < r.first + r.count; i++) {
      const o = i * STRIDE
      this.writeColor(i, this.base[o + 6] * c.x * k, this.base[o + 7] * c.y * k, this.base[o + 8] * c.z * k, this.base[o + 9] * c.w * k)
    }
  }

  get all(): Range {
    return {first: 0, count: this.vertexCount}
  }

  // Uploads changed colors to the GPU mesh.
  commit(): void {
    if (!this.dirty) return
    this.dirty = false
    this.builder.updateMesh()
  }

  private writeColor(i: number, r: number, g: number, b: number, a: number): void {
    const o = i * STRIDE
    const d = this.cur
    if (Math.abs(d[o + 6] - r) < 0.002 && Math.abs(d[o + 7] - g) < 0.002 && Math.abs(d[o + 8] - b) < 0.002 && Math.abs(d[o + 9] - a) < 0.002) return
    d[o + 6] = r
    d[o + 7] = g
    d[o + 8] = b
    d[o + 9] = a
    for (let k = 0; k < STRIDE; k++) this.scratch[k] = d[o + k]
    this.builder.setVertexInterleaved(i, this.scratch)
    this.dirty = true
  }
}

// Creates a child object that draws the mesh with the material.
export function addMesh(parent: SceneObject, name: string, m: NeonMesh, material: Material): SceneObject {
  m.builder.updateMesh()
  const o = global.scene.createSceneObject(name)
  o.setParent(parent)
  const rmv = o.createComponent("Component.RenderMeshVisual") as RenderMeshVisual
  rmv.mesh = m.builder.getMesh()
  rmv.mainMaterial = material
  return o
}

function pushVertex(out: number[], p: vec3, n: vec3, c: vec4): void {
  out.push(p.x, p.y, p.z, n.x, n.y, n.z, c.x, c.y, c.z, c.w)
}

const FRONT = new vec3(0, 0, 1)

// ---- Curved surface mapping ----

// Maps a flat panel point (x along the arc, y up) onto a cylinder of radius r whose axis sits r in front
// of the panel (toward the viewer at +Z), so the panel wraps around the viewer. lift moves toward the viewer.
export function curvePoint(x: number, y: number, r: number, lift: number = 0): vec3 {
  if (r <= 0) return new vec3(x, y, lift)
  const a = x / r
  const rr = r - lift
  return new vec3(rr * Math.sin(a), y, r - rr * Math.cos(a))
}

export function curveNormal(x: number, r: number): vec3 {
  if (r <= 0) return FRONT
  const a = x / r
  return new vec3(-Math.sin(a), 0, Math.cos(a))
}

// Yaw that turns an element at arc position x to face the curve's axis (the viewer).
export function curveYaw(x: number, r: number): quat {
  if (r <= 0) return quat.quatIdentity()
  return quat.angleAxis(-x / r, vec3.up())
}

// ---- Shape appenders ----

// Ring between inner and outer radius in the XY plane; colors blend from the inner to the outer edge.
export function appendRing(m: NeonMesh, cx: number, cy: number, inner: number, outer: number, innerColor: vec4, outerColor: vec4, segments: number, start: number = 0, sweep: number = Math.PI * 2, z: number = 0): Range {
  const verts: number[] = []
  for (let i = 0; i <= segments; i++) {
    const a = start + (sweep * i) / segments
    const c = Math.cos(a)
    const s = Math.sin(a)
    pushVertex(verts, new vec3(cx + c * inner, cy + s * inner, z), FRONT, innerColor)
    pushVertex(verts, new vec3(cx + c * outer, cy + s * outer, z), FRONT, outerColor)
  }
  const idx: number[] = []
  for (let i = 0; i < segments; i++) {
    const a = i * 2
    idx.push(a, a + 1, a + 2, a + 1, a + 3, a + 2)
  }
  return m.add(verts, idx)
}

// Soft glow ring: clear inside, bright at the radius, clear outside.
export function appendSoftRing(m: NeonMesh, radius: number, width: number, color: vec4, segments: number = 48): Range {
  const r1 = appendRing(m, 0, 0, Math.max(0, radius - width), radius, NEON.clear, color, segments)
  const r2 = appendRing(m, 0, 0, radius, radius + width, color, NEON.clear, segments)
  return {first: r1.first, count: r1.count + r2.count}
}

// Glowing dot: bright center fading to a soft halo.
export function appendGlowDot(m: NeonMesh, cx: number, cy: number, radius: number, halo: number, color: vec4): Range {
  const a = appendRing(m, cx, cy, 0, radius, color, color, 20)
  const b = appendRing(m, cx, cy, radius, radius + halo, scaled(color, 0.55), NEON.clear, 20)
  return {first: a.first, count: a.count + b.count}
}

interface PerimeterPoint {
  x: number
  y: number
  nx: number
  ny: number
}

// Points around a rounded rectangle (counter-clockwise from the right edge) with outward normals.
function roundedPerimeter(w: number, h: number, r: number, segs: number): PerimeterPoint[] {
  const pts: PerimeterPoint[] = []
  const hx = w / 2 - r
  const hy = h / 2 - r
  const centers = [
    [hx, hy, 0],
    [-hx, hy, Math.PI / 2],
    [-hx, -hy, Math.PI],
    [hx, -hy, Math.PI * 1.5],
  ]
  for (const c of centers) {
    for (let i = 0; i <= segs; i++) {
      const a = c[2] + (Math.PI / 2) * (i / segs)
      const nx = Math.cos(a)
      const ny = Math.sin(a)
      pts.push({x: c[0] + nx * r, y: c[1] + ny * r, nx, ny})
    }
  }
  // Extra points along the long straight edges so the curve and color gradient stay smooth.
  const out: PerimeterPoint[] = []
  for (let i = 0; i < pts.length; i++) {
    const p = pts[i]
    const q = pts[(i + 1) % pts.length]
    out.push(p)
    const len = Math.abs(q.x - p.x)
    if (len > 4 && Math.abs(q.y - p.y) < 0.001) {
      const n = Math.ceil(len / 4)
      for (let k = 1; k < n; k++) out.push({x: p.x + ((q.x - p.x) * k) / n, y: p.y, nx: p.nx, ny: p.ny})
    }
  }
  return out
}

function edgeExtent(x: number, w: number, h: number, r: number): number {
  const ax = Math.abs(x)
  const inner = w / 2 - r
  if (ax <= inner) return h / 2
  const dx = Math.min(r, ax - inner)
  return h / 2 - r + Math.sqrt(Math.max(0, r * r - dx * dx))
}

// Dark glass fill for a curved rounded panel with a soft vertical gradient (top to bottom).
export function appendGlassFill(m: NeonMesh, w: number, h: number, r: number, curveR: number, top: vec4, bottom: vec4): Range {
  const cols = Math.max(8, Math.ceil(w / 2))
  const verts: number[] = []
  for (let i = 0; i <= cols; i++) {
    const x = -w / 2 + (w * i) / cols
    const e = edgeExtent(x, w, h, r)
    const n = curveNormal(x, curveR)
    pushVertex(verts, curvePoint(x, -e, curveR), n, mix(bottom, top, 0.5 - e / h))
    pushVertex(verts, curvePoint(x, 0, curveR), n, mix(bottom, top, 0.5))
    pushVertex(verts, curvePoint(x, e, curveR), n, mix(bottom, top, 0.5 + e / h))
  }
  const idx: number[] = []
  for (let i = 0; i < cols; i++) {
    const a = i * 3
    idx.push(a, a + 3, a + 1, a + 1, a + 3, a + 4)
    idx.push(a + 1, a + 4, a + 2, a + 2, a + 4, a + 5)
  }
  return m.add(verts, idx)
}

// Thin gradient border (left color to right color) plus a soft outer glow that fades to black.
export function appendGlowBorder(m: NeonMesh, w: number, h: number, r: number, curveR: number, stroke: number, glow: number, left: vec4, right: vec4, glowStrength: number): Range {
  const pts = roundedPerimeter(w, h, r, 8)
  const verts: number[] = []
  const offs = [-stroke / 2, stroke / 2, stroke / 2, stroke / 2 + glow]
  for (const p of pts) {
    const t = clamp01((p.x + w / 2) / w)
    const c = mix(left, right, t)
    const n = curveNormal(p.x, curveR)
    for (let k = 0; k < offs.length; k++) {
      const o = offs[k]
      const col = k < 2 ? c : k === 2 ? scaled(c, glowStrength) : NEON.clear
      pushVertex(verts, curvePoint(p.x + p.nx * o, p.y + p.ny * o, curveR, 0.05), n, col)
    }
  }
  const idx: number[] = []
  const n = pts.length
  for (let i = 0; i < n; i++) {
    const a = i * 4
    const c = ((i + 1) % n) * 4
    idx.push(a, c, a + 1, a + 1, c, c + 1)
    idx.push(a + 2, c + 2, a + 3, a + 3, c + 2, c + 3)
  }
  return m.add(verts, idx)
}

// Horizontal glow band centered on the origin: color at the center line fading out above, below and at the ends.
export function appendGlowBand(m: NeonMesh, width: number, core: number, glow: number, color: vec4, z: number = 0): Range {
  const ys = [-core / 2 - glow, -core / 2, core / 2, core / 2 + glow]
  const xs = [-width / 2 - glow, -width / 2, width / 2, width / 2 + glow]
  const verts: number[] = []
  for (let xi = 0; xi < 4; xi++) {
    for (let yi = 0; yi < 4; yi++) {
      const edge = xi === 0 || xi === 3 || yi === 0 || yi === 3
      pushVertex(verts, new vec3(xs[xi], ys[yi], z), FRONT, edge ? NEON.clear : color)
    }
  }
  const idx: number[] = []
  for (let xi = 0; xi < 3; xi++) {
    for (let yi = 0; yi < 3; yi++) {
      const a = xi * 4 + yi
      idx.push(a, a + 4, a + 1, a + 1, a + 4, a + 5)
    }
  }
  return m.add(verts, idx)
}

// Solid rectangle with a vertical gradient (bottom color to top color).
export function appendQuad(m: NeonMesh, x0: number, y0: number, x1: number, y1: number, bottom: vec4, top: vec4, z: number = 0): Range {
  const verts: number[] = []
  pushVertex(verts, new vec3(x0, y0, z), FRONT, bottom)
  pushVertex(verts, new vec3(x1, y0, z), FRONT, bottom)
  pushVertex(verts, new vec3(x0, y1, z), FRONT, top)
  pushVertex(verts, new vec3(x1, y1, z), FRONT, top)
  return m.add(verts, [0, 1, 2, 2, 1, 3])
}

// Vertical glow rail from y0 to y1 at x: bright core with a soft glow on both sides.
export function appendGlowRail(m: NeonMesh, x: number, y0: number, y1: number, core: number, glow: number, color: vec4, glowStrength: number): Range {
  const xs = [-core / 2 - glow, -core / 2, core / 2, core / 2 + glow]
  const verts: number[] = []
  for (const y of [y0, y1]) {
    for (let i = 0; i < 4; i++) {
      const c = i === 0 || i === 3 ? NEON.clear : i === 1 || i === 2 ? color : scaled(color, glowStrength)
      pushVertex(verts, new vec3(x + xs[i], y, 0), FRONT, c)
    }
  }
  const idx: number[] = []
  for (let i = 0; i < 3; i++) idx.push(i, i + 4, i + 1, i + 1, i + 4, i + 5)
  return m.add(verts, idx)
}

// Spark burst: thin diamonds pointing outward from the center, spread on an ellipse. White, tint with tintRange.
export function appendSparks(m: NeonMesh, count: number, rx: number, ry: number, size: number, seed: number = 1): Range {
  const verts: number[] = []
  const idx: number[] = []
  let s = seed
  for (let i = 0; i < count; i++) {
    s = (s * 9301 + 49297) % 233280
    const jitter = s / 233280
    const a = (Math.PI * 2 * i) / count + jitter * 0.4
    const dist = 0.55 + jitter * 0.55
    const cx = Math.cos(a) * rx * dist
    const cy = Math.sin(a) * ry * dist
    const dx = Math.cos(a)
    const dy = Math.sin(a)
    const len = size * (1.1 + jitter)
    const wid = size * 0.22
    const base = i * 4
    pushVertex(verts, new vec3(cx + dx * len, cy + dy * len, 0), FRONT, NEON.white)
    pushVertex(verts, new vec3(cx - dy * wid, cy + dx * wid, 0), FRONT, NEON.white)
    pushVertex(verts, new vec3(cx - dx * len * 0.6, cy - dy * len * 0.6, 0), FRONT, NEON.clear)
    pushVertex(verts, new vec3(cx + dy * wid, cy - dx * wid, 0), FRONT, NEON.white)
    idx.push(base, base + 1, base + 2, base, base + 2, base + 3)
  }
  return m.add(verts, idx)
}

// ---- Text ----

// Text em-square height in cm per unit of Text.size.
const EM_CM_PER_SIZE = 1 / 43.886

export interface TextStyle {
  emCm: number
  color: vec4
  bold?: boolean
  spacing?: number
  align?: HorizontalAlignment
  widthCm?: number
}

// Creates a world-space Text sized by its em height in cm.
export function makeText(parent: SceneObject, name: string, text: string, style: TextStyle): Text {
  const so = global.scene.createSceneObject(name)
  so.setParent(parent)
  const t = so.createComponent("Component.Text") as Text
  t.text = text
  t.depthTest = true
  t.size = Math.round(style.emCm / EM_CM_PER_SIZE)
  ;(t as Text & {weight?: number}).weight = style.bold === false ? 500 : 700
  if (style.spacing) t.letterSpacing = style.spacing
  t.horizontalAlignment = style.align !== undefined ? style.align : HorizontalAlignment.Center
  t.verticalAlignment = VerticalAlignment.Center
  t.horizontalOverflow = HorizontalOverflow.Overflow
  t.verticalOverflow = VerticalOverflow.Overflow
  const w = style.widthCm !== undefined ? style.widthCm : 10
  t.layoutRect = Rect.create(-w / 2, w / 2, -style.emCm, style.emCm)
  t.textFill.color = style.color
  return t
}

// ---- Curved glass panel ----

// A curved, rounded glass panel. Content goes under `body`, which is what the phase animations scale and move.
export class GlassPanel {
  readonly root: SceneObject
  readonly body: SceneObject
  readonly width: number
  readonly height: number
  readonly curveR: number
  private readonly border: NeonMesh
  private flashT = 1

  constructor(parent: SceneObject, name: string, w: number, h: number, curveR: number, vertexSource: Material, left: vec4, right: vec4) {
    this.width = w
    this.height = h
    this.curveR = curveR
    this.root = global.scene.createSceneObject(name)
    this.root.setParent(parent)
    this.root.createComponent("Component.Canvas")
    this.body = global.scene.createSceneObject(name + "Body")
    this.body.setParent(this.root)
    const fill = new NeonMesh()
    appendGlassFill(fill, w, h, 3.2, curveR, NEON.glass, NEON.glassDeep)
    addMesh(this.body, name + "Glass", fill, glassMaterial(vertexSource))
    this.border = new NeonMesh()
    appendGlowBorder(this.border, w, h, 3.2, curveR, 0.3, 2.4, left, right, 0.4)
    addMesh(this.body, name + "Border", this.border, glowMaterial(vertexSource))
  }

  // Places a child at panel coordinates (x along the arc, y up), lifted toward the viewer and turned to face them.
  place(child: SceneObject, x: number, y: number, lift: number = 0.4): void {
    const t = child.getTransform()
    t.setLocalPosition(curvePoint(x, y, this.curveR, lift))
    t.setLocalRotation(curveYaw(x, this.curveR))
  }

  // Briefly brightens the border.
  flash(): void {
    this.flashT = 0
  }

  update(dt: number): void {
    if (this.flashT >= 1) return
    this.flashT = Math.min(1, this.flashT + dt / 0.6)
    this.border.scaleRange(this.border.all, 1 + 1.6 * (1 - easeOutCubic(this.flashT)))
    this.border.commit()
  }

  // World positions of the four outer corners of the panel (border glow included), for view checks.
  worldCorners(): vec3[] {
    const t = this.root.getTransform()
    const out: vec3[] = []
    const hw = this.width / 2
    const hh = this.height / 2
    for (const p of [new vec2(hw, hh), new vec2(hw, -hh), new vec2(-hw, hh), new vec2(-hw, -hh)]) {
      out.push(t.getWorldTransform().multiplyPoint(curvePoint(p.x, p.y, this.curveR)))
    }
    return out
  }
}

// ---- Panel phase animation ----

// Animates a panel body in (scale up and slide up with ease-out-back) or out (quick shrink and slide).
export class PanelAnimator {
  private readonly body: SceneObject
  private readonly root: SceneObject
  private t = 1
  private showing = false
  private readonly inSeconds = 0.5
  private readonly outSeconds = 0.2

  constructor(root: SceneObject, body: SceneObject) {
    this.root = root
    this.body = body
    this.root.enabled = false
  }

  get visible(): boolean {
    return this.showing
  }

  show(): void {
    if (this.showing) return
    this.showing = true
    this.root.enabled = true
    this.t = 0
    this.apply()
  }

  hide(): void {
    if (!this.showing) return
    this.showing = false
    this.t = 0
  }

  // Hides with no animation.
  hideNow(): void {
    this.showing = false
    this.t = 1
    this.root.enabled = false
  }

  update(dt: number): void {
    if (this.t >= 1) return
    this.t = Math.min(1, this.t + dt / (this.showing ? this.inSeconds : this.outSeconds))
    this.apply()
    if (!this.showing && this.t >= 1) this.root.enabled = false
  }

  private apply(): void {
    const tr = this.body.getTransform()
    if (this.showing) {
      const e = easeOutBack(this.t)
      const s = 0.6 + 0.4 * e
      tr.setLocalScale(new vec3(s, s, s))
      tr.setLocalPosition(new vec3(0, -8 * (1 - e), 0))
    } else {
      const e = easeOutCubic(this.t)
      const s = 1 - 0.3 * e
      tr.setLocalScale(new vec3(s, s, s))
      tr.setLocalPosition(new vec3(0, 4 * e, 0))
    }
  }
}

// ---- Neon pinch button ----

// Pinchable glass pill with a neon outline. Hover brightens the outline; selected shows it in lime.
export class NeonButton {
  readonly root: SceneObject
  readonly label: Text
  readonly interactable: Interactable
  private readonly idle: SceneObject
  private readonly hot: SceneObject
  private readonly selectedEdge: SceneObject
  private hovered = false
  private selected = false
  private pressT = 1

  constructor(parent: SceneObject, name: string, text: string, w: number, h: number, vertexSource: Material, accent: vec4, emCm: number, onPress: () => void) {
    this.root = global.scene.createSceneObject(name)
    this.root.setParent(parent)
    const r = h / 2
    const fill = new NeonMesh()
    appendGlassFill(fill, w, h, r, 0, withAlpha(NEON.glass, 0.85), withAlpha(NEON.glass, 0.9))
    addMesh(this.root, name + "Fill", fill, glassMaterial(vertexSource))
    const glow = glowMaterial(vertexSource)
    const idle = new NeonMesh()
    appendGlowBorder(idle, w, h, r, 0, 0.2, 0.9, scaled(accent, 0.8), scaled(accent, 0.8), 0.25)
    this.idle = addMesh(this.root, name + "Edge", idle, glow)
    const hot = new NeonMesh()
    appendGlowBorder(hot, w, h, r, 0, 0.32, 1.6, NEON.white, accent, 0.6)
    this.hot = addMesh(this.root, name + "EdgeHot", hot, glow)
    const sel = new NeonMesh()
    appendGlowBorder(sel, w, h, r, 0, 0.34, 1.4, NEON.lime, NEON.lime, 0.5)
    this.selectedEdge = addMesh(this.root, name + "EdgeSelected", sel, glow)
    this.hot.enabled = false
    this.selectedEdge.enabled = false
    this.label = makeText(this.root, name + "Label", text, {emCm, color: NEON.white, spacing: 0.08, widthCm: w - 1})
    this.label.getSceneObject().getTransform().setLocalPosition(new vec3(0, 0, 0.3))
    const collider = this.root.createComponent("Physics.ColliderComponent") as ColliderComponent
    const shape = Shape.createBoxShape()
    shape.size = new vec3(w, h, 1.5)
    collider.shape = shape
    this.interactable = this.root.createComponent(Interactable.getTypeName()) as Interactable
    this.interactable.onHoverEnter.add(() => {
      this.hovered = true
      this.refresh()
    })
    this.interactable.onHoverExit.add(() => {
      this.hovered = false
      this.refresh()
    })
    this.interactable.onTriggerEnd.add(() => {
      this.pressT = 0
      onPress()
    })
  }

  setSelected(on: boolean): void {
    this.selected = on
    this.refresh()
  }

  setText(text: string): void {
    this.label.text = text
  }

  update(dt: number): void {
    if (this.pressT >= 1) return
    this.pressT = Math.min(1, this.pressT + dt / 0.35)
    const s = elasticBump(this.pressT, -0.1)
    this.root.getTransform().setLocalScale(new vec3(s, s, 1))
  }

  private refresh(): void {
    this.hot.enabled = this.hovered
    this.selectedEdge.enabled = this.selected && !this.hovered
    this.idle.enabled = !this.hovered && !this.selected
  }
}

// ---- Monospaced timer ----

// Racing-style timer drawn as one Text per character cell so every digit has the same width.
export class MonoDigits {
  readonly root: SceneObject
  private readonly cells: Text[] = []
  private current = ""
  private readonly digitW: number
  private readonly sepW: number

  constructor(parent: SceneObject, name: string, pattern: string, emCm: number, color: vec4) {
    this.root = global.scene.createSceneObject(name)
    this.root.setParent(parent)
    this.digitW = emCm * 0.62
    this.sepW = emCm * 0.32
    for (let i = 0; i < pattern.length + 2; i++) {
      this.cells.push(makeText(this.root, name + "Cell" + i, "", {emCm, color, widthCm: this.digitW}))
    }
    this.set(pattern)
  }

  get text(): string {
    return this.current
  }

  // Updates only the cells whose character changed; re-lays out if the separator positions changed.
  set(value: string): void {
    if (value === this.current) return
    if (this.shape(value) !== this.shape(this.current)) this.layout(value)
    for (let i = 0; i < this.cells.length; i++) {
      const ch = i < value.length ? value.charAt(i) : ""
      if (this.cells[i].text !== ch) this.cells[i].text = ch
    }
    this.current = value
  }

  setColor(c: vec4): void {
    for (const cell of this.cells) cell.textFill.color = c
  }

  private shape(v: string): string {
    return v.replace(/[0-9]/g, "0")
  }

  private width(ch: string): number {
    return ch === ":" || ch === "." ? this.sepW : this.digitW
  }

  private layout(value: string): void {
    let total = 0
    for (let i = 0; i < value.length && i < this.cells.length; i++) total += this.width(value.charAt(i))
    let x = -total / 2
    for (let i = 0; i < this.cells.length; i++) {
      const ch = i < value.length ? value.charAt(i) : "0"
      const w = this.width(ch)
      this.cells[i].getSceneObject().getTransform().setLocalPosition(new vec3(x + w / 2, 0, 0))
      x += w
    }
  }
}

// ---- One-shot effects ----

// A glow mesh that plays a scale-and-fade burst: sparks, shockwave rings, flashes.
export class Burst {
  readonly obj: SceneObject
  private readonly mesh: NeonMesh
  private t = 1
  private color: vec4 = NEON.white
  private readonly seconds: number
  private readonly fromScale: vec2
  private readonly toScale: vec2

  constructor(parent: SceneObject, name: string, mesh: NeonMesh, material: Material, seconds: number, fromScale: vec2, toScale: vec2) {
    this.mesh = mesh
    this.obj = addMesh(parent, name, mesh, material)
    this.seconds = seconds
    this.fromScale = fromScale
    this.toScale = toScale
    this.obj.enabled = false
  }

  get active(): boolean {
    return this.t < 1
  }

  play(color: vec4): void {
    this.color = color
    this.t = 0
    this.obj.enabled = true
    this.apply()
  }

  update(dt: number): void {
    if (this.t >= 1) return
    this.t = Math.min(1, this.t + dt / this.seconds)
    if (this.t >= 1) {
      this.obj.enabled = false
      return
    }
    this.apply()
  }

  private apply(): void {
    const e = easeOutCubic(this.t)
    const sx = this.fromScale.x + (this.toScale.x - this.fromScale.x) * e
    const sy = this.fromScale.y + (this.toScale.y - this.fromScale.y) * e
    this.obj.getTransform().setLocalScale(new vec3(sx, sy, 1))
    this.mesh.tintRange(this.mesh.all, this.color, 1 - this.t * this.t)
    this.mesh.commit()
  }
}
