import {appendRing, newColorBuilder} from "./GlowShapes"

// A vertex-colored mesh whose colors can be changed per range of vertices after it is built.
// Geometry is fixed; only colors are rewritten, and only when asked.
export class GlowMesh {
  readonly builder: MeshBuilder = newColorBuilder()
  private data: number[] = []
  private readonly stride = 10
  private scratch: number[] = new Array(10)

  // Appends a ring (see appendRing) and returns its vertex range.
  addRing(center: vec3, u: vec3, v: vec3, n: vec3, inner: number, outer: number, color: vec4, segments: number, start: number = 0, sweep: number = Math.PI * 2): {first: number; count: number} {
    const first = appendRing(this.builder, center, u, v, n, inner, outer, color, color, segments, start, sweep)
    const count = this.builder.getVerticesCount() - first
    for (let i = 0; i < count; i++) {
      const a = start + (sweep * Math.floor(i / 2)) / segments
      const r = i % 2 === 0 ? inner : outer
      const c = Math.cos(a)
      const s = Math.sin(a)
      this.data.push(
        center.x + (u.x * c + v.x * s) * r,
        center.y + (u.y * c + v.y * s) * r,
        center.z + (u.z * c + v.z * s) * r,
        n.x, n.y, n.z,
        color.x, color.y, color.z, color.w,
      )
    }
    return {first, count}
  }

  // Sets the color of a vertex range; call commit() afterwards.
  setColor(range: {first: number; count: number}, color: vec4): void {
    for (let i = 0; i < range.count; i++) {
      const o = (range.first + i) * this.stride
      if (this.data[o + 6] === color.x && this.data[o + 7] === color.y && this.data[o + 8] === color.z && this.data[o + 9] === color.w) continue
      this.data[o + 6] = color.x
      this.data[o + 7] = color.y
      this.data[o + 8] = color.z
      this.data[o + 9] = color.w
      for (let k = 0; k < this.stride; k++) this.scratch[k] = this.data[o + k]
      this.builder.setVertexInterleaved(range.first + i, this.scratch)
    }
  }

  commit(): void {
    this.builder.updateMesh()
  }
}
