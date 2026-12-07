import {Scenario} from "Leaf.lspkg/Scenarios/scenario/Scenario"
import {expect} from "Leaf.lspkg/Utils/common/Expect"
import {findSceneObjectByName, sleep} from "Leaf.lspkg/Utils/common/Utils"
import {SquatSim} from "./SquatLeafHelpers"

// Extra rule check: 8 seconds of standing still after a rep ends the set by itself.
@component
export class AutoEndSetScenario extends Scenario {
  async run(): Promise<void> {
    await sleep(500)
    const sim = new SquatSim()
    try {
      sim.calibrate()
      sim.rep(42)
      sim.hold(7.5)
      const phaseBefore = sim.main.tracker.phase
      sim.hold(0.7)
      print("[auto-end] after 7.5 s=" + phaseBefore + " after 8.2 s=" + sim.main.tracker.phase)
      expect(phaseBefore).toBe("standing")
      expect(sim.main.tracker.phase).toBe("ended")
      expect(findSceneObjectByName("SummaryChart").enabled).toBe(true)
    } finally {
      sim.release()
    }
  }
}
