import {Scenario} from "Leaf.lspkg/Scenarios/scenario/Scenario"
import {expect} from "Leaf.lspkg/Utils/common/Expect"
import {findSceneObjectByName, nextFrame, sleep} from "Leaf.lspkg/Utils/common/Utils"
import {SquatSim} from "./SquatLeafHelpers"

// Criterion 5: the ghost beside the line replays the last rep in step with the user's next rep,
// then stands again; in ideal mode it goes down to the target depth.
@component
export class GhostReplayScenario extends Scenario {
  async run(): Promise<void> {
    await sleep(500)
    const sim = new SquatSim()
    try {
      sim.calibrate()
      if (sim.main.ghostMode !== "last") sim.main.toggleGhost()
      sim.rep(42, 1, 1)
      sim.hold(0.5)
      const ghost = findSceneObjectByName("Ghost")
      // Next rep: the ghost follows the user's progress, scaled to rep 1's depth.
      let maxDrop = 0
      let maxFigureDrop = 0
      sim.rep(42, 1, 1, 0, () => {
        maxDrop = Math.max(maxDrop, sim.main.ghostDropCm)
        maxFigureDrop = Math.max(maxFigureDrop, sim.main.ghostStandingHipY - sim.main.ghostHipY)
      })
      let sawZero = false
      for (let i = 0; i < 60 && !sawZero; i++) {
        sim.hold(0.05)
        if (sim.main.ghostDropCm < 0.01) sawZero = true
      }
      await nextFrame()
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
      sim.rep(40, 1.5, 1.2, 0, () => {
        idealMax = Math.max(idealMax, sim.main.ghostDropCm)
      })
      print("[criterion-5] ideal ghost max drop=" + idealMax.toFixed(1) + " target=" + sim.main.tracker.targetCm)
      expect(Math.abs(idealMax - sim.main.tracker.targetCm) < 2).toBe(true)
      sim.main.toggleGhost()
    } finally {
      sim.release()
    }
  }
}
