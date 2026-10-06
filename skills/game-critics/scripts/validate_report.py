"""Validate critic deliverables, and optionally a concurrent three-critic panel.

Usage: python validate_report.py REPORT_DIR [REPORT_DIR ...] [--panel]
Structural checks complement, rather than replace, inspection of play evidence.
"""
import argparse
import datetime as dt
import json
import math
from pathlib import Path


def check(condition, message):
    if not condition:
        raise ValueError(message)


def timestamp(value):
    result = dt.datetime.fromisoformat(value.replace("Z", "+00:00"))
    check(result.tzinfo is not None, "play timestamps must include a timezone")
    return result


def validate(directory):
    root = Path(directory).resolve()
    check((root / "critic.md").is_file(), f"{root}: missing critic.md")
    check(len((root / "critic.md").read_text(encoding="utf-8").strip()) > 100,
          f"{root}: critic.md is empty or only a stub")
    data = json.loads((root / "findings.json").read_text(encoding="utf-8-sig"))
    check(data.get("format") == "infinite-games-critique" and data.get("version") == 1,
          "unsupported report format")
    for key in ("game", "buildIdentity", "method", "environment", "coverage", "unassessed",
                "evidencePaths", "dimensions", "strengths", "findings", "verdict"):
        check(key in data, f"missing {key}")
    check(data["method"] in ("direct", "automated-plus-inspection", "evidence-only"), "invalid method")
    dimensions = set()
    for entry in data["dimensions"]:
        name = entry["dimension"].lower().replace("_", "-").replace(" ", "-")
        if name in ("ui", "ui-feedback", "ui/action-feedback", "ui-action-feedback"):
            name = "ui-feedback"
        dimensions.add(name)
        check(entry.get("judgment") in ("strong", "adequate", "needs-work", "unassessed", "not-applicable"),
              f"invalid judgment: {name}")
        check(entry.get("rationale"), f"missing rationale: {name}")
        check("evidence" in entry, f"missing evidence field: {name}")
    check({"aesthetics", "interaction", "terrain", "ui-feedback"} <= dimensions,
          "missing mandatory dimensions")
    if data.get('reviewScope') == 'whole-game':
        check({'mechanics','storytelling','player-experience'} <= dimensions,
              'whole-game report missing a core lens')
        numbers=data.get('mechanicsNumbers')
        check(isinstance(numbers,list) and numbers,'whole-game report needs numbers or explicit unassessed quantities')
        for metric in numbers:
            for key in ('name','value','unit','method','evidence','window','assumptions'):
                check(key in metric,f'metric missing {key}')
            check(metric['method'] in ('measured','source-calculated','unassessed'),'invalid metric method')
            if metric['method']=='unassessed':
                check(metric['value'] is None and metric.get('reason'),'unassessed metric needs null and reason')
            else:
                check(not isinstance(metric['value'],bool) and isinstance(metric['value'],(int,float)) and math.isfinite(metric['value']),'metric must be a finite number')
                check(metric['unit'] and metric['evidence'] and metric['window'],'metric needs units/evidence/window')
                if metric['method']=='source-calculated':check(metric.get('formula'),'calculated metric needs formula')
        feedback=data.get('templateFeedback')
        check(isinstance(feedback,dict) and all(k in feedback for k in ('useful','friction','nextRevision')),'whole-game review needs template feedback')
    for evidence in data["evidencePaths"]:
        path = evidence if isinstance(evidence, str) else evidence["path"]
        check((root / path).is_file(), f"missing evidence file: {path}")
    ids = set()
    for entry in data["findings"]:
        for key in ("id", "category", "kind", "priority", "confidence", "title", "observation",
                    "playerImpact", "evidence", "improvementOptions", "tradeoffs", "verification"):
            check(key in entry, f"finding missing {key}")
        check(entry["id"] not in ids, "duplicate finding ID")
        ids.add(entry["id"])
        check(entry["priority"] in ("P0", "P1", "P2", "P3"), "invalid priority")
        check(entry["kind"] in ("observed-defect", "design-judgment", "inferred-risk"), "invalid finding kind")
        check("reproduction" in entry or "observationConditions" in entry, "finding needs conditions")
    check(isinstance(data["verdict"].get("provisional"), bool) and data["verdict"].get("summary"),
          "verdict needs provisional flag and summary")
    print(f"Valid critic report: {root}")
    return data


def panel(reports):
    check(len(reports) == 3, "panel requires exactly three reports")
    for key in ("criticId", "panelId", "lens", "playStartedAt", "playFinishedAt"):
        check(all(r.get(key) for r in reports), f"panel missing {key}")
    check(len({r["criticId"] for r in reports}) == 3, "panel needs three unique critics")
    check(len({r["panelId"] for r in reports}) == 1, "panel IDs differ")
    def build_key(report):
        identity = report["buildIdentity"]
        if isinstance(identity, dict) and identity.get("sourceFingerprint"):
            return identity["sourceFingerprint"]
        return identity if isinstance(identity, str) else json.dumps(identity, sort_keys=True)
    check(len({build_key(r) for r in reports}) == 1, "build identities differ")
    check(all(r["method"] != "evidence-only" for r in reports), "panel requires actual play")
    from itertools import product
    segments = []
    for report in reports:
        raw = report.get("playSegments") or [{"startedAt": report["playStartedAt"],
                                             "finishedAt": report["playFinishedAt"]}]
        intervals = [(timestamp(s["startedAt"]), timestamp(s["finishedAt"])) for s in raw]
        check(all(start < end for start, end in intervals), "invalid play interval")
        segments.append(intervals)
    overlap = next(((max(s for s, _ in combination), min(e for _, e in combination))
                    for combination in product(*segments)
                    if max(s for s, _ in combination) < min(e for _, e in combination)), None)
    check(overlap, "actual uninterrupted play segments do not overlap")
    print(f"Reported play-segment overlap: {overlap[0].isoformat()} to {overlap[1].isoformat()}")
    print("Inspect timestamped input logs/screenshots to substantiate this interval.")


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("directories", nargs="+")
    parser.add_argument("--panel", action="store_true")
    args = parser.parse_args()
    try:
        reports = [validate(d) for d in args.directories]
        if args.panel:
            panel(reports)
    except (ValueError, KeyError, TypeError, OSError) as exc:
        parser.exit(1, f"Invalid critic report: {exc}\n")
