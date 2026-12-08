"""What an eighth look at a sales deck met, fixed where it stands.

Two customer tables listed their customers by name in the first column, though every one was declared a player with
its logo: the compiler marked player names everywhere but the row-label column. Nothing advised declaring the players
of a table whose column is headed "Customer". And six sections of two to four pages each put a divider between every
pair and a tracker entry the reader left on the next page.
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


class SectionsThinTests(unittest.TestCase):
    def test_short_sections_are_advised_and_long_ones_pass(self):
        result = run_node(f"""
import {{ sectionsThin }} from '{AUTHOR}';
const deck = (counts) => ({{ pages: counts.flatMap((n, s) => [{{ id: `s${{s}}`, kind: 'section', title: `Section ${{s}}` }}, ...Array.from({{ length: n }}, (_, i) => ({{ id: `p${{s}}-${{i}}` }}))]) }});
const run = (counts) => sectionsThin(deck(counts)).map((f) => ({{ code: f.code, mean: f.measured.mean, short: f.measured.short.length }}));
console.log(JSON.stringify({{ thin: run([2, 3, 2, 4]), one: run([5, 2, 5]), long: run([4, 5, 4]), single: run([2]) }}));
""")
        self.assertEqual(result["thin"], [{"code": "SECTIONS_THIN", "mean": 2.8, "short": 2}])
        self.assertEqual(result["one"][0]["short"], 1)  # a mean of 4 still leaves one section too short
        self.assertEqual(result["long"], [])
        self.assertEqual(result["single"], [])  # one section has no divider between sections to spend


if __name__ == "__main__":
    unittest.main()
