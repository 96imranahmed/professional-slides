"""Read a composed deck as a whole and set it against well-made decks.

Every page gate reads one page. A deck can pass all of them and still read as
one page turned over: words in boxes on every page, the same arrangement
twenty times, charts with nothing marked on them. The census measures what
only the whole deck shows - what carries its pages, how many ways they are
built, how much of the deck's vocabulary it ever draws - and sets each number
beside the figure measured on well-made decks (deck-targets.json).

It reports; it refuses nothing. `census(scene)` returns the measures, and
`python deck_census.py <scene.json> [--json]` prints them.
"""
from __future__ import annotations

import argparse
import json
import re
import sys
from collections import Counter
from pathlib import Path

HERE = Path(__file__).resolve().parent
if str(HERE) not in sys.path:
    sys.path.insert(0, str(HERE))

from gate_config import GENERATED_PAGE, PHOTO_MIN_AREA, SOURCE_ROLES, STRUCTURAL_COMPONENTS, is_cover  # noqa: E402

_TARGETS = json.loads((HERE / "deck-targets.json").read_text(encoding="utf-8"))
TARGETS = _TARGETS["measures"]
# A deck shorter than this has no mix to read: a page or two is held to no deck bar.
MINIMUM_PAGES = _TARGETS["minimumPages"]

CHROME_IDS = {"chrome", "cover", "page-template"}
# What a page can be carried by, coarsest first. A reader flicking through a
# deck sees this grain: a chart, a table, a photograph, a drawing, numbers set
# large, or words.
TABLE_COMPONENTS = {"table", "comparison-table", "heatmap", "trend-rows", "insight-tree-table", "matrix"}
METRIC_COMPONENTS = {"metric", "metrics", "fact-grid", "stat-list", "metric-strip", "hero-number"}
PICTURE_COMPONENTS = {"image-frame", "logos"}
# A schedule drawn on a time axis is a chart of time, as a consultant counts it, not a diagram of a mechanism.
TIME_CHART_COMPONENTS = {"gantt"}
# Words, however they are marked: a list with icons or arrows is still a list.
TEXT_COMPONENTS = {
    "bullet-list", "paragraph", "callout", "insight", "side-statement", "evidence-note", "status-list",
    "icon-rows", "arrow-rows", "capsules", "highlight-strip", "content-rail", "footnote", "chart-title",
    "cards", "quote-cluster", "speech",
}
# Containers and furniture: they hold the page's content and are not it.
FRAME_COMPONENTS = {"section", "section-boundary", "panel", "connector", "exhibit-link", "page-number", "slide-chrome", "logo", "icon"}
# Commentary the architecture reads beside or under the evidence.
COMMENTARY_COMPONENTS = {"paragraph", "bullet-list", "cards", "callout"}

# The roles that say a chart was marked: a callout, a bracket, a delta, an
# event, a highlighted category or point, a reference or threshold line, a
# band or period, a note on a row.
ANNOTATED_ROLE = re.compile(r"^(annotation-|chart-(annotation|callout|bracket|delta|event-|highlight|point-highlight|panel-highlight|reference|threshold|band|period|row-note|change|growth|cagr))")
TABLE_TREATMENTS = json.loads((HERE / "table-treatments.json").read_text(encoding="utf-8"))["treatments"]
TREATED_PREFIXES = tuple(p for t in TABLE_TREATMENTS.values() for p in t.get("rolePrefixes", []))
TREATED_CELLS = frozenset(c for t in TABLE_TREATMENTS.values() for c in t.get("cellTypes", []))
TREATED_BANDS = frozenset(b for t in TABLE_TREATMENTS.values() for b in t.get("rowBands", []))
# The deck's vocabulary of marks. A long deck that never draws one of these has
# not chosen against it; it has not looked.
DEVICE_FAMILIES = {
    "icon": re.compile(r"^(?:(?:icon|list-icon|card-icon|table-cell-icon)(?:-|$)|.*-icon(?:-glyph|-ring)?$|pictogram-figure)"),
    "picture": re.compile(r"^(?:(?:image|image-frame|cover-image|divider-image|statement-image|takeaways-image)(?:-|$)|table-photo$)"),
    "score": re.compile(r"^table-(harvey|rating)"),
    "valuePill": re.compile(r"^table-bubble"),
    "cellBar": re.compile(r"^(table-bar|gantt-bar)"),
    "heat": re.compile(r"^table-heat"),
    "state": re.compile(r"^(table-status|table-check|status-marker|status-cue|status-label|chart-status)"),
    "growth": re.compile(r"^(chart-growth|chart-delta|chart-cagr|metric-delta|growth-)"),
    "reference": re.compile(r"^chart-(reference|threshold)"),
    "annotation": re.compile(r"^(annotation-|chart-annotation|chart-callout|chart-bracket)"),
}
# Fills that make a box or a panel. Table cells, chart marks, markers and the
# page's own chrome are drawn in the same colours and are not boxes.
BOX_FILLS = {"color.componentPrimary", "color.ink", "color.componentPrimaryTint", "color.accentTint",
             "color.surfaceTint", "color.surfaceMuted", "color.calloutTint", "color.accent", "color.band"}
NOT_A_BOX = re.compile(r"^(table-|chart-|map-|gantt-|list-|logo-|divider-|tracker-|cover-|agenda-|.*marker|.*-bullet$|.*-dot$|.*-rule$)")
BOXED_SHARE = 0.25
# A reported measure this far from its reference, either way, is marked drift.
DRIFT = 2.0


def components(slide):
    return [c for c in slide.get("componentInstances", []) if str(c.get("id") or "") not in CHROME_IDS]


def names(slide):
    return [str(c.get("component") or "") for c in components(slide)]


# An agenda page (`summary/agenda`) draws its rows, not the `agenda` component the runtime's contents page draws: it is
# navigation all the same, and the storyline (public/storyline.mjs) leaves it out of the deck's content too.
NAVIGATION_COMPONENTS = {"agenda-rows"}
# The appendix is the workings behind the story - the model grid, the full table - and its slides are composed at this
# density (compose-deck.mjs): reference, not the pages that argue, so not held to what carries a deck's argument.
APPENDIX_DENSITY = "appendix"


def is_structural(slide, index):
    """Not content: the cover, dividers, contents, trackers and agendas, the closing statement (gate_config.is_cover),
    the build's own pages (picture credits, source limits) and the appendix."""
    if GENERATED_PAGE.match(str(slide.get("id") or "")) or slide.get("density") == APPENDIX_DENSITY:
        return True
    if any(str(c.get("component") or "") in NAVIGATION_COMPONENTS for c in slide.get("componentInstances", [])):
        return True
    return is_cover(slide, index)


def photos(slide):
    out = []
    for node in slide.get("nodes", []):
        frame = node.get("frame") or {}
        if node.get("type") == "image" and float(frame.get("width") or 0) * float(frame.get("height") or 0) >= PHOTO_MIN_AREA:
            out.append(node)
    return out


def kind(component):
    """What one component is: chart, table, metrics, picture, text, frame or diagram (anything else that draws)."""
    if component.startswith("chart.") or component in TIME_CHART_COMPONENTS:
        return "chart"
    if component in TABLE_COMPONENTS:
        return "table"
    if component in METRIC_COMPONENTS:
        return "metrics"
    if component in PICTURE_COMPONENTS:
        return "picture"
    if component in TEXT_COMPONENTS:
        return "text"
    if component in FRAME_COMPONENTS or component in STRUCTURAL_COMPONENTS:
        return "frame"
    return "diagram"


def page_family(slide):
    """What carries the page, in the order a reader weighs it: a chart, a table, measured tiles, a photograph, a diagram, or words."""
    kinds = {kind(c) for c in names(slide)}
    for family in ("chart", "table", "metrics"):
        if family in kinds:
            return family
    if photos(slide) or "picture" in kinds:
        return "image"
    if "diagram" in kinds:
        return "diagram"
    return "text"


def exhibit_types(slide):
    """The exhibits a page draws, by component: every chart type, table, diagram, picture and metric set."""
    return {c for c in names(slide) if kind(c) in ("chart", "table", "metrics", "picture", "diagram")}


def _box(instance):
    frame = instance.get("frame") or {}
    return tuple(float(frame.get(key, 0)) for key in ("x", "y", "width", "height"))


def page_architecture(slide):
    """How the page's evidence and its commentary relate, not which chart it is.

    Two or three commentary columns, cards or prose, one chart or another:
    the same architecture. Evidence beside its commentary, a number with its
    proof, two exhibits paired, a diagram alone, a picture beside text, words
    alone: different ones, and the reader sees the difference before reading a word.
    """
    instances = components(slide)
    evidence = [c for c in instances if kind(str(c.get("component") or "")) in ("chart", "table")]
    diagrams = [c for c in instances if kind(str(c.get("component") or "")) == "diagram"]
    evidence_like = evidence + diagrams
    comments = [c for c in instances if str(c.get("component") or "") in COMMENTARY_COMPONENTS]
    metrics = [c for c in instances if kind(str(c.get("component") or "")) == "metrics"]
    if evidence_like:
        boxes = [_box(c) for c in evidence_like]
        x, y = min(b[0] for b in boxes), min(b[1] for b in boxes)
        w = max(b[0] + b[2] for b in boxes) - x
        h = max(b[1] + b[3] for b in boxes) - y
        if any(_box(c)[1] + _box(c)[3] <= y + 4 for c in metrics):
            return "metrics-over-evidence"
        if any(_box(c)[0] >= x + w - 4 or _box(c)[0] + _box(c)[2] <= x + 4 for c in metrics):
            return "number-with-evidence"
        beside = any((_box(c)[0] >= x + w - 4 or _box(c)[0] + _box(c)[2] <= x + 4) and _box(c)[1] < y + h and _box(c)[1] + _box(c)[3] > y
                     for c in comments)
        under = any(_box(c)[1] >= y + h - 4 for c in comments)
        lead = "diagram" if not evidence else "evidence"
        if beside:
            return f"{lead}-with-commentary-beside"
        if under:
            return f"{lead}-with-commentary-under"
    if len(evidence) > 2:
        return "evidence-grid"
    if len(evidence) == 2:
        first, second = sorted(evidence, key=lambda c: _box(c)[1])
        return "evidence-stack" if _box(second)[1] >= _box(first)[1] + _box(first)[3] - 4 else "paired-evidence"
    if len(evidence) == 1:
        return "reconciliation" if evidence[0].get("component") == "chart.waterfall" else "evidence-alone"
    if diagrams:
        return "diagram-alone"
    if photos(slide) or any(kind(c) == "picture" for c in names(slide)):
        return "picture-with-text"
    if metrics:
        return "metrics-with-text"
    return "text"


# A page carried by its exhibit alone: the title, the exhibit's heading and the notes on its marks say the point.
ALONE = ("evidence-alone", "diagram-alone", "reconciliation")


def column_device(slide):
    """How the page marks its commentary column: icons, numbers, rules, bullets, or nothing marked."""
    roles = {str(n.get("role") or "") for n in slide.get("nodes", [])}
    if roles & {"list-icon-glyph", "list-icon"}:
        return "icon"
    if "list-marker-label" in roles:
        return "numbered"
    if "list-rule" in roles:
        return "ruled"
    if "list-marker" in roles:
        return "bulleted"
    return None


# The frame a page's layout starts from (core.mjs CONTENT_FRAME: the canvas inside its 60px side margins, from under the
# top chrome to over the footer). Every composed slide records its own `contentFrame`, its title band taken; this is read
# only for a scene built without one, where the whole body is the fairest denominator.
DEFAULT_CONTENT_FRAME = {"width": 1160, "height": 632}


def boxed(slide):
    """The share of the content frame filled by boxes and tinted panels."""
    frame = slide.get("contentFrame") or {}
    body = float(frame.get("width") or DEFAULT_CONTENT_FRAME["width"]) * float(frame.get("height") or DEFAULT_CONTENT_FRAME["height"])
    area = 0.0
    for node in slide.get("nodes", []):
        if node.get("type") not in ("rect", "shape"):
            continue
        fill = (node.get("style") or {}).get("fill")
        token = fill.get("tokenId") if isinstance(fill, dict) else None
        if token not in BOX_FILLS or NOT_A_BOX.match(str(node.get("role") or "")):
            continue
        box = node.get("frame") or {}
        area += float(box.get("width") or 0) * float(box.get("height") or 0)
    return min(1.0, area / body) if body else 0.0


def table_treated(slide, instance):
    keys = {instance.get("instanceId"), instance.get("id")} - {None}
    for node in slide.get("nodes", []):
        data = node.get("data") or {}
        owner = data.get("componentInstance")
        if owner and owner not in keys:
            continue
        role = str(node.get("role") or "")
        if role.startswith(TREATED_PREFIXES) or data.get("cellType") in TREATED_CELLS \
                or (role == "table-row-band" and data.get("rowStyle") in TREATED_BANDS):
            return True
    return False


def chart_carried(slide):
    """The page's biggest exhibit is a chart: what the annotation share counts."""
    exhibits = [c for c in components(slide) if kind(str(c.get("component") or "")) in ("chart", "table")]
    if not exhibits:
        return None
    biggest = max(exhibits, key=lambda c: _box(c)[2] * _box(c)[3])
    component = str(biggest.get("component") or "")
    return component if component.startswith("chart.") else None


def annotated(slide):
    return any(ANNOTATED_ROLE.match(str(n.get("role") or "")) or (n.get("data") or {}).get("highlighted")
               for n in slide.get("nodes", []))


def per_ten(values):
    """Distinct values in a ten-page window, averaged over every window (the whole list when shorter)."""
    if not values:
        return 0.0
    window = min(10, len(values))
    windows = [values[i:i + window] for i in range(len(values) - window + 1)]
    return sum(len({v for part in w for v in (part if isinstance(part, (set, frozenset, list, tuple)) else [part])}) * 10.0 / window
               for w in windows) / len(windows)


def longest_run(values):
    """The longest run of one value that is not None, and the value."""
    best, best_value, run, previous = 0, None, 0, object()
    for value in values:
        run = run + 1 if value is not None and value == previous else (1 if value is not None else 0)
        previous = value
        if run > best:
            best, best_value = run, value
    return best, best_value


def meets_bar(target, value, population):
    """Whether a measure meets its bar. A share is a count of pages, so it is met to the nearest whole page: a deck
    less than half a page from the bar is not told to change a page for a fraction of one (three of eight charts meets a
    35% ceiling of 2.8 pages), and one half a page or more off still is (four of ten misses a 45% floor of 4.5; five of
    eight a 70% floor of 5.6)."""
    if target["unit"] == "share" and population:
        count, bar = round(value * population), target["target"] * population
        return count > bar - 0.5 if target["op"] == "min" else count < bar + 0.5
    return value >= target["target"] if target["op"] == "min" else value <= target["target"]


def census(scene):
    """Every measure in deck-targets.json, read off a composed scene."""
    slides = scene.get("slides", [])
    content = [s for i, s in enumerate(slides) if not is_structural(s, i)]
    n = len(content)
    families = [page_family(s) for s in content]
    family_counts = Counter(families)
    architectures = [page_architecture(s) for s in content]
    architecture_counts = Counter(architectures)
    charts = [c for c in (chart_carried(s) for s in content) if c]
    chart_pages = [s for s in content if chart_carried(s)]
    tables = [(s, c) for s in content for c in components(s) if kind(str(c.get("component") or "")) == "table"]
    roles = {str(node.get("role") or "") for s in content for node in s.get("nodes", [])}
    used = sorted(name for name, pattern in DEVICE_FAMILIES.items() if any(pattern.match(r) for r in roles))
    image_pages = [bool(photos(s)) for s in content]
    share = (lambda count, of: count / float(of) if of else None)
    top_architecture = architecture_counts.most_common(1)[0] if architectures else (None, 0)
    # The pages an exhibit carries - with words beside or under it, or alone - against which the placement shares are read.
    exhibit_pages = sum(1 for a in architectures if a in ALONE or a.startswith(("evidence-with", "diagram-with")))
    top_chart = Counter(charts).most_common(1)[0] if charts else (None, 0)
    devices = [column_device(s) for s in content]
    column_run, column_value = longest_run([d if d in ("icon", "numbered") else None for d in devices])
    image_run, _ = longest_run([True if flag else None for flag in image_pages])
    page_id = lambda s: str(s.get("sourceSlideId") or s.get("id"))
    # A phrase highlighted inside a sentence, or a block led by a bold lead (a node of its own, `*-lead`): either tells
    # the reader where the point is, and the measure's own advice offers both.
    lead = lambda node: str(node.get("role") or "").endswith("-lead") and (node.get("style") or {}).get("bold")
    emphasised = lambda s: any(lead(node) or any(r.get("accent") or r.get("bold") for r in (node.get("runs") or [])) for node in s.get("nodes", []))
    sourced = lambda s: any(str(node.get("role") or "") in SOURCE_ROLES for node in s.get("nodes", []))
    measured = {
        "evidenceShare": (share(sum(family_counts[f] for f in ("chart", "table", "metrics")), n), n),
        "families": (len(family_counts), n),
        "chartShare": (share(family_counts["chart"], n), n),
        "tableShare": (share(family_counts["table"], n), n),
        "textShare": (share(family_counts["text"], n), n),
        "diagramShare": (share(family_counts["diagram"], n), n),
        "architecturesPerTen": (round(per_ten(architectures), 2), n),
        "commonestArchitecture": (share(top_architecture[1], n), n),
        "exhibitTypesPerTen": (round(per_ten([exhibit_types(s) for s in content]), 2), n),
        "chartsAnnotated": (share(sum(1 for s in chart_pages if annotated(s)), len(chart_pages)), len(chart_pages)),
        "commonestChartType": (share(top_chart[1], len(charts)), len(charts)),
        "tablesTreated": (share(sum(1 for s, c in tables if table_treated(s, c)), len(tables)), len(tables)),
        "deviceFamilies": (len(used), n),
        "columnRun": (column_run, n),
        "imageShare": (share(sum(image_pages), n), n),
        "imageRun": (image_run, n),
        "highlightedPhrase": (share(sum(1 for s in content if emphasised(s)), n), n),
        "sourceLine": (share(sum(1 for s in content if sourced(s)), n), n),
        "marksPerPage": (round(sum(len([node for node in s.get("nodes", []) if node.get("type") != "text"]) for s in content) / float(n), 1) if n else None, n),
        "boxedShare": (share(sum(1 for s in content if boxed(s) >= BOXED_SHARE), n), n),
        "structuralShare": (share(len(slides) - n, len(slides)), len(slides)),
        "exhibitAloneShare": (share(sum(1 for a in architectures if a in ALONE), exhibit_pages), exhibit_pages),
        "columnBesideShare": (share(sum(1 for a in architectures if a.endswith("-with-commentary-beside")), exhibit_pages), exhibit_pages),
    }
    # The pages a short measure is about, so its repair names them: the pages carried by no evidence, the charts that
    # mark nothing, the tables with no treatment, the pages with no emphasis or source.
    about = {
        "evidenceShare": [page_id(s) for s, f in zip(content, families) if f not in ("chart", "table", "metrics")],
        "diagramShare": [page_id(s) for s, f in zip(content, families) if f == "diagram"],
        "chartsAnnotated": [page_id(s) for s in chart_pages if not annotated(s)],
        "tablesTreated": list(dict.fromkeys(page_id(s) for s, c in tables if not table_treated(s, c))),
        "highlightedPhrase": [page_id(s) for s in content if not emphasised(s)],
        "sourceLine": [page_id(s) for s in content if not sourced(s)],
    }
    measures = {}
    for key, (value, population) in measured.items():
        target = TARGETS[key]
        applies = value is not None and n >= MINIMUM_PAGES and population >= target.get("from", 0) and target["op"] != "report"
        meets = None
        if applies:
            meets = meets_bar(target, value, population)
        reference = target.get("reference")
        drift = None
        if target["op"] == "report" and reference and value is not None and n >= MINIMUM_PAGES and population >= target.get("from", 0):
            drift = value > reference * DRIFT or value < reference / DRIFT
        measures[key] = {"value": round(value, 3) if isinstance(value, float) else value, "of": population,
                         "op": target["op"], "target": target.get("target"), "reference": reference,
                         "applies": applies, "meets": meets, "drift": drift, "say": target["say"], "unit": target["unit"], "advise": target.get("advise", True),
                         **({"fix": target["fix"]} if target.get("fix") else {}), **({"pages": about[key]} if key in about else {})}
    return {
        "pages": len(slides),
        "contentPages": n,
        "families": dict(family_counts.most_common()),
        "architectures": dict(architecture_counts.most_common()),
        "commonestArchitecture": top_architecture[0],
        "commonestColumnDevice": column_value,
        "deviceFamilies": used,
        "measures": measures,
        "short": sorted(key for key, m in measures.items() if m["meets"] is False),
        "drift": sorted(key for key, m in measures.items() if m["drift"]),
    }


def report(result):
    """The census as a table a person reads: each measure, the deck's value, the bar and the reference."""
    lines = [f"{result['contentPages']} content pages of {result['pages']}",
             "families: " + ", ".join(f"{k} {v}" for k, v in result["families"].items()),
             "architectures: " + ", ".join(f"{k} {v}" for k, v in result["architectures"].items()), ""]
    for key, m in result["measures"].items():
        bar = {"min": ">=", "max": "<="}.get(m["op"])
        mark = ("DRIFT" if m["drift"] else "") if m["meets"] is None else ("ok" if m["meets"] else "SHORT")
        target = f"{bar} {m['target']}" if bar else ""
        reference = "" if m["reference"] is None else f"ref {m['reference']}"
        lines.append(f"{key:<22} {str(m['value']):>7}  {target:<8} {reference:<10} {mark:<5}  {m['say']}")
    # A drift is a mix far from well-made decks', either way: what to read in it, said once under the table.
    for key in result.get("drift", []):
        fix = result["measures"][key].get("fix")
        if fix:
            lines.append(f"DRIFT {key}: {fix}")
    if result.get("drift"):
        lines.append("DRIFT is information, not a bar: change a page only where its own claim calls for another form.")
    return "\n".join(lines)


def main(argv=None):
    parser = argparse.ArgumentParser(description="Read a composed deck as a whole against well-made decks.")
    parser.add_argument("scene", help="a composed scene (build/scene.json)")
    parser.add_argument("--json", action="store_true", help="print the census as JSON")
    args = parser.parse_args(argv)
    result = census(json.loads(Path(args.scene).read_text(encoding="utf-8")))
    print(json.dumps(result, indent=2) if args.json else report(result))
    return 0


if __name__ == "__main__":
    sys.exit(main())
