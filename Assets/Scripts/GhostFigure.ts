// Human silhouette built with MeshBuilder as one skinned mesh (one draw call).
// Each body segment is a capsule bound rigidly to its own bone. Bones are flat children
// of the figure root and are posed in the figure's side plane (local XY): +X is the way
// the figure faces, +Y is up, Z separates the left and right limbs.
// All lengths are in cm for a 175 cm body; scale the root to resize the figure.

export const BODY = {
  ankleY: 8,
  shin: 43,
  thigh: 43,
  pelvis: 14,
  torso: 38,
  neck: 7,
  headR: 11,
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

  private builder: MeshBuilder
  private bones: Transform[] = []
  private boneIndex: {[name: string]: number} = {}
  private vertexEdge: number[] = []
  private vertexData: number[] = []
  private readonly stride = 14
  private material: Material
  private tint = new vec4(0, 0, 0, 0)

  // Max lean of the torso at full depth, and the depth at which it is reached.
  maxLeanDeg = 35
  fullDepthCm = 50

  constructor(parent: SceneObject, material: Material, tint: vec4) {
    this.root = global.scene.createSceneObject("GhostFigure")
    this.root.setParent(parent)
    const skin = this.root.createComponent("Component.Skin") as Skin
    const meshObj = global.scene.createSceneObject("GhostMesh")
    meshObj.setParent(this.root)
    const rmv = meshObj.createComponent("Component.RenderMeshVisual") as RenderMeshVisual
    rmv.setSkin(skin)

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

    this.builder = new MeshBuilder([
      {name: "position", components: 3},
      {name: "normal", components: 3, normalized: true},
      {name: "color", components: 4},
      {name: "boneData", components: 4},
    ])
    this.builder.topology = MeshTopology.Triangles
    this.builder.indexType = MeshIndexType.UInt16
    for (let i = 0; i < SEGMENTS.length; i++) this.appendCapsule(SEGMENTS[i], i)
    this.writeColors(tint)
    this.tint = tint
    this.builder.appendVerticesInterleaved(this.vertexData)
    this.builder.setBones(names, inverse)
    this.builder.updateMesh()
    rmv.mesh = this.builder.getMesh()

    this.material = material.clone()
    this.material.mainPass.blendMode = BlendMode.Add
    this.material.mainPass.depthWrite = false
    this.material.mainPass.twoSided = false
    rmv.mainMaterial = this.material
    this.setDepth(0)
  }

  // Switches the figure tint by rewriting vertex colors (only when the tint changes).
  setTint(tint: vec4): void {
    if (tint.equal(this.tint)) return
    this.tint = tint
    this.writeColors(tint)
    const one: number[] = new Array(this.stride)
    for (let v = 0; v < this.vertexEdge.length; v++) {
      const o = v * this.stride
      for (let c = 0; c < this.stride; c++) one[c] = this.vertexData[o + c]
      this.builder.setVertexInterleaved(v, one)
    }
    this.builder.updateMesh()
  }

  // Dim body color with a brighter rim where the surface turns away from the viewer.
  private writeColors(tint: vec4): void {
    for (let v = 0; v < this.vertexEdge.length; v++) {
      const e = this.vertexEdge[v]
      const k = 0.22 + 0.78 * e * e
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
    for (let i = 0; i < SEGMENTS.length; i++) {
      const tr = this.bones[i]
      const p0 = tr.getWorldPosition()
      const dir = tr.up
      const r = SEGMENTS[i].radius * s
      const p1 = p0.add(dir.uniformScale(SEGMENTS[i].length * s))
      pts.push(p0.sub(dir.uniformScale(r)), p1.add(dir.uniformScale(r)))
      pts.push(p0.add(tr.right.uniformScale(r)), p0.sub(tr.right.uniformScale(r)), p1.add(tr.right.uniformScale(r)), p1.sub(tr.right.uniformScale(r)))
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
  private appendCapsule(seg: SegmentDef, bone: number): void {
    const base = this.vertexEdge.length
    const r = seg.radius
    const rows: {y: number; ring: number; ny: number}[] = []
    for (let i = 0; i <= CAP_RINGS; i++) {
      const phi = (-Math.PI / 2) * (1 - i / CAP_RINGS)
      rows.push({y: Math.sin(phi) * r, ring: Math.cos(phi) * r, ny: Math.sin(phi)})
    }
    for (let i = 0; i <= CAP_RINGS; i++) {
      const phi = (Math.PI / 2) * (i / CAP_RINGS)
      rows.push({y: seg.length + Math.sin(phi) * r, ring: Math.cos(phi) * r, ny: Math.sin(phi)})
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
        this.vertexData.push(cx * row.ring, row.y, sz * row.ring, nx, row.ny, nz, 0, 0, 0, 0, boneData, 0, 0, 0)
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
    this.builder.appendIndices(idx)
  }
}
