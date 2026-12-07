import {Scenario} from "Leaf.lspkg/Scenarios/scenario/Scenario"
import {expect} from "Leaf.lspkg/Utils/common/Expect"
import {findSceneObjectByName, findSceneObjectsByName, nextFrame, sleep} from "Leaf.lspkg/Utils/common/Utils"
import {DefaultLeafInteractor} from "Leaf.lspkg/Interactors/interactor/DefaultLeafInteractor"
import {findInteractableByName} from "Leaf.lspkg/Interactors/InteractableUtils"
import {SquatSim, textOf} from "./SquatLeafHelpers"

// Criterion 4: End set shows a chart with each rep's depth and "depth dropped at rep N".
@component
export class DepthDropChartScenario extends Scenario {
  async run(): Promise<void> {
    await sleep(500)
    const sim = new SquatSim()
    const interactor = new DefaultLeafInteractor()
    try {
      sim.calibrate()
      for (let i = 0; i < 9; i++) {
        sim.rep(42)
        sim.hold(0.5)
      }
      for (let i = 0; i < 3; i++) {
        sim.rep(30)
        sim.hold(0.5)
      }
      await nextFrame()
      const endButton = findInteractableByName("EndSetButton")
      if (!endButton) throw new Error("EndSetButton interactable not found")
      await interactor.trigger(endButton)
      await sleep(300)
      const summary = textOf("ChartSummaryText")
      const bars = findSceneObjectsByName("ChartBar10")
      let values = ""
      for (let i = 1; i <= 12; i++) values += textOf("ChartValue" + i) + " "
      print("[criterion-4] phase=" + sim.main.tracker.phase + " summary='" + summary + "' values=" + values)
      expect(sim.main.tracker.phase).toBe("ended")
      expect(findSceneObjectByName("SummaryChart").enabled).toBe(true)
      expect(summary.toLowerCase().includes("depth dropped at rep 10")).toBe(true)
      expect(bars.length).toBe(1)
      expect(textOf("ChartValue1")).toBe("42")
      expect(textOf("ChartValue10")).toBe("30")
      expect(findSceneObjectsByName("ChartBar13").length).toBe(0)
    } finally {
      sim.release()
    }
  }
}
