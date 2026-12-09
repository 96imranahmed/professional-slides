"""A deck proves its claims on the page, and is told so before a page is written and again once it is built.

A sales deck built on the skill varied its layouts as much as a well-made deck and still read as plain: 38% of its
pages were boxes and arrows against a well-made deck's 10%, and 13% were charts against 30%. Every page gate passed,
since each reads one page. The storyline now counts what will carry each planned page against the same bars the deck
census holds the built deck to (deck-targets.json), and `check` and `build` report the census, advising each measure
short of its bar with the pages it is about.
"""
from __future__ import annotations

import json
import unittest

from node_probe import RUNTIME, example_scene, run_node

TARGETS = json.loads((RUNTIME / "gates" / "deck-targets.json").read_text(encoding="utf-8"))["measures"]

STORY = """
import { approvalMessage, plannedFamily, thinEvidence } from './skills/professional-slides/runtime/public/storyline.mjs';
const page = (id, type) => ({ id, title: id, type });
const story = (pages) => ({ question: 'q', answer: 'a', alternative: 'x', reader: { audience: 'a', readerKnows: 'k', decision: 'd', density: 'executive' },
  sections: [{ claim: 'c', pages }] });
const drawn = ['mechanism/flow', 'mechanism/layers', 'schedule/roadmap', 'parallel/cards', 'mechanism/process', 'options/compare', 'trend/column', 'lookup/table', 'mechanism/cycle', 'picture/picture-hero'];
const proved = ['trend/line', 'scorecard/harvey', 'ranking/bar', 'bridge/waterfall', 'numbers/fact-grid', 'panels/row', 'mechanism/flow', 'argument/memo', 'lookup/table', 'composition/stacked-bar'];
"""


class StorylineEvidenceTests(unittest.TestCase):
    def test_each_planned_page_is_read_in_the_censuss_families(self):
        result = run_node(STORY + """
console.log(JSON.stringify(['trend/line', 'ranking', 'scorecard/harvey', 'lookup/table', 'numbers/hero-number', 'panels/row', 'mechanism/flow',
  'schedule/roadmap', 'schedule/horizons', 'schedule/gantt', 'picture/picture-hero', 'profiles/logos', 'profiles/logo-table', 'parallel/cards', 'argument/memo'].map(plannedFamily)));
""")
        # A gantt is a schedule on a time axis: a chart, as the census counts it; a roadmap of stages is a diagram to both.
        self.assertEqual(result, ["chart", "chart", "table", "table", "metrics", "chart", "diagram",
                                  "diagram", "chart", "chart", "image", "image", "table", "text", "text"])

    def test_a_storyline_of_drawn_assertions_is_advised_and_one_of_evidence_is_not(self):
        result = run_node(STORY + """
const thin = thinEvidence(story(drawn.map((type, at) => page(`d${at}`, type))));
const strong = thinEvidence(story(proved.map((type, at) => page(`p${at}`, type))));
const short = thinEvidence(story(drawn.slice(0, 4).map((type, at) => page(`s${at}`, type))));
console.log(JSON.stringify({ thin: thin.map((f) => [f.code, f.pages]), strong, short }));
""")
        codes = dict((code, pages) for code, pages in result["thin"])
        self.assertEqual(set(codes), {"STORYLINE_EVIDENCE_THIN", "STORYLINE_DIAGRAMS_MANY"})
        # The pages named are the ones that assert; the picture page shows its subject and is not asked for a measure.
        self.assertEqual(codes["STORYLINE_EVIDENCE_THIN"], ["d0", "d1", "d2", "d3", "d4", "d5", "d8"])
        self.assertEqual(codes["STORYLINE_DIAGRAMS_MANY"], ["d0", "d1", "d2", "d4", "d8"])
        self.assertEqual(result["strong"], [])
        self.assertEqual(result["short"], [], "a storyline shorter than the census's floor has no mix to read")

    def test_the_approval_message_counts_what_will_carry_the_pages(self):
        result = run_node(STORY + """
console.log(JSON.stringify(approvalMessage(story(drawn.map((type, at) => page(`d${at}`, type)))).split('\\n').find((l) => l.startsWith('Evidence:'))));
""")
        reference, target = round(TARGETS["evidenceShare"]["reference"] * 100), round(TARGETS["evidenceShare"]["target"] * 100)
        self.assertEqual(result, f"Evidence: 2 of 10 pages (20%) carried by a chart, a table or figures; well-made decks {reference}%, held to {target}%. "
                                 "diagrams 5 · words alone 2 · charts 1 · tables 1 · pictures 1.")


class CensusAdvisoryTests(unittest.TestCase):
    def test_a_built_deck_short_of_a_bar_is_advised_with_its_pages(self):
        instance = lambda ident, component, x, y, w, h: {"id": ident, "component": component, "frame": {"x": x, "y": y, "width": w, "height": h}}
        chrome = instance("chrome", "slide-chrome", 0, 0, 1280, 720)
        slides = [{"id": f"p{n}", "componentInstances": [chrome, instance(f"p{n}-exhibit", component, 60, 150, 700, 480),
                                                          instance(f"p{n}-points", "bullet-list", 800, 150, 420, 480)], "nodes": []}
                  for n, component in enumerate(["flow", "cycle", "pyramid", "chart.bar", "process", "flow", "timeline", "layers"])]
        result = run_node(f"""
import {{ deckCensus }} from './skills/professional-slides/runtime/author-deck.mjs';
const out = deckCensus({json.dumps({"slides": slides})});
console.log(JSON.stringify({{ ran: out.ran, short: out.census.short, findings: out.findings.map((f) => [f.code, f.measure, f.pages ?? null, f.repair]) }}));
""")
        self.assertTrue(result["ran"])
        evidence = [f for f in result["findings"] if f[1] == "evidenceShare"]
        self.assertEqual(len(evidence), 1)
        code, _, pages, repair = evidence[0]
        self.assertEqual(code, "DECK_CENSUS_SHORT")
        self.assertEqual(pages, ["p0", "p1", "p2", "p4", "p5", "p6", "p7"])
        self.assertIn("13% against at least 45% (well-made decks: 63%)", repair)
        self.assertNotIn("chartsAnnotated", result["short"], "one chart is too few to read a deck's charts by")

    def test_an_analytical_example_has_nothing_to_advise_on_its_evidence(self):
        result = run_node(f"""
import {{ deckCensus }} from './skills/professional-slides/runtime/author-deck.mjs';
const out = deckCensus({json.dumps(example_scene("nyc-or-sf"))});
console.log(JSON.stringify({{ ran: out.ran, measures: out.findings.map((f) => f.measure) }}));
""")
        self.assertTrue(result["ran"])
        self.assertNotIn("evidenceShare", result["measures"])


if __name__ == "__main__":
    unittest.main()
