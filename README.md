# Squat Trainer

A squat depth and rep coach for Snap Spectacles. It reads your head height from the glasses and turns it into a target line fixed in your room, a hologram ghost that squats with you, and a depth score for every rep. Hands stay free and eyes stay up the whole set.

![Squat Trainer in Lens Studio Preview](docs/images/frame3.png)

## Why it belongs on Spectacles

When you train alone you cannot see how deep your squat goes. A mirror shows one angle, and a phone propped on the floor means looking down in the middle of a rep, which is exactly when you should keep your eyes up. Spectacles already track where your head is in the room. In a squat, head height tracks depth, so the glasses can coach depth with nothing extra to wear, hold or place.

| Spectacles capability | How Squat Trainer uses it |
|---|---|
| **6DoF head tracking (device tracking, world mode)** | The one real input. Head height is read every frame and compared with the calibrated standing height to get live depth in cm. Forward head shift during a rep is used for the lean flag. |
| **World-locked content** | The target line, panel, ghost and floor ring are placed once at calibration, relative to where you stood, and stay fixed in the room while you move. The line sits at your standing height minus the target depth, so passing it is a physical event, not a number on a screen. |
| **Hands-free input (Spectacles Interaction Kit)** | Pinch selects the exercise and presses Restart, Ghost and End set. Pinch and drag on the line sets the target depth. Buttons sit within reach of someone standing in place. The set also ends by itself after 8 s of standing still, so no arm raise is needed mid-set. |
| **Additive see-through display** | Black renders as transparent on Spectacles, so the UI is dark glass panels with thin neon strokes and light text instead of large bright fills, which wash out. No content relies on black to be seen. |
| **Narrow field of view** | Everything you need is placed in view while you look at the line, both standing and at the bottom of a squat. A LEAF scenario checks this. |
| **No audio** | All feedback is visual: grades, cues, the gauge and the ghost. |

## What it does

- **Calibrate:** pinch an exercise, then stand tall for 2 seconds while a ring fills. The lens records your standing height and places the scene in front of you.
- **Target line:** a glowing line fixed in the room at your target depth (40 cm by default). Pinch and drag to change it; the target in cm shows while you drag. It pulses when your head crosses it.
- **Depth gauge:** a vertical rail on the panel shows your head drop live, with the target notch.
- **Per rep:** rep count inside a progress ring toward a goal of 10, depth in cm, and a grade: PERFECT, GREAT, GOOD or TOO SHALLOW. A shallow rep still counts but is marked. A streak counter builds on consecutive good reps.
- **Live cues:** GO LOWER, GOOD NOW STAND, STAND FULLY, KEEP YOUR CHEST UP (a forward head shift over the lean threshold), SLOW DOWN (a descent under 0.6 s), and DEPTH DROPPING (a rep below 80% of the average of reps 1 to 3).
- **Ghost:** a hologram human figure beside the line. Its depth is computed from your progress through the current rep, so it moves in sync with you. Last mode shows the depth of your previous rep; Ideal mode shows the target depth.
- **Summary:** after End set, a chart of every rep's depth, the rep where depth dropped, grade, set time, best streak, average depth and the best for the session.
- **Wall sit:** a hold timer that runs while you stay at the line and stops if you rise more than 5 cm, compared with your best for the session.
- **Lunges:** pinch LEFT or RIGHT for the leg you use; counts per leg and a SWITCH LEGS cue.
- **Intro cards:** each exercise starts with a one-sentence how-to while the ghost demonstrates a rep.

| | |
|---|---|
| ![](docs/images/frame1.png) | ![](docs/images/frame2.png) |
| ![](docs/images/frame5.png) | ![](docs/images/frame7.png) |

## How it was planned and built

1. **Design brief first.** The Lens was planned with the plan-lens skill from the Devpost Learn skill pack. The brief sets the one spatial moment, why it belongs on glasses, where every element lives, input, when things show, the rules and the done criteria. It is in [`devpost/design-brief.md`](devpost/design-brief.md).
2. **Built with CLAD in Lens Studio 5.23** through the Lens Studio MCP, targeting Spectacles.
3. **Structure:**
   - `Assets/Scripts/RepTracker.ts`: pure rep logic (detection, depth, shallow, lean, depth drop), separate from the scene so it can be tested with exact numbers.
   - `Assets/Scripts/WorkoutLogic.ts`: wall sit and lunge logic.
   - `Assets/Scripts/SquatTrainerMain.ts`: reads head height, runs calibration and sets, places the scene, drives the ghost.
   - `Assets/Scripts/SquatTrainerUI.ts`, `NeonKit.ts`: panel, gauge, rings, grades, cues and summary.
   - `Assets/Scripts/GhostFigure.ts`: the hologram figure, built and posed in code with two-link leg IK.
   - `Assets/Scripts/FeedbackFx.ts`, `GlowMesh.ts`, `GlowShapes.ts`, `MeshShapes.ts`: code-built meshes and effects.
4. **Changes from the brief, checked in Preview:** the brief flagged that a ghost 0.8 m to the side would fall outside the field of view. Preview confirmed it, so the ghost now stands next to the line as a smaller figure, and the scene sits at 1.5 m so the panel, line, ghost and buttons all stay in view.

## Rules

- Rep starts when the head drops more than 10 cm below standing and ends within 5 cm of standing. Depth is the deepest drop in the rep.
- Green when the rep's depth reaches the target. Shallow means below the target.
- Depth dropped: a rep below 80% of the average of reps 1 to 3.
- Lean: forward head shift over the threshold during a rep.
- Auto end set: 8 s of standing still (inspector field).

## Tests

Every done criterion has a LEAF scenario that feeds exact head heights. All 12 pass in Lens Studio Preview:

| Scenario | Checks |
|---|---|
| c1-rep-42cm | a 42 cm rep counts as rep 1 and turns the line green |
| c2-shallow-28cm | a 28 cm rep is marked too shallow |
| c3-drag-bar-target | dragging the line changes the target in cm |
| c4-end-set-chart-depth-drop | the summary chart shows the rep where depth dropped |
| c5-ghost-replay | the ghost replays during the next rep |
| c6-lean-forward-40cm | a 40 cm forward shift shows the lean cue |
| extra-auto-end-set-8s | the set ends after 8 s standing |
| extra-ik-ghost-button-reach | buttons are within reach |
| ghost-in-camera-view | ghost, line, panel, buttons and gauge stay in view standing and at squat bottom |
| ghost-sync-with-user | the ghost goes down and up with the user on rep 1 and rep 6 |
| wallsit-stops-on-rise | the wall sit timer stops on a rise over 5 cm |
| lunge-left-right-counts | lunges count per leg |

## Run it

1. Open `SpecsTrainer.esproj` in Lens Studio 5.23 with the Spectacles target.
2. Press Play in the Preview panel (Interactive Preview).
3. Click an exercise (click is a pinch), stand still to calibrate, then hold the right mouse button and use Q and E to move down and up as a squat. W and S move forward and back. Click and drag the line to change the target.

## Honest limit

It measures head height, not knee angle. Squat Trainer is a depth and rep tracker, not a form or injury check. Leaning forward also lowers the head, which is why a big forward shift is flagged as a lean. It has been tested in Lens Studio Preview; comfort and tracking feel on real glasses are unproven.

## Built with

Lens Studio 5.23, Spectacles, TypeScript, Spectacles Interaction Kit, LEAF, CLAD, Lens Studio MCP.

## License

MIT, see [LICENSE](LICENSE).
