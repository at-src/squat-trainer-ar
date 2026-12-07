import {Scenario} from "Leaf.lspkg/Scenarios/scenario/Scenario"
import {expect} from "Leaf.lspkg/Utils/common/Expect"
import {findSceneObjectByName, nextFrame, sleep} from "Leaf.lspkg/Utils/common/Utils"
import {SquatSim} from "./SquatLeafHelpers"

// Criterion 5: the ghost beside the user replays the last rep.
@component
export class GhostReplayScenario extends Scenario {
  async run(): Promise<void> {
    await sleep(500)
    const sim = new SquatSim()
    try {
      sim.calibrate()
      if (sim.main.ghostMode !== "last") sim.main.toggleGhost()
      sim.rep(42, 1, 1)
      const figure = findSceneObjectByName("GhostFigure")
      const ghost = findSceneObjectByName("Ghost")
      let maxDrop = 0
      let maxFigureDrop = 0
      let sawZero = false
      const start = getTime()
      while (getTime() - start < 4) {
        await nextFrame()
        maxDrop = Math.max(maxDrop, sim.main.ghostDropCm)
        maxFigureDrop = Math.max(maxFigureDrop, -figure.getTransform().getLocalPosition().y)
        if (maxDrop > 30 && sim.main.ghostDropCm < 1) sawZero = true
      }
      const g = ghost.getTransform().getWorldPosition()
      const side = Math.sqrt((g.x - sim.base.x) * (g.x - sim.base.x) + (g.z - sim.base.z) * (g.z - sim.base.z))
      print("[criterion-5] ghost max drop=" + maxDrop.toFixed(1) + " figure max drop=" + maxFigureDrop.toFixed(1) + " returned=" + sawZero + " side distance=" + side.toFixed(1) + " enabled=" + ghost.enabled)
      expect(ghost.enabled).toBe(true)
      expect(Math.abs(maxDrop - 42) < 2).toBe(true)
      expect(Math.abs(maxFigureDrop - 42) < 2).toBe(true)
      expect(sawZero).toBe(true)
      expect(Math.abs(side - 80) < 1).toBe(true)

      sim.main.toggleGhost()
      let idealMax = 0
      const start2 = getTime()
      while (getTime() - start2 < 5) {
        await nextFrame()
        idealMax = Math.max(idealMax, sim.main.ghostDropCm)
      }
      print("[criterion-5] ideal ghost max drop=" + idealMax.toFixed(1) + " target=" + sim.main.tracker.targetCm)
      expect(Math.abs(idealMax - sim.main.tracker.targetCm) < 2).toBe(true)
      sim.main.toggleGhost()
    } finally {
      sim.release()
    }
  }
}
