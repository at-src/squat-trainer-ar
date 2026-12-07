import {Scenario} from "Leaf.lspkg/Scenarios/scenario/Scenario"
import {expect} from "Leaf.lspkg/Utils/common/Expect"
import {nextFrame, sleep} from "Leaf.lspkg/Utils/common/Utils"
import {DefaultLeafInteractor} from "Leaf.lspkg/Interactors/interactor/DefaultLeafInteractor"
import {findInteractableByName} from "Leaf.lspkg/Interactors/InteractableUtils"
import {SquatSim, textOf} from "./SquatLeafHelpers"

// Lunges: pinch LEFT, do 2 reps, pinch RIGHT, do 3 reps; the left and right counts are 2 and 3.
@component
export class LungeScenario extends Scenario {
  async run(): Promise<void> {
    await sleep(500)
    const sim = new SquatSim()
    const interactor = new DefaultLeafInteractor()
    try {
      sim.main.selectExercise("lunge")
      sim.calibrate()
      await nextFrame()
      const left = findInteractableByName("LungeLeftButton")
      const right = findInteractableByName("LungeRightButton")
      if (!left || !right) throw new Error("Lunge side buttons not found")
      const depth = sim.main.tracker.targetCm + 4
      await interactor.trigger(left)
      await sleep(200)
      for (let i = 0; i < 2; i++) {
        sim.rep(depth)
        sim.hold(0.4)
      }
      await interactor.trigger(right)
      await sleep(200)
      for (let i = 0; i < 3; i++) {
        sim.rep(depth)
        sim.hold(0.4)
      }
      await nextFrame()
      const counts = textOf("LungeCountsText")
      print("[lunge] left=" + sim.main.lunge.left + " right=" + sim.main.lunge.right + " counts='" + counts + "' reps='" + textOf("RepCountText") + "'")
      expect(sim.main.lunge.left).toBe(2)
      expect(sim.main.lunge.right).toBe(3)
      expect(counts.includes("l 2")).toBe(true)
      expect(counts.includes("r 3")).toBe(true)
      expect(textOf("RepCountText")).toBe("5")
    } finally {
      sim.release()
    }
  }
}
