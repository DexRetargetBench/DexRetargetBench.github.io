#!/usr/bin/env python3
"""Rewrite assets/js/leaderboard.js from leaderboard exports of frozen result releases.

    python3 tools/sync_leaderboard.py [--keep-existing] release-a.json [release-b.json ...]

Each export is written by `h2r-bench export-leaderboard <frozen release> --output release-a.json` and holds one
group per evaluation mode, and for a suite with a train/test split one per mode and split. `--keep-existing` keeps
the groups of the current page data that the given exports do not replace (exports made on other machines need not
be at hand); without it the page data holds exactly the given exports. What a release does not record is in tools/leaderboard.json:

    {"robots": {"<robot name>": "label shown on the page"}, "robots_zh": {"<robot name>": "Chinese label"},
     "methods": {"<method identity>": {
         "name": "Display name", "links": {"paper": "https://...", "code": "https://..."},
         "kind": "Per-task RL", "contributor": {"name": "Bench Team", "role": "authors" | "bench-team" | "community"},
         "tier": "self" | "bench" | "reproduced", "evaluated": "YYYY-MM-DD", "data_public": true,
         "hardware": "1x L40S", "submission": "https://github.com/DexRetargetBench/h2r-bench/issues/..."}}}

Every method of an export needs an entry there; links, hardware and submission may be left out (without hardware,
the page shows the GPUs the build records name). `tier` is how far the maintainers verified the entry
(docs/evaluation/leaderboard.md of h2r-bench): self-evaluated, bench-evaluated or training-reproduced.
`data_public: false` marks a submission whose package is not public yet. `submission` links the submission issue,
shown as the entry's details. `contributor` is who integrated, trained and submitted the entry: the method's authors
(its official entry), the bench maintainers (shown as "Bench Team") or anyone else; entries of one method by different
contributors are listed side by side under different method identities. Entries an export marks unranked (missing
cases) are listed after the others.
"""

import argparse
import json
from pathlib import Path

SITE = Path(__file__).resolve().parent.parent
TARGET = SITE / "assets/js/leaderboard.js"
METADATA = SITE / "tools/leaderboard.json"
FORMATS = ("h2r-leaderboard-v1", "h2r-leaderboard-v2")
BACKENDS = {"mujoco": "MuJoCo", "mjwarp": "MJWarp"}
DISPLAY = ("name", "links", "kind", "contributor", "tier", "evaluated", "data_public", "hardware", "submission")
ROLES = ("authors", "bench-team", "community")
TIERS = ("self", "bench", "reproduced")


def main():
    parser = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    parser.add_argument("--keep-existing", action="store_true",
                        help="Keep the current page groups that the given exports do not replace, as they are")
    parser.add_argument("exports", type=Path, nargs="+")
    args = parser.parse_args()
    metadata = json.loads(METADATA.read_text())
    groups, ids = [], set()
    for path in args.exports:
        export = json.loads(path.read_text())
        if export.get("format") not in FORMATS:
            raise SystemExit(f"{path} is not a leaderboard export ({', '.join(FORMATS)})")
        robot = export["robot"]
        if robot not in metadata["robots"]:
            raise SystemExit(f"Robot {robot} has no label in {METADATA.name}")
        for group in export["groups"]:
            split = group.get("split")
            identity = "-".join(filter(None, (export["suite"]["version"], split, group["condition"], export["backend"])))
            if identity in ids:
                raise SystemExit(f"Two exports hold the group {identity}")
            ids.add(identity)
            entries = []
            for entry in group["entries"]:
                info = metadata["methods"].get(entry["method"])
                if info is None:
                    raise SystemExit(f"Method {entry['method']} has no entry in {METADATA.name}")
                if info.get("tier") not in TIERS:
                    raise SystemExit(f"Method {entry['method']}: tier must be one of {', '.join(TIERS)}")
                if not isinstance(info.get("data_public", True), bool):
                    raise SystemExit(f"Method {entry['method']}: data_public is true or false")
                contributor = info.get("contributor")
                if (not isinstance(contributor, dict) or contributor.get("role") not in ROLES
                        or not isinstance(contributor.get("name"), str) or not contributor["name"]):
                    raise SystemExit(f"Method {entry['method']}: contributor needs a name and a role "
                                     f"({', '.join(ROLES)})")
                entries.append({**{k: info[k] for k in DISPLAY if k in info}, "method": entry["method"],
                                "training_seed": entry["training_seed"], "results": entry["results"],
                                "build": entry["build"], "n_cases": entry["n_cases"],
                                "ranked": entry.get("ranked", True)})
            groups.append({"id": identity, "suite": export["suite"]["version"], "suite_id": export["suite"]["suite_id"],
                           "robot": robot, "robot_label": metadata["robots"][robot],
                           **({"robot_label_zh": metadata["robots_zh"][robot]} if robot in metadata.get("robots_zh", {})
                              else {}),
                           "condition": group["condition"], **({"split": split} if split else {}),
                           "backend": BACKENDS.get(export["backend"], export["backend"]), "seeds": export["seeds"],
                           "n_cases": group.get("n_cases", export.get("n_cases")),
                           "protocol_id": group["protocol_id"], "release": export["release"],
                           "frozen": export["frozen"][:10], "entries": entries})
    if args.keep_existing and TARGET.is_file():
        text = TARGET.read_text()
        current = json.loads(text[text.index("=") + 1:].strip().rstrip(";"))["groups"]
        kept = [group for group in current if group["id"] not in ids]
        groups = kept + groups
        print(f"kept {len(kept)} existing groups: {', '.join(g['id'] for g in kept) or 'none'}")
    TARGET.write_text("/* Generated by tools/sync_leaderboard.py from frozen result releases; do not edit. */\n"
                      f"window.DRB_LEADERBOARD = {json.dumps({'groups': groups}, indent=1, ensure_ascii=False)};\n")
    print(f"{TARGET.relative_to(SITE)}: {len(groups)} groups, {sum(len(g['entries']) for g in groups)} entries")


if __name__ == "__main__":
    main()
