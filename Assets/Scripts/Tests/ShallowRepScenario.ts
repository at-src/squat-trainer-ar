import {Scenario} from "Leaf.lspkg/Scenarios/scenario/Scenario"
import {expect} from "Leaf.lspkg/Utils/common/Expect"
import {sleep} from "Leaf.lspkg/Utils/common/Utils"
import {SquatSim, textOf} from "./SquatLeafHelpers"

// Criterion 2: a 28 cm rep counts, is marked too shallow, and the bar never turns green.
@component
export class ShallowRepScenario extends Scenario {
  async run(): Promise<void> {
    await sleep(500)
    const sim = new SquatSim()
    try {
      sim.calibrate()
      let everGreen = false
      sim.rep(28, 1, 1, 0, () => {
        if (sim.main.barIsGreen) everGreen = true
      })
      const reps = sim.main.tracker.reps
      print("[criterion-2] reps=" + reps.length + " depth=" + reps[0].depthCm.toFixed(1) + " shallow=" + reps[0].shallow + " status='" + textOf("StatusText") + "' everGreen=" + everGreen)
      expect(reps.length).toBe(1)
      expect(reps[0].depthCm).toBeCloseTo(28, 0)
      expect(reps[0].shallow).toBe(true)
      expect(textOf("StatusText")).toBe("too shallow")
      expect(textOf("RepCountText")).toBe("Rep 1")
      expect(everGreen).toBe(false)
    } finally {
      sim.release()
    }
  }
}
