<div align="center">

# What moved?

**Your policy worked yesterday. Today it does not. Does the camera still stand where it stood?**

[![The example on the page: today's camera is turned until the lines of the two pictures meet, and the broken headline becomes whole](pictures/turn.gif)](https://abdumutalipabay0.github.io/what-moved/)

### [Open the page](https://abdumutalipabay0.github.io/what-moved/)

For [LeRobot](https://github.com/huggingface/lerobot) recordings. One file, no install, no account, nothing is uploaded.

</div>

A policy learns one view. When somebody bumps the camera by a few pixels, no log says so, and you search for the mistake in the policy.
**We looked at 38 public pairs of a recording and its evaluation run. In 25 of them a camera stood 5 pixels or more away from its old place, in 2 the two cameras were swapped.** ([How we counted](docs/measured.md))

Type the name of your recording, and the page tells you

- **whether the camera moved**, how far, and in which direction
- **when**: "after episode 7", or at which minute of one long run
- **whether two cameras changed places**
- **which episodes** come from which place, as a line that you can paste into LeRobot, and which ones it is not sure about
- **how to put it back**: open the camera on the page, and an arrow and a ghost of the old picture lead you to the old place

![The result: today's camera stands 17 px off, and inside the recording it moved after episode 7](pictures/result.png)

## Three ways to use it

**The page.** [Open it](https://abdumutalipabay0.github.io/what-moved/), type `user/dataset` on the left. On the right a run recorded today, the live camera of your computer, or nothing: then it checks the recording itself. A private recording works too: drop its folder on the page (LeRobot keeps them in `~/.cache/huggingface/lerobot`). A result has its own link: [LeRobot's SO-101 example](https://abdumutalipabay0.github.io/what-moved/#lerobot/svla_so101_pickplace), whose top camera moved a little after episode 9.

**Your coding agent.** Give it [SKILL.md](SKILL.md): before you blame the policy, look whether the camera moved.

```bash
npx skills add abdumutalipabay0/what-moved
```

**The command line.** Node 22 or newer and Chrome, no packages.

```bash
node what-moved.mjs user/dataset
node what-moved.mjs user/dataset user/eval_dataset --json
node what-moved.mjs ./my_dataset --picture out.png
```

Exit code 0: nothing moved. 1: something moved. 2: it could not look, or it is not sure about some episodes and names them.

## How it decides

When a camera moves, everything in the picture moves together. When a hand, the arm or an object moves, the rest stands still. So every small piece of edge has a vote between two stories: "nothing moved" and "all moved by the same turn, shift and zoom". Every part of the picture has the same number of votes, so one busy corner cannot decide.

From each episode seven single pictures are read, not the film. The middle value of every pixel removes the arm. A new place counts only if a later episode is seen from there too. If only the last episode is seen from a new place, the page says "may have moved". An episode during which the camera was moved belongs to no place. And when the pictures do not say from where an episode was filmed, the page says "not sure" and does not keep it without a word. Of recordings with more than 60 episodes, 60 are looked at, and then the ones between, until the exact episode is found.

A camera on the arm has no place to compare. It is known by its name (`wrist`, `hand`, `grip`), by a picture that never stands still, or by the joint readings: if the picture changes nearly everywhere, nearly every time the joints move, the camera rides on the arm. You can overrule this on the page ("It stands. Check it").

![The view "Lines": outlines of the recording and of today on top of each other](pictures/lines.png)

How exact it is, on real and on rendered recordings: [measured](docs/measured.md). In short: on real pictures it found 25 of 25 hidden moves of 5 pixels and more at the exact episode, and in 290 comparisons where nothing moved it never said that something did.

**Good to know.** A moved camera is a suspect, not a proof: put it back and evaluate again. Moves under 2.5 pixels count as "stood still". The live camera is the newest part: trust the ghost picture more than one single "it fits", and [tell me](https://github.com/abdumutalipabay0/what-moved/issues) how it went at your arm.

## For developers

```bash
node build.mjs        # makes index.html from src/
npm test              # all tests, about one minute, no net
node test/run.mjs --pictures out   # a picture of every state of the page
node test/webkit.mjs  # the engine of Safari, on a Mac
```

`src/look.js` decides whether two pictures were taken from the same place. `src/ride.js` asks the joints. `src/film.js` and `src/parquet.js` read single pictures and single columns out of large files. `src/scan.js` goes through a recording. `src/stage.js` is the two pictures with the seam. There are no dependencies.

The recordings in `test/recordings` and the example in the page were rendered with `test/render.py` (MuJoCo). The arm, the desk and the motion are our own.

A related tool, in review: LeRobot pull request [4495](https://github.com/huggingface/lerobot/pull/4495) compares a camera with a reference picture that has to be saved beforehand. The [dataset visualizer](https://huggingface.co/spaces/lerobot/visualize_dataset) shows first and last pictures side by side but does not measure.

MIT. By the author of [itwalks](https://github.com/abdumutalipabay0/itwalks), which teaches small robots to walk.
