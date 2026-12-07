import {Scenario} from "Leaf.lspkg/Scenarios/scenario/Scenario"
import {expect} from "Leaf.lspkg/Utils/common/Expect"
import {nextFrame, sleep} from "Leaf.lspkg/Utils/common/Utils"
import {DefaultLeafInteractor} from "Leaf.lspkg/Interactors/interactor/DefaultLeafInteractor"
import {findInteractableByName} from "Leaf.lspkg/Interactors/InteractableUtils"
import {SquatSim, textOf} from "./SquatLeafHelpers"

// Criterion 3: dragging the bar changes the target depth shown in cm.
@component
export class DragBarScenario extends Scenario {
  async run(): Promise<void> {
    await sleep(500)
    const sim = new SquatSim()
    const interactor = new DefaultLeafInteractor()
    try {
      sim.calibrate()
      await nextFrame()
      const before = sim.main.tracker.targetCm
      const beforeText = textOf("TargetText")
      const bar = findInteractableByName("TargetBar")
      if (!bar) throw new Error("TargetBar interactable not found")
      await interactor.drag(bar, new vec3(0, -2, 0), 1000)
      await sleep(300)
      const after = sim.main.tracker.targetCm
      const afterText = textOf("TargetText")
      print("[criterion-3] target " + before + " -> " + after + " text '" + beforeText + "' -> '" + afterText + "'")
      expect(after > before).toBe(true)
      expect(after <= 80).toBe(true)
      expect(afterText.includes(Math.round(after) + " cm")).toBe(true)
      expect(afterText).not.toBe(beforeText)
    } finally {
      sim.release()
    }
  }
}
