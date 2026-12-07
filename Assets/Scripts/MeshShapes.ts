// Builds simple box and sphere meshes at runtime with MeshBuilder.

function newBuilder(): MeshBuilder {
  const builder = new MeshBuilder([
    {name: "position", components: 3},
    {name: "normal", components: 3, normalized: true},
    {name: "texture0", components: 2},
  ])
  builder.topology = MeshTopology.Triangles
  builder.indexType = MeshIndexType.UInt16
  return builder
}

// Returns a box mesh centered on the origin with the given size in cm.
export function buildBox(sizeX: number, sizeY: number, sizeZ: number): RenderMesh {
  const b = newBuilder()
  const hx = sizeX / 2
  const hy = sizeY / 2
  const hz = sizeZ / 2
  const faces: {n: number[]; u: number[]; v: number[]}[] = [
    {n: [0, 0, 1], u: [1, 0, 0], v: [0, 1, 0]},
    {n: [0, 0, -1], u: [-1, 0, 0], v: [0, 1, 0]},
    {n: [1, 0, 0], u: [0, 0, -1], v: [0, 1, 0]},
    {n: [-1, 0, 0], u: [0, 0, 1], v: [0, 1, 0]},
    {n: [0, 1, 0], u: [1, 0, 0], v: [0, 0, -1]},
    {n: [0, -1, 0], u: [1, 0, 0], v: [0, 0, 1]},
  ]
  const half = [hx, hy, hz]
  let base = 0
  for (const f of faces) {
    const corners = [
      [-1, -1],
      [1, -1],
      [1, 1],
      [-1, 1],
    ]
    for (const c of corners) {
      const p = [0, 1, 2].map((i) => (f.n[i] + f.u[i] * c[0] + f.v[i] * c[1]) * half[i])
      b.appendVerticesInterleaved([p[0], p[1], p[2], f.n[0], f.n[1], f.n[2], (c[0] + 1) / 2, (c[1] + 1) / 2])
    }
    b.appendIndices([base, base + 1, base + 2, base, base + 2, base + 3])
    base += 4
  }
  b.updateMesh()
  return b.getMesh()
}

// Returns a UV sphere mesh centered on the origin with the given radius in cm.
export function buildSphere(radius: number, rings: number = 12, segments: number = 18): RenderMesh {
  const b = newBuilder()
  for (let r = 0; r <= rings; r++) {
    const phi = (Math.PI * r) / rings
    for (let s = 0; s <= segments; s++) {
      const theta = (2 * Math.PI * s) / segments
      const nx = Math.sin(phi) * Math.cos(theta)
      const ny = Math.cos(phi)
      const nz = Math.sin(phi) * Math.sin(theta)
      b.appendVerticesInterleaved([nx * radius, ny * radius, nz * radius, nx, ny, nz, s / segments, r / rings])
    }
  }
  const row = segments + 1
  for (let r = 0; r < rings; r++) {
    for (let s = 0; s < segments; s++) {
      const a = r * row + s
      const c = a + row
      b.appendIndices([a, a + 1, c, a + 1, c + 1, c])
    }
  }
  b.updateMesh()
  return b.getMesh()
}

// Creates a child object with a mesh visual and a cloned, tinted copy of the material.
export function addMeshObject(
  parent: SceneObject,
  name: string,
  mesh: RenderMesh,
  material: Material,
  color: vec4,
): {obj: SceneObject; visual: RenderMeshVisual; material: Material} {
  const obj = global.scene.createSceneObject(name)
  obj.setParent(parent)
  const visual = obj.createComponent("Component.RenderMeshVisual") as RenderMeshVisual
  visual.mesh = mesh
  const mat = material.clone()
  mat.mainPass.baseColor = color
  visual.mainMaterial = mat
  return {obj, visual, material: mat}
}
