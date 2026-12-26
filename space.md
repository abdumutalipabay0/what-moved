# A note: this page as a static Hugging Face Space

Nothing of this has been done yet. It is what a Space would need.

**Files.** Two: `index.html` from this repository, as it is, and a `README.md` that begins with this head:

```yaml
---
title: What moved?
sdk: static
app_file: index.html
pinned: false
license: mit
short_description: Does the camera stand where it stood when you recorded?
colorFrom: gray
colorTo: gray
datasets:
  - lerobot/svla_so101_pickplace
tags:
  - lerobot
  - robotics
---
```

The Hub also knows a field `emoji` for the small picture of the Space. It is left out here; whether the Hub accepts that was not tried.

**What was checked in the documentation and at another static Space (26 December 2026)**

* A static Space is served without a machine and is free for everyone.
* It is served over https, and the frame around it passes the camera on (`allow="... camera; ..."`) and allows downloads. So the live camera and "Save this picture" should work.
* The part of the address after `#` reaches the page when it is opened. The page tells the frame about a new result (`postMessage` with `hash`), so the address in the browser is the link to the result.
* "Copy a link" gives the direct address of the page (`https://OWNER-NAME.static.hf.space/index.html#...`), which works too.

**To try after making it:** open `#example`, then `#lerobot/svla_so101_pickplace`, then the live camera.
