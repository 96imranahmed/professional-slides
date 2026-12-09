"""What a sixth rebuild of a sales deck met, fixed where it stands.

A column of points beside a taller exhibit topped out level with it and left its lower half empty; four fact tiles set
their figures at different heights; a quotation in a panel was sized by the component's sample, and a speech bubble
indented its quotation by the width of a mark set above it. A deck that turned its contents page off kept its dividers
as empty pages, a count printed without its thousands separated, a page of 76 words was told it was short, a grid was
refused with advice the form refuses too, and the census marked a drift without saying what to read in it.
"""
from __future__ import annotations

import sys
import unittest

from node_probe import RUNTIME, run_node

sys.path.insert(0, str(RUNTIME / "gates"))
import deck_census  # noqa: E402


class FactRowTests(unittest.TestCase):
    def test_the_figures_of_a_row_of_tiles_sit_on_one_line(self):
        result = run_node("""
import { REGISTRY } from './skills/professional-slides/runtime/registry.mjs';
const items = [{ value: '100M', label: 'calls handled every month', text: 'Across inbound and outbound programs' },
  { value: '4,000+', label: 'businesses in production', text: 'From Fortune 500 enterprises to growth companies, in every industry' },
  { value: '4.8/5', label: 'user rating on G2', text: 'From 2,655 reviews' }, { value: 'SOC 2', label: 'Type II', text: 'BAA available' }];
const nodes = REGISTRY.get('fact-grid').render({ id: 'f', frame: { x: 60, y: 152, width: 754, height: 496 }, props: { items, columns: 2 } }).nodes;
console.log(JSON.stringify(nodes.filter((n) => n.role === 'fact-value').map((n) => Math.round(n.frame.y))));
""")
        self.assertEqual(result[0], result[1])
        self.assertEqual(result[2], result[3])


class QuoteTests(unittest.TestCase):
    PROBE = """
import { REGISTRY } from './skills/professional-slides/runtime/registry.mjs';
const q = REGISTRY.get('quote-cluster');
const quote = (treatment) => ({ quotes: [{ quote: 'We looked at every voice AI platform on the market and chose the one our own team could build on.', attribution: 'Chief Transformation Officer' }], treatment });
const short = q.measureContent({ frame: { x: 0, y: 0, width: 560 }, props: quote('speech-bubble') }).height;
const long = q.measureContent({ frame: { x: 0, y: 0, width: 560 }, props: { quotes: [{ ...quote().quotes[0], quote: quote().quotes[0].quote.repeat(2) }], treatment: 'speech-bubble' } }).height;
const nodes = q.render({ id: 'q', frame: { x: 0, y: 0, width: 560, height: 400 }, props: quote('speech-bubble') }).nodes;
const mark = nodes.find((n) => n.role === 'quote-mark'), body = nodes.find((n) => n.role === 'quote-body');
console.log(JSON.stringify({ short, long, markX: mark.frame.x, bodyX: body.frame.x }));
"""

    def test_a_quote_is_as_tall_as_its_words_and_starts_on_its_marks_edge(self):
        result = run_node(self.PROBE)
        self.assertLess(result["short"], result["long"], "a cluster is measured by its quotation, not its sample")
        self.assertLess(result["short"], 370)
        self.assertAlmostEqual(result["bodyX"], result["markX"], delta=1)


class DividerTests(unittest.TestCase):
    def test_dividers_in_a_deck_with_no_contents_are_advised(self):
        result = run_node("""
import { dividersWithoutContents } from './skills/professional-slides/runtime/author-deck.mjs';
const pages = [{ kind: 'section', id: 'one', title: 'One' }, { id: 'p', type: 'trend' }, { kind: 'section', id: 'two', title: 'Two' }];
console.log(JSON.stringify({ off: dividersWithoutContents({ deck: { contents: false }, pages }).map((f) => [f.code, f.pages]), on: dividersWithoutContents({ deck: {}, pages }).length }));
""")
        self.assertEqual(result, {"off": [["DIVIDERS_WITHOUT_CONTENTS", ["one", "two"]]], "on": 0})


class FigureTests(unittest.TestCase):
    def test_a_count_of_five_digits_is_grouped_and_a_year_is_not(self):
        result = run_node("""
import { readFormat, renderValue } from './skills/professional-slides/runtime/bind.mjs';
console.log(JSON.stringify([246000, 2024, 9300].map((v) => renderValue(v, readFormat('0')))));
""")
        self.assertEqual(result, ["246,000", "2024", "9300"])


class CopyBandTests(unittest.TestCase):
    def test_a_page_within_a_tenth_of_the_typical_length_is_not_advised(self):
        result = run_node("""
import { copyAdvisories } from './skills/professional-slides/runtime/copy-floor.mjs';
const sentence = (n) => Array.from({ length: n }, (_, at) => 'word' + at).join(' ');
const page = (id, n) => ({ id, type: 'trend', form: 'column', commentary: 'below', exhibit: { categories: ['a', 'b'], series: [{ name: 's', values: [1, 2] }] }, points: [sentence(n)] });
console.log(JSON.stringify(copyAdvisories({ deck: { density: 'pre-read' }, pages: [page('typical', 76), page('short', 66)] }).map((f) => f.id)));
""")
        self.assertEqual(result, ["short"])


class GridMessageTests(unittest.TestCase):
    def test_a_grid_on_a_form_that_takes_none_says_what_it_does_take(self):
        result = run_node("""
import { compilePage } from './skills/professional-slides/runtime/page-types.mjs';
let said = null;
try { compilePage({ id: 'g', type: 'numbers', form: 'fact-grid', title: 'Four figures carry the case', grid: { areas: ['exhibit points'] },
  points: ['A point that explains the figures beside it.'], exhibit: { items: [{ value: '1', label: 'a' }, { value: '2', label: 'b' }, { value: '3', label: 'c' }, { value: '4', label: 'd' }] } }, 0); } catch (error) { said = error.message; }
console.log(JSON.stringify(said));
""")
        self.assertIn("not set on a grid of its own", result)
        self.assertNotIn('choose commentary "grid"', result)


class DriftTests(unittest.TestCase):
    def test_a_drift_says_what_to_read_in_it(self):
        measures = {"textShare": {"value": 0.05, "of": 19, "op": "report", "target": None, "reference": 0.254, "applies": False, "meets": None,
                                  "drift": True, "say": "word pages", "unit": "share", "fix": deck_census.TARGETS["textShare"]["fix"]}}
        text = deck_census.report({"contentPages": 19, "pages": 28, "families": {}, "architectures": {}, "measures": measures, "drift": ["textShare"]})
        self.assertIn("Never add a page of words", text)
        self.assertIn("information, not a bar", text)


if __name__ == "__main__":
    unittest.main()
