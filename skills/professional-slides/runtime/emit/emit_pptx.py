#!/usr/bin/env python3
"""Emit an editable PowerPoint from a resolved scene.

Design goals:
  * The action title is a real title placeholder, so Outline view, Reset Slide and
    template swaps work.
  * Every text box wraps (`wrap="square"`) and carries `<a:normAutofit/>`; paragraphs
    are the author's paragraphs, not the layout engine's wrapped lines. The engine's
    measurement sizes the box; PowerPoint owns the final wrap.
  * Charts are native, workbook-backed chart objects when the component is one
    PowerPoint can express; assembled-shape diagrams are grouped so they move as one.
  * No vendor runtime: python-pptx only. Theme fonts and colours are patched into
    theme1.xml after save so the deck's palette is the PowerPoint theme.
  * The same scene writes the same bytes: the review binds itself to the file's
    hash, so every date the package and its chart workbooks would stamp is set to
    one fixed instant (`finish`).

Usage: emit_pptx.py scene.json out.pptx
"""
from __future__ import annotations

import argparse
import base64
import io
import json
import os
import re
import sys
import zipfile
from datetime import datetime, timezone
from pathlib import Path

from pptx import Presentation
from pptx.chart.data import CategoryChartData, XyChartData
from pptx.dml.color import RGBColor
from pptx.enum.chart import XL_CHART_TYPE, XL_LEGEND_POSITION, XL_LABEL_POSITION, XL_AXIS_CROSSES, XL_TICK_MARK, XL_TICK_LABEL_POSITION
from pptx.enum.shapes import MSO_CONNECTOR, MSO_SHAPE
from pptx.enum.text import MSO_ANCHOR, MSO_AUTO_SIZE, PP_ALIGN
from pptx.oxml.ns import qn
from pptx.shapes.freeform import FreeformBuilder
from pptx.util import Emu, Pt
from lxml import etree

HERE = Path(__file__).resolve().parent
sys.path.insert(0, str(HERE))
sys.path.insert(1, str(HERE.parent / "gates"))
# A label on a fill takes the colour the scene gave it (core.mjs onFill).
from color import on_fill  # noqa: E402
# The renderer's axis ladder (charts.mjs range()).
from nice_ticks import nice_range  # noqa: E402

# Every named geometry's outline, shared with the HTML emitter (html-shapes.mjs).
SHAPE_TABLE = json.loads((HERE / "shape-outlines.json").read_text(encoding="utf-8"))

PX = 914400 / 96  # EMU per CSS px at 96 px/in; slide is 1280x720 px = 13.333x7.5 in

# Roles a native chart replaces. Headings, units and rules stay as editable text.
CHART_PLOT_ROLES = {"chart-mark", "data-label", "category-label", "chart-axis", "axis-label", "chart-gridline",
                    "legend-swatch", "legend-marker", "legend-label", "chart-line", "chart-point", "chart-segment", "chart-area",
                    "chart-wedge", "pie-label", "pie-leader", "chart-baseline", "chart-tick", "reference-line",
                    "reference-label", "chart-annotation", "annotation-leader", "chart-callout", "chart-highlight",
                    "value-label", "series-label", "end-label", "stack-label", "total-label", "axis-title",
                    "chart-hole", "chart-marker", "chart-connector", "chart-bar-axis", "chart-quadrant", "chart-quadrant-label"}
# Single-line labels are sized to their ink; they never wrap, so PowerPoint must not
# re-wrap them on a one-pixel advance difference. Prose keeps wrap="square".
LABEL_ROLES = {"legend-label", "data-label", "category-label", "axis-label", "value-label", "metric-value", "metric-label",
               "metric-delta", "page-number", "source-text", "chart-unit", "process-label", "process-detail-item", "tracker-label", "table-cell",
               "table-header", "pie-label", "reference-label", "end-label", "stack-label", "total-label", "scale-endpoint", "page-tag", "cover-date", "cover-logo", "table-status-label", "table-progress-label", "table-trend-glyph", "chart-badge", "chart-bracket-label", "chart-delta-label", "chart-period-label", "chart-event-label"}
CHROME_COMPONENTS = {"slide-chrome", "page-template", "section", "paragraph", "section-heading",
                     "bullet-list", "insight", "evidence-note", "chart-title", "footnote", "cover"}
NATIVE = {
    "column": XL_CHART_TYPE.COLUMN_CLUSTERED,
    "bar": XL_CHART_TYPE.BAR_CLUSTERED,
    "stacked-column": XL_CHART_TYPE.COLUMN_STACKED,
    "stacked-bar": XL_CHART_TYPE.BAR_STACKED,
    "line": XL_CHART_TYPE.LINE_MARKERS,
    "pie": XL_CHART_TYPE.PIE,
    "donut": XL_CHART_TYPE.DOUGHNUT,
    "area": XL_CHART_TYPE.AREA,
    "scatter": XL_CHART_TYPE.XY_SCATTER,
    "range": XL_CHART_TYPE.BAR_STACKED,
}
# Room past the longest bar for its value label. The label sits outside the mark
# — inside is for a stacked segment, which has no outside — so the scale stops
# short of the plot edge and the number reads on the page, not on the ink.
LABEL_HEADROOM = 1.12
# A word joined by a hyphen ("long-haul", "2015-16"), where PowerPoint would break a line the engine kept whole.
HYPHENED = re.compile(r"\w[-\u2010]\w")


def headroom_stop(largest):
    """The hidden value axis's maximum for bars whose largest value is
    `largest`: the domain the renderer draws (nice_ticks.nice_range,
    charts.mjs range()) from zero to the largest value and its label's
    headroom, so the stop is on the ladder the drawn charts use."""
    return nice_range([0, largest * LABEL_HEADROOM], include_zero=True)["max"]


def line_label_sides(values):
    """Where each point's label goes on a line: a peak's above, a trough's
    below, a point on a rise or fall on the side of its gentler segment, which
    is the side the line leaves open, and an end point whose one segment climbs
    over it beside the point, outward. Mirrors lineLabelSides in charts.mjs."""
    sides = []
    for j, v in enumerate(values):
        prev = values[j - 1] if j > 0 else None
        nxt = values[j + 1] if j + 1 < len(values) else None
        if prev is None and nxt is None:
            sides.append("above")
        elif prev is None:
            sides.append("above" if nxt <= v else "left")
        elif nxt is None:
            sides.append("above" if prev <= v else "right")
        elif v >= prev and v >= nxt:
            sides.append("above")
        elif v <= prev and v <= nxt:
            sides.append("below")
        elif prev < v:
            sides.append("above" if nxt - v < v - prev else "below")
        else:
            sides.append("above" if prev - v < v - nxt else "below")
    return sides


def chart_frame(spec: dict, instance: dict) -> dict:
    """Where the native chart sits: under the heading band the scene drew
    over it, and square for a pie or a donut."""
    f = dict(spec.get("frame") or instance["frame"])
    band = instance.get("_headingBottom")
    if band is not None and band > f["y"]:
        gap = 8
        f["height"] -= (band + gap - f["y"]); f["y"] = band + gap
    if spec["type"] in ("pie", "donut"):
        # A square frame keeps the hole at the frame centre in every renderer,
        # so the centre KPI box lands in the hole.
        side = min(f["width"], f["height"])
        f = {"x": f["x"] + (f["width"] - side) / 2, "y": f["y"] + (f["height"] - side) / 2, "width": side, "height": side}
    return f


def chart_data(spec: dict):
    """The chart's workbook data: its points, or its categories and series."""
    if spec["type"] == "scatter":
        cd = XyChartData()
        for s in spec.get("series") or [{"name": "", "values": []}]:
            ser = cd.add_series(s.get("name") or "Series")
            for p in spec.get("points") or []:
                ser.add_data_point(p.get("x"), p.get("y"))
        return cd
    cd = CategoryChartData()
    # Categories the scene left unlabelled (a crowded period axis, a
    # long ranking) are blank here, so the chart prints what the page
    # planned (core.mjs nativeChartSpec).
    hidden = set(spec.get("hiddenCategoryIndices") or [])
    cd.categories = ["" if i in hidden else c for i, c in enumerate(spec["categories"])]
    for s in spec["series"]:
        cd.add_series(s.get("name") or "Series", s["values"])
    return cd


def label_format(spec: dict):
    """(decimals, number format, grouped): the one precision every value
    label in the chart carries, and whether its numbers take a thousands
    separator."""
    fmt = spec.get("valueFormat") or {}
    if isinstance(fmt, dict) and "decimals" in fmt:
        decimals = int(fmt["decimals"])
    elif isinstance(spec.get("labelDecimals"), int):
        # The precision the drawn chart printed (core.mjs nativeChartSpec).
        decimals = spec["labelDecimals"]
    else:
        # No declared format: labels read the way the drawn charts write them
        # (value-format.mjs decimalsFor). A series rounds as one: whole
        # numbers once any value reaches 100, otherwise one decimal when any
        # value has one.
        values = [v for series in spec.get("series", []) for v in (series.get("values") or []) if isinstance(v, (int, float))]
        fractional = [v for v in values if abs(v - round(v)) > 1e-9]
        if len(values) > 1:
            decimals = 0 if max(abs(v) for v in values) >= 100 else 1 if fractional else 0
        else:
            decimals = 1 if fractional and abs(fractional[0]) < 10 else 0
    # Four figures and up read with a thousands separator, the way the drawn
    # charts write them and every well-made page prints them.
    values_all = [v for series in spec.get("series", []) for v in (series.get("values") or []) if isinstance(v, (int, float))]
    grouped = any(abs(v) >= 1000 for v in values_all)
    # A drawn chart that printed four figures with no separator - a declared
    # format that does not ask for `grouping` (value-format.mjs formatValue) -
    # says so (core.mjs nativeChartSpec), and the native chart prints the same:
    # 5035 in the text plan and 5,035 in PowerPoint was a planned label lost.
    if spec.get("labelGrouped") is False:
        grouped = False
    base = "#,##0" if grouped else "0"
    # A fixed format, never "General": every label in the series carries the
    # one precision, so 12 prints as 12.0 beside 35.8, as the drawn chart
    # prints it.
    number_format = base if decimals == 0 else base + "." + "0" * decimals
    return decimals, number_format, grouped


class CachedFreeform(FreeformBuilder):
    """A freeform whose offset is measured once. python-pptx measures the
    path's offset again for every vertex it writes, which is quadratic in the
    vertices: a coastline of 9,000 points took most of a map-heavy deck's
    emit. The path is complete when it is written, so its offset cannot move."""

    _offset = None

    def convert_to_shape(self, origin_x=Emu(0), origin_y=Emu(0)):
        self._offset = (FreeformBuilder.shape_offset_x.fget(self), FreeformBuilder.shape_offset_y.fget(self))
        try:
            return super().convert_to_shape(origin_x, origin_y)
        finally:
            self._offset = None

    @property
    def shape_offset_x(self):
        return self._offset[0] if self._offset else FreeformBuilder.shape_offset_x.fget(self)

    @property
    def shape_offset_y(self):
        return self._offset[1] if self._offset else FreeformBuilder.shape_offset_y.fget(self)


# The instant every date in the package is set to: SOURCE_DATE_EPOCH when the
# caller sets one (the reproducible-builds convention), else the earliest time
# a zip entry can record.
EPOCH = datetime.fromtimestamp(int(os.environ["SOURCE_DATE_EPOCH"]), timezone.utc) if os.environ.get("SOURCE_DATE_EPOCH") else datetime(1980, 1, 1, tzinfo=timezone.utc)
# The dates a zip entry can record: its DOS date counts years from 1980 in
# seven bits and seconds in two-second steps. An epoch outside them - the
# common SOURCE_DATE_EPOCH=0 is 1970 - stamps the entries at the nearer end,
# and the XML dates, which hold any year, keep the epoch itself.
ZIP_FIRST, ZIP_LAST = (1980, 1, 1, 0, 0, 0), (2107, 12, 31, 23, 59, 58)
CORE_DATE = re.compile(rb"(<dcterms:(created|modified)\b[^>]*>)[^<]*(</dcterms:\2>)")


def zip_stamp(moment: datetime) -> tuple:
    """`moment` as a zip entry's date_time, held to the range a zip records."""
    return min(max(moment.timetuple()[:6], ZIP_FIRST), ZIP_LAST)


def fixed_dates(xml: bytes) -> bytes:
    """docProps/core.xml with its created and modified dates at EPOCH."""
    return CORE_DATE.sub(lambda m: m.group(1) + EPOCH.strftime("%Y-%m-%dT%H:%M:%SZ").encode() + m.group(3), xml)


def repack(data: bytes, rewrite) -> bytes:
    """The zip `data` rewritten entry by entry at EPOCH (zip_stamp):
    `rewrite(name, bytes)` returns each entry's new bytes. Entry times are the
    only other thing a zip stamps with the clock, so a package repacked here is
    a function of its content."""
    buf = io.BytesIO()
    stamp = zip_stamp(EPOCH)
    with zipfile.ZipFile(io.BytesIO(data)) as zin, zipfile.ZipFile(buf, "w", zipfile.ZIP_DEFLATED) as zout:
        for item in zin.infolist():
            info = zipfile.ZipInfo(item.filename, date_time=stamp)
            info.compress_type = zipfile.ZIP_DEFLATED
            info.external_attr = 0o600 << 16
            zout.writestr(info, rewrite(item.filename, zin.read(item.filename)))
    return buf.getvalue()


def emu(px: float) -> int:
    return int(round(px * PX))


def rgb(value: str | None) -> RGBColor | None:
    if not value:
        return None
    v = value.lstrip("#")
    if len(v) == 3:
        v = "".join(c * 2 for c in v)
    return RGBColor.from_string(v.upper())


def style_value(style: dict, key: str, default=None):
    v = style.get(key)
    if isinstance(v, dict) and "value" in v:
        return v["value"]
    return default if v is None else v


def token_colors(scene: dict) -> dict:
    tokens = scene.get("tokens") or (scene["slides"][0]["tokens"] if scene.get("slides") else {})
    return {k: v.get("value") for k, v in tokens.items() if v.get("kind") == "color"}


class Emitter:
    def __init__(self, scene: dict):
        self.scene = scene
        self.prs = Presentation()
        self.prs.slide_width = emu(1280)
        self.prs.slide_height = emu(720)
        self.title_layout = self.prs.slide_layouts[5]  # Title Only
        self.blank_layout = self.prs.slide_layouts[6]
        tokens = scene.get("tokens") or (scene["slides"][0].get("tokens", {}) if scene.get("slides") else {})
        typography = scene.get("typography") or {}
        self.body_font = typography.get("body") or tokens.get("font.body", {}).get("value") or "Arial"
        self.display_font = typography.get("display") or tokens.get("font.display", {}).get("value") or self.body_font
        self.deck_colors = token_colors(scene)
        self.use_colors(self.deck_colors)
        self.stats = {"slides": 0, "text": 0, "native_charts": 0, "grouped": 0, "shapes": 0, "images": 0}

    def use_colors(self, colors: dict):
        """The colours the native charts and the text set outside the scene's
        nodes are drawn in: the slide's own. A page set on a dark or a primary
        ground (core.mjs groundOf) resolves every colour token for that ground,
        and a chart on it drawn in the deck's light-page colours was navy on
        navy."""
        self.colors = colors
        self.series_colors = [self.colors.get(f"color.chartSeries{i}") for i in range(1, 7)]

    # ---------------------------------------------------------------- text
    @staticmethod
    def paragraphs_of(node: dict) -> list[str]:
        layout = (node.get("data") or {}).get("textLayout") or {}
        source = layout.get("source")
        if source is None:
            # Legacy scene without source: collapse the engine's wrapped lines. A blank
            # line marks a real paragraph break; other breaks are wraps.
            lines = layout.get("lines") or str(node.get("text", "")).split("\n")
            paras, cur = [], []
            for line in lines:
                if line.strip() == "":
                    paras.append(" ".join(cur)); cur = []
                else:
                    cur.append(line.strip())
            paras.append(" ".join(cur))
            return paras
        return str(source).split("\n")

    def fill_text_frame(self, tf, node: dict):
        style = node.get("style") or {}
        size = float(style_value(style, "fontSize", 14))
        family = style_value(style, "fontFamily", "Arial")
        color = rgb(style_value(style, "color", "#000000"))
        bold = bool(style.get("bold"))
        align = {"left": PP_ALIGN.LEFT, "center": PP_ALIGN.CENTER, "right": PP_ALIGN.RIGHT}.get(style.get("align"), PP_ALIGN.LEFT)
        layout0 = (node.get("data") or {}).get("textLayout") or {}
        single_label = node.get("role") in LABEL_ROLES and len(layout0.get("lines") or [1]) == 1
        # A label the engine set on two lines or more keeps its breaks (below): re-wrapped by the renderer, "Winter 2015-16"
        # broke at its hyphen into "Winter 2015-" and "16".
        source0 = str(layout0.get("source") if layout0.get("source") is not None else node.get("text", ""))
        set_lines = node.get("role") in LABEL_ROLES and len(layout0.get("lines") or []) > 1 and "\n" not in source0
        tf.word_wrap = not (single_label or set_lines)
        # Text with a word joined by a hyphen keeps the engine's breaks too, as soft breaks in a box that still wraps (as a
        # balanced title does): the engine breaks only at spaces, PowerPoint after a hyphen as well, and its narrower
        # metrics fitted "long-" on one line and "haul" on the next.
        hyphened = not set_lines and len(layout0.get("lines") or []) > 1 and "\n" not in source0 and HYPHENED.search(source0) is not None
        tf.auto_size = MSO_AUTO_SIZE.TEXT_TO_FIT_SHAPE  # <a:normAutofit/>
        tf.vertical_anchor = {"top": MSO_ANCHOR.TOP, "mid": MSO_ANCHOR.MIDDLE, "middle": MSO_ANCHOR.MIDDLE, "bottom": MSO_ANCHOR.BOTTOM}.get(style.get("valign"), MSO_ANCHOR.TOP)
        for side in ("margin_left", "margin_right", "margin_top", "margin_bottom"):
            setattr(tf, side, 0)
        layout = (node.get("data") or {}).get("textLayout") or {}
        runs = layout.get("sourceRuns") or node.get("runs")
        paragraphs = self.paragraphs_of(node)
        first = True
        if ((node.get("data") or {}).get("balanced") or set_lines or hyphened) and layout.get("lines"):
            # A balanced title: the engine chose where its lines break so the
            # last is not a stranded word. A soft break (a:br) at each keeps
            # that break in PowerPoint, whose metrics differ by a few percent,
            # and keeps the title one paragraph for Outline view.
            p = tf.paragraphs[0]
            p.alignment = align
            styled = layout.get("runs") if (layout.get("sourceRuns") or node.get("runs")) else [{"text": "\n".join(layout["lines"]), "bold": bold}]
            for r in styled:
                accent = self._run_color(r)
                for i, piece in enumerate(str(r["text"]).split("\n")):
                    if i:
                        p.add_line_break()
                    if piece:
                        run = p.add_run()
                        run.text = piece
                        self._font(run.font, family, size, bold or r.get("bold", False), accent or color)
            p.line_spacing = 1.0
            return
        if runs:
            # Runs vary in bold and colour (accent, muted); rebuild them per paragraph from the source text.
            text_all = "".join(r["text"] for r in runs)
            src_paras = text_all.split("\n")
            offset = 0
            for pi, para_text in enumerate(src_paras):
                p = tf.paragraphs[0] if first else tf.add_paragraph()
                first = False
                p.alignment = align
                start, end = offset, offset + len(para_text)
                pos = 0
                for r in runs:
                    r_start, r_end = pos, pos + len(r["text"])
                    pos = r_end
                    lo, hi = max(start, r_start), min(end, r_end)
                    if hi <= lo:
                        continue
                    run = p.add_run()
                    run.text = text_all[lo:hi]
                    self._font(run.font, family, size, bold or r.get("bold", False), self._run_color(r) or color)
                offset = end + 1
        else:
            for para_text in paragraphs:
                p = tf.paragraphs[0] if first else tf.add_paragraph()
                first = False
                p.alignment = align
                run = p.add_run()
                run.text = para_text
                self._font(run.font, family, size, bold, color)
        for p in tf.paragraphs:
            p.line_spacing = 1.0  # font-native line box; matches the engine's 1.12em for Arial

    def _run_color(self, run):
        """A run's own colour where it sets one: an accented phrase in the accent, a muted one (a chart heading's
        inline unit) in the secondary text colour; None leaves it the node's."""
        if run.get("accent"):
            return rgb(self.colors.get("color.accent") or self.colors.get("color.componentPrimary"))
        if run.get("muted"):
            return rgb(self.colors.get("color.chartUnit") or self.colors.get("color.textSecondary"))
        return None

    @staticmethod
    def _font(font, family, size, bold, color):
        font.name = family
        font.size = Pt(size)
        font.bold = bool(bold)
        if color is not None:
            font.color.rgb = color

    def add_text(self, slide, node: dict, *, as_title=False):
        f = node["frame"]
        if as_title:
            shape = slide.shapes.title
            shape.left, shape.top, shape.width, shape.height = emu(f["x"]), emu(f["y"]), emu(f["width"]), emu(f["height"])
            tf = shape.text_frame
            # clear placeholder default paragraph
            for p in list(tf.paragraphs)[1:]:
                p._p.getparent().remove(p._p)
            tf.paragraphs[0].text = ""
        else:
            shape = slide.shapes.add_textbox(emu(f["x"]), emu(f["y"]), emu(f["width"]), emu(f["height"]))
            tf = shape.text_frame
        shape.name = f"ps:{node['id']}"
        self.fill_text_frame(tf, node)
        rotate = float((node.get("style") or {}).get("rotate") or 0)
        if rotate and not as_title:
            shape.rotation = rotate
        self.stats["text"] += 1
        return shape

    # --------------------------------------------------------------- shapes
    def add_rect(self, slide, node: dict):
        f = node["frame"]; style = node.get("style") or {}
        radius = float(style_value(style, "radius", 0) or 0)
        kind = MSO_SHAPE.ROUNDED_RECTANGLE if radius > 0 else MSO_SHAPE.RECTANGLE
        shape = slide.shapes.add_shape(kind, emu(f["x"]), emu(f["y"]), emu(max(f["width"], 0.5)), emu(max(f["height"], 0.5)))
        shape.name = f"ps:{node['id']}"
        if radius > 0 and f["width"] and f["height"]:
            shape.adjustments[0] = min(0.5, radius / min(f["width"], f["height"]))
        self._paint(shape, style)
        self._strip_style(shape)
        self._strip_text(shape)
        self.stats["shapes"] += 1
        return shape

    def add_ellipse(self, slide, node: dict):
        f = node["frame"]; style = node.get("style") or {}
        shape = slide.shapes.add_shape(MSO_SHAPE.OVAL, emu(f["x"]), emu(f["y"]), emu(f["width"]), emu(f["height"]))
        shape.name = f"ps:{node['id']}"
        fill = style_value(style, "fill", None)
        if fill and fill != "none":
            shape.fill.solid(); shape.fill.fore_color.rgb = rgb(fill)
            # A translucent disc (a Venn set over its neighbour) keeps its opacity, as a filled shape does in _paint.
            opacity = style.get("opacity")
            if opacity is not None and float(opacity) < 1:
                sf = shape.fill._xPr.find(qn("a:solidFill"))
                clr = sf[0] if sf is not None and len(sf) else None
                if clr is not None:
                    etree.SubElement(clr, qn("a:alpha")).set("val", str(int(float(opacity) * 100000)))
        else:
            shape.fill.background()
        stroke = style_value(style, "stroke", None)
        if stroke and stroke != "none":
            shape.line.color.rgb = rgb(stroke); shape.line.width = Pt(float(style_value(style, "lineWidth", 1) or 1) * 0.75)
        else:
            shape.line.fill.background()
        self._strip_style(shape)
        self._strip_text(shape)
        self.stats["shapes"] += 1
        return shape

    # The outline of every named geometry is one table, shape-outlines.json, which
    # the HTML emitter draws from too (the file says how a coordinate is written).
    # A geometry used to be mapped here to an Office preset and nudged by its
    # adjustment handles, and the preset was not the polygon HTML drew: a label
    # measured to sit inside the scene's arrow spilled out of PowerPoint's.
    # So a named geometry is written as a freeform of its outline, except the
    # few in the table's `presets`, whose preset path is proved to be the outline
    # (test_shape_outlines) and which keep their name and handle in PowerPoint.
    OUTLINES = SHAPE_TABLE["outlines"]
    PRESETS = SHAPE_TABLE["presets"]

    @classmethod
    def outline(cls, geometry: str, width: float, height: float):
        """A named geometry's outline in the unit square of a width x height frame."""
        short = min(width, height)
        along = lambda value, length: value[0] + (value[1] * short / length if length else 0) if isinstance(value, list) else value
        return [(along(x, width), along(y, height)) for x, y in cls.OUTLINES[geometry]]

    def _paint(self, shape, style: dict):
        fill = style_value(style, "fill", None)
        if fill and fill != "none":
            shape.fill.solid(); shape.fill.fore_color.rgb = rgb(fill)
            opacity = style.get("opacity")
            if opacity is not None and float(opacity) < 1:
                sf = shape.fill._xPr.find(qn("a:solidFill"))
                clr = sf[0] if sf is not None and len(sf) else None
                if clr is not None:
                    etree.SubElement(clr, qn("a:alpha")).set("val", str(int(float(opacity) * 100000)))
        else:
            shape.fill.background()
        stroke = style_value(style, "stroke", None)
        if stroke and stroke != "none":
            shape.line.color.rgb = rgb(stroke)
            shape.line.width = Pt(float(style_value(style, "lineWidth", 1) or 1) * 0.75)
            if style.get("lineCap") == "round" or style.get("iconStroke"):
                ln = shape.line._get_or_add_ln()
                ln.set("cap", "rnd")
                join = etree.SubElement(ln, qn("a:round"))
        else:
            shape.line.fill.background()
        rotate = float(style.get("rotate") or 0)
        if rotate:
            shape.rotation = rotate
        if style.get("flipH") or style.get("flipV"):
            xfrm = shape._element.spPr.find(qn("a:xfrm"))
            if xfrm is not None:
                if style.get("flipH"): xfrm.set("flipH", "1")
                if style.get("flipV"): xfrm.set("flipV", "1")

    def _freeform(self, slide, node: dict, paths, *, closed=True):
        """paths: list of point lists in scene px (absolute). One freeform, several subpaths."""
        f = node["frame"]
        first = paths[0][0]
        fb = CachedFreeform.new(slide.shapes, emu(first[0]), emu(first[1]), 1.0, 1.0)
        for i, path in enumerate(paths):
            pts = [(emu(x), emu(y)) for x, y in path]
            if i:
                fb.move_to(*pts[0])
            fb.add_line_segments(pts[1:], close=closed)
        shape = fb.convert_to_shape(0, 0)
        shape.name = f"ps:{node['id']}"
        self._paint(shape, node.get("style") or {})
        self._strip_style(shape)
        self._strip_text(shape)
        self.stats["shapes"] += 1
        return shape

    def add_shape(self, slide, node: dict):
        f = node["frame"]; style = node.get("style") or {}; data = node.get("data") or {}
        geometry = data.get("geometry", "rect")
        if geometry == "customPolygon":
            paths = [[(f["x"] + float(x) * f["width"], f["y"] + float(y) * f["height"]) for x, y in path] for path in data.get("paths") or []]
            return self._freeform(slide, node, paths) if paths else self.add_rect(slide, node)
        if geometry == "iconPath":
            # Icon strokes: unit-square polylines, open unless the path says closed.
            paths = data.get("paths") or []
            pts = [[(f["x"] + float(x) * f["width"], f["y"] + float(y) * f["height"]) for x, y in path["points"]] for path in paths]
            closed = [bool(path.get("closed")) for path in paths]
            first = pts[0][0]
            fb = CachedFreeform.new(slide.shapes, emu(first[0]), emu(first[1]), 1.0, 1.0)
            for i, path in enumerate(pts):
                ep = [(emu(x), emu(y)) for x, y in path]
                if i:
                    fb.move_to(*ep[0])
                fb.add_line_segments(ep[1:], close=closed[i])
            shape = fb.convert_to_shape(0, 0)
            shape.name = f"ps:{node['id']}"
            self._paint(shape, {**style, "iconStroke": True})
            self._strip_style(shape); self._strip_text(shape)
            self.stats["shapes"] += 1
            return shape
        if geometry == "quoteCallout":
            body = f["height"] * float(data.get("bodyRatio", 0.8))
            cc = f["x"] + f["width"] * float(data.get("caretCenterRatio", 0.2))
            ch = f["width"] * float(data.get("caretWidthRatio", 0.1)) / 2
            left, right, top, bottom, tip = f["x"], f["x"] + f["width"], f["y"], f["y"] + body, f["y"] + f["height"]
            # The bubble's corners are rounded as the HTML emitter rounds them (html-shapes.mjs
            # quoteCalloutPath: a quadratic curve through each corner). A freeform holds straight
            # segments only, so each curve is written as a few of them.
            r = max(0.0, min(f["width"], f["height"]) * float(data.get("cornerRadiusRatio", 0)))
            def corner(start, control, end, steps=6 if r else 1):
                return [((1 - t) ** 2 * start[0] + 2 * (1 - t) * t * control[0] + t * t * end[0],
                         (1 - t) ** 2 * start[1] + 2 * (1 - t) * t * control[1] + t * t * end[1]) for t in (i / steps for i in range(1, steps + 1))]
            path = [(left + r, top), (right - r, top), *corner((right - r, top), (right, top), (right, top + r)),
                    (right, bottom - r), *corner((right, bottom - r), (right, bottom), (right - r, bottom)),
                    (cc + ch, bottom), (cc, tip), (cc - ch, bottom),
                    (left + r, bottom), *corner((left + r, bottom), (left, bottom), (left, bottom - r)),
                    (left, top + r), *corner((left, top + r), (left, top), (left + r, top))]
            return self._freeform(slide, node, [path])
        if geometry == "rect":
            return self.add_rect(slide, node)
        if geometry not in self.OUTLINES:
            # The HTML emitter refuses a name it cannot draw; drawing a rectangle
            # here instead would ship a deck whose shape is silently the wrong one.
            raise ValueError(f"Unsupported PPTX scene geometry: {geometry}")
        # A hairline-thin frame still needs a size PowerPoint will open.
        width, height = max(f["width"], 0.5), max(f["height"], 0.5)
        preset = self.PRESETS.get(geometry)
        if preset is None:
            return self._freeform(slide, node, [[(f["x"] + x * width, f["y"] + y * height) for x, y in self.outline(geometry, width, height)]])
        shape = slide.shapes.add_shape(MSO_SHAPE.from_xml(preset["prst"]), emu(f["x"]), emu(f["y"]), emu(width), emu(height))
        shape.name = f"ps:{node['id']}"
        # Written even where it is the preset's default, so the file states the
        # outline the table proved rather than leaning on PowerPoint's defaults.
        for index, value in enumerate(preset["adjustments"]):
            shape.adjustments[index] = value
        self._paint(shape, style)
        self._strip_style(shape)
        self._strip_text(shape)
        self.stats["shapes"] += 1
        return shape

    def add_wedge(self, slide, node: dict):
        import math
        f = node["frame"]; data = node.get("data") or {}
        cx, cy = f["x"] + f["width"] / 2, f["y"] + f["height"] / 2
        r = min(f["width"], f["height"]) / 2
        a0, a1 = float(data.get("startAngle", 0)), float(data.get("endAngle", 90))
        steps = max(2, int(abs(a1 - a0) / 4))
        pts = [(cx, cy)] + [(cx + r * math.cos(math.radians(a0 + (a1 - a0) * i / steps)), cy + r * math.sin(math.radians(a0 + (a1 - a0) * i / steps))) for i in range(steps + 1)]
        return self._freeform(slide, node, [pts])

    def add_line(self, slide, node: dict):
        f = node["frame"]; style = node.get("style") or {}
        d = node.get("data") or {}
        # Line endpoints live on the node (or its data); the frame is only the
        # bounding box, so a rising line must not be read as top-left → bottom-right.
        pick = lambda key, fallback: node.get(key, d.get(key, f.get(key, fallback)))
        x1 = pick("x1", f["x"]); y1 = pick("y1", f["y"])
        x2 = pick("x2", f["x"] + f["width"]); y2 = pick("y2", f["y"] + f["height"])
        conn = slide.shapes.add_connector(MSO_CONNECTOR.STRAIGHT, emu(x1), emu(y1), emu(x2), emu(y2))
        conn.name = f"ps:{node['id']}"
        self._strip_style(conn)
        stroke = style_value(style, "stroke", None) or style_value(style, "color", "#000000")
        conn.line.color.rgb = rgb(stroke)
        conn.line.width = Pt(float(style_value(style, "lineWidth", 1) or 1) * 0.75)
        dash = style.get("dash") or style.get("lineDash")
        if dash and str(dash).lower() not in ("solid", "none", "false"):
            from pptx.enum.dml import MSO_LINE_DASH_STYLE
            conn.line.dash_style = MSO_LINE_DASH_STYLE.DASH
        data = node.get("data") or {}
        if data.get("endArrow") or data.get("startArrow"):
            ln = conn.line._get_or_add_ln()
            if data.get("startArrow"):
                etree.SubElement(ln, qn("a:headEnd")).set("type", "triangle")
            if data.get("endArrow"):
                etree.SubElement(ln, qn("a:tailEnd")).set("type", "triangle")
        self.stats["shapes"] += 1
        return conn

    def add_image(self, slide, node: dict):
        f = node["frame"]
        data = (node.get("data") or {})
        uri = data.get("dataUri") or node.get("dataUri") or data.get("src")
        if not uri:
            return None
        if str(uri).startswith("data:"):
            blob = base64.b64decode(uri.split(",", 1)[1])
            stream = io.BytesIO(blob)
        else:
            stream = str(uri)
        pic = slide.shapes.add_picture(stream, emu(f["x"]), emu(f["y"]), emu(f["width"]), emu(f["height"]))
        crop = data.get("crop")
        if crop:
            pic.crop_left = float(crop.get("left", 0))
            pic.crop_right = float(crop.get("right", 0))
            pic.crop_top = float(crop.get("top", 0))
            pic.crop_bottom = float(crop.get("bottom", 0))
        if data.get("circular"):
            geometry = pic._element.spPr.find(qn("a:prstGeom"))
            geometry.set("prst", "ellipse")
        # A picture that carries a stroke (a flag's hairline) draws it as the
        # picture's own outline, so the edge moves and resizes with the picture.
        stroke = style_value(node.get("style") or {}, "stroke", None)
        if stroke and stroke != "none":
            pic.line.color.rgb = rgb(stroke)
            pic.line.width = Pt(float(style_value(node.get("style") or {}, "lineWidth", 1) or 1) * 0.75)
        # The picture's alt text is what it shows, and its title the credit it
        # was cleared under: python-pptx writes the file's name ("image.png")
        # as the description, which a screen reader reads aloud as the picture.
        frame_props = pic._element.nvPicPr.cNvPr
        if str(data.get("alt") or "").strip():
            frame_props.set("descr", str(data["alt"]).strip())
        if str(data.get("authorization") or "").strip():
            frame_props.set("title", str(data["authorization"]).strip())
        pic.name = f"ps:{node['id']}"
        self.stats["images"] += 1
        return pic

    @staticmethod
    def _strip_style(shape):
        """Remove the theme style reference so no shadow/effect is inherited."""
        el = shape._element
        for style in el.findall(qn("p:style")):
            el.remove(style)

    @staticmethod
    def _strip_text(shape):
        # autoshapes get an empty <p:txBody>; leave it but ensure no phantom text
        if shape.has_text_frame:
            shape.text_frame.text = ""

    # --------------------------------------------------------------- charts
    def add_native_chart(self, slide, instance: dict):
        spec = instance["nativeChart"]
        ctype = NATIVE.get(spec["type"])
        if ctype is None:
            return None
        f = chart_frame(spec, instance)
        gf = slide.shapes.add_chart(ctype, emu(f["x"]), emu(f["y"]), emu(f["width"]), emu(f["height"]), chart_data(spec))
        gf.name = f"ps:{instance['instanceId']}:chart"
        chart = gf.chart
        chart.font.name = self.body_font
        chart.font.size = Pt(10)
        # The chart's own text - axis labels, the legend, labels set no colour of
        # their own - takes the theme's text colour, which is the deck's ink. A
        # page whose ink is not the deck's (a page on another ground) says its own.
        if self.colors.get("color.ink") != self.deck_colors.get("color.ink"):
            chart.font.color.rgb = rgb(self.colors.get("color.ink"))
        chart.has_title = False
        chart.has_legend = bool(spec.get("legend"))
        if chart.has_legend:
            chart.legend.position = XL_LEGEND_POSITION.TOP
            chart.legend.include_in_layout = False
            chart.legend.font.size = Pt(10)
        plot = chart.plots[0]
        kind = spec["type"]
        decimals, number_format, grouped = label_format(spec)
        if kind not in ("pie", "donut", "scatter"):
            self._chart_axes(chart, plot, spec, grouped)
        if spec.get("dataLabels", True) and kind != "range":
            self._plot_labels(plot, spec, number_format)
        for i, ser in enumerate(plot.series):
            self._style_series(ser, i, spec, number_format, decimals)
        # A value label is one number on one line. Wrapped, LibreOffice breaks a value on a narrow mark at its separator
        # ("269," over "979", on a waterfall) and the saved page no longer reads the number the scene drew.
        for body in chart._chartSpace.iter(qn("a:bodyPr")):
            if body.getparent().tag == qn("c:txPr") and body.getparent().getparent().tag in (qn("c:dLbls"), qn("c:dLbl")):
                body.set("wrap", "none")
        if kind == "donut" and spec.get("center"):
            self._donut_center(slide, f, spec, instance)
        self.stats["native_charts"] += 1
        return gf

    def _chart_axes(self, chart, plot, spec: dict, grouped: bool):
        """Bar weight, the value axis on the scene's domain and step, and the
        category axis, for every native chart with axes."""
        kind = spec["type"]
        is_range = kind == "range"
        # Bar weight follows the category count, as in the drawn charts:
        # few categories take fat bars, many take thinner ones.
        categories = len(spec.get("categories") or [])
        plot.gap_width = 80 if is_range else 35 if categories <= 3 else 45 if categories <= 6 else 60
        if kind in ("column", "bar"):
            plot.overlap = 0
        if is_range:
            plot.overlap = 100
        va = chart.value_axis
        va.has_major_gridlines = bool(spec.get("gridlines"))
        if va.has_major_gridlines and self.colors.get("color.chartGrid") != self.deck_colors.get("color.chartGrid"):
            va.major_gridlines.format.line.color.rgb = rgb(self.colors.get("color.chartGrid"))
        va.visible = spec.get("showValueAxis", not spec.get("dataLabels", True))
        va.tick_labels.font.size = Pt(10)  # chart furniture floor is 10 pt
        if spec.get("yMin") is not None:
            va.minimum_scale = spec["yMin"]
        if spec.get("yMax") is not None:
            va.maximum_scale = spec["yMax"]
        elif kind in ("column", "bar") and spec.get("dataLabels", True):
            # Value labels belong outside the mark, so the longest bar needs
            # room past its end: give the hidden value axis a headroom stop
            # above the largest value. Without it PowerPoint runs the bar to
            # the plot edge and the label has nowhere to go but inside.
            vals = [v for s in spec.get("series", []) for v in (s.get("values") or []) if isinstance(v, (int, float))]
            if vals and min(vals) >= 0 and max(vals) > 0:
                va.maximum_scale = headroom_stop(max(vals))
        if spec.get("yMajorUnit") is not None:
            va.major_unit = spec["yMajorUnit"]
            # One precision down the axis, as the drawn axis prints it:
            # 0.0, 2.5, 5.0 rather than General's 0, 2.5, 5.
            ticks = [spec.get("yMin") or 0, spec.get("yMax") or 0, spec["yMajorUnit"]]
            places = max(len(f"{float(t):.12g}".partition(".")[2]) for t in ticks)
            # Four figures and up take the separator the drawn axis prints (chart-axes.mjs axisTickText): left to
            # PowerPoint's General format, 12,000 in the scene came out 12000 on the saved page.
            big = max(abs(float(t)) for t in ticks) >= 1000
            va.tick_labels.number_format = ("#,##0" if big else "0") + ("." + "0" * min(places, 6) if places else "")
            va.tick_labels.number_format_is_linked = False
        ca = chart.category_axis
        # A crowded row of bars names every member at 8pt in the scene
        # (charts.mjs ROW_LABEL_MIN); the native chart sets the same size.
        ca.tick_labels.font.size = Pt(min(10, spec.get("labelPt") or 10))
        if kind not in ("bar", "stacked-bar", "range"):
            # Keep category labels below the plot when zero crosses signed
            # data; labels at the zero line collide with near-zero marks.
            ca.tick_label_position = XL_TICK_LABEL_POSITION.LOW
        if kind in ("bar", "stacked-bar", "range"):
            ca.reverse_order = True  # first category at the top, as authored
            va.crosses = XL_AXIS_CROSSES.MAXIMUM if False else va.crosses
        ca.has_major_gridlines = False
        ca.major_tick_mark = XL_TICK_MARK.NONE
        va.major_tick_mark = XL_TICK_MARK.NONE
        ca.format.line.color.rgb = rgb(self.colors.get("color.rule", "#929BA3"))
        va.format.line.fill.background()

    @staticmethod
    def _plot_labels(plot, spec: dict, number_format: str):
        """The plot's data labels: the chart's loudest number, placed as the
        scene placed its labels for this kind of chart."""
        kind = spec["type"]
        plot.has_data_labels = True
        dl = plot.data_labels
        dl.font.size = Pt(min(11, spec.get("labelPt") or 11))   # data labels are the chart's loudest number
        dl.font.bold = bool(spec.get("labelBold", True))
        dl.number_format = number_format
        dl.number_format_is_linked = False
        if kind in ("column", "bar"):
            dl.position = XL_LABEL_POSITION.OUTSIDE_END
        elif kind == "line":
            # Office's default right-of-point labels intersect rising
            # segments. Values belong above the markers; explicit series
            # end labels retain their separate right-side placement below.
            dl.position = XL_LABEL_POSITION.ABOVE
        elif kind in ("pie", "donut"):
            # The scene prints each slice's share ("54%") inside the slice,
            # measured to fit it (charts.mjs partToWhole). LibreOffice gives an
            # outside label only the sliver between the pie and the frame edge,
            # where a value wraps one character a line, so the native labels
            # say what the scene says, where it says it; a scene that had to
            # set a share outside stays drawn (core.mjs nativeChartSpec).
            dl.show_value = False
            dl.show_percentage = True
            dl.number_format = "0%"
            dl.position = XL_LABEL_POSITION.CENTER

    def _series_color(self, spec: dict, i: int):
        """Series `i`'s colour from the palette, the comparator grey where the runtime would."""
        idx = spec.get("colorIndices")
        ci = idx[i] if idx and i < len(idx) else i
        color = self.series_colors[ci % len(self.series_colors)] if self.series_colors else None
        tokens = spec.get("seriesTokens")
        if tokens and i < len(tokens) and tokens[i] in self.colors:
            # The line as the scene stroked it, a shade where its palette colour was too close to another's.
            return self.colors[tokens[i]]
        if spec.get("peerToken") and ci == 0:
            # A highlighted bar's peers in the colour the scene drew them in.
            color = self.colors.get(spec["peerToken"], color)
        if len(spec["series"]) == 2 and not idx and spec["type"] not in ("range", "line", "area"):
            # The scene decides which peer is the point (focusIndex, from
            # its painted marks); without one the second is the grey.
            focus = spec.get("focusIndex")
            if focus is not None and i == focus:
                color = self.colors.get("color.chartSubject", color)
            elif i == (1 if focus is None else 1 - focus):
                color = self.colors.get("color.chartComparator", color)
        return color

    def _style_series(self, ser, i: int, spec: dict, number_format: str, decimals: int):
        """Series `i`'s fill and labels, and its points', as the scene drew them."""
        kind = spec["type"]
        color = self._series_color(spec, i)
        if kind == "range" and i == 0:
            # invisible base: the bar floats from low to high
            ser.format.fill.background(); ser.format.line.fill.background()
            return
        if kind in ("stacked-column", "stacked-bar") and spec.get("dataLabels", True):
            # A zero segment has no area. Preserve its workbook value,
            # but do not let Office place a label on the category axis.
            labels = ser._element.get_or_add_dLbls()
            for j, value in enumerate(spec["series"][i]["values"]):
                if value == 0 and labels is not None:
                    label = etree.SubElement(labels, qn("c:dLbl"))
                    etree.SubElement(label, qn("c:idx")).set("val", str(j))
                    etree.SubElement(label, qn("c:delete")).set("val", "1")
        if color and kind not in ("pie", "donut"):
            fill = ser.format.fill
            fill.solid(); fill.fore_color.rgb = rgb(color)
            bars = kind in ("column", "bar", "stacked-column", "stacked-bar")
            single = len(spec["series"]) == 1
            if kind in ("stacked-column", "stacked-bar") and spec.get("dataLabels", True):
                self._segment_labels(ser, spec, color, number_format)
            if kind == "line":
                self._line_labels(ser, spec, i, color, number_format)
            if bars and single and spec.get("dataLabels", True):
                self._bar_labels(ser, spec, number_format)
            if bars and single:
                self._bar_point_fills(ser, spec, color)
            if kind == "line" and spec.get("endLabels"):
                self._end_label(ser, spec, i, color, decimals)
            if kind == "range":
                self._range_labels(ser, spec)
        elif kind in ("pie", "donut"):
            self._slice_fills(ser, spec)

    def _segment_labels(self, ser, spec: dict, color, number_format: str):
        # Segment labels sit inside their segment, in whichever of
        # white and ink reads better on it (on_fill), so every segment reads.
        sdl = ser.data_labels
        sdl.show_value = True
        sdl.number_format = number_format; sdl.number_format_is_linked = False
        sdl.font.size = Pt(11); sdl.font.bold = bool(spec.get("labelBold", True))
        sdl.position = XL_LABEL_POSITION.CENTER
        sdl.font.color.rgb = rgb(on_fill(color, self.colors.get("color.onPrimary", "#FFFFFF"), self.colors.get("color.ink", "#000000")))

    @staticmethod
    def _line_labels(ser, spec: dict, i: int, color, number_format: str):
        ser.format.line.color.rgb = rgb(color)
        ser.format.line.width = Pt(2.25)
        ser.smooth = False
        # A per-point endpoint override creates a series label block
        # in Office. Set its value policy before adding that override.
        sdl = ser.data_labels
        sdl.show_value = bool(spec.get("pointDataLabels", spec.get("dataLabels", True)))
        sdl.number_format = number_format; sdl.number_format_is_linked = False
        sdl.font.size = Pt(11); sdl.font.bold = bool(spec.get("labelBold", True))
        sdl.position = XL_LABEL_POSITION.ABOVE
        # Above every marker put a trough's label on the two
        # segments meeting under it; each point takes the side its
        # segments leave free (line_label_sides, as the scene does).
        if not sdl.show_value:
            return
        values = spec["series"][i]["values"]
        for j, side in enumerate(line_label_sides(values)):
            if side == "above" or (spec.get("endLabels") and j == len(values) - 1):
                continue
            lab = ser.points[j].data_label
            lab.position = {"below": XL_LABEL_POSITION.BELOW, "left": XL_LABEL_POSITION.LEFT, "right": XL_LABEL_POSITION.RIGHT}[side]
            lab.font.size = Pt(11); lab.font.bold = bool(spec.get("labelBold", True))
            dlbl = lab._dLbl
            if dlbl is not None and dlbl.find(qn("c:numFmt")) is None:
                fmt = etree.Element(qn("c:numFmt")); fmt.set("formatCode", number_format); fmt.set("sourceLinked", "0")
                dlbl.find(qn("c:idx")).addnext(fmt)
            if dlbl is not None and dlbl.find(qn("c:showVal")) is not None:
                dlbl.find(qn("c:showVal")).set("val", "1")

    def _bar_labels(self, ser, spec: dict, number_format: str):
        # Series-level labels first (a per-point override otherwise
        # creates a series block that hides the other labels), then
        # highlight the answer, lighten the forecast, and put the label
        # inside a bar that is wide enough to carry it in white.
        sdl = ser.data_labels
        sdl.show_value = True
        sdl.number_format = number_format; sdl.number_format_is_linked = False
        sdl.font.size = Pt(11); sdl.font.bold = bool(spec.get("labelBold", True))
        sdl.font.color.rgb = rgb(self.colors.get("color.ink", "#000000"))
        if spec["type"] in ("column", "bar"):
            sdl.position = XL_LABEL_POSITION.OUTSIDE_END
        # Values the scene left unprinted (a ranking labelled on
        # the rows it names) are deleted point by point, as above.
        # A point's dLbl leads the dLbls block (schema order).
        for j in spec.get("hiddenLabelIndices") or []:
            labels = ser._element.get_or_add_dLbls()
            label = etree.Element(qn("c:dLbl"))
            etree.SubElement(label, qn("c:idx")).set("val", str(j))
            etree.SubElement(label, qn("c:delete")).set("val", "1")
            points = labels.findall(qn("c:dLbl"))
            if points:
                points[-1].addnext(label)
            else:
                labels.insert(0, label)

    def _bar_point_fills(self, ser, spec: dict, color):
        """The highlighted bar in the token the scene drew it in, the forecast
        lightened, and a two-bar contrast painted as the scene painted it."""
        kind = spec["type"]
        accent = self.colors.get(spec.get("highlightToken") or "color.chartSubject") or self.colors.get("color.accent")
        forecast = self.colors.get("color.chartSeries6")
        highlight_indices = set(spec.get("highlightIndices") or [])
        forecast_index = spec.get("forecastIndex", -1)
        two_mark_contrast = kind in ("column", "bar") and len(spec["categories"]) == 2 and spec.get("colorIndices") is None and not highlight_indices
        for j, pt in enumerate(ser.points):
            point_color = None
            if j in highlight_indices and accent:
                point_color = accent
            elif kind in ("column", "bar") and forecast_index is not None and forecast_index >= 0 and j >= forecast_index and forecast:
                point_color = forecast
            elif two_mark_contrast:
                point_color = self.colors.get("color.chartSubject" if j == spec.get("focusIndex", 0) else "color.chartComparator", color)
            if point_color:
                pt.format.fill.solid(); pt.format.fill.fore_color.rgb = rgb(point_color)

    @staticmethod
    def _end_label(ser, spec: dict, i: int, color, decimals: int):
        # Preserve both the series identity and its endpoint value.
        last = len(spec["series"][i]["values"]) - 1
        if last < 0:
            return
        lab = ser.points[last].data_label
        lab.position = XL_LABEL_POSITION.RIGHT
        tf = lab.text_frame
        value = spec["series"][i]["values"][last]
        # The chart's one precision, not a whole-number default.
        tf.text = f'{spec["series"][i].get("name") or ""} {value:,.{decimals}f}'
        for p in tf.paragraphs:
            for r in p.runs:
                r.font.size = Pt(10); r.font.bold = True; r.font.color.rgb = rgb(color)

    def _range_labels(self, ser, spec: dict):
        """A floating band's low and high, inside its end."""
        accent = self.colors.get(spec.get("highlightToken") or "color.chartSubject") or self.colors.get("color.accent")
        highlight_indices = set(spec.get("highlightIndices") or [])
        lows, highs = spec.get("low") or [], spec.get("high") or []
        for j, pt in enumerate(ser.points):
            if j in highlight_indices and accent:
                pt.format.fill.solid(); pt.format.fill.fore_color.rgb = rgb(accent)
            lab = pt.data_label
            lab.position = XL_LABEL_POSITION.INSIDE_END
            tf = lab.text_frame
            lo = lows[j] if j < len(lows) else ""; hi = highs[j] if j < len(highs) else ""
            tf.text = f"{lo:g}–{hi:g}" if isinstance(lo, (int, float)) and isinstance(hi, (int, float)) else f"{lo}–{hi}"
            for p in tf.paragraphs:
                for r in p.runs:
                    r.font.size = Pt(10); r.font.bold = True; r.font.color.rgb = rgb(self.colors.get("color.onPrimary", "#FFFFFF"))

    def _slice_fills(self, ser, spec: dict):
        for j, pt in enumerate(ser.points):
            c = self.series_colors[j % len(self.series_colors)]
            if c:
                pt.format.fill.solid(); pt.format.fill.fore_color.rgb = rgb(c)
            if c and spec.get("dataLabels", True):
                # A share sits on its slice: white on a dark fill, ink
                # on a light one, as the scene chose. The per-point
                # label python-pptx creates shows the value and no
                # percentage, so it is set back to the series policy.
                lab = pt.data_label
                lab.font.size = Pt(11); lab.font.bold = bool(spec.get("labelBold", True))
                lab.font.color.rgb = rgb(on_fill(c, self.colors.get("color.onPrimary", "#FFFFFF"), self.colors.get("color.ink", "#000000")))
                dlbl = lab._dLbl
                if dlbl is not None:
                    if dlbl.find(qn("c:numFmt")) is None:
                        fmt_el = etree.Element(qn("c:numFmt")); fmt_el.set("formatCode", "0%"); fmt_el.set("sourceLinked", "0")
                        dlbl.find(qn("c:idx")).addnext(fmt_el)
                    for tag, val in (("c:showVal", "0"), ("c:showPercent", "1")):
                        if dlbl.find(qn(tag)) is not None:
                            dlbl.find(qn(tag)).set("val", val)

    def _donut_center(self, slide, f: dict, spec: dict, instance: dict):
        # The centre KPI: a text box over the hole (value bold, label under).
        center = spec["center"] if isinstance(spec["center"], dict) else {"value": str(spec["center"])}
        w, h = f["width"] * 0.34, f["height"] * 0.3
        box = slide.shapes.add_textbox(emu(f["x"] + (f["width"] - w) / 2), emu(f["y"] + (f["height"] - h) / 2), emu(w), emu(h))
        box.name = f"ps:{instance['instanceId']}:center"
        tf = box.text_frame; tf.word_wrap = True
        tf.vertical_anchor = MSO_ANCHOR.MIDDLE
        p = tf.paragraphs[0]; p.alignment = PP_ALIGN.CENTER
        r = p.add_run(); r.text = str(center.get("value", ""))
        self._font(r.font, self.body_font, 20, True, rgb(self.colors.get("color.ink", "#000000")))
        if center.get("label"):
            p2 = tf.add_paragraph(); p2.alignment = PP_ALIGN.CENTER
            r2 = p2.add_run(); r2.text = str(center["label"])
            self._font(r2.font, self.body_font, 10, False, rgb(self.colors.get("color.textSecondary", "#404040")))

    # ---------------------------------------------------------------- slide
    def emit_slide(self, sl: dict):
        self.use_colors({**self.deck_colors, **{k: v.get("value") for k, v in (sl.get("tokens") or {}).items() if v.get("kind") == "color"}})
        nodes = sl["nodes"]
        instances = {ci["instanceId"]: ci for ci in sl.get("componentInstances", [])}
        title_node = next((n for n in nodes if n["type"] == "text" and n.get("role") in ("action-title", "cover-title", "deck-title", "section-title")), None)
        slide = self.prs.slides.add_slide(self.title_layout if title_node else self.blank_layout)
        if sl.get("hidden"):
            # Out of the slide show (PowerPoint's Hide Slide), still in the file.
            slide._element.set("show", "0")
        canvas = sl.get("tokens", {}).get("color.canvas", {}).get("value") or self.colors.get("color.canvas", "#FFFFFF")
        slide.background.fill.solid()
        slide.background.fill.fore_color.rgb = rgb(canvas)
        skip_instances = set()
        for iid, ci in instances.items():
            if ci.get("nativeChart"):
                heads = [n for n in nodes if (n.get("data") or {}).get("componentInstance") == iid
                         and n.get("role") in ("section-heading", "section-heading-rule", "chart-unit", "chart-heading", "chart-title")]
                ci["_headingBottom"] = max((n["frame"]["y"] + n["frame"]["height"] for n in heads), default=None)
                skip_instances.add(iid)
        # group membership: diagram-like components with several primitives
        member_shapes: dict[str, list] = {}
        title_shape = None
        emitted_charts = set()
        for node in nodes:
            inst = (node.get("data") or {}).get("componentInstance")
            if inst in skip_instances and node.get("role") in CHART_PLOT_ROLES:
                if inst not in emitted_charts:
                    self.add_native_chart(slide, instances[inst])
                    emitted_charts.add(inst)
                continue
            if node is title_node:
                shape = title_shape = self.add_text(slide, node, as_title=True)
            elif node["type"] == "text":
                shape = self.add_text(slide, node)
            elif node["type"] == "rect":
                shape = self.add_rect(slide, node)
            elif node["type"] == "ellipse":
                shape = self.add_ellipse(slide, node)
            elif node["type"] == "line":
                shape = self.add_line(slide, node)
            elif node["type"] == "image":
                shape = self.add_image(slide, node)
            elif node["type"] == "shape":
                shape = self.add_shape(slide, node)
            elif node["type"] == "wedge":
                shape = self.add_wedge(slide, node)
            else:
                shape = self.add_rect(slide, node)
            if shape is not None and inst:
                member_shapes.setdefault(inst, []).append(shape)
        if title_shape is not None:
            # The layout creates the placeholder first; surfaces drawn after it
            # (a dark cover) would hide it. Put it on top of the z-order.
            tree = title_shape._element.getparent()
            tree.remove(title_shape._element); tree.append(title_shape._element)
        for iid, shapes in member_shapes.items():
            comp = instances.get(iid, {}).get("component", "")
            if len(shapes) >= 3 and comp not in CHROME_COMPONENTS and not comp.startswith("chart-"):
                self._group(slide, shapes, f"ps:{iid}:group")
        if sl.get("notes"):
            slide.notes_slide.notes_text_frame.text = str(sl["notes"])
        self.stats["slides"] += 1

    def _group(self, slide, shapes, name):
        grp = slide.shapes.add_group_shape(shapes)
        grp.name = name
        self.stats["grouped"] += 1

    # ---------------------------------------------------------------- theme
    def theme(self, data: bytes) -> bytes:
        """theme1.xml with the scene palette written in, so the deck's theme *is* the palette."""
        slots = {}
        # The deck's own tokens: on a dark deck its theme is dark, and a single
        # page set on another ground does not recolour the deck's theme.
        tokens = self.scene.get("tokens") or (self.scene["slides"][0]["tokens"] if self.scene.get("slides") else {})
        for tid, t in tokens.items():
            if t.get("kind") == "color" and t.get("themeSlot"):
                slots[t["themeSlot"]] = t["value"].lstrip("#").upper()
        root = etree.fromstring(data)
        ns = {"a": "http://schemas.openxmlformats.org/drawingml/2006/main"}
        for slot, hexv in slots.items():
            el = root.find(f".//a:clrScheme/a:{slot}", ns)
            if el is not None:
                for child in list(el):
                    el.remove(child)
                etree.SubElement(el, qn("a:srgbClr")).set("val", hexv)
        for tag, family in (("majorFont", self.display_font), ("minorFont", self.body_font)):
            latin = root.find(f".//a:fontScheme/a:{tag}/a:latin", ns)
            if latin is not None:
                latin.set("typeface", family)
        return etree.tostring(root, xml_declaration=True, encoding="UTF-8", standalone=True)

    def finish(self, path: Path):
        """The saved package, finished: the palette in its theme, and every date
        it and its chart workbooks carry set to EPOCH. python-pptx stamps each
        zip entry with the clock and writes each chart's workbook through
        XlsxWriter, which stamps the workbook's creation date, so two builds of
        one scene differed in those bytes alone and every review bound to the
        first was void for the second."""
        def rewrite(name, data):
            if name == "ppt/theme/theme1.xml":
                return self.theme(data)
            if name == "docProps/core.xml":
                return fixed_dates(data)
            if name.startswith("ppt/embeddings/") and name.endswith(".xlsx"):
                return repack(data, lambda inner, blob: fixed_dates(blob) if inner == "docProps/core.xml" else blob)
            return data
        path.write_bytes(repack(path.read_bytes(), rewrite))

    def run(self, out: Path):
        for sl in self.scene["slides"]:
            self.emit_slide(sl)
        self.prs.save(str(out))
        self.finish(out)
        return self.stats


def main(argv=None):
    ap = argparse.ArgumentParser()
    ap.add_argument("scene"); ap.add_argument("out")
    a = ap.parse_args(argv)
    scene = json.loads(Path(a.scene).read_text())
    stats = Emitter(scene).run(Path(a.out))
    print(json.dumps({"out": a.out, **stats}))


if __name__ == "__main__":
    main()
