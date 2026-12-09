"""A deck read alone says what its evidence means, and does not repeat one page fifty times.

A 50-page investor pre-read shipped chart after chart with a ten-word callout and nothing else, a page of six figures
with no word on what they meant, two pairs of charts in thirty-four chart pages, three boxed points set two over one,
and a six-stage timeline packed into the top of its page. The guide asked for 65 to 275 words a page and about three
paired chart pages in ten; nothing held a deck to either. These are the rules that now do, and the layout fixes.
"""
from __future__ import annotations

import json
import unittest

from node_probe import run_node


class CopyFloorTests(unittest.TestCase):
    def test_a_pre_read_page_with_a_callout_alone_is_refused_and_a_developed_one_passes(self):
        result = run_node("""
import { copyProblem, copyAdvisories, COPY_FLOOR } from './skills/professional-slides/runtime/copy-floor.mjs';
const chart = { id: 'c1', type: 'trend', form: 'column', title: 'T', exhibit: { categories: ['2024', '2025'], series: [{ name: 'S', values: [1, 2] }],
  annotations: [{ category: '2025', text: 'Up 1,206% on the same months of 2025' }] } };
const sentence = 'Usage revenue reached 26.3 billion dollars in nine months and rises with every token customers run, so revenue tracks adoption directly and quickly.';
const rich = { ...chart, id: 'c2', commentary: 'beside', points: [{ lead: 'Usage drives it', text: sentence }, { lead: 'Seats add a floor', text: sentence }, { lead: 'A blind spot', text: sentence }] };
const figures = { id: 'n1', type: 'numbers', form: 'fact-grid', title: 'T', exhibit: { items: [{ value: '$19.2B', label: 'R&D', text: 'Up from $3.6B' }] } };
const said = { ...figures, id: 'n2', takeaway: 'R&D is the cost of staying at the frontier.' };
const out = {
  floor: COPY_FLOOR,
  thin: copyProblem(chart, 'pre-read'),
  rich: copyProblem(rich, 'pre-read'),
  figures: copyProblem(figures, 'pre-read')?.code ?? null,
  figuresSaid: copyProblem(said, 'pre-read')?.code ?? null,
  executive: copyProblem(chart, 'executive'),
  live: copyProblem(chart, 'live-pitch'),
  unset: copyProblem(chart, undefined),
  appendix: copyProblem(chart, 'pre-read', { appendix: true }),
  summary: copyProblem({ id: 's', type: 'summary', form: 'agenda', title: 'T' }, 'pre-read'),
  advised: copyAdvisories({ deck: { density: 'executive' }, pages: [chart, rich, { id: 'section-1', kind: 'section', title: 'The case' }] }).map((f) => [f.id, f.code, f.severity]),
};
console.log(JSON.stringify(out));
""")
        self.assertEqual(result["floor"], {"pre-read": 80, "executive": 50})
        self.assertEqual(result["thin"]["code"], "COPY_THIN")
        self.assertIn("says 6 words", result["thin"]["message"])  # figures alone ("1,206%", "2025") are not words
        self.assertIsNone(result["rich"])
        self.assertEqual(result["figures"], "INSIGHT_MISSING")
        # A figures page that says what they mean is held to the word floor like any other page.
        self.assertEqual(result["figuresSaid"], "COPY_THIN")
        for key in ("executive", "live", "unset", "appendix", "summary"):
            self.assertIsNone(result[key], key)
        self.assertEqual(result["advised"], [["c1", "COPY_THIN", "advisory"]])

    def test_short_points_are_named_as_captions(self):
        result = run_node("""
import { copyProblem } from './skills/professional-slides/runtime/copy-floor.mjs';
const page = { id: 'p', type: 'trend', form: 'line', title: 'T', commentary: 'beside', exhibit: { categories: ['a', 'b'], series: [{ name: 'S', values: [1, 2] }] },
  points: [{ lead: 'Reach', text: 'Clouds put Claude in budgets.' }, { lead: 'Dependence', text: 'Clouds sell rival models.' }] };
console.log(JSON.stringify(copyProblem(page, 'pre-read')));
""")
        self.assertEqual(result["code"], "COPY_THIN")
        self.assertIn("2 of its points run under 15 words", result["message"])


class StorylineVarietyTests(unittest.TestCase):
    STORY = """
import { fewPairs, alikeRuns, thinPlans } from './skills/professional-slides/runtime/public/storyline.mjs';
const chart = (id, shape = 'lead-text') => ({ id, title: id, type: 'trend/column', compares: 'x', members: 5, data: { status: 'found', what: 'x' }, says: { shape, count: 3, of: 'x' } });
const table = (id) => ({ id, title: id, type: 'lookup/table', says: { shape: 'rows', count: 4, of: 'x' } });
const pair = (id) => ({ id, title: id, type: 'panels/row', compares: 'x', members: 4, says: { shape: 'lead-text', count: 2, of: 'x' } });
const story = (pages, density = 'pre-read') => ({ reader: { density }, sections: [{ claim: 'c', pages }] });
"""

    def test_a_storyline_of_lone_charts_is_told_which_neighbours_could_pair(self):
        result = run_node(self.STORY + """
const lone = story(['a','b','c','d','e','f','g','h','i','j'].map((id, at) => at % 2 ? table(`t${id}`) : chart(id)));
const solo = story(['a','b','c','d','e','f','g','h'].map((id) => chart(id)));
const mixed = story([...['a','b','c','d','e','f'].map((id) => chart(id)), pair('p1'), pair('p2')]);
console.log(JSON.stringify({ solo: fewPairs(solo), mixed: fewPairs(mixed), short: fewPairs(story([chart('a'), chart('b')])) }));
""")
        self.assertEqual(len(result["solo"]), 1)
        self.assertEqual(result["solo"][0]["code"], "STORYLINE_PAIRS_FEW")
        self.assertIn("0 of 8 chart pages", result["solo"][0]["repair"])
        self.assertIn("a + b", result["solo"][0]["repair"])
        self.assertEqual(result["mixed"], [])
        self.assertEqual(result["short"], [])

    def test_runs_of_pages_set_the_same_way_are_named(self):
        result = run_node(self.STORY + """
const run = story([chart('a'), chart('b'), chart('c'), table('t'), chart('d', 'callouts'), chart('e')]);
console.log(JSON.stringify(alikeRuns(run).map((f) => [f.code, f.pages])));
""")
        self.assertEqual(result, [["STORYLINE_PAGES_ALIKE", ["a", "b", "c"]]])

    def test_a_pre_read_storyline_is_told_which_pages_plan_no_words_of_their_own(self):
        result = run_node(self.STORY + """
const pages = [chart('a', 'callouts'), chart('b', 'none'), chart('c'), { id: 's', title: 's', type: 'summary/executive-summary', says: { shape: 'none' } }];
console.log(JSON.stringify({ pre: thinPlans(story(pages)).map((f) => [f.code, f.pages]), live: thinPlans(story(pages, 'live-pitch')) }));
""")
        # A chart page may stand on the notes on its marks, on up to a third of the evidence pages: of three, one.
        self.assertEqual(result["pre"], [["STORYLINE_COPY_THIN", ["b"]]])
        self.assertEqual(result["live"], [])


class LayoutBalanceTests(unittest.TestCase):
    def test_a_dated_timeline_opens_its_rows_into_the_height_it_is_given(self):
        # Held to the step from space.3 to space.5, six dated rows sat in the top half of the page.
        result = run_node("""
import { stagesLayout } from './skills/professional-slides/runtime/schedule-stages.mjs';
const items = ['9 Dec 2026', '15 Dec 2026', 'After 18 Dec', '5 Jan 2027', 'Early 2027', 'By 18 May 2027'].map((when, at) => ({ date: when, label: `Stage ${at + 1}`, text: 'A sentence on what happens at this stage and why it matters.' }));
const tall = stagesLayout({ x: 60, y: 140, width: 1160, height: 520 }, { items, orientation: 'down' });
console.log(JSON.stringify({ natural: tall.natural, height: tall.height, spare: tall.spare }));
""")
        self.assertGreater(result["spare"], 5 * 12)
        self.assertLessEqual(result["height"], 520)

    def test_three_boxed_points_sit_in_one_row_even_when_their_sentences_open_on_a_figure(self):
        # "$126.9B means ..." did not stand alone as a sentence, so the leads ran in, the band lost its headings, and the
        # planner folded three boxes into two columns: two over one.
        result = run_node("""
import fs from 'node:fs';
import { compileDeck, composeForAuthoring } from './skills/professional-slides/runtime/author-deck.mjs';
const dir = './skills/professional-slides/examples';
const example = JSON.parse(fs.readFileSync(dir + '/page-forms.pages.json', 'utf8'));
const base = example.pages.find((p) => p.id === 'f-trend-column');
const points = [{ lead: '2026 is in hand', text: '$33.2B came in nine months; consensus needs $21.4B in Q4.' }, { lead: '2027 is the test', text: '$126.9B means +132% on a far larger base.' }, { lead: '2028 is a leap', text: '$220.5B needs another 74%.' }];
const page = { ...base, id: 'band', commentary: 'below', pointsStyle: 'boxed', points, bar: undefined, highlight: undefined };
const { spec } = compileDeck({ deck: { ...example.deck, workflow: undefined, rulesVersion: undefined }, pages: [page] });
const composed = await composeForAuthoring(spec, dir);
if (composed.error || composed.pageErrors?.length) throw new Error(composed.error ?? composed.pageErrors.join('; '));
const slide = composed.deck.slides.find((s) => s.id === 'band');
const panels = slide.nodes.filter((n) => n.type === 'rect' && /-col-\\d:surface$/.test(n.id)).map((n) => ({ x: Math.round(n.frame.x), y: Math.round(n.frame.y) }));
const headings = slide.nodes.filter((n) => /-col-\\d/.test(n.id) && /heading/.test(n.role ?? '')).map((n) => n.text);
console.log(JSON.stringify({ panels, headings }));
""")
        self.assertEqual(len(result["panels"]), 3)
        self.assertEqual(len({p["y"] for p in result["panels"]}), 1, result["panels"])
        self.assertEqual(len({p["x"] for p in result["panels"]}), 3, result["panels"])
        self.assertEqual(result["headings"], ["2026 is in hand", "2027 is the test", "2028 is a leap"])


if __name__ == "__main__":
    unittest.main()
