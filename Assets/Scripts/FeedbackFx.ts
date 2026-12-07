import {NEON, NeonMesh, Burst, addMesh, appendGlowBand, appendRing, appendSparks, glowMaterial, scaled, easeOutCubic} from "./NeonKit"

// Visual rep feedback in the world: the thin neon target line with its glow pulse, an additive
// spark burst along the line, and a glowing ring on the floor where the user stood. No audio.
export class FeedbackFx {
  private readonly lineCore: NeonMesh
  private readonly lineHalo: NeonMesh
  private readonly haloObj: SceneObject
  private restColor: vec4 = NEON.cyan
  private pulseColor: vec4 = NEON.white
  private pulseT = 1
  private readonly pulseSeconds = 0.6
  private readonly sparks: Burst
  readonly floorRing: SceneObject

  constructor(parent: SceneObject, line: SceneObject, glowSource: Material, lineWidthCm: number, floorColor: vec4) {
    const glow = glowMaterial(glowSource)
    // Line: soft halo behind a thin bright core. Both are white meshes tinted per state.
    this.lineHalo = new NeonMesh()
    appendGlowBand(this.lineHalo, lineWidthCm, 0.6, 2.6, scaled(NEON.white, 0.45))
    this.haloObj = addMesh(line, "TargetLineGlow", this.lineHalo, glow)
    this.lineCore = new NeonMesh()
    appendGlowBand(this.lineCore, lineWidthCm, 0.45, 0.35, NEON.white, 0.05)
    addMesh(line, "TargetLineCore", this.lineCore, glow)
    this.applyLine(0)

    const sm = new NeonMesh()
    appendSparks(sm, 22, lineWidthCm / 2 + 1, 5, 1.1, 3)
    this.sparks = new Burst(line, "RepSparkles", sm, glow, 0.6, new vec2(0.6, 0.4), new vec2(1.15, 1.9))

    // Floor ring: bright rim with a soft inner glow, lying flat.
    const fb = new NeonMesh()
    appendRing(fb, 0, 0, 24, 30, NEON.clear, scaled(floorColor, 0.35), 48)
    appendRing(fb, 0, 0, 30, 32, floorColor, scaled(floorColor, 0.6), 48)
    this.floorRing = addMesh(parent, "FloorRing", fb, glow)
    this.floorRing.enabled = false
  }

  // Resting line color (cyan before the target is reached, lime after).
  setLineRest(color: vec4): void {
    this.restColor = color
    if (this.pulseT >= 1) this.applyLine(0)
  }

  // Glow pulse along the line, e.g. when the head crosses it or a rep is graded.
  pulse(color: vec4): void {
    this.pulseColor = color
    this.pulseT = 0
    this.applyLine(1)
  }

  // Spark burst along the line in the given color.
  sparkle(color: vec4): void {
    this.sparks.play(color)
  }

  placeFloorRing(pos: vec3): void {
    const t = this.floorRing.getTransform()
    t.setWorldPosition(pos)
    t.setWorldRotation(quat.angleAxis(-Math.PI / 2, vec3.right()))
    this.floorRing.enabled = true
  }

  get burstActive(): boolean {
    return this.sparks.active
  }

  get pulseActive(): boolean {
    return this.pulseT < 1
  }

  update(dt: number): void {
    this.sparks.update(dt)
    if (this.pulseT < 1) {
      this.pulseT = Math.min(1, this.pulseT + dt / this.pulseSeconds)
      this.applyLine(1 - easeOutCubic(this.pulseT))
    }
  }

  // k = 0 shows the resting look; k = 1 is the peak of a pulse (brighter, taller glow in the pulse color).
  private applyLine(k: number): void {
    const c = new vec4(
      this.restColor.x + (this.pulseColor.x - this.restColor.x) * k,
      this.restColor.y + (this.pulseColor.y - this.restColor.y) * k,
      this.restColor.z + (this.pulseColor.z - this.restColor.z) * k,
      1,
    )
    this.lineCore.tintRange(this.lineCore.all, c, 1)
    this.lineCore.commit()
    this.lineHalo.tintRange(this.lineHalo.all, c, 1 + 1.5 * k)
    this.lineHalo.commit()
    this.haloObj.getTransform().setLocalScale(new vec3(1, 1 + 1.4 * k, 1))
  }
}
