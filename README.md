# What moved?

Your policy worked, now it does not. Does the camera still stand where it stood when you recorded?
This page compares your LeRobot recording with today, says how far the camera moved, and helps you to put it back.

![The example on the page: today's camera is turned until the lines of the two pictures meet at the seam, and the broken headline becomes whole](pictures/turn.gif)

*The desk in the film is rendered by us. Left of the seam is the recording, right of it is today.*

No reference picture saved beforehand, no marker board, no account. It is one file, `index.html`.

## Three ways to use it

**1. The page.** Open `index.html` (a double click is enough). Type the name of the recording you trained on, `user/dataset`. On the right side choose one of three:

* a run recorded today, `user/eval_dataset`: is the camera where it was? Have two cameras changed places?
* the live camera: the page reads ten episodes, opens the camera of this computer and compares at once. An arrow and a ghost of the old picture lead you back.
* nothing: did the camera move while you were recording?

A private recording works too: press "open a folder", or drop the folder on the page. LeRobot keeps recordings in `~/.cache/huggingface/lerobot`. Nothing is uploaded.

You can take away: a link (`index.html#user/dataset+user/eval_dataset`), a picture with the numbers on it, and the list of episodes to leave out, in the form that LeRobot takes ([documentation](https://huggingface.co/docs/lerobot/main/en/using_dataset_tools)).

**2. A coding agent.** Give it [SKILL.md](SKILL.md): "before you blame the policy, look whether the camera moved".

**3. The command line.** Needs Node 22 or newer and Chrome, no package.

```bash
node what-moved.mjs user/dataset
node what-moved.mjs user/dataset user/eval_dataset --json
node what-moved.mjs ./my_dataset --picture out.png
```

Exit code 0: nothing moved. 1: something moved. 2: could not look.

![The result for the example: today's camera stands 17 px off, and inside the recording it moved after episode 7](pictures/result.png)

## How it decides

When a camera moves, everything in the picture moves together. When a hand, the arm or an object moves, the rest stands still. So every small piece of edge has a vote between two stories: "nothing moved" and "all moved by the same turn, shift and zoom". Every part of the picture has the same number of votes, so one busy corner cannot decide.

From each episode seven single pictures are read, not the film. The middle value of every pixel removes the arm. A new place counts only if a later episode is seen from there too.

A camera on the arm has no place to compare. It is known by its name (`wrist`, `hand`, `grip`), by a picture that never stands still, or by the joint readings: if the picture changes nearly everywhere, nearly every time the joints move, the camera rides on the arm. You can overrule this on the page ("It stands. Check it").

![The view "Lines": outlines of the recording and of today on top of each other](pictures/lines.png)

## What was measured

26 December 2026. All distances are pixels of a picture 640 wide. Public recordings were read as single pictures into the memory of a browser; none are stored here, and only recordings of the LeRobot team are named.

**Rendered recordings, where the truth is known** (`node test/run.mjs`, no net needed)

| | True | Found |
|---|---|---|
| Slip between two episodes | after episode 7, 12.3 px | after episode 7, 12.3 px |
| Slip inside one long run | at 1:00 min, 21.5 px | at 1:00 min, 21.5 px |
| Today's run against the recording | 17.2 px | 17.2 px |
| Two cameras changed over | yes | yes |
| Live picture (a rendered one in place of a camera), somebody who does what the arrow says | 17.2 px off | "it fits" after 5 moves, 1.3 px left |

Rendered pictures are cleaner than real ones. So:

**Real pictures**

| Question | Result |
|---|---|
| 13 public recordings, not used for tuning, with a made-up and exactly known turn or shift of 5 px and more | 81 of 84 found, 3 called "same" |
| How exact was that | half within 0.3 px, 81 % within 1 px, 10 % off by more than 3 px (plain scenes, or things moved at the same time) |
| False alarms in the same test | 0 of 26 still pairs |
| 60 recordings of 60 owners, every claim of 5 px and more checked by eye | 14 claims, 12 right, 2 wrong |
| 15 pairs of recording and evaluation run, 26 answers, checked by eye | 25 right, 1 wrong |
| Putting it back: rendered desk with depth, camera turned by 1 to 6 degrees and slid by 5 to 40 mm, a clumsy simulated person, 60 tries | 59 end with "it fits", half of them after 8 moves or fewer. The desk is then off by 2.2 px (half), 9 px (one in ten), 14.6 px at worst |

**Cameras on the arm: before and after the joint readings were used**

Two of the three wrong answers above were cameras on the arm that passed for standing ones. The rule with the joints was made with 6 rendered and 27 real cameras, then left as it was and tried on 10 recordings of the LeRobot team that it had not seen (28 cameras; "on the arm" means that the name says wrist or hand).

| | Before | After |
|---|---|---|
| The two known wrong ones | 0 of 2 named | 2 of 2 named |
| Unseen: cameras on the arm that are named so | 12 of 13 | 13 of 13 |
| Unseen: standing cameras wrongly called "on the arm" | 0 of 15 | 0 of 15 (the closest had 75 % where the limit is 78 %) |
| Rendered: gripper camera called `top` over an empty, slightly uneven table | passed as "stood still" | named |
| Rendered: the same over a perfectly even white table | passed as "stood still" | still passes |

**How common is it?** In 12 of the 60 recordings (20 %, 95 % range 12 to 32 %) a camera moved by 5 px or more while the owner was recording. In 25 of 38 public pairs of recording and evaluation run (66 %, range 50 to 79 %) at least one camera did not stand where it stood in the recording, by 5 px or more; in 2 of the 38 the two cameras were swapped. The pairs were matched by name (`X` and `eval_X`), one per owner, so some owners may have changed the setup on purpose.

**Time and data.** LeRobot's SO-101 example (50 episodes, two cameras): 5.3 MB, 20 to 50 seconds in 10 of 11 runs and 116 seconds in one, on a home connection. The live comparison with the same recording begins after about 7 seconds and 1.5 MB (measured once). A very large recording (3,200 episodes) once cost 174 MB, most of it tables of contents.

**Browsers.** Chrome 159 on a Mac: everything. The engine of Safari on macOS 27 (`node test/webkit.mjs`): the example and LeRobot's recording work; the camera could not be tried there. Firefox was not tested. LeRobot stores films as AV1. Chrome opens them on this computer. Safari needs a newer Apple chip for AV1; the page says so when a film cannot be opened. The live camera needs https or localhost.

## Limits

1. **A moved camera is not proof that this is why the policy fails.** Whether a given shift breaks a given policy was not measured here. Put the camera back and evaluate again; that is the proof.
2. Under 2.5 px it says "stood still".
3. A move that lasts for one episode only is left out, and so is one in the last episode.
4. If a board, a mat or a laptop fills most of the picture and is pushed, that can look like a moved camera. The page says "perhaps" where it can tell. Once it could not.
5. Moves over about 50 px in plain scenes are seen, but the amount can be wrong by tens of pixels.
6. A gripper camera over a perfectly even table can still pass for a standing one (see the table above).
7. The joint readings are only used where they cost less than about 3 MB. In very large recordings the older rule decides alone.
8. Turning and sliding look alike. The advice to slide the camera works only if near and far things are both in view.
9. The live part was tested with a film or a rendered picture in place of a camera, never with a real camera at a real robot.
10. Simulations with random cameras and cameras on a head are named and refused.
11. Some public recordings cannot be read: files missing on the hub, formats before 2.0.

## For developers

```bash
node build.mjs        # makes index.html from src/
npm test              # all tests, about one minute, no net
node test/run.mjs --pictures out   # a picture of every state of the page
node test/webkit.mjs  # the engine of Safari, on a Mac
```

`src/look.js` decides whether two pictures were taken from the same place. `src/ride.js` asks the joints. `src/film.js` and `src/parquet.js` read single pictures and single columns out of large files. `src/scan.js` goes through a recording. `src/stage.js` is the two pictures with the seam. There are no dependencies.

The recordings in `test/recordings` and the example in the page were rendered with `test/render.py` (MuJoCo). The arm, the desk and the motion are our own.

A related tool: LeRobot pull request [4495](https://github.com/huggingface/lerobot/pull/4495) compares a camera with a reference picture that has to be saved beforehand. The [dataset visualizer](https://huggingface.co/spaces/lerobot/visualize_dataset) shows first and last pictures side by side but does not measure.

MIT.
