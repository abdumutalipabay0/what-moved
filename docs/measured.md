# What was measured, and the limits

26 and 27 December 2026. All distances are pixels of a picture 640 wide. Public recordings were read as single pictures into the memory of a browser; none are stored here, and only recordings of the LeRobot team are named.

**Rendered recordings, where the truth is known** (`node test/run.mjs`, no net needed)

| | True | Found |
|---|---|---|
| Slip between two episodes | after episode 7, 12.3 px | after episode 7, 12.3 px |
| Slip inside one long run | at 1:00 min, 21.5 px | at 1:00 min, 21.5 px |
| Today's run against the recording | 17.2 px | 17.2 px |
| Two cameras changed over | yes | yes |
| Made-up pictures: moved while episode 5 was running (60 px) and after episode 7 (110 px from the start) | episodes 0 to 4, 6 to 7, 8 to 11 | the same, episode 5 in no place |
| Made-up pictures: episode 3 nearly dark | cannot be placed | "not sure about episode 3" |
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

**A second check, made to break it**

Moves of our own were laid over the pictures of 8 recordings of the LeRobot team (in the memory of the browser), at a random episode, 2.6 to 40 px, a shift with sometimes a turn or a zoom. In one of the 8 (`lerobot/koch_pick_place_5_lego`) the cameras were really moved about ten times. It is counted apart. The other 7 have 11 cameras, and each was tried twice. The second column is the version repaired on 27 December (see below):

| Question | 26 December | 27 December |
|---|---|---|
| Moves between two episodes, 5 px and more | 24 of 24 found, at the exact episode | 25 of 25 |
| The same, 2.6 to 5 px | 18 of 20 found, 2 called "stood still" (2.7 and 4.1 px) | 19 of 19, these two among them |
| Today's run was moved | 22 of 22 right | 22 of 22 |
| How exact | half within 0.1 px, nine of ten within 0.8 px, 1.8 px at worst | half within 0.1 px, nine of ten within 0.6 px, 4.6 px at worst (a camera whose picture shakes by up to 2.4 px by itself) |
| Two cameras changed over | 8 of 8 | 8 of 8 |
| Nothing moved: the other camera (48), only the light changed (22), the recording cut at a random end (110, then 220) | 0 of 180 called "moved" | 0 of 290, and none "not sure" |
| Moved before the last episode | at first 0 of 11. After a repair 10 of 11 get "may have moved", 1 is only named in the text | 21 of 22 are said, 1 is only named in the text |
| The recording with about ten real moves | the moves are seen, but how many it counts changes with the crop of the picture (9 to 12) | tried once: 8 or 9 for one camera with four episodes "not sure", "looks different in almost every episode" for the other |

These moves are flat: near and far things shift alike, which is easier than reality. In 11 rendered recordings with depth (camera slid 8 to 20 mm, turned 0.4 degrees, rolled, another zoom, one bump, a move before the last episode; or only the mat, the boxes or the lamp changed) all 11 answers were right.

**Repaired on 27 December: episodes that were put to the wrong place without a word**

When a camera is pushed while an episode is running, the middle picture of this episode is a mixture of two views. It fitted a little to the old place and well to the new one, so it became a bridge: the episodes after it were counted as "stood still". Unclear episodes (dark, covered) were counted as "stood still" too. Now such an episode has no place, a loose match does not win against a clear one, and what stays unclear is named ("not sure about episode 5") and left out of the list.

The old and the new version were given the same pictures:

| Question | Result |
|---|---|
| 11 recordings of the LeRobot team, 19 cameras | 16 answers are the same. In `koch_pick_place_5_lego` two more real moves are found and four episodes are "not sure". In `aloha_static_towel` three episodes are "not sure" |
| 59 of the 60 recordings of 60 owners (one has lost files) | 52 answers are the same. All 7 others were checked by eye, and the new answer is the better one or as good. No camera that stood still is now called "moved" |
| Of these 7: the camera had moved, and the old version said "stood still" | 2. Now one gets "may have moved", the other "not sure" from the right episode on |
| Recordings of the 59 in which the answer is "not sure" about some episodes | 4 |
| 9 pairs of recording and evaluation run, 15 cameras | the same answer for today's run in 14. In the last one a mat that fills the picture was pushed about: 4.7 px off instead of 3.3. Both versions wrongly call that recording itself "moved" |

**One single picture, as the live camera gives it**

There is no middle value here, so the arm and the hand are in the picture. This part is weaker.

| Question | Result |
|---|---|
| 13 recordings, 5 px and more | 73 of 83 found, 7 "cannot tell", 3 called "same" |
| 7 recordings of the LeRobot team, 5 px and more | 149 of 168 found, 17 "cannot tell", 2 called "same" although 13 px off |
| Nothing moved | 1 of 26 and 3 of 66 called "moved" (by less than 3 px in the 3) |

So do not trust one "it fits": look at the ghost, and move the arm out of the picture.

**Cameras on the arm: before and after the joint readings were used**

Two of the three wrong answers above were cameras on the arm that passed for standing ones. The rule with the joints was made with 6 rendered and 27 real cameras, then left as it was and tried on 10 recordings of the LeRobot team that it had not seen (28 cameras; "on the arm" means that the name says wrist or hand).

| | Before | After |
|---|---|---|
| The two known wrong ones | 0 of 2 named | 2 of 2 named |
| Unseen: cameras on the arm that are named so | 12 of 13 | 13 of 13 |
| Unseen: standing cameras wrongly called "on the arm" | 0 of 15 | 0 of 15 (the closest had 75 % where the limit is 78 %) |
| Rendered: gripper camera called `top` over an empty, slightly uneven table | passed as "stood still" | named |
| Rendered: the same over a perfectly even white table | passed as "stood still" | still passes |

**How common is it?** In 12 of the 60 recordings (20 %, 95 % range 12 to 32 %) a camera moved by 5 px or more while the owner was recording. In 25 of 38 public pairs of recording and evaluation run (66 %, range 50 to 79 %) at least one camera did not stand where it stood in the recording, by 5 px or more; in 2 of the 38 the two cameras were swapped. The pairs were matched by name (`X` and `eval_X`), one per owner, so some owners may have changed the setup on purpose. The 60 were counted before the repair of 27 December, which brought up at least one more among them: take the 20 % as a lower limit.

**Time and data.** LeRobot's SO-101 example (50 episodes, two cameras): 5.3 MB, 20 to 50 seconds in 10 of 11 runs and 116 seconds in one, on a home connection. The live comparison with the same recording begins after about 7 seconds and 1.5 MB (measured once). A very large recording (3,200 episodes) once cost 174 MB, most of it tables of contents.

**Browsers.** Chrome 159 on a Mac: everything. The engine of Safari on macOS 27 (`node test/webkit.mjs`): the example and LeRobot's recording work; the camera could not be tried there. Firefox was not tested. LeRobot stores films as AV1. Chrome opens them on this computer. Safari needs a newer Apple chip for AV1; the page says so when a film cannot be opened. The live camera needs https or localhost.

## Limits

1. **A moved camera is not proof that this is why the policy fails.** Whether a given shift breaks a given policy was not measured here. Put the camera back and evaluate again; that is the proof.
2. Under 2.5 px it says "stood still". From 2.5 to 5 px it misses some.
3. An episode that alone shows another view is named in the text and has an open dot, but it is not counted. An episode that nobody can place has a question mark. Both are left out of the list of episodes to keep. A move before the last episode is only a "may have moved".
4. If a board, a mat or a laptop fills most of the picture and is pushed, that can look like a moved camera. The page says "perhaps" where it can tell. Once it could not. In `lerobot/aloha_static_towel` a roll of paper fills the picture, and the lower camera is wrongly said to be "set up anew".
5. Moves over about 50 px in plain scenes are seen, but the amount can be wrong by tens of pixels.
6. A gripper camera over a perfectly even table can still pass for a standing one (see the table above).
7. The joint readings are only used where they cost less than about 3 MB. In very large recordings the older rule decides alone.
8. "It fits" is not exact on the table: in one of ten rendered tries the desk was still 9 px or more off, because turning and sliding look alike. The advice to slide the camera works only if near and far things are both in view.
9. The live part was tested with a film or a rendered picture in place of a camera, never with a real camera at a real robot.
10. Simulations with random cameras and cameras on a head are named and refused.
11. Some public recordings cannot be read: files missing on the hub, formats before 2.0, recordings that were never closed (the list of episodes has no end; LeRobot cannot open them either).

## What leaves your computer

Read in Chrome's own network log, 26 December 2026. With the example and with a folder the page asks nobody. With a name it asks `huggingface.co` and its film store `hf.co` for the files of that recording. These are GET requests without any content. The picture of the live camera is not sent. The camera stops when you close the view, go back to the start page or change the address, also if you leave while the browser is still asking for permission.

The command line tool starts your Chrome without a window. Chrome itself then makes about five short calls to Google, as it always does; they do not contain the name of the recording.
