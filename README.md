# Squat Trainer

A squat depth and rep coach for Snap Spectacles. It reads head height from the glasses and turns it into a target line fixed in your room, a hologram ghost that squats with you, and a depth score for every rep.

![Squat Trainer in Lens Studio Preview](docs/images/frame3.png)

## What it does

- **Calibrate:** stand tall for 2 seconds; the lens records your standing height.
- **Target line:** fixed in the room at your target depth (40 cm by default). Pinch and drag to change it.
- **Per rep:** count, depth in cm, a grade (PERFECT / GREAT / GOOD / TOO SHALLOW) and a streak.
- **Live cues:** GO LOWER, GOOD NOW STAND, STAND FULLY, KEEP YOUR CHEST UP (lean flag), SLOW DOWN, DEPTH DROPPING (a rep below 80% of the first three).
- **Ghost:** a hologram figure beside the line, driven by your current rep. Last mode shows your previous depth, Ideal mode shows the target.
- **Summary:** depth per rep chart, the rep where depth dropped, set time, best streak, average depth, session best.
- **Wall sit and lunges:** the wall sit timer stops if you rise more than 5 cm; lunges count left and right.
- No audio.

| | |
|---|---|
| ![](docs/images/frame1.png) | ![](docs/images/frame2.png) |
| ![](docs/images/frame5.png) | ![](docs/images/frame7.png) |

## Design brief

The plan, done criteria and rules are in [`devpost/design-brief.md`](devpost/design-brief.md).

## Run it

1. Open `SpecsTrainer.esproj` in Lens Studio 5.23 with the Spectacles target.
2. Press Play in the Preview panel (Interactive Preview).
3. Pinch an exercise, stand still to calibrate, then use Q and E to move the camera down and up as a squat. Right-drag to look around, click to pinch.

## Tests

LEAF scenarios cover every done criterion. All 12 pass in Lens Studio Preview:
42 cm rep, 28 cm shallow rep, drag target, depth-drop chart, ghost replay, ghost sync, lean flag, auto end set, button reach, ghost in view, wall sit stops on rise, lunge left and right counts.

## Honest limit

It measures head height, not knee angle. Squat Trainer is a depth and rep tracker, not a form or injury check. It has been tested in Lens Studio Preview.

## Built with

Lens Studio 5.23, Spectacles, TypeScript, Spectacles Interaction Kit, LEAF, CLAD, Lens Studio MCP.

## License

MIT, see [LICENSE](LICENSE).
