import {Scenario} from "Leaf.lspkg/Scenarios/scenario/Scenario"
import {expect} from "Leaf.lspkg/Utils/common/Expect"
import {sleep} from "Leaf.lspkg/Utils/common/Utils"
import {SquatSim} from "./SquatLeafHelpers"

interface SyncResult {
  ghostHalf: number
  ghostBottom: number
  userHalf: number
  userBottom: number
  standAgainS: number
}

// The ghost goes down together with the user: sampled 0.5 s into the descent and at the bottom, both the user
// and the ghost are below standing and getting deeper; the ghost stands again within 3 s after the user stands.
// Checked in last mode (replaying the previous rep) and in ideal mode.
@component
export class GhostSyncScenario extends Scenario {
  async run(): Promise<void> {
    await sleep(500)
    const sim = new SquatSim()
    try {
      sim.calibrate()
      if (sim.main.ghostMode !== "last") sim.main.toggleGhost()
      // Rep 1 (no previous rep, so the ghost uses the target), reps 2-5 plain, rep 6 checked again.
      const first = this.syncRep(sim, 42, 1, 1)
      this.report("last rep1", first)
      for (let i = 0; i < 4; i++) {
        sim.rep(42, 1, 1)
        sim.hold(0.4)
      }
      const last = this.syncRep(sim, 42, 1, 1)
      this.report("last rep6", last)
      sim.main.toggleGhost()
      sim.hold(0.5)
      const ideal = this.syncRep(sim, 40, 1.5, 1.2)
      this.report("ideal", ideal)
      sim.main.toggleGhost()
      // Rep 6 has a 42 cm previous rep, so the phase-locked ghost matches the user exactly.
      // Rep 1 has no previous rep, so the ghost follows the user but stops at the target depth.
      expect(Math.abs(last.ghostHalf - last.userHalf) < 1).toBe(true)
      expect(Math.abs(last.ghostBottom - last.userBottom) < 1).toBe(true)
      expect(Math.abs(first.ghostHalf - first.userHalf) < 1).toBe(true)
      expect(Math.abs(first.ghostBottom - Math.min(first.userBottom, sim.main.tracker.targetCm)) < 1).toBe(true)
      for (const r of [first, last, ideal]) {
        expect(r.userHalf > 0).toBe(true)
        expect(r.userBottom > r.userHalf).toBe(true)
        expect(r.ghostHalf > 0).toBe(true)
        expect(r.ghostBottom > r.ghostHalf).toBe(true)
        expect(r.standAgainS >= 0 && r.standAgainS <= 3).toBe(true)
      }
    } finally {
      sim.release()
    }
  }

  // Runs one rep down to depthCm over downS and back up over upS, sampling the user and the ghost.
  private syncRep(sim: SquatSim, depthCm: number, downS: number, upS: number): SyncResult {
    const r: SyncResult = {ghostHalf: -1, ghostBottom: -1, userHalf: -1, userBottom: -1, standAgainS: -1}
    const down = Math.round(downS / sim.step)
    const half = Math.round(0.5 / sim.step)
    for (let i = 1; i <= down; i++) {
      sim.t += sim.step
      sim.feed((depthCm * i) / down, 0)
      if (i === half) {
        r.userHalf = sim.main.tracker.currentDropCm
        r.ghostHalf = sim.main.ghostDropCm
      }
    }
    r.userBottom = sim.main.tracker.currentDropCm
    r.ghostBottom = sim.main.ghostDropCm
    const up = Math.round(upS / sim.step)
    for (let i = 1; i <= up; i++) {
      sim.t += sim.step
      sim.feed(depthCm * (1 - i / up), 0)
    }
    const standT = sim.t
    for (let i = 0; i < 80; i++) {
      if (sim.main.ghostDropCm < 0.01) {
        r.standAgainS = sim.t - standT
        break
      }
      sim.t += sim.step
      sim.feed(0, 0)
    }
    return r
  }

  private report(mode: string, r: SyncResult): void {
    print("[ghost-sync] mode=" + mode + " user@0.5s=" + r.userHalf.toFixed(1) + " ghost@0.5s=" + r.ghostHalf.toFixed(1) + " user@bottom=" + r.userBottom.toFixed(1) + " ghost@bottom=" + r.ghostBottom.toFixed(1) + " ghostStandsAfter=" + r.standAgainS.toFixed(2) + "s")
  }
}
