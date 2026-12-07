// Human silhouette built with MeshBuilder as one skinned mesh (one draw call per visible tint).
// Each body segment is a capsule bound rigidly to its own bone. Bones are flat children
// of the figure root and are posed in the figure's side plane (local XY): +X is the way
// the figure faces, +Y is up, Z separates the left and right limbs.
// All lengths are in cm for a 175 cm body; scale the root to resize the figure.
// Drawn as a hologram: dim body with a bright fresnel-style rim and a scan band sweeping up the body.

import {NeonMesh, addMesh, appendGlowBand, glowMaterial} from "./NeonKit"

export const BODY = {
  ankleY: 8,
  shin: 43,
  thigh: 43,
  pelvis: 14,
  torso: 38,
  neck: 7,
  headR: 9.5,
  upperArm: 30,
  forearm: 27,
  foot: 24,
  hipHalfWidth: 9,
  shoulderHalfWidth: 17,
}

// Standing hip joint height above the floor.
export const STANDING_HIP_Y = BODY.ankleY + BODY.shin + BODY.thigh

interface SegmentDef {
  name: string
  length: number
  radius: number
  z: number
}

const SEGMENTS: SegmentDef[] = [
  {name: "pelvis", length: BODY.pelvis, radius: 11, z: 0},
  {name: "torso", length: BODY.torso, radius: 12, z: 0},
  {name: "neck", length: BODY.neck, radius: 4.5, z: 0},
  {name: "head", length: 6, radius: BODY.headR, z: 0},
  {name: "thighL", length: BODY.thigh, radius: 7, z: BODY.hipHalfWidth},
  {name: "shinL", length: BODY.shin, radius: 5, z: BODY.hipHalfWidth},
  {name: "footL", length: BODY.foot, radius: 3.5, z: BODY.hipHalfWidth},
  {name: "thighR", length: BODY.thigh, radius: 7, z: -BODY.hipHalfWidth},
  {name: "shinR", length: BODY.shin, radius: 5, z: -BODY.hipHalfWidth},
  {name: "footR", length: BODY.foot, radius: 3.5, z: -BODY.hipHalfWidth},
  {name: "upperArmL", length: BODY.upperArm, radius: 4.5, z: BODY.shoulderHalfWidth},
  {name: "forearmL", length: BODY.forearm, radius: 3.8, z: BODY.shoulderHalfWidth},
  {name: "upperArmR", length: BODY.upperArm, radius: 4.5, z: -BODY.shoulderHalfWidth},
  {name: "forearmR", length: BODY.forearm, radius: 3.8, z: -BODY.shoulderHalfWidth},
]

// Visible body parts. Each is a tapered capsule bound to one bone, from `from` to `to` along the bone's +Y,
// radius r0 at the start and r1 at the end, offset by z (left/right) and x (forward). The head is about 1/7.5
// of the height, shoulders are wider than hips, and the torso is rounded at the chest and the hips.
interface PartDef {
  bone: string
  from: number
  to: number
  r0: number
  r1: number
  z: number
  x: number
}

const PARTS: PartDef[] = [
  {bone: "pelvis", from: 1, to: 12, r0: 11.5, r1: 10.5, z: 0, x: -1},
  {bone: "torso", from: 0, to: 18, r0: 10, r1: 12, z: 0, x: 0},
  {bone: "torso", from: 16, to: 31, r0: 13, r1: 11.5, z: 0, x: 1.5},
  {bone: "torso", from: 32, to: 32.5, r0: 6, r1: 6, z: 14, x: 0},
  {bone: "torso", from: 32, to: 32.5, r0: 6, r1: 6, z: -14, x: 0},
  {bone: "neck", from: 0, to: 7, r0: 4.8, r1: 4.2, z: 0, x: 0},
  {bone: "head", from: 0, to: 4, r0: 9.5, r1: 9, z: 0, x: 1},
  {bone: "thighL", from: 0, to: 43, r0: 8, r1: 5.6, z: BODY.hipHalfWidth, x: 0},
  {bone: "shinL", from: 0, to: 43, r0: 5.4, r1: 3.6, z: BODY.hipHalfWidth, x: 0},
  {bone: "footL", from: 1, to: 22, r0: 3.2, r1: 3.6, z: BODY.hipHalfWidth, x: 0},
  {bone: "thighR", from: 0, to: 43, r0: 8, r1: 5.6, z: -BODY.hipHalfWidth, x: 0},
  {bone: "shinR", from: 0, to: 43, r0: 5.4, r1: 3.6, z: -BODY.hipHalfWidth, x: 0},
  {bone: "footR", from: 1, to: 22, r0: 3.2, r1: 3.6, z: -BODY.hipHalfWidth, x: 0},
  {bone: "upperArmL", from: 0, to: 30, r0: 4.8, r1: 3.6, z: BODY.shoulderHalfWidth, x: 0},
  {bone: "forearmL", from: 0, to: 26, r0: 3.5, r1: 2.6, z: BODY.shoulderHalfWidth, x: 0},
  {bone: "forearmL", from: 28, to: 34, r0: 3.0, r1: 2.6, z: BODY.shoulderHalfWidth, x: 0},
  {bone: "upperArmR", from: 0, to: 30, r0: 4.8, r1: 3.6, z: -BODY.shoulderHalfWidth, x: 0},
  {bone: "forearmR", from: 0, to: 26, r0: 3.5, r1: 2.6, z: -BODY.shoulderHalfWidth, x: 0},
  {bone: "forearmR", from: 28, to: 34, r0: 3.0, r1: 2.6, z: -BODY.shoulderHalfWidth, x: 0},
]

const DEG = Math.PI / 180
const RADIAL = 12
const CAP_RINGS = 4

export interface GhostPoseInfo {
  hipY: number
  kneeAngleDeg: number
  torsoLeanDeg: number
}

export class GhostFigure {
  readonly root: SceneObject
  readonly pose: GhostPoseInfo = {hipY: STANDING_HIP_Y, kneeAngleDeg: 0, torsoLeanDeg: 0}

  private bones: Transform[] = []
  private boneIndex: {[name: string]: number} = {}
  private vertexEdge: number[] = []
  private vertexData: number[] = []
  private indices: number[] = []
  private readonly stride = 14
  private tints: vec4[] = []
  private visuals: SceneObject[] = []

  // Max lean of the torso at full depth, and the depth at which it is reached.
  maxLeanDeg = 35
  fullDepthCm = 50

  // Builds one skinned mesh per tint, all driven by the same bones; only the active tint is drawn.
  // withScan adds the sweeping scan band (the main figure has it, trail echoes do not).
  constructor(parent: SceneObject, material: Material, tints: vec4[], withScan: boolean = true) {
    this.root = global.scene.createSceneObject("GhostFigure")
    this.root.setParent(parent)
    const skin = this.root.createComponent("Component.Skin") as Skin

    skin.clearBones()
    const names: string[] = []
    const inverse: mat4[] = []
    for (let i = 0; i < SEGMENTS.length; i++) {
      const bone = global.scene.createSceneObject("GhostBone_" + SEGMENTS[i].name)
      bone.setParent(this.root)
      skin.setSkinBone(bone.name, bone)
      this.bones.push(bone.getTransform())
      this.boneIndex[SEGMENTS[i].name] = i
      names.push(bone.name)
      inverse.push(mat4.identity())
    }
    for (const p of PARTS) this.appendCapsule(p, this.boneIndex[p.bone])

    const mat = material.clone()
    mat.mainPass.blendMode = BlendMode.Add
    mat.mainPass.depthWrite = false
    mat.mainPass.twoSided = false
    for (let t = 0; t < tints.length; t++) {
      this.writeColors(tints[t])
      const builder = new MeshBuilder([
        {name: "position", components: 3},
        {name: "normal", components: 3, normalized: true},
        {name: "color", components: 4},
        {name: "boneData", components: 4},
      ])
      builder.topology = MeshTopology.Triangles
      builder.indexType = MeshIndexType.UInt16
      builder.appendVerticesInterleaved(this.vertexData)
      builder.appendIndices(this.indices)
      builder.setBones(names, inverse)
      builder.updateMesh()
      const meshObj = global.scene.createSceneObject("GhostMesh" + t)
      meshObj.setParent(this.root)
      const rmv = meshObj.createComponent("Component.RenderMeshVisual") as RenderMeshVisual
      rmv.setSkin(skin)
      rmv.mesh = builder.getMesh()
      rmv.mainMaterial = mat
      meshObj.enabled = t === 0
      this.tints.push(tints[t])
      this.visuals.push(meshObj)
    }
    if (withScan) {
      this.scanMesh = new NeonMesh()
      appendGlowBand(this.scanMesh, 70, 1.2, 5, new vec4(1, 1, 1, 0.5), 0)
      this.scan = addMesh(this.root, "GhostScan", this.scanMesh, glowMaterial(material))
      this.scanTint = tints[0]
    }
    this.setDepth(0)
  }

  private scan: SceneObject | null = null
  private scanMesh: NeonMesh | null = null
  private scanTint: vec4 = new vec4(1, 1, 1, 1)
  private scanT = 0
  private flickerT = 0

  // Shows the mesh whose tint matches; the others are hidden.
  setTint(tint: vec4): void {
    for (let t = 0; t < this.tints.length; t++) this.visuals[t].enabled = this.tints[t].equal(tint)
    this.scanTint = tint
  }

  // Shows the tint by index (for trail echoes built with dimmed tints).
  setTintIndex(index: number): void {
    for (let t = 0; t < this.visuals.length; t++) this.visuals[t].enabled = t === index
  }

  // Per-frame hologram animation: the scan band sweeps from the feet to above the head with a faint shimmer.
  update(dt: number): void {
    if (!this.scan) return
    this.scanT = (this.scanT + dt / 1.8) % 1
    this.flickerT += dt
    const top = this.pose.hipY + BODY.pelvis + BODY.torso + BODY.neck + BODY.headR * 2
    const y = this.scanT * (top + 10) - 5
    this.scan.getTransform().setLocalPosition(new vec3(-0.3 * (STANDING_HIP_Y - this.pose.hipY), y, 0))
    const fade = Math.sin(this.scanT * Math.PI)
    const shimmer = 0.85 + 0.15 * Math.sin(this.flickerT * 37) * Math.sin(this.flickerT * 13)
    this.scanMesh.tintRange(this.scanMesh.all, this.scanTint, fade * shimmer)
    this.scanMesh.commit()
  }

  // Dim body color with a brighter rim where the surface turns away from the viewer.
  private writeColors(tint: vec4): void {
    for (let v = 0; v < this.vertexEdge.length; v++) {
      const e = this.vertexEdge[v]
      const k = 0.08 + 0.92 * e * e * e
      const o = v * this.stride
      this.vertexData[o + 6] = tint.x * k
      this.vertexData[o + 7] = tint.y * k
      this.vertexData[o + 8] = tint.z * k
      this.vertexData[o + 9] = tint.w * k
    }
  }
  // Poses the figure for a hip drop in cm: feet planted, 2-link leg IK, torso lean, arms forward.
  setDepth(dropCm: number): void {
    const d = Math.max(0, Math.min(dropCm, BODY.thigh + BODY.shin - 6))
    const t = Math.min(1, d / this.fullDepthCm)
    const ankleX = 0
    const ankleY = BODY.ankleY
    const hipY = STANDING_HIP_Y - d
    // Hips move back as they drop so the body stays balanced over the feet.
    let hipX = -0.55 * d
    const legLen = BODY.thigh + BODY.shin - 0.5
    const dy = hipY - ankleY
    const maxDx = Math.sqrt(Math.max(0, legLen * legLen - dy * dy))
    if (Math.abs(hipX) > maxDx) hipX = -maxDx
    // Knee from circle intersection of thigh around hip and shin around ankle, bent forward (+X).
    const vx = hipX - ankleX
    const vy = hipY - ankleY
    const dist = Math.max(0.001, Math.sqrt(vx * vx + vy * vy))
    const a = (BODY.shin * BODY.shin - BODY.thigh * BODY.thigh + dist * dist) / (2 * dist)
    const h = Math.sqrt(Math.max(0, BODY.shin * BODY.shin - a * a))
    const mx = ankleX + (a * vx) / dist
    const my = ankleY + (a * vy) / dist
    const kneeX = mx + (h * vy) / dist
    const kneeY = my - (h * vx) / dist

    const shinAng = Math.atan2(kneeY - ankleY, kneeX - ankleX)
    const thighAng = Math.atan2(kneeY - hipY, kneeX - hipX)
    this.pose.hipY = hipY
    this.pose.kneeAngleDeg = 180 - (Math.abs(this.angleDiff(shinAng + Math.PI, thighAng)) / DEG)

    // Torso leans forward from vertical by up to maxLeanDeg.
    const lean = this.maxLeanDeg * t * DEG
    this.pose.torsoLeanDeg = this.maxLeanDeg * t
    const up = Math.PI / 2 - lean
    const pelvisTopX = hipX + Math.cos(up) * BODY.pelvis
    const pelvisTopY = hipY + Math.sin(up) * BODY.pelvis
    const neckX = pelvisTopX + Math.cos(up) * BODY.torso
    const neckY = pelvisTopY + Math.sin(up) * BODY.torso
    const headX = neckX + Math.cos(up) * (BODY.neck + BODY.headR * 0.6)
    const headY = neckY + Math.sin(up) * (BODY.neck + BODY.headR * 0.6)
    const shoulderX = neckX - Math.cos(up) * 3
    const shoulderY = neckY - Math.sin(up) * 3

    // Arms swing from hanging down to reaching forward, with a slight elbow bend.
    const armAng = -Math.PI / 2 + (Math.PI / 2) * Math.min(1, t * 1.15)
    const elbowX = shoulderX + Math.cos(armAng) * BODY.upperArm
    const elbowY = shoulderY + Math.sin(armAng) * BODY.upperArm
    const foreAng = armAng + 12 * DEG * (1 - t * 0.6)

    this.placeBone("pelvis", hipX, hipY, up)
    this.placeBone("torso", pelvisTopX, pelvisTopY, up)
    this.placeBone("neck", neckX, neckY, up)
    this.placeBone("head", headX - Math.cos(up) * 3, headY - Math.sin(up) * 3, up)
    for (const side of ["L", "R"]) {
      this.placeBone("thigh" + side, hipX, hipY, thighAng)
      this.placeBone("shin" + side, kneeX, kneeY, Math.atan2(ankleY - kneeY, ankleX - kneeX))
      this.placeBone("foot" + side, ankleX - 5, BODY.ankleY - 4, 0)
      this.placeBone("upperArm" + side, shoulderX, shoulderY, armAng)
      this.placeBone("forearm" + side, elbowX, elbowY, foreAng)
    }
  }

  // World positions of both ends of every segment, pushed out by the segment radius (for bounds checks).
  worldPoints(): vec3[] {
    const pts: vec3[] = []
    const s = this.root.getTransform().getWorldScale().x
    for (const part of PARTS) {
      const i = this.boneIndex[part.bone]
      const tr = this.bones[i]
      const dir = tr.up
      const side = tr.right
      const o = tr.getWorldPosition().add(side.uniformScale(part.x * s))
      const r = Math.max(part.r0, part.r1) * s
      const p0 = o.add(dir.uniformScale(part.from * s))
      const p1 = o.add(dir.uniformScale(part.to * s))
      pts.push(p0.sub(dir.uniformScale(r)), p1.add(dir.uniformScale(r)))
      pts.push(p0.add(side.uniformScale(r)), p0.sub(side.uniformScale(r)), p1.add(side.uniformScale(r)), p1.sub(side.uniformScale(r)))
    }
    return pts
  }

  private angleDiff(a: number, b: number): number {
    let d = a - b
    while (d > Math.PI) d -= 2 * Math.PI
    while (d < -Math.PI) d += 2 * Math.PI
    return d
  }

  // Places a bone at a joint with its local +Y pointing along the given angle in the side plane.
  private placeBone(name: string, x: number, y: number, angle: number): void {
    const i = this.boneIndex[name]
    const tr = this.bones[i]
    tr.setLocalPosition(new vec3(x, y, SEGMENTS[i].z))
    tr.setLocalRotation(quat.angleAxis(angle - Math.PI / 2, vec3.forward()))
  }

  // Appends a capsule along local +Y from 0 to length, bound to one bone.
  // Appends a tapered capsule for one body part, bound rigidly to its bone: hemisphere of radius r0 at `from`,
  // hemisphere of radius r1 at `to`, a smooth cone between. Offsets are relative to the bone's own side offset.
  private appendCapsule(part: PartDef, bone: number): void {
    const base = this.vertexEdge.length
    const ox = part.x
    const oz = part.z - SEGMENTS[bone].z
    const rows: {y: number; ring: number; ny: number}[] = []
    for (let i = 0; i <= CAP_RINGS; i++) {
      const phi = (-Math.PI / 2) * (1 - i / CAP_RINGS)
      rows.push({y: part.from + Math.sin(phi) * part.r0, ring: Math.cos(phi) * part.r0, ny: Math.sin(phi)})
    }
    for (let i = 0; i <= CAP_RINGS; i++) {
      const phi = (Math.PI / 2) * (i / CAP_RINGS)
      rows.push({y: part.to + Math.sin(phi) * part.r1, ring: Math.cos(phi) * part.r1, ny: Math.sin(phi)})
    }
    const boneData = bone + 0.999
    for (const row of rows) {
      const nr = Math.sqrt(Math.max(0, 1 - row.ny * row.ny))
      for (let s = 0; s <= RADIAL; s++) {
        const th = (2 * Math.PI * s) / RADIAL
        const cx = Math.cos(th)
        const sz = Math.sin(th)
        const nx = cx * nr
        const nz = sz * nr
        this.vertexData.push(ox + cx * row.ring, row.y, oz + sz * row.ring, nx, row.ny, nz, 0, 0, 0, 0, boneData, 0, 0, 0)
        this.vertexEdge.push(1 - Math.abs(nz))
      }
    }
    const cols = RADIAL + 1
    const idx: number[] = []
    for (let rIdx = 0; rIdx < rows.length - 1; rIdx++) {
      for (let s = 0; s < RADIAL; s++) {
        const a = base + rIdx * cols + s
        const b = a + cols
        idx.push(a, b, a + 1, a + 1, b, b + 1)
      }
    }
    for (const i of idx) this.indices.push(i)
  }
}
