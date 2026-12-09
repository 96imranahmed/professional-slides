"""The deck census: what carries a deck's pages, set against well-made decks.

Every page gate reads one page, and a deck can pass all of them and still
read as one page turned over. The census (runtime/gates/deck_census.py) reads
the whole deck against the figures in deck-targets.json.

The plain deck below is the failure the census exists to see: its layouts
vary as much as a strong deck's, so a census of arrangements alone passes it,
but its claims are drawn as boxes and arrows where a strong deck draws charts
and tables.
"""
from __future__ import annotations

import json
import sys
import unittest

from node_probe import RUNTIME, example_scene

sys.path.insert(0, str(RUNTIME / "gates"))
import deck_census  # noqa: E402

TARGETS = json.loads((RUNTIME / "gates" / "deck-targets.json").read_text(encoding="utf-8"))["measures"]


def instance(ident, component, x, y, w, h):
    return {"id": ident, "component": component, "frame": {"x": x, "y": y, "width": w, "height": h}}


def slide(ident, *instances, nodes=()):
    return {"id": ident, "componentInstances": [instance("chrome", "slide-chrome", 0, 0, 1280, 720), *instances], "nodes": list(nodes)}


class TargetsTests(unittest.TestCase):
    def test_every_measure_says_what_it_is_and_how_it_is_held(self):
        for key, measure in TARGETS.items():
            with self.subTest(measure=key):
                self.assertTrue(measure.get("say"))
                self.assertIn(measure["op"], ("min", "max", "report"))
                if measure["op"] != "report":
                    self.assertIsInstance(measure["target"], (int, float))

    def test_a_share_is_held_to_its_bar_to_the_nearest_whole_page(self):
        # Ten content pages against the 45% evidence floor (4.5 pages) and the 20% diagram ceiling (2 pages): a deck half
        # a page or more off the bar is short, one less than half a page off is not.
        def deck(evidence, diagrams):
            return {"slides": [slide(f"e{i}", instance(f"e{i}-x", "chart.line", 60, 150, 1160, 480)) for i in range(evidence)]
                    + [slide(f"d{i}", instance(f"d{i}-x", "flow", 60, 150, 1160, 480)) for i in range(diagrams)]
                    + [slide(f"t{i}", instance(f"t{i}-x", "paragraph", 60, 150, 1160, 480)) for i in range(10 - evidence - diagrams)]}
        meets = lambda result, key: result["measures"][key]["meets"]
        self.assertTrue(meets(deck_census.census(deck(5, 2)), "evidenceShare"))
        self.assertFalse(meets(deck_census.census(deck(4, 2)), "evidenceShare"))
        self.assertTrue(meets(deck_census.census(deck(5, 2)), "diagramShare"))
        self.assertFalse(meets(deck_census.census(deck(5, 3)), "diagramShare"))

    def test_the_census_measures_every_target_and_nothing_else(self):
        result = deck_census.census({"slides": []})
        self.assertEqual(set(result["measures"]), set(TARGETS))


class PageReadingTests(unittest.TestCase):
    def test_what_carries_a_page(self):
        chart = slide("a", instance("a-exhibit", "chart.bar", 60, 150, 700, 480), instance("a-points", "bullet-list", 800, 150, 420, 480))
        flow = slide("b", instance("b-exhibit", "flow", 60, 150, 1160, 300), instance("b-points", "bullet-list", 60, 480, 1160, 150))
        words = slide("c", instance("c-points", "bullet-list", 60, 150, 1160, 480), instance("c-rows", "icon-rows", 60, 150, 1160, 480))
        self.assertEqual([deck_census.page_family(s) for s in (chart, flow, words)], ["chart", "diagram", "text"])
        self.assertEqual(deck_census.page_architecture(chart), "evidence-with-commentary-beside")
        self.assertEqual(deck_census.page_architecture(flow), "diagram-with-commentary-under")
        self.assertEqual(deck_census.page_architecture(words), "text")

    def test_navigation_is_not_content(self):
        divider = {"id": "section-1", "componentInstances": [instance("divider", "section-divider", 0, 0, 1280, 720)], "nodes": []}
        credits = slide("picture-credits", instance("picture-credits-exhibit", "table", 60, 150, 1160, 480))
        content = slide("p", instance("p-exhibit", "chart.line", 60, 150, 1160, 480))
        result = deck_census.census({"slides": [divider, credits, content]})
        self.assertEqual((result["pages"], result["contentPages"]), (3, 1))

    def test_the_appendix_and_the_agenda_are_not_content(self):
        agenda = slide("agenda", instance("agenda-rows", "agenda-rows", 60, 150, 1160, 480))
        appendix = {**slide("model", instance("model-exhibit", "table", 60, 150, 1160, 480)), "density": "appendix"}
        content = slide("p", instance("p-exhibit", "chart.line", 60, 150, 1160, 480))
        result = deck_census.census({"slides": [agenda, content, appendix]})
        self.assertEqual((result["pages"], result["contentPages"]), (3, 1))

    def test_the_first_page_without_chrome_is_the_cover(self):
        cover = {"id": "opening", "componentInstances": [instance("title", "paragraph", 60, 150, 1160, 480)], "nodes": []}
        self.assertTrue(deck_census.is_structural(cover, 0))
        self.assertFalse(deck_census.is_structural(cover, 1))

    def test_a_page_of_boxes_reads_as_boxed(self):
        box = {"type": "rect", "role": "flow-step", "frame": {"x": 60, "y": 150, "width": 1160, "height": 300},
               "style": {"fill": {"tokenId": "color.componentPrimary"}}}
        cell = {**box, "role": "table-header-cell"}
        self.assertGreater(deck_census.boxed({"nodes": [box]}), deck_census.BOXED_SHARE)
        self.assertEqual(deck_census.boxed({"nodes": [cell]}), 0.0)
        # Read against the slide's own content frame where it records one, the page's whole body where it does not.
        framed = {"nodes": [box], "contentFrame": {"x": 60, "y": 150, "width": 1160, "height": 300}}
        self.assertEqual(deck_census.boxed(framed), 1.0)
        self.assertAlmostEqual(deck_census.boxed({"nodes": [box]}), 300 / deck_census.DEFAULT_CONTENT_FRAME["height"])


def plain_deck():
    """Ten content pages in eight arrangements: one chart, three pages of tiles, the rest boxes, a picture and words."""
    def page(ident, *parts):
        return slide(ident, *[instance(f"{ident}-{n}", c, *f) for n, (c, f) in enumerate(parts)])
    left, right, top, under, whole = (60, 150, 700, 480), (800, 150, 420, 480), (60, 150, 1160, 300), (60, 480, 1160, 150), (60, 150, 1160, 480)
    return {"slides": [
        page("p1", ("flow", left), ("bullet-list", right)),
        page("p2", ("cycle", top), ("bullet-list", under)),
        page("p3", ("pyramid", whole)),
        page("p4", ("chart.bar", left), ("bullet-list", right)),
        page("p5", ("image-frame", left), ("bullet-list", right)),
        page("p6", ("metrics", top), ("paragraph", under)),
        page("p7", ("bullet-list", whole)),
        page("p8", ("timeline", left), ("metrics", right)),
        page("p9", ("metrics", (60, 150, 1160, 120)), ("flow", (60, 300, 1160, 330))),
        page("p10", ("process", left), ("bullet-list", right)),
    ]}


class PlainDeckTests(unittest.TestCase):
    """Varied arrangements over thin evidence: the deck a reader calls plain."""

    @classmethod
    def setUpClass(cls):
        cls.result = deck_census.census(plain_deck())

    def test_its_arrangements_pass(self):
        # Why a census of arrangements alone would not catch it.
        self.assertTrue(self.result["measures"]["architecturesPerTen"]["meets"])
        self.assertTrue(self.result["measures"]["commonestArchitecture"]["meets"])

    def test_what_carries_its_pages_does_not(self):
        self.assertIn("evidenceShare", self.result["short"])
        # Measured tiles count as evidence; the chart page and the three pages of tiles are all of it.
        self.assertEqual(self.result["measures"]["evidenceShare"]["value"], 0.4)
        self.assertIn("diagramShare", self.result["short"])


class ExampleDeckTests(unittest.TestCase):
    def test_an_analytical_example_is_carried_by_evidence(self):
        result = deck_census.census(example_scene("nyc-or-sf"))
        self.assertEqual(result["measures"]["evidenceShare"]["value"], 1.0)
        self.assertEqual(result["families"].get("diagram", 0), 0)


if __name__ == "__main__":
    unittest.main()
