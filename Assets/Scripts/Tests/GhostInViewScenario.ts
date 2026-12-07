import {Scenario} from "Leaf.lspkg/Scenarios/scenario/Scenario"
import {expect} from "Leaf.lspkg/Utils/common/Expect"
import {findSceneObjectByName, nextFrame, sleep} from "Leaf.lspkg/Utils/common/Utils"
import {SquatSim} from "./SquatLeafHelpers"

// Projects a world point into the camera view as seen from an eye lowered by eyeDropCm (same orientation).
// Returns screen coordinates in 0..1 with (0, 0) at the top left.
function project(cam: Camera, p: vec3, eyeDropCm: number): vec2 {
  return cam.worldSpaceToScreenSpace(p.add(new vec3(0, eyeDropCm, 0)))
}
// Ghost bounds are inside the camera view while looking straight ahead, both standing and at the bottom of a 42 cm squat,
// with the ghost standing and with the ghost at full depth. The bar, HUD panel, buttons and gauge are checked the same way.
@component
export class GhostInViewScenario extends Scenario {
  async run(): Promise<void> {
    await sleep(500)
    const sim = new SquatSim()
    try {
      sim.calibrate()
      await nextFrame()
      const camObj = findSceneObjectByName("Camera Object")
      const cam = camObj.getComponent("Component.Camera") as Camera
      print("[ghost-in-view] camera fov=" + cam.fov.toFixed(3) + " aspect=" + cam.aspect.toFixed(3))
      // Keep a small margin from every edge of the camera frame.
      const marginX = 0.02
      const marginTop = 0.03
      const marginBottom = 0.02
      let worst = ""
      let allInside = true
      for (const eyeDrop of [0, 42]) {
        for (const ghostDrop of [0, 42]) {
          sim.main.ghostFigure.setDepth(ghostDrop)
          let minX = 9
          let maxX = -9
          let minY = 9
          let maxY = -9
          for (const p of sim.main.ghostFigure.worldPoints()) {
            const s = project(cam, p, eyeDrop)
            minX = Math.min(minX, s.x)
            maxX = Math.max(maxX, s.x)
            minY = Math.min(minY, s.y)
            maxY = Math.max(maxY, s.y)
          }
          const inside = minX >= marginX && maxX <= 1 - marginX && minY >= marginTop && maxY <= 1 - marginBottom
          print("[ghost-in-view] eyeDrop=" + eyeDrop + " ghostDrop=" + ghostDrop + " x=[" + minX.toFixed(2) + "," + maxX.toFixed(2) + "] y=[" + minY.toFixed(2) + "," + maxY.toFixed(2) + "] inside=" + inside)
          if (!inside) {
            allInside = false
            worst = "eyeDrop " + eyeDrop + " ghostDrop " + ghostDrop
          }
        }
      }
      // Bar, HUD panel, buttons and gauge: corners of each rectangle at both eye heights.
      const rects: {name: string; w: number; h: number}[] = [
        {name: "TargetBar", w: sim.main.barWidthCm, h: sim.main.barThicknessCm},
        {name: "HudBackPlate", w: 40, h: 17},
        {name: "ButtonsBackPlate", w: 42, h: 6.4},
        {name: "GaugeTrack", w: 3, h: 34},
      ]
      for (const eyeDrop of [0, 42]) {
        for (const r of rects) {
          const so = findSceneObjectByName(r.name)
          const t = so.getTransform()
          const s = t.getWorldScale().x
          const c0 = t.getWorldPosition()
          const rx = t.right.uniformScale((r.w / 2) * s)
          const uy = t.up.uniformScale((r.h / 2) * s)
          let ok = true
          let ys = ""
          for (const p of [c0.add(rx).add(uy), c0.add(rx).sub(uy), c0.sub(rx).add(uy), c0.sub(rx).sub(uy)]) {
            const q = project(cam, p, eyeDrop)
            ys += " (" + q.x.toFixed(2) + "," + q.y.toFixed(2) + ")"
            if (q.x < marginX || q.x > 1 - marginX || q.y < marginTop || q.y > 1 - marginBottom) ok = false
          }
          print("[ui-in-view] eyeDrop=" + eyeDrop + " " + r.name + ys + " inside=" + ok)
          if (!ok) {
            allInside = false
            worst = r.name + " at eyeDrop " + eyeDrop
          }
        }
      }
      if (!allInside) print("[ghost-in-view] outside at " + worst)
      expect(allInside).toBe(true)
    } finally {
      sim.release()
    }
  }
}
