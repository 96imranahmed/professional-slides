"""A line chart's end labels, its plot and its series' colours, held where a long deck found them wrong.

A pale context line named itself in the ink, so its black label read as the name of the subject's dot drawn over the
same end. Two lines that ended close together had their labels pushed down from the top, so the second label sat
nearer the third line's end than its own. A long series name ran past the chart's frame to the page edge: the plot
kept a fixed gutter for its end labels whatever they said. End labels and the value labels beside a line's first and
last points started two or three pixels from a marker that had grown wider than the gap allowed for it. A full-width
line under a band of text was drawn in a strip a ninth as tall as it was wide, where every change read flat. And every
context line took the one context grey, so two context lines that crossed could not be told apart.
"""
from __future__ import annotations

import unittest

from node_probe import run_node


def _channels(hex_colour: str) -> list[int]:
    return [int(hex_colour[i:i + 2], 16) for i in (1, 3, 5)]


def _lab(hex_colour: str) -> tuple[float, float, float]:
    def linear(c: float) -> float:
        c /= 255
        return c / 12.92 if c <= 0.04045 else ((c + 0.055) / 1.055) ** 2.4
    r, g, b = (linear(c) for c in _channels(hex_colour))
    x = (0.4124 * r + 0.3576 * g + 0.1805 * b) / 0.95047
    y = 0.2126 * r + 0.7152 * g + 0.0722 * b
    z = (0.0193 * r + 0.1192 * g + 0.9505 * b) / 1.08883
    f = lambda t: t ** (1 / 3) if t > 216 / 24389 else (24389 / 27 * t + 16) / 116
    return 116 * f(y) - 16, 500 * (f(x) - f(y)), 200 * (f(y) - f(z))


def _delta_e(a: str, b: str) -> float:
    return sum((p - q) ** 2 for p, q in zip(_lab(a), _lab(b))) ** 0.5


def _luminance(hex_colour: str) -> float:
    def linear(c: float) -> float:
        c /= 255
        return c / 12.92 if c <= 0.04045 else ((c + 0.055) / 1.055) ** 2.4
    r, g, b = (linear(c) for c in _channels(hex_colour))
    return 0.2126 * r + 0.7152 * g + 0.0722 * b


def _contrast(a: str, b: str) -> float:
    hi, lo = sorted((_luminance(a), _luminance(b)), reverse=True)
    return (hi + 0.05) / (lo + 0.05)


# A probe: one line chart drawn, and for each series its end marker, its end label and the colour it is drawn in.
LINE_PROBE = r"""
import { REGISTRY } from './skills/professional-slides/runtime/registry.mjs';
import { TOKENS, THEME_SLOT_TOKENS, tokenValue } from './skills/professional-slides/runtime/core.mjs';
import { resolvePalette } from './skills/professional-slides/runtime/palettes.mjs';
import { withDesignTokens } from './skills/professional-slides/runtime/design-context.mjs';
// A palette whose context grey is the pale hairline grey, too light to read as type, and whose second and fifth series
// colours are two greys a few levels apart.
const PALE = { base: 'midnight', colors: { 'color.ink': '#051C2C', 'color.surface': '#FFFFFF', 'color.canvas': '#FFFFFF', 'color.rule': '#D4D7DC',
  'color.accent': '#3E6AEF', 'color.chartSeries1': '#3E6AEF', 'color.chartSeries2': '#909192', 'color.chartSeries3': '#B3B8C0',
  'color.chartSeries4': '#C9C9C9', 'color.chartSeries5': '#8A8A8A', 'color.chartSeries6': '#353739' } };
const tokens = resolvePalette(PALE, TOKENS, THEME_SLOT_TOKENS).tokens;
const hex = (c) => (c && typeof c === 'object' ? c.value : c);
const draw = (props, frame) => withDesignTokens(tokens, () => {
  let nodes;
  try { nodes = REGISTRY.get('chart.line').render({ id: 'l', frame, props: { annotations: [], highlights: [], referenceLines: [], ...props } }).nodes; }
  catch (error) { return { error: error.message }; }
  const series = props.series.map((s) => {
    const key = s.name.toLowerCase().replace(/[^a-z0-9]+/g, '-');
    const markers = nodes.filter((n) => n.role === 'chart-marker' && n.id.startsWith(`l:point:${key}:`));
    const end = markers.at(-1), first = markers[0];
    const label = nodes.find((n) => n.data?.labelKind === 'series-end' && n.data.series === s.name);
    const stroke = nodes.find((n) => n.role === 'chart-line' && n.id.startsWith(`l:segment:${key}:`));
    return { name: s.name, stroke: hex(stroke?.style.stroke), marker: end && { ...end.frame }, first: first && { ...first.frame },
      label: label && { text: label.text, frame: { ...label.frame }, colour: hex(label.style.color), align: label.style.align, lines: String(label.text).split('\n').length } };
  });
  const points = nodes.filter((n) => n.data?.labelKind === 'point').map((n) => ({ ...n.frame, text: n.text, align: n.style.align, category: n.data.category, series: n.data.series }));
  const axis = nodes.filter((n) => n.role === 'chart-axis' && n.frame.width === 0)[0];
  return { series, points, plotHeight: axis?.frame.height ?? null, ink: tokenValue('color.ink'), surface: tokenValue('color.surface') };
});
"""


def probe(body: str) -> dict:
    return run_node(LINE_PROBE + body)


class EndLabelIdentityTests(unittest.TestCase):
    def test_a_pale_context_line_names_itself_in_a_readable_shade_of_its_own_colour(self):
        # Set in the ink, the context line's label read as the name of whichever dot sat at its end - the subject's.
        result = probe(r"""
const props = { categories: ['2019', '2020', '2021', '2022', '2023'], directLabels: 'end', focusSeries: 'Subject',
  series: [{ name: 'Context', values: [80, 22, 20, 62, 84.5] }, { name: 'Subject', values: [68, 23, 37, 65, 84.4] }] };
console.log(JSON.stringify(draw(props, { x: 60, y: 160, width: 572, height: 380 })));
""")
        context = next(s for s in result["series"] if s["name"] == "Context")
        colour, line, ink = context["label"]["colour"], context["stroke"], result["ink"]
        self.assertNotEqual(colour.upper(), ink.upper(), "a context line's label is not set in the page's ink")
        self.assertGreaterEqual(_contrast(colour, result["surface"]), 2.5, "the shade still reads as type")
        # A darker shade in the line's own family: nearer the line's colour than the ink is.
        self.assertLess(_delta_e(colour, line), _delta_e(ink, line))

    def test_end_labels_pushed_apart_stay_nearer_their_own_end_than_any_other(self):
        # Pushed down from the top, the second of two labels whose lines met sat nearer the next line's end than its own.
        result = probe(r"""
const props = { categories: ['2019', '2020', '2021', '2022', '2023'], directLabels: 'end',
  series: [{ name: 'North', values: [10, 20, 30, 40, 80] }, { name: 'South', values: [10, 22, 32, 42, 79.5] },
    { name: 'East', values: [12, 18, 30, 50, 70] }, { name: 'West', values: [5, 10, 20, 30, 40] }] };
console.log(JSON.stringify(draw(props, { x: 60, y: 160, width: 572, height: 380 })));
""")
        ends = {s["name"]: s["marker"]["y"] + s["marker"]["height"] / 2 for s in result["series"]}
        for s in result["series"]:
            centre = s["label"]["frame"]["y"] + s["label"]["frame"]["height"] / 2
            own = abs(centre - ends[s["name"]])
            for other, y in ends.items():
                if other != s["name"]:
                    self.assertLessEqual(own, abs(centre - y), f"{s['name']}'s label sits nearer {other}'s end than its own")
        tops = sorted(s["label"]["frame"]["y"] for s in result["series"])
        self.assertTrue(all(b - a >= 20 for a, b in zip(tops, tops[1:])), "the labels still clear one another")


class EndLabelFitTests(unittest.TestCase):
    LONG = r"""
const props = { categories: ['2016', '2017', '2018', '2019', '2020', '2021', '2022'], directLabels: 'end', focusSeries: 'Premium cabin, long distance',
  series: [{ name: 'Premium cabin, long distance', values: [142, 146, 150, 156, 172, 176, 252] },
    { name: 'Economy cabin at the long distance rate', values: [71, 73, 75, 78, 78, 80, 105] },
    { name: 'Economy cabin, short distance', values: [13, 13, 13, 13, 13, 13, 15] }] };
"""

    def assert_inside(self, result, frame):
        for s in result["series"]:
            label = s["label"]
            ink = run_node(f"""
import {{ measureText }} from './skills/professional-slides/runtime/text-layout.mjs';
import {{ tokenValue, token }} from './skills/professional-slides/runtime/core.mjs';
const lines = {label['text']!r}.split('\\n');
console.log(JSON.stringify({{ width: Math.max(...lines.map((line) => measureText(line, 2000, {{ fontFamily: tokenValue(token('font.body')), fontSize: tokenValue(token('type.chartLabel')), bold: true }}).width)) }}));
""")["width"]
            self.assertLessEqual(label["frame"]["x"] + ink, frame["x"] + frame["width"] + 0.5, f"{s['name']}'s end label runs past the chart's frame")

    def test_a_wide_chart_gives_its_plot_width_to_long_end_labels(self):
        frame = {"x": 60, "y": 160, "width": 1160, "height": 380}
        result = probe(self.LONG + f"console.log(JSON.stringify(draw(props, {frame!r})));".replace("'", '"'))
        self.assert_inside(result, frame)
        self.assertTrue(all(s["label"]["lines"] == 1 for s in result["series"]), "with width to spare a series name is not wrapped")

    def test_a_narrow_chart_wraps_an_end_label_it_cannot_give_width_to(self):
        frame = {"x": 60, "y": 160, "width": 572, "height": 380}
        result = probe(self.LONG + f"console.log(JSON.stringify(draw(props, {frame!r})));".replace("'", '"'))
        self.assert_inside(result, frame)
        self.assertTrue(any(s["label"]["lines"] > 1 for s in result["series"]), "a name longer than the gutter wraps")
        frames = sorted((s["label"]["frame"] for s in result["series"]), key=lambda f: f["y"])
        self.assertTrue(all(a["y"] + a["height"] <= b["y"] + 0.5 for a, b in zip(frames, frames[1:])), "wrapped labels do not overlap")


class MarkerGapTests(unittest.TestCase):
    def test_end_labels_and_side_value_labels_keep_clear_of_their_markers(self):
        # A label two or three pixels from a 12px marker read as touching it.
        result = probe(r"""
const ends = draw({ categories: ['2019', '2020', '2021', '2022', '2023'], directLabels: 'end', focusSeries: 'Subject',
  series: [{ name: 'Context', values: [5, 8, 6, 7, 4.9] }, { name: 'Subject', values: [11, 13, 12, 14, 15.1] }] }, { x: 60, y: 160, width: 1160, height: 380 });
const sides = draw({ categories: ['2019', '2020', '2021', '2022', '2023', '2024', '2025'], series: [{ name: 'Share', values: [67.5, 68.3, 66.4, 27.7, 44.2, 54.5, 51.7] }] }, { x: 648, y: 160, width: 572, height: 380 });
console.log(JSON.stringify({ ends, sides }));
""")
        for s in result["ends"]["series"]:
            marker, label = s["marker"], s["label"]["frame"]
            self.assertGreaterEqual(label["x"] - (marker["x"] + marker["width"]), 5, f"{s['name']}'s end label touches its marker")
        side = result["sides"]
        first, last = side["series"][0]["first"], side["series"][0]["marker"]
        for label in side["points"]:
            if label["align"] == "right":
                self.assertGreaterEqual(first["x"] - (label["x"] + label["width"]), 5, "the first value touches its marker")
            if label["align"] == "left":
                self.assertGreaterEqual(label["x"] - (last["x"] + last["width"]), 5, "the last value touches its marker")


class LinePlotFloorTests(unittest.TestCase):
    def test_a_line_refuses_a_plot_too_flat_to_read_its_change(self):
        # A full-width line under a band of text got a 110px strip: its rise read flat. The arrangement is refused, so the
        # page is drawn the next best way (core.mjs compileSlideAsWritten), or the author is told.
        result = probe(r"""
const props = { categories: ['2016', '2017', '2018', '2019', '2020', '2021', '2022'], directLabels: 'end', focusSeries: 'Premium',
  series: [{ name: 'Premium', values: [142, 146, 150, 156, 172, 176, 252] }, { name: 'Economy', values: [71, 73, 75, 78, 78, 80, 105] }] };
console.log(JSON.stringify({ flat: draw(props, { x: 60, y: 154, width: 1160, height: 200 }), tall: draw(props, { x: 60, y: 154, width: 1160, height: 360 }),
  panel: draw(props, { x: 60, y: 154, width: 380, height: 200 }) }));
""")
        self.assertIn("error", result["flat"])
        self.assertIn("plot", result["flat"]["error"])
        self.assertNotIn("error", result["tall"], result["tall"].get("error"))
        self.assertNotIn("error", result["panel"], "a narrow panel of the same height is not flat")


class SeriesShadeTests(unittest.TestCase):
    def assert_apart(self, strokes):
        for i, a in enumerate(strokes):
            for b in strokes[i + 1:]:
                self.assertGreaterEqual(_delta_e(a, b), 12, f"{a} and {b} cannot be told apart where the lines cross")

    def test_context_lines_take_distinct_shades_of_the_context_grey(self):
        # Every context line took the one grey: three that crossed read as one tangle.
        result = probe(r"""
const props = { categories: ['2019', '2020', '2021', '2022', '2023'], directLabels: 'end', focusSeries: 'Subject',
  series: [{ name: 'Subject', values: [100, 27, 24, 76, 104] }, { name: 'First', values: [100, 35, 55, 95, 124] },
    { name: 'Second', values: [100, 28, 35, 75, 95] }, { name: 'Third', values: [100, 30, 34, 70, 90] }] };
console.log(JSON.stringify(draw(props, { x: 60, y: 160, width: 1160, height: 380 })));
""")
        strokes = {s["name"]: s["stroke"] for s in result["series"]}
        self.assert_apart([strokes["First"], strokes["Second"], strokes["Third"]])
        subject = strokes["Subject"]
        for name in ("First", "Second", "Third"):
            self.assertGreaterEqual(_delta_e(strokes[name], subject), 12)
        # The legend and end label of each line are in the line's own shade family.
        for s in result["series"]:
            self.assertLess(_delta_e(s["label"]["colour"], s["stroke"]), _delta_e(result["ink"], s["stroke"]) + 0.01)

    def test_plain_series_whose_palette_colours_meet_are_drawn_apart(self):
        # Five plain series on a palette whose second and fifth colours are two greys a few levels apart.
        result = probe(r"""
const props = { categories: ['2019', '2020', '2021', '2022', '2023'], directLabels: 'end',
  series: [{ name: 'North', values: [10, 20, 30, 40, 80] }, { name: 'South', values: [12, 22, 32, 42, 60] },
    { name: 'East', values: [12, 18, 30, 50, 70] }, { name: 'West', values: [5, 10, 20, 30, 40] }, { name: 'Centre', values: [20, 12, 25, 35, 50] }] };
console.log(JSON.stringify(draw(props, { x: 60, y: 160, width: 572, height: 380 })));
""")
        self.assert_apart([s["stroke"] for s in result["series"]])


if __name__ == "__main__":
    unittest.main()
