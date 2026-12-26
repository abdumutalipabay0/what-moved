---
name: what-moved
description: Checks whether a robot's camera still stands where it stood when a LeRobot dataset was recorded. Use it when a trained policy (ACT, SmolVLA, pi0, diffusion) worked before and fails now, when an evaluation is worse than expected, before training on a dataset with standing cameras, or when somebody asks whether a camera was moved, bumped or swapped.
---

# Before you blame the policy, look whether the camera moved

A policy learns one view of the table. A camera that was pushed by a few pixels, or two cameras that changed their numbers, look like a bad policy. No log says so. This tool compares the pictures.

## Run it

Needs Node 22 or newer and Chrome. Nothing is installed, nothing is uploaded.

```bash
node what-moved.mjs OWNER/DATASET                       # did a camera move inside the recording?
node what-moved.mjs OWNER/DATASET OWNER/EVAL_DATASET    # does the camera stand where it stood?
node what-moved.mjs ~/.cache/huggingface/lerobot/OWNER/DATASET ./eval_run    # folders on this computer
```

Add `--json` for the numbers and `--picture out.png` for the page as a picture. It takes between some seconds and two minutes. If Chrome is in an unusual place, set `CHROME` to its program file.

| Exit code | Meaning |
|---|---|
| 0 | nothing moved |
| 1 | something moved, or perhaps moved (`doubt: true`) |
| 2 | could not look: no such recording, a recording that was never closed, no standing camera, one short episode only, no camera in common, no Chrome. Also: nothing moved, but some episodes are not clear (`unsure`) or could not be read (`missing`) |

With two recordings the code is about the second one only. It gives up after 10 minutes. A private recording has no login here: give its folder.

## Read the answer

`answer.head` is one sentence. For each camera in `cameras`:

* `state`: `still`, `moved`, `crept` (moved slowly), `rides` (on the arm, left out), `blank` (too few edges), `restless` (another view in almost every episode), `unread`.
* `places`: which episodes were filmed from which place, and how far each place is from the first one, in pixels of a picture 640 wide.
* `during`: episodes in which the camera was moved while they were running. They show two places and are in none of `places`.
* `unsure`: episodes that nobody can place from the pictures: too dark, too much covered, or they begin and end with different views. They are not counted. Never call them "still": name them, and ask the person to look.
* `today`: `still`, `moved`, `lost` (another view), `swapped` (two cameras have changed places), with `px`.
* `doubt: true`: perhaps a big thing on the table was moved and not the camera, or only the last episode shows it. Ask the person to look.
* `text` also names single episodes that show another view and were not counted. Pass this on.
* A camera that is `rides` was not checked. If it is loose, this tool does not see it.

## What to do with it

1. **`swapped`**: exchange the two camera numbers in the robot's settings. Train nothing.
2. **`today` is `moved` or `lost`**: do not retrain yet. Ask the person to open the page (`index.html`), choose "The camera, live", and turn the camera until it fits. Then evaluate again.
3. **Moved inside the recording**: the dataset holds more than one view. To train on one place only, leave the other episodes out, and also those in `during`, in `unsure`, and the single ones that `text` names: `--dataset.exclude_episodes="[8, 9, 10, 11]"` for `lerobot-train` (LeRobot 0.7 or newer) or `--dataset.episodes="[0, 1, 2]"` with the ones to keep. This is a choice, not a repair: whether it makes the policy better was not measured. Say what you leave out and why, and which of them are only unsure. Do not delete anything without asking.
4. **`still`**: the place of the standing cameras is probably not the reason. Look at the light, the objects, the gripper, the zero of the joints, the order of the cameras in the settings, the policy itself.

## Do not say too much

* A moved camera is not proof that this is why the policy fails. Say "the camera moved by N px", not "this is the cause". Putting it back and evaluating again is the proof.
* Under 2.5 px it says "still", and between 2.5 and 5 px it can miss a move.
* If a line looks wrong, take `--picture` and look at the two pictures.
* If the person knows that a camera sits on the arm, ignore its line.
