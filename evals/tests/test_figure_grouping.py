"""A figure and the sentence that says what it counts are one group.

A reader groups by proximity, so the air inside a figure-and-sentence group
has to be clearly less than the air between groups and between the group and
its neighbours. A sales deck's "vs-vertical" page set "30+", "22", "55" and
"4,000+" left-aligned in a value column as wide as "4,000+": "30+" stood 88px
and "22" 116px off their sentences, the rows 48px apart, so the short figures
read as a column of their own (and, on a page with a picture beside them, as
the picture's). The stat-list now sets its figures right-aligned against their
sentences, and FIGURE_ADRIFT reads the fault off any scene.
"""

from __future__ import annotations

import sys
import unittest

from node_probe import ROOT, run_node

GATES = ROOT / "skills" / "professional-slides" / "runtime" / "gates"
sys.path.insert(0, str(GATES))
import page_gates  # noqa: E402


def text(role, words, x, y, width, height, ink, *, text_role, line, align="left"):
    return {"type": "text", "role": role, "text": words,
            "frame": {"x": x, "y": y, "width": width, "height": height},
            "style": {"align": align, "valign": "top"},
            "data": {"textRole": text_role, "textLayout": {"text": words, "lines": [words], "width": ink,
                                                            "height": height, "lineHeight": line}}}


# The vs-vertical rows as built: (figure, its ink width, sentence), 92px apart.
ROWS = [("30+", 74.6, "distinct use cases live across 2,559 sampled customer organizations"),
        ("22", 46.6, "agents built by one customer's own team, each fitted to a different workflow"),
        ("55", 46.6, "languages, so one platform fits every market you serve"),
        ("4,000+", 138.6, "businesses in production, each configured to its own operation")]


def stat_rows(*, align, column=146.6, step=16):
    nodes = []
    for i, (value, ink, words) in enumerate(ROWS):
        y = 248 + 92 * i
        nodes.append(text("stat-value", value, 60, y, column, 44, ink, text_role="figure", line=44, align=align))
        nodes.append(text("stat-text", words, 60 + column + step, y + 12, 589, 20, 500, text_role="body", line=20))
    return {"id": "vs-vertical", "nodes": nodes}


def run(slide):
    findings = []
    page_gates.gate_figure_adrift(56, slide, findings)
    return findings


class FigureAdriftGateTests(unittest.TestCase):
    def test_short_figures_left_aligned_in_a_wide_value_column_are_reported(self):
        findings = run(stat_rows(align="left"))
        self.assertEqual([f["code"] for f in findings], ["FIGURE_ADRIFT"] * 3)
        self.assertEqual([f["measured"]["figure"] for f in findings], ["30+", "22", "55"])
        self.assertEqual(findings[0]["measured"]["gap"], 88)
        self.assertEqual(findings[0]["measured"]["nearest"], 48)  # the next row's figure
        self.assertIn("right-align the figures", findings[0]["repair"])

    def test_figures_right_aligned_against_their_sentences_pass(self):
        self.assertEqual(run(stat_rows(align="right", column=138.6)), [])

    def test_a_figure_far_from_its_sentence_but_further_from_everything_else_passes(self):
        # One figure alone on its row, 80px off its sentence, nothing else within 200px: still read with its sentence.
        slide = {"nodes": [text("stat-value", "22", 60, 300, 46.6, 44, 46.6, text_role="figure", line=44),
                           text("stat-text", "agents built by the customer's own team", 186.6, 312, 400, 20, 300, text_role="body", line=20)]}
        self.assertEqual(run(slide), [])

    def test_a_figure_over_its_own_label_is_grouped_and_the_prose_beside_it_is_another_block(self):
        # TripleTen cost page: "33%" over its label at 4px, and an icon list's sentence across the page on the same row.
        slide = {"nodes": [
            text("metric-value", "33%", 60, 312, 376, 132, 234.8, text_role="figure", line=132),
            text("metric-label", "lower LLM cost per minute with Tell-1", 60, 448, 376, 48, 364, text_role="statement", line=24),
            text("section-heading", "Why Tell-1?", 468, 232, 752, 24, 104, text_role="lead", line=24),
            text("icon-row-text", "Finds the right playbook among thousands of intents", 532, 304, 688, 40, 660, text_role="note", line=20)]}
        self.assertEqual(run(slide), [])

    def test_a_kpi_left_aligned_beside_its_explanation_under_a_heading_is_reported(self):
        # Component gallery p64: "45%" left in two fifths of a box, its sentence 108px on, the panel heading 36px above.
        slide = {"nodes": [
            text("section-heading", "What it means", 730, 226, 490, 24, 126, text_role="lead", line=24),
            text("metric-value", "45%", 745, 286, 180, 48, 85, text_role="figure", line=48),
            text("paragraph", "of teams rank faster delivery first", 938, 286, 270, 20, 231, text_role="body", line=20)]}
        findings = run(slide)
        self.assertEqual([f["measured"]["figure"] for f in findings], ["45%"])
        self.assertEqual(findings[0]["measured"]["nearest"], 36)

    def test_the_gate_runs_with_the_page_gates(self):
        report = page_gates.run_gates({"slides": [{"id": "cover", "componentInstances": [{"component": "cover"}], "nodes": []},
                                                  stat_rows(align="left")]}, gates={"FIGURE_ADRIFT"})
        self.assertEqual(report["countsByCode"], {"FIGURE_ADRIFT": 3})


class StatListGroupingTests(unittest.TestCase):
    def test_every_figure_ends_one_step_before_its_sentence(self):
        result = run_node("""
import { statListNodes } from './skills/professional-slides/runtime/figures.mjs';
const items = [{ value: '30+', text: 'distinct use cases live across 2,559 sampled customer organizations' },
  { value: '22', text: "agents built by one customer's own team, each fitted to a different workflow" },
  { value: '55', text: 'languages, so one platform fits every market you serve' },
  { value: '4,000+', text: 'businesses in production, each configured to its own operation' }];
const nodes = statListNodes({ id: 's', frame: { x: 60, y: 200, width: 752, height: 400 }, props: { items } });
console.log(JSON.stringify(nodes.filter((n) => n.type === 'text').map((n) => ({ ...n, data: { textRole: n.data.textRole, textLayout: n.data.textLayout } }))));
""")
        values = [n for n in result if n["role"] == "stat-value"]
        texts = [n for n in result if n["role"] == "stat-text"]
        gaps = []
        for value, words in zip(values, texts):
            x, _, w, _ = page_gates._text_box(value)
            gaps.append(round(page_gates._text_box(words)[0] - (x + w), 1))
        # Every figure the same small step off its sentence: space.4.
        self.assertEqual(set(gaps), {16.0}, gaps)
        # ...and that step is less than the air between one row's figure and the next.
        rows = [page_gates._text_box(v) for v in values]
        between = min(b[1] - (a[1] + a[3]) for a, b in zip(rows, rows[1:]))
        self.assertLess(max(gaps), between)
        self.assertEqual(run({"nodes": result}), [])


if __name__ == "__main__":
    unittest.main()
