#!/usr/bin/env python3
"""Rewrite assets/js/leaderboard.js from leaderboard exports of frozen result releases.

    python3 tools/sync_leaderboard.py [--keep-existing] release-a.json [release-b.json ...]

Each export is written by `h2r-bench export-leaderboard <frozen release> --output release-a.json` and holds one
group per evaluation mode, and for a suite with a train/test split one per mode and split. An export is of one robot;
each robot of a suite version has its own groups. Each entry has its own
release (one per method and update), so an export usually holds one method. `--keep-existing` merges the exports into
the current page data entry by entry: a method an export holds replaces the page's entry of that method in the same
group, and every other entry and group stays as it is (exports made on other machines need not be at hand). A group
is merged only when its suite, robot, protocol, seeds and case count are the page's. Without it the page data holds
exactly the given exports. What a release does not record is in tools/leaderboard.json:

    {"robots": {"<robot name>": "label shown on the page"}, "robots_zh": {"<robot name>": "Chinese label"},
     "methods": {"<method identity>": {
         "name": "Display name", "links": {"project": "https://...", "paper": "https://...", "code": "https://..."},
         "kind": "Per-task RL", "contributor": {"name": "Bench Team", "role": "authors" | "bench-team" | "community"},
         "tier": "self" | "bench" | "reproduced", "evaluated": "YYYY-MM-DD", "data_public": true,
         "timing_note": "The controller used one GPU.", "timing_note_zh": "...",
         "hardware": "1x L40S", "submission": "https://github.com/DexRetargetBench/h2r-bench/issues/...",
         "suites": {"<suite version>": {"evaluated": "...", "submission": "..."}}}}}

Every method of an export needs an entry there; links, hardware and submission may be left out (without hardware,
the page shows the GPUs the build records name). The method's name links to its project page, or to the paper without
one. `tier` is how far the maintainers verified the entry
(docs/evaluation/leaderboard.md of h2r-bench): self-evaluated, bench-evaluated or training-reproduced.
`data_public: false` marks a submission whose package is not public yet. `submission` links the submission issue,
shown as the entry's details. `contributor` is who integrated, trained and submitted the entry: the method's authors
(its official entry), the bench maintainers (shown as "Bench Team") or anyone else; entries of one method by different
contributors are listed side by side under different method identities. Entries an export marks unranked (missing
cases) are listed after the others. `suites` overrides these fields for the entry of one suite version, e.g. the
submission issue and date of a method submitted to several sets.
"""

import argparse
import json
from pathlib import Path

SITE = Path(__file__).resolve().parent.parent
TARGET = SITE / "assets/js/leaderboard.js"
METADATA = SITE / "tools/leaderboard.json"
FORMATS = ("h2r-leaderboard-v1", "h2r-leaderboard-v2")
BACKENDS = {"mujoco": "MuJoCo", "mjwarp": "MJWarp"}
DISPLAY = ("name", "links", "kind", "contributor", "tier", "evaluated", "data_public", "hardware", "submission",
           "timing_note", "timing_note_zh")
ROLES = ("authors", "bench-team", "community")
TIERS = ("self", "bench", "reproduced")
# What the entries of one group must share to be listed in one table.
SAME = ("suite", "suite_id", "robot", "condition", "split", "backend", "seeds", "n_cases", "protocol_id")


def identity(group):
    """What tells the tables of the page apart; written as the group's id."""
    return "-".join(filter(None, (group["suite"], group["robot"], group.get("split"), group["condition"],
                                  group["backend"].lower())))


def with_entry_releases(group):
    """A group whose entries each name their release; page data written before entries did names it per group."""
    release, frozen = group.pop("release", None), group.pop("frozen", None)
    entries = [{**entry, **({"release": release} if release and "release" not in entry else {}),
                **({"frozen": frozen} if frozen and "frozen" not in entry else {})} for entry in group["entries"]]
    return {**group, "id": identity(group), "entries": entries}


def merged(current, new):
    """The page group `current` with the entries of `new`: a method of `new` replaces the same method's entry."""
    differing = [key for key in SAME if current.get(key) != new.get(key)]
    if differing:
        raise SystemExit(f"Group {new['id']}: the export differs from the page in {', '.join(differing)}; "
                         "entries of one table need the same suite, robot, protocol, seeds and cases")
    methods = {entry["method"] for entry in new["entries"]}
    kept = [entry for entry in current["entries"] if entry["method"] not in methods]
    replaced = sorted(methods & {entry["method"] for entry in current["entries"]})
    print(f"{new['id']}: kept {len(kept)} entries, replaced {', '.join(replaced) or 'none'}, "
          f"added {', '.join(sorted(methods - set(replaced))) or 'none'}")
    # Keep updated methods in place so ties retain their order on the page.
    order = {entry["method"]: i for i, entry in enumerate(current["entries"])}
    entries = sorted(kept + new["entries"], key=lambda e: order.get(e["method"], len(current["entries"])))
    return {**new, "entries": entries}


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
            entries = []
            for entry in group["entries"]:
                info = metadata["methods"].get(entry["method"])
                if info is None:
                    raise SystemExit(f"Method {entry['method']} has no entry in {METADATA.name}")
                info = {**info, **info.get("suites", {}).get(export["suite"]["version"], {})}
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
                                **({"online": entry["online"]} if "online" in entry else {}),
                                "build": entry["build"], "n_cases": entry["n_cases"],
                                "ranked": entry.get("ranked", True), "release": export["release"],
                                "frozen": export["frozen"][:10]})
            groups.append({"id": None, "suite": export["suite"]["version"], "suite_id": export["suite"]["suite_id"],
                           "robot": robot, "robot_label": metadata["robots"][robot],
                           **({"robot_label_zh": metadata["robots_zh"][robot]} if robot in metadata.get("robots_zh", {})
                              else {}),
                           "condition": group["condition"], **({"split": split} if split else {}),
                           "backend": BACKENDS.get(export["backend"], export["backend"]), "seeds": export["seeds"],
                           "n_cases": group.get("n_cases", export.get("n_cases")),
                           "protocol_id": group["protocol_id"], "entries": entries})
            groups[-1]["id"] = identity(groups[-1])
            if groups[-1]["id"] in ids:
                raise SystemExit(f"Two exports hold the group {groups[-1]['id']}")
            ids.add(groups[-1]["id"])
    if args.keep_existing and TARGET.is_file():
        text = TARGET.read_text()
        current = [with_entry_releases(g) for g in json.loads(text[text.index("=") + 1:].strip().rstrip(";"))["groups"]]
        given = {group["id"]: group for group in groups}
        known = {group["id"] for group in current}
        groups = ([merged(group, given[group["id"]]) if group["id"] in given else group for group in current]
                  + [group for group in groups if group["id"] not in known])
        print(f"kept {len(known - set(given))} existing groups unchanged: "
              f"{', '.join(sorted(known - set(given))) or 'none'}")
    TARGET.write_text("/* Generated by tools/sync_leaderboard.py from frozen result releases; do not edit. */\n"
                      f"window.DRB_LEADERBOARD = {json.dumps({'groups': groups}, indent=1, ensure_ascii=False)};\n")
    print(f"{TARGET.relative_to(SITE)}: {len(groups)} groups, {sum(len(g['entries']) for g in groups)} entries")


if __name__ == "__main__":
    main()
