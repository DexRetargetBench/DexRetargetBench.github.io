# DexRetargetBench.github.io

Project page for [DexRetargetBench](https://dexretargetbench.github.io); the benchmark code is
[DexRetargetBench/h2r-bench](https://github.com/DexRetargetBench/h2r-bench). Plain HTML, CSS and
JavaScript; no build step.

```bash
python3 -m http.server 8000   # then open http://localhost:8000
```

## Layout

| Path | Content |
| --- | --- |
| `index.html` | Page structure and its fixed text: the case for a common benchmark (with the table of how existing methods were evaluated), getting started and how it works |
| `assets/css/style.css` | Styles; the light and dark palettes are the two token blocks at the top |
| `assets/js/tasks.js` | Task sets: their datasets and tasks (id, attributes, duration), or examples and totals for a large set; the comparison and the media switches |
| `assets/js/leaderboard.js` | Leaderboard data: one comparison group per table, its entries and their results |
| `assets/js/news.js` | News under the overview, newest first; the page shows the latest three |
| `assets/js/main.js` | Theme toggle, human/robot comparison, leaderboard and its metric definitions, task set tabs, task gallery and viewer (3D or video) |
| `assets/js/scene3d.js` | The task viewer's 3D playback: real-time rendering lit like the videos, path tracing once the view rests |
| `assets/js/media.js` | Generated list of the clips and 3D scenes present in `assets/media/` |
| `assets/vendor/` | three.js r187, three-gpu-pathtracer 0.0.28 and three-mesh-bvh 0.9.18 (MIT), loaded only when a task opens in 3D |
| `tools/sync_media.py` | Copies rendered clips and 3D scenes into `assets/media/` and regenerates `media.js` |
| `tools/web3d_preview.html` | Development page: one 3D scene at a fixed size and frame, for comparing with the rendered video |
| `tools/sync_leaderboard.py` | Rewrites `leaderboard.js` from `h2r-bench export-leaderboard` files; method names, links and who evaluated them are in `tools/leaderboard.json` |
| `assets/img/logos/` | Affiliation seals shown under the title (UC Berkeley, Tsinghua, Stanford) |
| `assets/fonts/` | Self-hosted Source Serif 4, IBM Plex Sans and IBM Plex Mono (SIL OFL 1.1) |

## Adding videos

The page draws a placeholder for every clip that is not in `assets/js/media.js`. Clips are H.264
files, each with two stills of the same name: `.jpg`, the poster shown on the task cards, and
`.start.jpg`, the first frame, which the comparison shows in a card until the pair plays:

```text
assets/media/human/<dataset>/<sequence id>.mp4           every task in tasks.js, 16:9 (task cards and viewer)
assets/media/compare/human/<dataset>/<sequence id>.mp4   the tasks in `comparison`, square
assets/media/compare/robot/<dataset>/<sequence id>.mp4   their robot rollouts, square
```

`<dataset>` is a dataset key of `assets/js/tasks.js` (`arctic`, `oakink2`, `taco`, `hot3d`, `dexterhand`,
`dexcanvas`, `hrdexdb`); `<sequence id>` is the id there, unchanged. Copy them in and regenerate `media.js` in one step:

```bash
python3 tools/sync_media.py human /path/to/human-demo/videos
python3 tools/sync_media.py compare/human /path/to/square/human-demo/videos
python3 tools/sync_media.py compare/robot /path/to/square/robot-rollout/videos
```

The source directory holds `<dataset>--<sequence id>.mp4`, `.jpg` and `.start.jpg`, as written by the
maintainers' render tools. The comparison at the top shows the tasks listed
in `comparison` in `assets/js/tasks.js`, one card each (square human clip left, robot clip right), in
that order: a coverflow with the current pair in the middle and its neighbours angled at the sides.
When a pair finishes, the next one comes forward; its clips are fetched while the current pair plays.

A robot clip is rendered from an evaluated rollout in the human clip's own scene: same camera, same
frame count, frame `i` of both at the same task time. The page relies on that and plays the pair as
one video. The square clips are rendered at 1080×1080 with the close camera refitted to that frame.

Clips that have a scrub bar (the comparison and the task viewer) are fetched whole and played from
memory, so seeking also works on servers without byte-range support, such as `python3 -m http.server`.

## 3D scenes

The task viewer opens a task in 3D when its scene is in `assets/js/media.js`, and plays the video
otherwise; visitors can switch between the two, and both keep the same position. Scenes are exported
from the same scene files as the human videos by `website/web3d_export.py` in
[DexRetargetBench/media](https://github.com/DexRetargetBench/media), which also bakes Blender's AgX view
transform into a lookup table (`website/agx_lut.py`). Copy the whole export directory in:

```bash
python3 tools/sync_media.py web3d /path/to/web3d
```

```text
assets/media/web3d/<dataset>/<sequence id>/   scene.json, data.bin.gz and JPEG textures, per task
assets/media/web3d/mano.*                     the hand subdivision every scene shares
assets/media/web3d/agx-base-srgb-33.bin.gz    Blender's AgX, as a 33^3 table
```

The real-time picture uses the videos' lights in Blender's units and Blender's AgX; once the view has
rested for 0.6 s, a path tracer refines it towards the video (not on touch devices). To compare a scene
with its video frame, open `tools/web3d_preview.html?scene=<dataset>--<sequence id>&frame=<n>`.
