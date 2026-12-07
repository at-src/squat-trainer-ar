import {findSceneObjectByName} from "Leaf.lspkg/Utils/common/Utils"
import {SquatTrainerMain} from "../SquatTrainerMain"

// Feeds exact head samples into the trainer on a simulated clock.
export class SquatSim {
  readonly main: SquatTrainerMain
  readonly base: vec3
  t = 0
  readonly step = 0.05

  constructor() {
    const root = findSceneObjectByName("SquatTrainer")
    if (!root) throw new Error("SquatTrainer object not found")
    this.main = root.getComponent(SquatTrainerMain.getTypeName()) as SquatTrainerMain
    if (!this.main) throw new Error("SquatTrainerMain component not found")
    this.main.setSimulated(true)
    const head = findSceneObjectByName("Camera Object")
    this.base = head ? head.getTransform().getWorldPosition() : new vec3(0, 160, 0)
  }

  // Starts a set, stands still at the base height until calibration completes, then waits out the 3-2-1-GO countdown.
  calibrate(): void {
    this.t = 0
    this.main.startSet()
    this.hold(2.3)
    if (this.main.tracker.phase !== "standing") throw new Error("Calibration did not finish, phase " + this.main.tracker.phase)
    // Intro card (3 s) and 3-2-1-GO countdown.
    for (let i = 0; i < 200 && !this.main.isSetRunning; i++) this.hold(this.step)
    if (this.main.isCountingDown || !this.main.isSetRunning) throw new Error("Countdown did not finish")
  }

  // Holds the head at the base position for the given seconds.
  hold(seconds: number, dropCm: number = 0, forwardCm: number = 0): void {
    const n = Math.round(seconds / this.step)
    for (let i = 0; i < n; i++) {
      this.t += this.step
      this.feed(dropCm, forwardCm)
    }
  }

  // Runs one rep: down to depthCm over downS, then back up over upS.
  // forwardCm moves the head toward -Z while going down and back while coming up.
  // onSample runs after every sample.
  rep(depthCm: number, downS: number = 1, upS: number = 1, forwardCm: number = 0, onSample?: () => void): void {
    const down = Math.round(downS / this.step)
    const up = Math.round(upS / this.step)
    for (let i = 1; i <= down; i++) {
      this.t += this.step
      const k = i / down
      this.feed(depthCm * k, forwardCm * k)
      if (onSample) onSample()
    }
    for (let i = 1; i <= up; i++) {
      this.t += this.step
      const k = 1 - i / up
      this.feed(depthCm * k, forwardCm * k)
      if (onSample) onSample()
    }
    this.t += this.step
    this.feed(0, 0)
    if (onSample) onSample()
  }

  feed(dropCm: number, forwardCm: number): void {
    this.main.feedSample(this.t, new vec3(this.base.x, this.base.y - dropCm, this.base.z - forwardCm))
  }

  // Returns live head input to the camera and starts a fresh squat set.
  release(): void {
    if (this.main.exercise !== "squat") this.main.selectExercise("squat")
    this.main.setTargetDepth(40)
    this.main.setSimulated(false)
    this.main.startSet()
  }
}

// Text of a Text object, lower-cased (the UI shows labels in caps).
export function textOf(name: string): string {
  const o = findSceneObjectByName(name)
  if (!o) throw new Error("Text object not found: " + name)
  return (o.getComponent("Component.Text") as Text).text.toLowerCase()
}
