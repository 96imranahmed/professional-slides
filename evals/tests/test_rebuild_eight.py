"""What an eighth look at a sales deck met, fixed where it stands.

Two customer tables listed their customers by name in the first column, though every one was declared a player with
its logo: the compiler marked player names everywhere but the row-label column. Nothing advised declaring the players
of a table whose column is headed "Customer". And six sections of two to four pages each put a divider between every
pair and a tracker entry the reader left on the next page.

Under a viewer's substitute font, a heading's inline unit - its own text box placed by measured width - ran into the
heading's comma; two charts side by side set one unit on a second line and the other inline; a portrait's byline ran
the name, role and company together in bold; and a row figure bound to an assumed measure was given a sublabel the
page then refused.
"""
from __future__ import annotations

import unittest

from node_probe import run_node

AUTHOR = "./skills/professional-slides/runtime/author-deck.mjs"

S = "const S = { kind: 'comparison', what: 'Customer case studies, 2025' };"


class RowLabelMarkTests(unittest.TestCase):
    def test_a_column_of_players_takes_their_marks_and_a_mixed_one_stays_words(self):
        result = run_node(f"""
import {{ compileDeck }} from '{AUTHOR}';
{S}
const page = (id, labels) => ({{ id, type: 'lookup', form: 'table', commentary: 'none', takeaway: false, why: 'Each customer is looked up with its result', settles: S,
  title: 'Customers report resolution and cost results on their own terms',
  exhibit: {{ columns: ['Customer', 'Result'], rows: labels.map((label, i) => [label, `${{i + 1}}0% fewer transfers`]) }} }});
const deck = {{ schema: 'professional-slides.deck/v3', id: 'd', players: [{{ name: 'Northwind', compared: false }}, {{ name: 'Southgate Labs', short: 'Southgate', compared: false }}, {{ name: 'Eastfield', compared: false }}] }};
const slides = compileDeck({{ deck, pages: [page('all', ['Northwind', 'Southgate', 'Eastfield']), page('mixed', ['Northwind', 'Average', 'Eastfield'])] }}).spec.slides;
const first = (s) => s.exhibit.rows.map((row) => typeof row[0] === 'string' ? row[0] : {{ type: row[0].type, player: row[0].player }});
console.log(JSON.stringify({{ all: first(slides[0]), mixed: first(slides[1]) }}));
""")
        self.assertEqual([c["type"] for c in result["all"]], ["logo", "logo", "logo"])
        self.assertEqual(result["all"][1]["player"], "Southgate Labs")  # matched by its short name
        self.assertEqual(result["mixed"], ["Northwind", "Average", "Eastfield"])


class RowLabelBandTests(unittest.TestCase):
    def test_a_total_row_does_not_stop_the_column_and_a_label_keeps_its_keys(self):
        result = run_node(f"""
import {{ markPlayerCells }} from './skills/professional-slides/runtime/page-types.mjs';
const players = [{{ name: 'Northwind' }}, {{ name: 'Eastfield' }}];
const slide = {{ exhibit: {{ type: 'table', columns: ['Customer', 'Result'], rows: [[{{ text: 'Northwind', icon: 'star' }}, '40%'], ['Eastfield', '60%'], {{ style: 'total', cells: ['Total', '50%'] }}] }} }};
markPlayerCells(slide, players);
console.log(JSON.stringify(slide.exhibit.rows.map((row) => Array.isArray(row) ? row[0] : row.cells[0])));
""")
        self.assertEqual(result[0], {"icon": "star", "type": "logo", "player": "Northwind", "media": result[0]["media"], "text": "Northwind"})
        self.assertEqual(result[1]["type"], "logo")
        self.assertEqual(result[2], "Total")


class NamesWithoutMarksTests(unittest.TestCase):
    def test_a_customer_column_of_undeclared_names_is_advised(self):
        result = run_node(f"""
import {{ namesWithoutMarks }} from '{AUTHOR}';
const table = (header) => ({{ id: header, exhibit: {{ columns: [header, 'Result'], rows: [['Northwind', '40%'], ['Southgate', '60%'], ['Eastfield', '55%']] }} }});
const codes = (deck, header) => namesWithoutMarks({{ deck, pages: [table(header)] }}).map((f) => [f.code, f.measured.names.length]);
console.log(JSON.stringify({{
  bare: codes({{}}, 'Customer'),
  declared: codes({{ players: ['Northwind', 'Southgate', 'Eastfield'] }}, 'Customer'),
  criteria: codes({{}}, 'Criterion'),
}}));
""")
        self.assertEqual(result["bare"], [["PLAYERS_UNMARKED", 3]])
        self.assertEqual(result["declared"], [])
        self.assertEqual(result["criteria"], [])

    def test_a_header_about_organisations_is_not_a_column_of_them(self):
        result = run_node(f"""
import {{ namesWithoutMarks }} from '{AUTHOR}';
const table = (header) => ({{ id: header, exhibit: {{ columns: [header, 'Share'], rows: [['Savings', '40%'], ['Checking', '60%'], ['Joint', '55%']] }} }});
console.log(JSON.stringify(['Account type', 'Customer segment', 'Platform features', 'Bank holidays', 'Top competitors', 'Supplier'].map((h) => namesWithoutMarks({{ deck: {{}}, pages: [table(h)] }}).length)));
""")
        self.assertEqual(result, [0, 0, 0, 0, 1, 1])


class ChartHeadingUnitTests(unittest.TestCase):
    def test_an_inline_unit_is_the_headings_muted_run_and_peers_stack_alike(self):
        result = run_node(r"""
import { REGISTRY } from './skills/professional-slides/runtime/registry.mjs';
const title = REGISTRY.get('chart-title'), frame = { x: 60, y: 152, width: 570, height: 90 };
const texts = (props) => title.render({ id: 't', frame, props }).nodes.filter((n) => n.type === 'text').map((n) => ({ role: n.role, text: n.text, runs: n.runs ?? null }));
const alone = { heading: 'Call minutes at Northwind', unit: 'thousand minutes' };
const band = title.measureHeader({ frame, props: { heading: 'Primary use case of 2,559 sampled organizations, with a long tail', unit: '% of organizations' } }).height;
console.log(JSON.stringify({ alone: texts(alone), peer: texts({ ...alone, headerBandHeight: band }) }));
""")
        self.assertEqual(len(result["alone"]), 1)
        self.assertEqual(result["alone"][0]["runs"], [{"text": "Call minutes at Northwind,", "bold": True}, {"text": " thousand minutes", "bold": False, "muted": True}])
        self.assertEqual([t["role"] for t in result["peer"]], ["section-heading", "chart-unit"])  # a peer's taller band stacks it


class BylineTests(unittest.TestCase):
    def test_a_one_line_byline_splits_into_name_and_role(self):
        result = run_node(r"""
import { splitByline } from './skills/professional-slides/runtime/quote-cluster.mjs';
console.log(JSON.stringify([splitByline('Jane Doe, Chief Operating Officer, Northwind', ''), splitByline('Jane Doe', ''), splitByline('Jane Doe, COO', 'Northwind')]));
""")
        self.assertEqual(result, [["Jane Doe", "Chief Operating Officer, Northwind"], ["Jane Doe", ""], ["Jane Doe, COO", "Northwind"]])


class AssumedRowFigureTests(unittest.TestCase):
    def test_a_row_figure_says_assumed_in_its_label(self):
        result = run_node(f"""
import {{ compileDeck }} from '{AUTHOR}';
const graded = {{ finding: 'a finding', calculation: 'a calculation', soWhat: 'It bears on the decision at hand', strength: 'strong' }};
const insights = new Map([['i-a', {{ ...graded, id: 'i-a', shape: 'fact', sources: ['sources/a.csv'], cite: ['rep'], measures: {{
  wait: {{ unit: 'days', population: 'the oasis', period: 'FY26', value: 4, assumed: true, rationale: 'Taken from the May survey of drivers' }},
  toll: {{ unit: 'EUR', population: 'the pass', period: 'FY26', value: 38 }} }} }}]]);
const block = (label, metric) => ({{ label, points: ['One point about the row here', 'Another point about the row'], metric }});
const page = {{ id: 'p1', type: 'parallel', form: 'labelled-rows', title: 'Two constraints hold the caravans back in August', why: 'Each constraint is its own row', evidence: ['i-a'],
  blocks: [block('Wells run dry', {{ measure: 'i-a/wait', label: 'average August wait' }}), block('Tolls rise', {{ measure: 'i-a/toll', label: 'toll per camel-load' }})] }};
const out = compileDeck({{ deck: {{ schema: 'professional-slides.deck/v3', id: 'probe', workflow: 'new_deck', request: 'Why are caravans slow?' }}, sources: {{ rep: {{ name: 'Report 2026', status: 'illustrative' }} }}, pages: [page] }}, {{ insights }});
console.log(JSON.stringify(out.spec.slides[0].blocks.map((b) => b.metric)));
""")
        self.assertEqual(result, [{"label": "average August wait (assumed)", "value": "4"}, {"label": "toll per camel-load", "value": "38"}])


class RatioFigureTests(unittest.TestCase):
    def test_only_a_share_or_score_refuses_its_gauge(self):
        result = run_node(r"""
import { REGISTRY } from './skills/professional-slides/runtime/registry.mjs';
const grid = REGISTRY.get('fact-grid');
const refused = (value) => { try { grid.render({ id: 'g', frame: { x: 60, y: 150, width: 1160, height: 480 }, props: { items: [{ value, label: 'Measured', gauge: 0.5 }, { value: '12', label: 'Two' }, { value: '14', label: 'Three' }] } }); return false; } catch (e) { return /already states its share/.test(e.message); } };
console.log(JSON.stringify(['47%', '4.8/5', '9 of 10', '24/7', '3/4/2025', '+12%', '38m'].map(refused)));
""")
        self.assertEqual(result, [True, True, True, False, False, False, False])


class SectionsThinTests(unittest.TestCase):
    def test_short_sections_are_advised_and_long_ones_pass(self):
        result = run_node(f"""
import {{ sectionsThin }} from '{AUTHOR}';
const deck = (counts) => ({{ pages: counts.flatMap((n, s) => [{{ id: `s${{s}}`, kind: 'section', title: `Section ${{s}}` }}, ...Array.from({{ length: n }}, (_, i) => ({{ id: `p${{s}}-${{i}}` }}))]) }});
const run = (counts) => sectionsThin(deck(counts)).map((f) => ({{ code: f.code, mean: f.measured.mean, short: f.measured.short.length }}));
const offContents = sectionsThin({{ ...deck([2, 2]), deck: {{ contents: false }} }}).length;
console.log(JSON.stringify({{ thin: run([2, 3, 2, 4]), one: run([5, 2, 5]), long: run([4, 5, 4]), single: run([2]), offContents }}));
""")
        self.assertEqual(result["thin"], [{"code": "SECTIONS_THIN", "mean": 2.8, "short": 2}])
        self.assertEqual(result["one"][0]["short"], 1)  # a mean of 4 still leaves one section too short
        self.assertEqual(result["long"], [])
        self.assertEqual(result["single"], [])  # one section has no divider between sections to spend
        self.assertEqual(result["offContents"], 0)  # DIVIDERS_WITHOUT_CONTENTS already says to drop them


if __name__ == "__main__":
    unittest.main()
