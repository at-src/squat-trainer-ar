// Flat glowing shapes built with MeshBuilder using per-vertex colors.
// Draw them with an additive vertex-color material: black vertices are invisible.

export function newColorBuilder(): MeshBuilder {
  const b = new MeshBuilder([
    {name: "position", components: 3},
    {name: "normal", components: 3, normalized: true},
    {name: "color", components: 4},
  ])
  b.topology = MeshTopology.Triangles
  b.indexType = MeshIndexType.UInt16
  return b
}

// Appends a ring between inner and outer radius in the plane given by axes u and v (normal n).
// Inner edge and outer edge colors are blended across the ring. Returns the first vertex index.
export function appendRing(
  b: MeshBuilder,
  center: vec3,
  u: vec3,
  v: vec3,
  n: vec3,
  inner: number,
  outer: number,
  innerColor: vec4,
  outerColor: vec4,
  segments: number,
  startAngle: number = 0,
  sweep: number = Math.PI * 2,
): number {
  const base = b.getVerticesCount()
  const verts: number[] = []
  for (let i = 0; i <= segments; i++) {
    const a = startAngle + (sweep * i) / segments
    const c = Math.cos(a)
    const s = Math.sin(a)
    for (let k = 0; k < 2; k++) {
      const r = k === 0 ? inner : outer
      const col = k === 0 ? innerColor : outerColor
      verts.push(
        center.x + (u.x * c + v.x * s) * r,
        center.y + (u.y * c + v.y * s) * r,
        center.z + (u.z * c + v.z * s) * r,
        n.x,
        n.y,
        n.z,
        col.x,
        col.y,
        col.z,
        col.w,
      )
    }
  }
  b.appendVerticesInterleaved(verts)
  const idx: number[] = []
  for (let i = 0; i < segments; i++) {
    const a = base + i * 2
    // Counter-clockwise when seen from the side the normal points to (u x v = n).
    idx.push(a, a + 1, a + 2, a + 1, a + 3, a + 2)
  }
  b.appendIndices(idx)
  return base
}

// Clones a material and sets it up for additive glow without depth writes.
export function glowMaterial(source: Material): Material {
  const m = source.clone()
  m.mainPass.blendMode = BlendMode.Add
  m.mainPass.depthWrite = false
  m.mainPass.twoSided = true
  return m
}

// Creates a child object drawing the builder's mesh with the material.
export function addGlowObject(parent: SceneObject, name: string, b: MeshBuilder, material: Material): SceneObject {
  b.updateMesh()
  const o = global.scene.createSceneObject(name)
  o.setParent(parent)
  const rmv = o.createComponent("Component.RenderMeshVisual") as RenderMeshVisual
  rmv.mesh = b.getMesh()
  rmv.mainMaterial = material
  return o
}

export function scaleColor(c: vec4, k: number): vec4 {
  return new vec4(c.x * k, c.y * k, c.z * k, c.w * k)
}
