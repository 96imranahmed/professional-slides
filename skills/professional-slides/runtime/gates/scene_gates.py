"""Gates read off the composed scene, so they run at authoring as well as at
the build.

How full the page's body is, read off the scene rather than off the render
(scene_rows, measured by void_bands as the render's rows are). The pixel
gates (INK_COVERAGE, DEAD_BAND, INTERNAL_VOID) only run at the build, which is
the most expensive place to learn that a page is half empty. The composed
scene carries every frame the render will draw, so the question can be asked
at authoring, where the answer is still cheap. The page's estimated ink, its
columns, tables and charts, and the composition of its exhibits are read
here the same way.
"""

from __future__ import annotations

import math
import re
import sys
from pathlib import Path

from gate_config import (BODY_ROLES, CHART_FURNITURE_ROLES, FOOTER_TOP, SOURCE_ROLES, THRESHOLDS, finding, font_size, layout_of,
                         source_text, text_nodes)
from ink import CANVAS_W, SURFACE_LUMINANCE
from render_gates import VOID_TOP, column_bands, scene_column_rows, void_bands
# The same measure estimated from the scene, so it runs at authoring, and the
# scene's colours read the one way both scene measures read them.
from scene_ink import GLYPH_BAND, SHAPE_TYPES, canvas_of, color_of, delta_e, grey_of, ground_at
from text_stats import word_count
# What a title counts is read, not matched (judgements.py).

# WCAG contrast, the one definition the scene and the emitter read (emit/color.py).
sys.path.insert(1, str(Path(__file__).resolve().parent.parent / "emit"))
from color import contrast  # noqa: E402


# A shape that holds text is a container: a card, a panel, a tile, a table
# header cell. Its frame is designed space, not content - a card drawn to the
# height of its row with one short paragraph at the top reads as an empty box,
# and counting the box as filled would pass it. So a
# container's interior is measured by what is inside it. A mark is never a
# container, whatever sits on it: a column carrying its value label is data,
# and so is a step's solid column carrying its step.
SCENE_MARK_ROLE = re.compile(r"^(chart-|map-|table-(bar|bubble|progress|rating|check|trend|implication|status)|"
                             r"metric-ring|gantt-(bar|milestone)|legend-|spectrum-|fact-gauge|matrix-point|step-column)")


def _text_box(node):
    """A text node's ink box: its measured lines, placed by its alignment,
    rather than the frame the composer allowed it. A one-line paragraph in a
    frame sized for five is one line of ink."""
    frame = node.get("frame") or {}
    x, y = float(frame.get("x") or 0), float(frame.get("y") or 0)
    width, height = float(frame.get("width") or 0), float(frame.get("height") or 0)
    layout = layout_of(node)
    style = node.get("style") or {}
    ink_w = layout.get("width") if isinstance(layout.get("width"), (int, float)) else None
    ink_h = layout.get("height") if isinstance(layout.get("height"), (int, float)) else None
    if ink_h is None and isinstance(layout.get("lines"), list) and isinstance(layout.get("lineHeight"), (int, float)):
        ink_h = len(layout["lines"]) * layout["lineHeight"]
    if ink_w is not None and 0 < ink_w < width:
        align = str(style.get("align") or "left")
        x += (width - ink_w) / 2 if align == "center" else (width - ink_w) if align == "right" else 0
        width = ink_w
    if ink_h is not None and 0 < ink_h < height:
        valign = str(style.get("valign") or "top")
        y += (height - ink_h) / 2 if valign in ("mid", "middle", "center") else (height - ink_h) if valign == "bottom" else 0
        height = ink_h
    return x, y, width, height


def scene_mask(slide):
    """The canvas above the footer as rows of occupied (1) and empty (0)
    pixels, drawn from the scene the way the render's void gates read the PNG.
    scene_rows counts it by row; column_bands slices it by column.

    Node boxes are not what the render sees: a number tile's box where the
    render sees a value and a label, a staircase's frame where it sees three
    steps. So this draws what is drawn: text by its
    measured lines and each line by its glyph band (GLYPH_BAND of the face
    centred on its line); a shape by its fill when
    the fill shows against the canvas and by its outline when only the stroke
    does; a rule by its stroke. What shows is the render's test,
    SURFACE_LUMINANCE held at its distance from this page's canvas
    (ink.relative), so a white card on a cream page is air and a tinted one is
    surface, as they are in the PNG. Title and tracker are drawn too: the
    render sees them, and the band under a title is the page's first hole.

    One thing the render cannot read and this does: the inside of a container.
    A card or tile drawn to the height of its row with one short paragraph at
    the top shows as surface in the PNG, and counting it filled is how three
    cards empty below their paragraphs passed. A box that holds text is drawn
    to the depth its contents reach, plus the padding it keeps above them, and
    its bottom edge where it is drawn.
    """
    nodes = [n for n in slide.get("nodes", []) if n.get("frame")]
    background = grey_of(canvas_of(slide))
    margin = 255 - SURFACE_LUMINANCE
    rows = [bytearray(CANVAS_W) for _ in range(FOOTER_TOP)]

    def shows(value, opacity=1.0):
        color = color_of(value)
        if color is None:
            return False
        opacity = opacity if isinstance(opacity, (int, float)) else 1.0
        grey = background + (grey_of(color) - background) * opacity
        # Darker than the page by the render's margin; on a dark page, where
        # the render's darker-than test sees nothing, lighter.
        return grey < background - margin if background >= 128 else grey > background + margin

    def paint(x, y, w, h):
        x0, x1 = max(0, int(math.floor(x))), min(CANVAS_W, int(math.ceil(x + w)))
        y0, y1 = max(0, int(math.floor(y))), min(FOOTER_TOP, int(math.ceil(y + h)))
        if x0 >= x1 or y0 >= y1:
            return
        span = b"\x01" * (x1 - x0)
        for row in rows[y0:y1]:
            row[x0:x1] = span

    def number(value, default=0.0):
        if isinstance(value, dict):
            value = value.get("value")
        return float(value) if isinstance(value, (int, float)) else default

    def inside(box, outer):
        bx, by, bw, bh = box
        x, y, w, h = outer
        return x - 1 <= bx + bw / 2 <= x + w + 1 and y - 1 <= by + bh / 2 <= y + h + 1 and w * h > bw * bh

    # What each node draws, and where: (node, box, kind) with text by its ink box.
    drawn = []
    for node in nodes:
        kind, style, frame = node.get("type"), node.get("style") or {}, node["frame"]
        box = (float(frame.get("x") or 0), float(frame.get("y") or 0),
               float(frame.get("width") or 0), float(frame.get("height") or 0))
        opacity = style.get("opacity", 1.0)
        if kind == "text":
            if word_count(source_text(node)) and shows(style.get("color") or "#000000", opacity):
                drawn.append((node, _text_box(node), "text"))
        elif kind == "image":
            drawn.append((node, box, "image"))
        elif kind == "line":
            if shows(style.get("stroke"), opacity):
                drawn.append((node, box, "line"))
        elif kind in SHAPE_TYPES:
            if shows(style.get("fill"), opacity):
                drawn.append((node, box, "fill"))
            elif style.get("stroke") != "none" and shows(style.get("stroke"), opacity):
                drawn.append((node, box, "outline"))

    texts = [box for _, box, kind in drawn if kind == "text"]
    for node, (x, y, w, h), kind in drawn:
        style = node.get("style") or {}
        stroke = max(1.0, number(style.get("lineWidth"), 1.0))
        if kind == "text":
            layout = layout_of(node)
            if not isinstance(layout.get("lines"), list):
                paint(x, y, w, h)  # unmeasured: the frame is all there is to go on
                continue
            lines = max(1, len(layout["lines"]))
            pitch = number(layout.get("lineHeight"), number(style.get("lineHeight"), h / lines))
            face = min(pitch, (font_size(node) or 12) * 4 / 3)
            for index in range(lines):
                top = y + index * pitch + (pitch - face) / 2
                if top >= y + h:
                    break
                paint(x, top + face * GLYPH_BAND[0], w, face * (GLYPH_BAND[1] - GLYPH_BAND[0]))
        elif kind == "image":
            paint(x, y, w, h)
        elif kind == "line":
            # Row by row a slanted rule crosses width/height pixels plus its
            # stroke whichever way it leans, so its box is walked a row at a time.
            if h < 1 or w < 1:
                paint(x - (stroke / 2 if w < 1 else 0), y - (stroke / 2 if h < 1 else 0), max(w, stroke), max(h, stroke))
            else:
                step = w / h
                for dy in range(int(math.ceil(h))):
                    paint(x + dy * step, y + dy, step + stroke, 1)
        else:
            depth = h
            # Only a box contains: an arc or a wedge with its labels inside
            # its bounds (a radial bar's rings) is a mark, drawn whole.
            if (node.get("type") == "rect" and not SCENE_MARK_ROLE.match(str(node.get("role") or ""))
                    and any(inside(t, (x, y, w, h)) for t in texts)):
                held = [b for other, b, _ in drawn if other is not node and inside(b, (x, y, w, h))]
                top, bottom = min(b[1] for b in held), max(b[1] + b[3] for b in held)
                depth = min(h, (bottom - y) + max(0.0, top - y))
            if kind == "fill":
                paint(x, y, w, depth)
            else:
                for edge in ((x, y, w, stroke), (x, y + h - stroke, w, stroke),
                             (x, y, stroke, depth), (x + w - stroke, y, stroke, depth)):
                    paint(*edge)

    # A chart whose marks the scene does not carry - labels alone, a sketched
    # scene - is read by its frame: the render will draw it there.
    marks = [b for _, b, kind in drawn if kind != "text"]
    for instance in slide.get("componentInstances", []):
        frame = instance.get("frame") or {}
        if not str(instance.get("component") or "").startswith("chart.") or not frame.get("height"):
            continue
        box = (float(frame.get("x") or 0), float(frame.get("y") or 0),
               float(frame.get("width") or 0), float(frame.get("height") or 0))
        if not any(inside(b, box) for b in marks):
            paint(*box)
    return rows


def scene_text_boxes(slide):
    """The text the scene draws in the page's own ink, each with the box its
    glyphs take: [(node, (x, y, w, h))]. What a render is checked against node
    by node (page_gates.lost_text): a run of text the scene holds and the
    render shows nothing of did not reach the page."""
    background = grey_of(canvas_of(slide))
    margin = 255 - SURFACE_LUMINANCE
    out = []
    for node in slide.get("nodes", []):
        if node.get("type") != "text" or not node.get("frame") or not word_count(source_text(node)):
            continue
        style = node.get("style") or {}
        color = color_of(style.get("color") or "#000000")
        opacity = style.get("opacity", 1.0)
        opacity = opacity if isinstance(opacity, (int, float)) else 1.0
        if color is None:
            continue
        grey = background + (grey_of(color) - background) * opacity
        if grey < background - margin if background >= 128 else grey > background + margin:
            out.append((node, _text_box(node)))
    return out


def scene_void(slide, mask=None):
    """The band of the page's body the scene leaves empty: (bands, void).

    The render's drift check (page_gates gate_render_drift) reads `bands`, to
    tell a band the page composed from one the export lost. `void` is the band
    past its bar; no gate reports it since the empty-band advisory was
    withdrawn (how full a page reads is the layout engine's to weigh).
    The page's rows are asked first (void_bands against THRESHOLDS
    `internal_void_max`, `dead_band_max`); where they pass, its columns
    (column_bands, the render's COLUMN_VOID). `void` is None, the page's band
    {kind, band, from, to, threshold}, or the column's (column_bands' record,
    with `column` its name). `kind` - internal, dead or column - names the
    render gate the band stands for, and so the bar it blocks at (severity).
    `mask` is scene_mask(slide) when the caller has it.
    """
    mask = scene_mask(slide) if mask is None else mask
    bands = void_bands([row.count(1) for row in mask])
    if bands["internalVoid"] > THRESHOLDS["internal_void_max"]:
        return bands, {"kind": "internal", "band": bands["internalVoid"], "from": bands["voidTop"], "to": bands["voidBottom"], "threshold": THRESHOLDS["internal_void_max"]}
    if bands["deadBand"] > THRESHOLDS["dead_band_max"]:
        top = bands["lastInk"] + 1 if bands["lastInk"] is not None else VOID_TOP
        return bands, {"kind": "dead", "band": bands["deadBand"], "from": top, "to": FOOTER_TOP, "threshold": THRESHOLDS["dead_band_max"]}
    column = column_bands(slide, scene_column_rows(mask))
    return bands, ({**column, "kind": "column", "column": column["name"]} if column else None)


# Type and marks read against what they are set on (scene_ink.ground_at): the
# page's canvas, or the band, panel or bar under them. The palette holds its ink
# and primary to its canvas (palettes.mjs CANVAS_CONTRAST), and a page set on a
# dark or a primary ground takes colours derived for that ground (groundTokens);
# but a palette written with a dark canvas over the house's light-page series
# drew a chart navy on navy, and every gate passed it. The bars are where type
# and marks are lost, not WCAG's: the quietest type the runtime sets on its own
# light page - a comparator's label in the rule grey, white on a pale series -
# reads at 2.8:1, so `text` stops short of it; an exhibit is lost when none of
# its marks reads at the palette's floor for a mark (2:1).
GROUND_CONTRAST = {"text": 2.5, "marks": 2.0}
GROUND_MARK_ROLES = frozenset({"chart-mark", "chart-line", "chart-marker", "chart-segment", "table-bar"})


def ground_contrast(slide):
    """What the page sets that is lost on its ground: each run of type that
    reads under GROUND_CONTRAST `text` against what it sits on, and each exhibit
    none of whose marks reads at `marks`, as [{kind, ratio, color, ground, role,
    text | instance}], the least legible first."""
    nodes = [n for n in slide.get("nodes", []) if n.get("frame")]
    canvas = canvas_of(slide)
    lost, marks = [], {}
    for index, node in enumerate(nodes):
        style, frame = node.get("style") or {}, node["frame"]
        if node.get("type") == "text":
            color = color_of(style.get("color"))
            if not color or not word_count(source_text(node)):
                continue
            x, y, w, h = _text_box(node)
            ground = ground_at(nodes, index, x + w / 2, y + h / 2, canvas)
            if ground and contrast(color, ground) < GROUND_CONTRAST["text"]:
                lost.append({"kind": "text", "ratio": round(contrast(color, ground), 2), "color": color, "ground": ground,
                             "role": node.get("role"), "text": " ".join(source_text(node).split())[:60], **_token(style.get("color"))})
        elif node.get("role") in GROUND_MARK_ROLES:
            color = color_of(style.get("stroke") if node.get("type") == "line" else style.get("fill")) or color_of(style.get("stroke"))
            ground = ground_at(nodes, index, float(frame.get("x") or 0) + float(frame.get("width") or 0) / 2,
                               float(frame.get("y") or 0) + float(frame.get("height") or 0) / 2, canvas)
            if not color or not ground:
                continue
            instance = (node.get("data") or {}).get("componentInstance") or node.get("id")
            record = {"kind": "marks", "ratio": round(contrast(color, ground), 2), "color": color, "ground": ground,
                      "role": node.get("role"), "instance": instance,
                      **_token(style.get("stroke") if node.get("type") == "line" else style.get("fill") or style.get("stroke"))}
            if instance not in marks or record["ratio"] > marks[instance]["ratio"]:
                marks[instance] = record
    lost += [record for record in marks.values() if record["ratio"] < GROUND_CONTRAST["marks"]]
    return sorted(lost, key=lambda record: record["ratio"])


def _token(value):
    """The palette token a style colour is drawn from, as {"token": id}, where the scene names one."""
    token = value.get("tokenId") if isinstance(value, dict) else None
    return {"token": token} if isinstance(token, str) and token else {}


def _reading(color, ground, bar):
    """The nearest colour to `color` that reads at `bar` on `ground`, as (hex,
    ratio): mixed toward black or white, whichever the ground stands further
    from, a twentieth at a time; None where even the pole does not."""
    pole = "#000000" if contrast("#000000", ground) >= contrast("#FFFFFF", ground) else "#FFFFFF"
    a = [int(color[i:i + 2], 16) for i in (1, 3, 5)]
    b = [int(pole[i:i + 2], 16) for i in (1, 3, 5)]
    for step in range(1, 21):
        mixed = "#" + "".join("{:02X}".format(round(x + (y - x) * step / 20)) for x, y in zip(a, b))
        if contrast(mixed, ground) >= bar + 0.05:
            return mixed, round(contrast(mixed, ground), 2)
    return None


def gate_ground_contrast(slide_no, slide, findings):
    """GROUND_CONTRAST. Type, or an exhibit's marks, set where they cannot be
    read: under GROUND_CONTRAST on the ground they sit on. One finding a page,
    naming the least legible and how many more, the bar it is under, and the
    key to change: where it sits on the page's own canvas, dark under colours
    drawn for a light page, the palette's `color.canvas` and `tone`, which
    derives the colours for the ground; elsewhere the palette token the type
    or the marks are drawn in, with the nearest colour that reads there."""
    lost = ground_contrast(slide)
    if not lost:
        return
    worst = lost[0]
    bar = GROUND_CONTRAST[worst["kind"]]
    what = ('Type "{}" ({})'.format(worst["text"], worst["role"]) if worst["kind"] == "text"
            else "Every mark of {}".format(worst["instance"]))
    more = " and {} more like it".format(len(lost) - 1) if len(lost) > 1 else ""
    said = "{} reads at {}:1 on its ground ({} on {}){}, under the {}:1 {} {} held to.".format(
        what, worst["ratio"], worst["color"], worst["ground"], more, bar, "type" if worst["kind"] == "text" else "an exhibit's marks",
        "is" if worst["kind"] == "text" else "are")
    canvas, toned = canvas_of(slide), slide.get("ground") in ("dark", "primary")
    if worst["ground"] == canvas and not toned and grey_of(canvas) < 128:
        # A palette's dark canvas under the colours a light page is drawn in: the deck's tone derives them for the ground.
        field = 'deck.palette.colors["color.canvas"]'
        repair = (" The page's ground is `{}`, {}, a dark canvas under colours drawn for a light page: take `color.canvas` out of "
                  "`deck.palette.colors` and set `deck.tone` to \"dark\" (or the page's `tone` to \"dark\" for this page alone), which "
                  "derives every colour for that ground from the palette.").format(field, canvas)
    else:
        token, nearest = worst.get("token"), _reading(worst["color"], worst["ground"], bar)
        field = 'deck.palette.colors["{}"]'.format(token) if token else None
        fix = "{} ({}:1 on {})".format(nearest[0], nearest[1], worst["ground"]) if nearest else "a colour further from {}".format(worst["ground"])
        repair = (" {} drawn in {}: set {} to {}, the nearest colour that reads there - every page drawing that token takes it - or set "
                  "the page on a ground with `tone` (\"dark\" or \"primary\", on the deck or the page), which derives every colour for "
                  "it.").format("The type is" if worst["kind"] == "text" else "The marks are", "`{}`".format(token) if token else worst["color"],
                                "`{}`".format(field) if field else "its colour", fix)
    findings.append(finding(slide_no, "GROUND_CONTRAST", {**worst, "count": len(lost), **({"field": field} if field else {})}, bar, said + repair))


# A figure that draws a baseline or an axis has said it is a plot, and a plot's
# marks are read as sizes. `steps`, `funnel`, `process` and the rest draw equal
# blocks on purpose - they say order, not magnitude - which is right until the
# author prints quantities on them.
FIGURE_GROUND = re.compile(r"^([a-z]+)-(baseline|axis|rail)$")
# A quantity is a number and what it counts or measures: the symbol or the word
# written after it ("126 minutes", "40%", "12 stores"). Numbers read in one
# unit are compared; the unit is read as written, a plural's "s" aside.
QUANTITY = re.compile(r"(\d[\d,]*(?:\.\d+)?)\s*(%|[^\W\d_]+)")


def gate_unscaled_figure(slide_no, slide, findings):
    """UNSCALED_FIGURE. Equal blocks under an axis, with unequal numbers on them.

    A five-step staircase inside a plot frame with a baseline, its blocks all
    one height, labelled 126, 143, 136, 148 and 330 minutes, draws the
    330-minute payoff the size of the 126-minute opener. The figure's geometry
    contradicts its own labels, and a reader who notices reads every other
    figure in the deck twice.

    The answer is not to scale a staircase: a staircase says sequence. It is to
    take the quantities off it and draw them where size means something, or to
    drop the plot furniture so the figure stops claiming to be one.
    """
    nodes = slide.get("nodes", [])
    families = {m.group(1) for m in (FIGURE_GROUND.match(str(n.get("role") or "")) for n in nodes) if m}
    for family in sorted(families):
        blocks = [n for n in nodes if str(n.get("role") or "") == f"{family}-block" and n.get("type") != "text"]
        if len(blocks) < 3:
            continue
        sizes = {(round((n.get("frame") or {}).get("width", 0)), round((n.get("frame") or {}).get("height", 0)))
                 for n in blocks}
        if len(sizes) > 1:
            continue  # the figure draws its marks to something
        values = {}
        for node in nodes:
            role = str(node.get("role") or "")
            if not role.startswith(f"{family}-") or node.get("type") != "text":
                continue
            match = QUANTITY.search(source_text(node))
            if match:
                unit = match.group(2).lower()
                values.setdefault(unit[:-1] if len(unit) > 2 and unit.endswith("s") else unit, []).append(float(match.group(1).replace(",", "")))
        for unit, found in values.items():
            if len(found) < 3 or min(found) <= 0:
                continue
            if max(found) / min(found) < 1.5:
                continue
            findings.append(finding(
                slide_no, "UNSCALED_FIGURE",
                {"figure": family, "blocks": len(blocks), "values": sorted(found)[:6], "unit": unit},
                f"{max(found):g} drawn larger than {min(found):g}",
                f"This figure draws {len(blocks)} blocks at one size and prints {min(found):g} on one and "
                f"{max(found):g} on another, under its own baseline. A reader reads size as quantity, so the "
                "page says two different things at once. Either take the quantities off the figure and let it "
                "say what it is for - the order of the steps - and draw the numbers as a chart beside it, or "
                "use a chart here instead: this figure cannot draw them.",
            ))
            break


# A figure is the number a tile, a stat or a hero shows: its text role (text-roles.mjs `figure`), or, from a component
# that draws its value without one, the value's own role. What it is read with is prose beside it: a sentence, a lead.
FIGURE_VALUE_ROLE = re.compile(r"^(stat|metric|fact|kpi)-value$")
PARTNER_TEXT_ROLES = {"statement", "lead", "body", "note", "band"}


def _is_figure(node):
    data = node.get("data") or {}
    return data.get("textRole") == "figure" or (not data.get("textRole") and bool(FIGURE_VALUE_ROLE.match(str(node.get("role") or ""))))


def _is_partner(node):
    data = node.get("data") or {}
    role = str(node.get("role") or "")
    if data.get("textRole"):
        return data["textRole"] in PARTNER_TEXT_ROLES
    return role in BODY_ROLES or (role.endswith("-text") and role not in CHART_FURNITURE_ROLES and role not in SOURCE_ROLES)


def _same_row(a, b):
    """Two ink boxes read on one row: the middle of either lies within the other's height."""
    return (a[1] <= b[1] + b[3] / 2 <= a[1] + a[3]) or (b[1] <= a[1] + a[3] / 2 <= b[1] + b[3])


def _apart(a, b):
    """The air between two boxes, 0 where they touch or overlap."""
    dx = max(0.0, max(a[0], b[0]) - min(a[0] + a[2], b[0] + b[2]))
    dy = max(0.0, max(a[1], b[1]) - min(a[1] + a[3], b[1] + b[3]))
    return math.hypot(dx, dy)


def gate_figure_adrift(slide_no, slide, findings):
    """FIGURE_ADRIFT. A figure further from its own sentence than from the rest of the page.

    A figure and the line that says what it counts are one group, and a reader
    groups by proximity: the air inside the group has to be clearly less than
    the air around it. A column of statistics set "30+", "22", "55" and
    "4,000+" left-aligned in a value column as wide as "4,000+" left "30+" 88px
    and "22" 116px short of their sentences while "4,000+" sat 24px off
    its own, with the rows 48px apart: the short figures read as a column of
    their own, and on a page with a picture to their left they read as the
    picture's. The figure is read with nothing.

    Measured on ink (_text_box), not frames: from the right edge of the
    figure's glyphs to the left edge of the first prose on its row. The gap is
    adrift when it is wider than one line of the figure and wider than the air
    between the figure and anything else on the page - the next row's figure,
    the picture beside it, the heading above. A figure with its words set
    under it, within a line, is grouped that way, and the prose on its row
    belongs to the next block. The same fault on a KPI set beside its
    explanation: "45%" left-aligned in two fifths of a box, 108px off "of
    teams rank faster delivery first".
    """
    boxes = []
    for node in slide.get("nodes", []):
        if node.get("type") == "text" and node.get("frame") and word_count(source_text(node)):
            boxes.append((node, _text_box(node)))
        elif node.get("type") == "image" and node.get("frame"):
            frame = node["frame"]
            boxes.append((node, (float(frame.get("x") or 0), float(frame.get("y") or 0),
                                 float(frame.get("width") or 0), float(frame.get("height") or 0))))
    for node, box in boxes:
        if node.get("type") != "text" or not _is_figure(node) or box[2] <= 0 or box[3] <= 0:
            continue
        right = box[0] + box[2]
        row = [(other, ob) for other, ob in boxes if other is not node and _same_row(box, ob) and ob[0] >= right - 1]
        if not row:
            continue
        partner, pbox = min(row, key=lambda item: item[1][0])
        if partner.get("type") != "text" or not _is_partner(partner):
            continue  # the first thing on its row is not its sentence: a picture, a chart's labels, another figure
        inner = pbox[0] - right
        layout = layout_of(node)
        line = layout.get("lineHeight") if isinstance(layout.get("lineHeight"), (int, float)) else box[3]
        if inner <= line:
            continue
        # A figure with its words set close under it (a tile, a hero over its label) is grouped already: the prose on its
        # row is another block's. Words above it are a heading, not its sentence.
        if any(other is not partner and other.get("type") == "text" and not _is_figure(other) and not _same_row(box, ob)
               and min(box[0] + box[2], ob[0] + ob[2]) > max(box[0], ob[0]) and 0 <= ob[1] - (box[1] + box[3]) <= line / 2
               for other, ob in boxes):
            continue
        # The air round the figure: to every other block it does not touch (a panel it sits on, a backdrop, is not a neighbour).
        around = [d for d in (_apart(box, ob) for other, ob in boxes if other is not node and other is not partner) if d > 0]
        outer = min(around) if around else math.inf
        if inner <= outer:
            continue
        figure = source_text(node).strip()
        findings.append(finding(
            slide_no, "FIGURE_ADRIFT",
            {"figure": figure[:24], "text": source_text(partner).strip()[:60], "gap": round(inner),
             "line": round(line), "nearest": round(outer)},
            "a figure nearer its sentence than anything else",
            f"\"{figure}\" stands {round(inner)}px off its sentence, more than one line of the figure ({round(line)}px) "
            f"and more than the {round(outer)}px between it and the nearest other block, so it reads as part of "
            "something else. Set the figure against its sentence: right-align the figures in a column as wide as "
            "the widest of them, a small step before the text (a stat-list does this), or put the sentence under "
            "the figure; keep the gap inside each figure-and-sentence group smaller than the gap between groups.",
        ))


def gate_area_baseline(slide_no, slide, findings):
    """AREA_BASELINE. A filled area whose baseline is not zero.

    An area encodes each value as the area between it and the baseline, so a
    fill drawn down to a floor near the series' low makes a doubling look like
    a five-fold rise: a price line was filled to a floor near its low and a
    share line to about 29%. The chart renderers fill from
    zero or not at all (chart-line.mjs, charts-extra.mjs); this reads the scene
    they drew, so a fill from any other floor - a new renderer's, a hand-drawn
    one - is refused wherever it comes from.
    """
    for node in slide.get("nodes", []):
        if str(node.get("role") or "") != "chart-area":
            continue
        data = node.get("data") or {}
        base = data.get("baselineValue")
        if not isinstance(base, (int, float)) or isinstance(base, bool) or base == 0:
            continue
        findings.append(finding(
            slide_no, "AREA_BASELINE",
            {"node": node.get("id"), "series": data.get("series"), "baselineValue": base},
            "an area filled from zero",
            f"The area under {data.get('series') or 'a series'} is filled down to {base:g}, not to zero, so its "
            "filled height overstates every change. Start the value scale at zero (drop a yMin above zero), or "
            "draw the series as a line, which reads its change off its own scale.",
        ))


def gate_heading_wraps(slide_no, slide, findings):
    """HEADING_WRAPS. The exhibit banner is one line: the measure, the population
    and the period, with the unit inline after it. Two lines means the heading is
    carrying a qualification that belongs in the note, or a unit written as a
    sentence ("$k, published base-salary band" rather than "$k").

    A short unit that will not fit beside a one-line heading is not reported:
    the runtime sets it under the heading. The finding carries what was
    measured - the text, its width on one line and the width the frame gives
    it - so the author cuts the right words by the right amount."""
    for node in text_nodes(slide):
        data = node.get("data") or {}
        wrapped = data.get("headingWrapped")
        if not wrapped:
            continue
        measure = wrapped if isinstance(wrapped, dict) else {}
        text = str(measure.get("text") or source_text(node))
        width, available = measure.get("width"), measure.get("available")
        # The composer measures what of the heading fits its line (registry-chart-title.mjs): the cut to make, exactly.
        fits = measure.get("fits") if isinstance(measure.get("fits"), dict) else None
        room = (f": its first {fits['words']} word{'' if fits['words'] == 1 else 's'} ({fits['characters']} characters) fit, "
                f"so a heading of {fits['characters']} characters or fewer, in words like these, sets on one line" if fits
                else f", about {int(len(text) * available / width)} characters" if width and available else "")
        fit = (f" is {width}px on one line; this frame gives its heading {available}px{room}" if width and available else " wraps")
        if measure.get("reason") == "unit":
            repair = (f"\"{text}\"{fit}. The unit is a phrase, so it cannot sit beside the heading: make it a unit "
                      "(\"$k\", \"% y/y\") and move the basis (\"published base-salary band\") into the note under the page.")
        else:
            repair = (f"\"{text}\"{fit}. Shorten the heading to the measure, the population and the period; "
                      "a qualification belongs in the note. The unit is not the cause - it moves under the heading when it does not fit beside it.")
        findings.append(finding(slide_no, "HEADING_WRAPS", text[:90], "one line", repair))


def _parallel_rows(slide, roles):
    """Text nodes of these roles that stand side by side as one row: the same top, the same width, the same type, each in a
    column of its own. Each row is ordered left to right and carries its measured lines."""
    rows = {}
    for node in text_nodes(slide):
        lines = layout_of(node).get("lines")
        if node.get("role") not in roles or not isinstance(lines, list) or not lines:
            continue
        frame = node.get("frame") or {}
        key = (node.get("role"), round(float(frame.get("y") or 0)), round(float(frame.get("width") or 0) / 4), font_size(node))
        rows.setdefault(key, []).append(node)
    for row in rows.values():
        xs = {round(float((n.get("frame") or {}).get("x") or 0)) for n in row}
        if len(row) >= 2 and len(xs) == len(row):
            yield sorted(row, key=lambda n: float((n.get("frame") or {}).get("x") or 0))


def gate_parallel_leads(slide_no, slide, findings):
    """PARALLEL_LEADS_UNEVEN. Columns side by side under one band are parallel: their leads set on as many lines as each
    other, so each column's body starts on the same line as its neighbours'. A summary set one lead
    on one line beside two leads of two, and the first column's words stood a line clear of their
    heading. Caught here, at authoring, the repair is a few words; the finding names the line each lead must fit."""
    for ordered in _parallel_rows(slide, {"section-heading"}):
        counts = [len(layout_of(n)["lines"]) for n in ordered]
        if len(set(counts)) == 1:
            continue
        target = min(counts)
        # What one line of these leads holds: the first line of the shortest lead that wraps.
        holds = min(len(layout_of(n)["lines"][0]) for n in ordered if len(layout_of(n)["lines"]) > target) if target == 1 else None
        long = [f"\"{source_text(n)}\" ({len(layout_of(n)['lines'])} lines)" for n in ordered if len(layout_of(n)["lines"]) > target]
        said = ", ".join(str(c) for c in counts)
        fit = (f" One line of these columns holds about {holds} characters: cut {'; '.join(long)} to that, so every lead is one line."
               if holds else f" Cut {'; '.join(long)} to {target} lines, or let each lead run to the same count.")
        findings.append(finding(slide_no, "PARALLEL_LEADS_UNEVEN", f"leads on {said} lines", "the same lines in every column",
                                f"The leads of {len(ordered)} parallel columns set on {said} lines, so the bodies under them start out of step.{fit}"))


def gate_parallel_bodies(slide_no, slide, findings):
    """PARALLEL_BODIES_UNEVEN. The words on a row of cards end on the same line: a card a line short is a box with a
    stripe of empty tint. Open columns of prose may end a line apart - a ragged foot of one line is how set prose ends, and
    evening it would pad sentences - but not two: 4, 2 and 3 lines under three parallel leads is a row with a hole in it.
    The repair is a few words a column, so the finding says the line count the row keeps and roughly how many characters
    each column is over or under it."""
    for ordered in _parallel_rows(slide, {"paragraph", "card-text"}):
        counts = [len(layout_of(n)["lines"]) for n in ordered]
        allowed = 0 if ordered[0].get("role") == "card-text" else 1
        if max(counts) - min(counts) <= allowed:
            continue
        # The count most of the row already has; where none leads, the middle one, so no column pads or cuts by much.
        ranked = sorted(counts)
        commonest = max(set(counts), key=lambda c: (counts.count(c), -abs(c - ranked[len(ranked) // 2])))
        target = commonest if counts.count(commonest) > 1 else ranked[len(ranked) // 2]
        per_line = max(len(line) for n in ordered for line in layout_of(n)["lines"])
        moves = []
        for n, c in zip(ordered, counts):
            if c == target:
                continue
            text = source_text(n)
            words = " ".join(text.split()[:6])
            if c > target:
                over = len(layout_of(n)["lines"][-1]) + (c - target - 1) * per_line
                moves.append(f"cut about {over} characters from \"{words}...\" ({c} line{'s' if c != 1 else ''})")
            else:
                under = per_line - len(layout_of(n)["lines"][-1]) + (target - c - 1) * per_line + 1
                moves.append(f"lengthen \"{words}...\" by at least {under} characters ({c} line{'s' if c != 1 else ''}), or cut the others")
        said = ", ".join(str(c) for c in counts)
        findings.append(finding(slide_no, "PARALLEL_BODIES_UNEVEN", f"bodies on {said} lines", f"{target} lines in every column",
                                f"The {len(ordered)} parallel columns end on {said} lines; set each to {target}: {'; '.join(moves)}."))


def gate_stray_word(slide_no, slide, findings):
    """STRAY_WORD. A title or a column's lead that wraps to leave one word on its last line: "Close the service gap and
    defend four / flanks". The stranded word reads as a label of its own, and the line above it says the rest. A short
    label broken where it must ("Chief operating / officer") is not a lead and is not read here."""
    for node in text_nodes(slide):
        if node.get("role") not in {"action-title", "section-heading"}:
            continue
        lines = layout_of(node).get("lines")
        if not isinstance(lines, list) or len(lines) < 2 or len(lines[-1].split()) != 1 or len(source_text(node).split()) < 4:
            continue
        text = source_text(node)
        findings.append(finding(slide_no, "STRAY_WORD", f"\"{lines[-1].strip()}\" alone on line {len(lines)}", "two words or more on a last line",
                                f"\"{text}\" leaves \"{lines[-1].strip()}\" alone on its last line. Cut a word or two so it sets on "
                                f"{len(lines) - 1} line{'s' if len(lines) > 2 else ''}, or recast it so the last line carries a phrase."))


# What each ground in a table is for. A stripe and a label column organise the rows; a highlighted row, column or cell, a
# pill and a scale's cell mean something. Two grounds with different jobs read as one when their colours are as close as a
# stripe is to the page (TABLE_GROUNDS_ALIKE).
TABLE_GROUNDS = {"table-zebra-band": "stripe", "table-label-column": "label column", "table-column-band": "highlighted column",
                 "table-status-pill": "pill"}
GROUNDS_APART = 5.0


def _table_ground(node):
    role, data = node.get("role"), node.get("data") or {}
    if role in TABLE_GROUNDS:
        return TABLE_GROUNDS[role]
    if role == "table-row-band":
        return {"total": "total row", "group": "group row"}.get(str(data.get("rowStyle")), "highlighted row")
    if role == "table-cell":
        return "scale cell" if data.get("cellType") in ("heatmap", "heat") else "highlighted cell"
    return None


def gate_table_grounds_alike(slide_no, slide, findings):
    """TABLE_GROUNDS_ALIKE. In one table, grounds that do different jobs look different: a stripe the colour of the label
    column runs into it, so every second row reads as highlighted; a pale pill the colour of the highlighted row reads as
    a highlight of its own. Each pair of jobs must sit at least as far apart (CIE76) as a stripe sits from the page."""
    canvas = canvas_of(slide)
    tables = {}
    for node in slide.get("nodes") or []:
        job = _table_ground(node)
        fill = color_of((node.get("style") or {}).get("fill"))
        table = (node.get("data") or {}).get("componentInstance")
        if not job or not fill or not table or (canvas and delta_e(fill, canvas) < GROUNDS_APART):
            continue
        tables.setdefault(table, {}).setdefault(job, set()).add(fill.upper())
    for table, jobs in tables.items():
        names = sorted(jobs)
        for i, a in enumerate(names):
            for b in names[i + 1:]:
                if {a, b} == {"scale cell"}:
                    continue
                gap, ca, cb = min((delta_e(x, y), x, y) for x in jobs[a] for y in jobs[b])
                if gap >= GROUNDS_APART:
                    continue
                findings.append(finding(slide_no, "TABLE_GROUNDS_ALIKE", f"{a} {ca} and {b} {cb}: {gap:.1f} apart", f"at least {GROUNDS_APART:.0f} apart",
                                        f"In table {table.split(':')[-1]}, the {a} ({ca}) and the {b} ({cb}) are {gap:.1f} apart, so the one reads as the other. "
                                        "Keep the grounds that organise rows (stripe, label column) neutral and the ones that mean something "
                                        "(highlight, pill, scale) in the palette's hue - leave `color.surfaceMuted` and `color.surfaceTint` to the "
                                        "palette, or set them apart from `color.accentTint` and `color.componentPrimaryTint` - or drop the stripe (`zebra: false`)."))
