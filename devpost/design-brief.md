---
status: approved
---

# Design brief: Squat Trainer (default name, you did not name the Lens)

<!-- Filled in by plan-lens from the learner's interview. Use the learner's words. Mark any value they didn't choose as (default). -->

## The one spatial moment
I'm standing in my room doing squats. A glowing bar floats in front of me, fixed in the room at the depth I'm aiming for. I squat down toward it and it lights up green when I reach it. The rep count and that rep's depth sit next to it. A see-through ghost beside me replays my last rep, or an ideal rep, so I can match it. After the set, a chart in the air shows each rep's depth and the rep where my depth dropped, for example "reps 1 to 9 hit 42 cm, from rep 10 you stopped at 30 cm".

Squats are the one spatial moment and the whole core build. No audio.

## Why it belongs on glasses
- Uses: draws in the world (the target bar is fixed in the room at a real depth), leaves your body free (hands free, eyes up). It also reads one real input, the head position from the glasses.
- Why it's better than the phone or laptop version: with a phone I'd have to prop it up and look down at a screen mid-rep.

## Product or overlay
- Type: product: the trainer is the experience.
- What the real version would sense: head position (height) from the glasses. Nothing has to be recognized.
- Stand-in for the preview: moving the preview camera down and up (Q/E) stands in for a squat. No recognition stand-in needed.
- Honest limit: it measures head movement, not knee angle. It is a depth and rep tracker, not a form or injury check. Leaning forward also lowers the head, so a big forward head shift is flagged as a lean.

## Where things live
- Where the user is looking during the main task: at the target bar, about 1.2 m ahead, with eyes up.
- Target bar: about 1.2 m in front of where I stood at the start, at my standing height minus the target depth (about waist height for a typical target; dragging it there is fine). Fixed in the room.
- Rep count and last-depth text: just above the bar.
- Ghost: about 0.8 m to my side. Kept there for now; I will check in the preview whether it reads well and adjust the distance then.
- Summary chart: about 1.5 m ahead at chest height, after the set.
- Buttons (Start / Recalibrate, Ghost, End set): low in front of me, below the bar.
- Start prompt: "Stand tall for 2 seconds", then a short confirmation. Position (default): in front of the user at about 1.2 m, a little below eye level.
- Target depth when the Lens starts: 40 cm (default).
- Text size, bar size and chart size: not decided (default: text readable at 1.2 m, light colors on no dark backgrounds, bar about 60 cm wide and 4 cm thick).

## Hands and input
- Set target depth: pinch and drag the bar up or down. It shows the target in cm while I drag.
- Start / Recalibrate: pinch button.
- Ghost: pinch button to choose Last rep or Ideal.
- End set: pinch button. End set also triggers by itself after 8 seconds of standing still.
- Targets are big and highlight when aimed at.
- Voice: none planned. No audio.

## When things show
- Calibration prompt: shows at the start ("Stand tall for 2 seconds"), then a short confirmation, then hides.
- Bar, rep count, last depth, ghost: show during reps. Nothing else shows during reps.
- Summary chart: shows only after End set, goes away when I start a new set.
- If something needs attention out of view: none. No audio, and everything is meant to sit in front of me, except the ghost, which is checked in the preview (see Risks).

## Done criteria
Each one can be checked in Lens Studio's preview. LEAF tests feed exact head-height numbers to check the counts and depths. The preview demo shows the flow working with the Q/E camera moves.
1. After calibration, moving the preview camera down 42 cm and back up counts rep 1 and shows about 42 cm.
2. A 28 cm rep shows "too shallow" (it still counts as a rep but is marked shallow) and the bar does not turn green.
3. Dragging the bar changes the target depth shown in cm.
4. End set shows a chart with each rep's depth and "depth dropped at rep N" when depth fades.
5. The ghost replays my last rep beside me.
6. Moving the preview camera forward 40 cm during a rep shows "leaning".

## Rules the build needs (from you, or default)
- Too shallow: a too-shallow rep still counts but is marked shallow.
- Depth dropped: flagged when a rep is below 80 percent of the average of reps 1 to 3.
- Auto End set: 8 seconds of standing still.
- Rep detection (default): a rep starts when the head drops more than 10 cm below the calibrated standing height and ends when it comes back within 5 cm of it. Depth is the deepest drop in that rep.
- Green (default): the bar turns green when the rep's depth reaches the target depth. Shallow means below the target depth.
- Lean (default): a forward head shift of more than 15 cm during a rep shows "leaning" (the 40 cm move in criterion 6 is well over this).
- Ideal ghost rep (default): goes down to the target depth in 2 seconds and back up in 2 seconds.
- Last-rep ghost (default): a simple see-through figure that replays the recorded head height of the last rep at real speed.

## Stretch goals (after the core is done)
Not part of the core build or the core done criteria. Build only after the squat core is done and checked.
- Lunges with a left versus right comparison. I pinch an L or R button before each side. Footprints on the floor show where to step (default: about 60 cm apart front to back).
  - Check: a lunge rep shows its depth under the L or R side.
- Wall sit hold.
  - Check: a wall sit shows a hold timer that stops when I rise more than 5 cm.
  - Hold timer (default): runs while the head stays at the held depth.
- Exercise buttons (Squat, Lunge, Wall sit) are only needed once a stretch goal is built (default).

## Out of scope
- Audio of any kind.
- Measuring knee angle or any joint. Only head position is measured.
- Saving results between sessions.
- Recording, identifying, or following other people.

## Risks and open questions
- Ghost placement (verify in the preview): the ghost 0.8 m to my side is about 34 degrees off to the side while I look at the bar 1.2 m ahead. The glasses' view is only about 32 degrees wide, so it may be out of view. Kept as decided; check in the preview whether it reads well and adjust the distance then.
- Head height is a rough proxy. It cannot see knee, hip or back form. This is a depth and rep tracker, not a form or injury check. Accuracy of real head tracking is "feel unproven".
- Preview precision: Q/E cannot give an exact 42 cm. LEAF tests feed exact head-height numbers for the counts and depths. The preview demo with Q/E shows the flow only (approximate depths). Whether LEAF can drive the preview camera is unverified.
- Lean in the preview: a forward move uses the forward camera move (WASD). Check that LEAF can feed forward head shift too.
- Comfort: pinching End set or Ghost mid-set means an arm raise, so buttons are placed low below the bar and End set also triggers itself after 8 seconds of standing still. Feel unproven.
- Auto End set after 8 seconds of standing: it may fire during a long rest between reps. Check in the preview whether 8 seconds feels right.

## Build notes for CLAD
- Build for SPECS so it runs and can be demonstrated in Lens Studio's preview. No SPECS device is available.
- Use Spectacles Interaction Kit (SIK) and UI Kit for all interactions, so they work with the mouse in Interactive Preview and with LEAF.
- Build any stand-in exactly as described above, and keep it obvious in the scene.
- Use real-world scale in centimeters. Keep content inside the user's view during the main task.
- The display is additive: black renders as transparent. Don't rely on black or very dark content to be seen; keep text light and readable from where the user stands.
- Get the basic flow working first, then add detail.
- Write LEAF scenarios for each done criterion, run them in preview, and report which pass. Say which criteria have no test.
- Don't record, identify, or follow people.

## After the build: judge it
This part is for you, after CLAD finishes.

1. **Does it work?** Ask your agent which LEAF tests passed and which done criteria have no test.
2. **Walk around it.** Open the preview in Interactive Preview. Use WASD to move, Q and E to go down and up, and right-drag (or hold Shift) to look around. Clicking acts as a pinch. Stand where a user would and look at the task.
3. **Ask the three questions.**
   - Does it use what I'm looking at?
   - Does it put something in my space, where it belongs?
   - Does it free my hands or let me keep my eyes up?
   - Would it be just as good on a phone? If so, what would make it need the glasses?
4. **Check comfort.**
   - Everything I need is in view while I do the task. Nothing sits at the edges, behind me, or stuck to my face.
   - Every control is within reach of someone standing there.
   - Text reads easily from where I stand. No dark UI disappearing.
   - Things show when needed and get out of the way.
5. **Label what you know.** Write "logic proven" next to anything the tests and preview show working, and "feel unproven" next to anything only real glasses could tell you (comfort over time, real hand tracking, real recognition).
6. **Fix with design notes, not code.** Tell your agent what to change in design terms, for example: "Move the step card 15 cm lower and next to the pan. Make the Next button twice as big. Re-run the tests." If a fix takes under a minute, like nudging a panel, do it yourself in the scene.
7. **Submit.** Record a video under 3 minutes of your Lens in the preview, public on YouTube. Make your repo public with your Lens Studio project and this `devpost/` folder. Details are on the hackathon site: https://learn-specs.devpost.com/resources
