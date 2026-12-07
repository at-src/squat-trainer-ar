import {Scenario} from "Leaf.lspkg/Scenarios/scenario/Scenario"
import {expect} from "Leaf.lspkg/Utils/common/Expect"
import {findSceneObjectByName, nextFrame, sleep} from "Leaf.lspkg/Utils/common/Utils"
import {SquatSim, textOf} from "./SquatLeafHelpers"

// Wall sit: the hold timer runs while the head is below the line, keeps running on a small rise,
// and stops for good when the head rises more than 5 cm above its lowest point.
@component
export class WallSitScenario extends Scenario {
  async run(): Promise<void> {
    await sleep(500)
    const sim = new SquatSim()
    try {
      sim.main.selectExercise("wallsit")
      sim.calibrate()
      const target = sim.main.tracker.targetCm
      // Sink to 45 cm over 1 s, then hold 3 s.
      for (let i = 1; i <= 20; i++) {
        sim.t += sim.step
        sim.feed((45 * i) / 20, 0)
      }
      sim.hold(3, 45)
      const afterHold = sim.main.wallSit.holdSeconds
      // Rise 3 cm (still below the line): the timer keeps running.
      sim.hold(1, 42)
      const afterSmallRise = sim.main.wallSit.holdSeconds
      const phaseSmall = sim.main.wallSit.phase
      // Rise 7 cm above the lowest point: the hold ends and the timer stops.
      sim.hold(0.2, 38)
      const stopped = sim.main.wallSit.holdSeconds
      sim.hold(2, 38)
      const later = sim.main.wallSit.holdSeconds
      await nextFrame()
      const summaryOn = findSceneObjectByName("SummaryChart").enabled
      const stat = textOf("StatValue0")
      print("[wallsit] target=" + target + " afterHold=" + afterHold.toFixed(2) + " afterSmallRise=" + afterSmallRise.toFixed(2) + " phaseSmall=" + phaseSmall + " stopped=" + stopped.toFixed(2) + " later=" + later.toFixed(2) + " phase=" + sim.main.wallSit.phase + " summary=" + summaryOn + " holdStat='" + stat + "'")
      expect(Math.abs(afterHold - 3) < 0.3).toBe(true)
      expect(phaseSmall).toBe("holding")
      expect(afterSmallRise > afterHold + 0.8).toBe(true)
      expect(sim.main.wallSit.phase).toBe("done")
      expect(Math.abs(later - stopped) < 0.001).toBe(true)
      expect(stopped < afterSmallRise + 0.3).toBe(true)
      expect(summaryOn).toBe(true)
      expect(stat.length > 0).toBe(true)
    } finally {
      sim.release()
    }
  }
}
