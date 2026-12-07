import {appendRing, newColorBuilder, addGlowObject, glowMaterial, scaleColor} from "./GlowShapes"

const SPARKS = 16

// Visual rep feedback in the world: bar color pulse, a sparkle burst around the bar,
// and a glowing ring on the floor where the user stood at calibration. No audio.
export class FeedbackFx {
  private barMaterial: Material
  private restColor: vec4
  private pulseColor: vec4 = vec4.zero()
  private pulseT = -1
  private readonly pulseSeconds = 0.6

  private burst: SceneObject
  private burstMaterial: Material
  private burstColor: vec4 = vec4.zero()
  private burstT = -1
  private readonly burstSeconds = 0.7

  readonly floorRing: SceneObject

  constructor(parent: SceneObject, bar: SceneObject, barMaterial: Material, unlit: Material, glowSource: Material, barWidthCm: number, floorColor: vec4) {
    this.barMaterial = barMaterial
    this.restColor = barMaterial.mainPass.baseColor

    // Sparkles: small squares spread along an ellipse around the bar, in one mesh.
    this.burst = global.scene.createSceneObject("RepSparkles")
    this.burst.setParent(bar)
    const b = new MeshBuilder([
      {name: "position", components: 3},
      {name: "normal", components: 3, normalized: true},
      {name: "texture0", components: 2},
    ])
    b.topology = MeshTopology.Triangles
    b.indexType = MeshIndexType.UInt16
    const verts: number[] = []
    const idx: number[] = []
    for (let i = 0; i < SPARKS; i++) {
      const a = (Math.PI * 2 * i) / SPARKS + (i % 2) * 0.2
      const cx = Math.cos(a) * (barWidthCm / 2 + 2)
      const cy = Math.sin(a) * 6
      const s = i % 3 === 0 ? 0.7 : 0.45
      const base = i * 4
      // Thin diamond: long on the vertical axis, narrow on the horizontal one.
      verts.push(cx, cy - s * 1.8, 1, 0, 0, 1, 0.5, 0, cx + s * 0.5, cy, 1, 0, 0, 1, 1, 0.5, cx, cy + s * 1.8, 1, 0, 0, 1, 0.5, 1, cx - s * 0.5, cy, 1, 0, 0, 1, 0, 0.5)
      idx.push(base, base + 1, base + 2, base, base + 2, base + 3)
    }
    b.appendVerticesInterleaved(verts)
    b.appendIndices(idx)
    b.updateMesh()
    const rmv = this.burst.createComponent("Component.RenderMeshVisual") as RenderMeshVisual
    rmv.mesh = b.getMesh()
    this.burstMaterial = unlit.clone()
    this.burstMaterial.mainPass.blendMode = BlendMode.Add
    this.burstMaterial.mainPass.depthWrite = false
    this.burstMaterial.mainPass.twoSided = true
    rmv.mainMaterial = this.burstMaterial
    this.burst.enabled = false

    // Floor ring: bright rim with a soft inner glow, lying flat.
    const fb = newColorBuilder()
    const u = new vec3(1, 0, 0)
    const v = new vec3(0, 0, -1)
    appendRing(fb, vec3.zero(), u, v, vec3.up(), 24, 30, scaleColor(floorColor, 0.0), scaleColor(floorColor, 0.35), 48)
    appendRing(fb, vec3.zero(), u, v, vec3.up(), 30, 32, scaleColor(floorColor, 1), scaleColor(floorColor, 0.6), 48)
    this.floorRing = addGlowObject(parent, "FloorRing", fb, glowMaterial(glowSource))
    this.floorRing.enabled = false
  }

  // Sets the bar's resting color (used when the pulse ends).
  setBarRest(color: vec4): void {
    this.restColor = color
    if (this.pulseT < 0) this.barMaterial.mainPass.baseColor = color
  }

  // Good rep: bar flashes and a sparkle burst expands. Shallow rep: an orange pulse only.
  play(good: boolean, color: vec4): void {
    this.pulseColor = new vec4(Math.min(1, color.x + 0.35), Math.min(1, color.y + 0.35), Math.min(1, color.z + 0.35), 1)
    this.pulseT = 0
    if (good) {
      this.burstColor = color
      this.burstT = 0
      this.burst.enabled = true
    }
  }

  placeFloorRing(pos: vec3): void {
    this.floorRing.getTransform().setWorldPosition(pos)
    this.floorRing.enabled = true
  }

  get burstActive(): boolean {
    return this.burstT >= 0
  }

  get pulseActive(): boolean {
    return this.pulseT >= 0
  }

  update(dt: number): void {
    if (this.pulseT >= 0) {
      this.pulseT += dt / this.pulseSeconds
      if (this.pulseT >= 1) {
        this.pulseT = -1
        this.barMaterial.mainPass.baseColor = this.restColor
      } else {
        // Two quick blinks that ease back to the resting color.
        const k = Math.abs(Math.sin(this.pulseT * Math.PI * 2)) * (1 - this.pulseT)
        const r = this.restColor
        const p = this.pulseColor
        this.barMaterial.mainPass.baseColor = new vec4(r.x + (p.x - r.x) * k, r.y + (p.y - r.y) * k, r.z + (p.z - r.z) * k, 1)
      }
    }
    if (this.burstT >= 0) {
      this.burstT += dt / this.burstSeconds
      if (this.burstT >= 1) {
        this.burstT = -1
        this.burst.enabled = false
      } else {
        const s = 1 + this.burstT * 1.6
        this.burst.getTransform().setLocalScale(new vec3(s, s * 1.4, 1))
        const a = 1 - this.burstT
        this.burstMaterial.mainPass.baseColor = new vec4(this.burstColor.x * a, this.burstColor.y * a, this.burstColor.z * a, a)
      }
    }
  }
}
