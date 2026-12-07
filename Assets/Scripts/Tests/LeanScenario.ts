import {Scenario} from "Leaf.lspkg/Scenarios/scenario/Scenario"
import {expect} from "Leaf.lspkg/Utils/common/Expect"
import {sleep} from "Leaf.lspkg/Utils/common/Utils"
import {SquatSim, textOf} from "./SquatLeafHelpers"

// Criterion 6: moving the head forward 40 cm during a rep shows "leaning".
@component
export class LeanScenario extends Scenario {
  async run(): Promise<void> {
    await sleep(500)
    const sim = new SquatSim()
    try {
      sim.calibrate()
      let sawLeaning = false
      sim.rep(42, 1, 1, 40, () => {
        if (textOf("StatusText") === "leaning") sawLeaning = true
      })
      const rep = sim.main.tracker.reps[0]
      print("[criterion-6] sawLeaning=" + sawLeaning + " rep.leaning=" + rep.leaning + " status after rep='" + textOf("StatusText") + "'")
      expect(sawLeaning).toBe(true)
      expect(rep.leaning).toBe(true)
      expect(textOf("StatusText").includes("leaning")).toBe(true)
    } finally {
      sim.release()
    }
  }
}
