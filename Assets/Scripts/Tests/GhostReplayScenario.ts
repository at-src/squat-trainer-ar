import {Scenario} from "Leaf.lspkg/Scenarios/scenario/Scenario"
import {expect} from "Leaf.lspkg/Utils/common/Expect"
import {findSceneObjectByName, nextFrame, sleep} from "Leaf.lspkg/Utils/common/Utils"
import {SquatSim} from "./SquatLeafHelpers"

// Criterion 5: the ghost beside the bar replays the last rep.
@component
export class GhostReplayScenario extends Scenario {
  async run(): Promise<void> {
    await sleep(500)
    const sim = new SquatSim()
    try {
      sim.calibrate()
      if (sim.main.ghostMode !== "last") sim.main.toggleGhost()
      sim.rep(42, 1, 1)
      const ghost = findSceneObjectByName("Ghost")
      let maxDrop = 0
      let maxFigureDrop = 0
      let sawZero = false
      const start = getTime()
      while (getTime() - start < 4) {
        await nextFrame()
        maxDrop = Math.max(maxDrop, sim.main.ghostDropCm)
        maxFigureDrop = Math.max(maxFigureDrop, sim.main.ghostStandingHipY - sim.main.ghostHipY)
        if (maxDrop > 30 && sim.main.ghostDropCm < 1) sawZero = true
      }
      const g = ghost.getTransform().getWorldPosition()
      const bar = findSceneObjectByName("TargetBar").getTransform().getWorldPosition()
      const side = Math.sqrt((g.x - bar.x) * (g.x - bar.x) + (g.z - bar.z) * (g.z - bar.z))
      print("[criterion-5] ghost max drop=" + maxDrop.toFixed(1) + " figure max drop=" + maxFigureDrop.toFixed(1) + " returned=" + sawZero + " side distance=" + side.toFixed(1) + " enabled=" + ghost.enabled)
      expect(ghost.enabled).toBe(true)
      expect(Math.abs(maxDrop - 42) < 2).toBe(true)
      expect(Math.abs(maxFigureDrop - 42) < 2).toBe(true)
      expect(sawZero).toBe(true)
      expect(Math.abs(side - (sim.main.barWidthCm / 2 + sim.main.ghostGapCm + sim.main.platformRadiusCm)) < 1).toBe(true)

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
