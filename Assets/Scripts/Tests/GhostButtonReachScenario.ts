import {Scenario} from "Leaf.lspkg/Scenarios/scenario/Scenario"
import {expect} from "Leaf.lspkg/Utils/common/Expect"
import {nextFrame, sleep} from "Leaf.lspkg/Utils/common/Utils"
import {findInteractableByName} from "Leaf.lspkg/Interactors/InteractableUtils"
import {createIKInteractor} from "Leaf.lspkg/Interactors/interactor/ik/visualizer/BitmojiAvatar"
import {SquatSim} from "./SquatLeafHelpers"

// Reachability: an IK arm reaches and presses the Ghost button below the bar.
@component
export class GhostButtonReachScenario extends Scenario {
  private readonly ik = createIKInteractor()

  async run(): Promise<void> {
    await sleep(500)
    const sim = new SquatSim()
    try {
      sim.calibrate()
      await nextFrame()
      const before = sim.main.ghostMode
      const button = findInteractableByName("GhostButton")
      if (!button) throw new Error("GhostButton interactable not found")
      await this.ik.trigger(button)
      await sleep(500)
      print("[reach] ghost mode " + before + " -> " + sim.main.ghostMode)
      expect(sim.main.ghostMode).not.toBe(before)
    } finally {
      if (sim.main.ghostMode !== "last") sim.main.toggleGhost()
      sim.release()
    }
  }
}
