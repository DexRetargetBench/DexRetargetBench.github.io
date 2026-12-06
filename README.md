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
| `index.html` | Page structure and its fixed text: the case for a common benchmark (with the table of how existing methods were evaluated), the design, how it works, open challenges and getting started |
| `assets/css/style.css` | Styles; the light and dark palettes are the two token blocks at the top |
| `assets/js/tasks.js` | Datasets, the 50 tasks (id, attributes, duration) and the media switches |
| `assets/js/leaderboard.js` | Leaderboard data: one comparison group per table, its entries and their results |
| `assets/js/main.js` | Theme toggle, suite figures counted from `tasks.js`, human/robot comparison, leaderboard and its metric definitions, task gallery and viewer |
| `assets/js/media.js` | Generated list of the clips present in `assets/media/` |
| `tools/sync_media.py` | Copies rendered clips into `assets/media/` and regenerates `media.js` |
| `tools/sync_leaderboard.py` | Rewrites `leaderboard.js` from `h2r-bench export-leaderboard` files; method names, links and who evaluated them are in `tools/leaderboard.json` |
| `assets/img/logos/` | Affiliation seals shown under the title (UC Berkeley, Tsinghua, Stanford) |
| `assets/fonts/` | Self-hosted Source Serif 4, IBM Plex Sans and IBM Plex Mono (SIL OFL 1.1) |

## Adding videos

The page draws a placeholder for every clip that is not in `assets/js/media.js`. Clips are 16:9
H.264 files, each with two stills of the same name: `.jpg`, the poster shown on the task cards, and
`.start.jpg`, the first frame, which the comparison shows in both panes until a pair plays:

```text
assets/media/human/<dataset>/<sequence id>.mp4   all 50 tasks
assets/media/robot/<dataset>/<sequence id>.mp4   the tasks in `comparison`
```

`<dataset>` is `arctic`, `oakink2`, `taco`, `hot3d` or `dexterhand`; `<sequence id>` is the id in
`assets/js/tasks.js`, unchanged. Copy them in and regenerate `media.js` in one step:

```bash
python3 tools/sync_media.py human /path/to/human-demo/videos
```

The source directory holds `<dataset>--<sequence id>.mp4`, `.jpg` and `.start.jpg`, as written by the
maintainers' render tools. The comparison at the top shows the tasks listed
in `comparison` in `assets/js/tasks.js`, one slide each, in that order.

A robot clip is rendered from an evaluated rollout in the human clip's own scene: same camera, same frame count, frame `i` of both
at the same task time. The page relies on that and plays the pair as one video.

```bash
python3 tools/sync_media.py robot /path/to/robot-rollout/videos
```

Clips that have a scrub bar (the comparison and the task viewer) are fetched whole and played from
memory, so seeking also works on servers without byte-range support, such as `python3 -m http.server`.
