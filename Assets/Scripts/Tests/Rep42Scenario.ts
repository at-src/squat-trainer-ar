import {Scenario} from "Leaf.lspkg/Scenarios/scenario/Scenario"
import {expect} from "Leaf.lspkg/Utils/common/Expect"
import {sleep} from "Leaf.lspkg/Utils/common/Utils"
import {SquatSim, textOf} from "./SquatLeafHelpers"

// Criterion 1: a 42 cm drop and return counts rep 1 and shows about 42 cm.
@component
export class Rep42Scenario extends Scenario {
  async run(): Promise<void> {
    await sleep(1500)
    const sim = new SquatSim()
    try {
      sim.calibrate()
      sim.rep(42)
      const reps = sim.main.tracker.reps
      print("[criterion-1] reps=" + reps.length + " depth=" + reps[0].depthCm.toFixed(1) + " count='" + textOf("RepCountText") + "' depth='" + textOf("LastDepthText") + "' green=" + sim.main.barIsGreen)
      expect(reps.length).toBe(1)
      expect(reps[0].depthCm).toBeCloseTo(42, 0)
      expect(textOf("RepCountText")).toBe("Rep 1")
      expect(textOf("LastDepthText").includes("42 cm")).toBe(true)
      expect(sim.main.barIsGreen).toBe(true)
    } finally {
      sim.release()
    }
  }
}
