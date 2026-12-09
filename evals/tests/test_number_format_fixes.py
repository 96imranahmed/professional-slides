"""How a figure is printed: to the precision its own measure is recorded to, in a unit it reads in, kept whole on its line.

A line chart whose copy quoted one series to two places printed every series to two: a series kept in whole numbers
read "105.00" and "15.00", digits the record never had. A table column of figures printed each cell as it came, so
"4.18" stood over "1.5", and "41.5" among whole shares. A large statistic was boxed exactly as wide as the measured
figure, and the renderer, setting it a hair wider, broke the "%" off onto a line of its own. A figure under one of
the scale it was printed in read "0.04m". A sentence broke after a count and started its next line with the number
of what it counted ("with up to 150" / "320 units"), which reads as one figure.
"""
from __future__ import annotations

import unittest

from node_probe import run_node


class SeriesPrecisionTests(unittest.TestCase):
    """The copy's precision raises the measure it quotes, not every series on the chart."""

    PROPS = r"""
const categories = ['Y1', 'Y2', 'Y3', 'Y4'];
const props = { categories, series: [
  { name: 'Premium', values: [142, 150, 244, 251.95] },
  { name: 'Standard', values: [71, 75, 102, 105] },
  { name: 'Short', values: [13, 13, 15, 15] }],
  quotedFigures: [{ value: 251.95, decimals: 2 }], directLabels: 'end', focusSeries: 'Premium', annotations: [], highlights: [], referenceLines: [] };
"""

    def test_a_whole_number_series_is_not_padded_to_another_series_quoted_places(self):
        result = run_node(r"""
import { formatValue } from './skills/professional-slides/runtime/value-format.mjs';
""" + self.PROPS + r"""
console.log(JSON.stringify({ premiumEnd: formatValue(251.95, props), premiumStart: formatValue(142, props),
  standard: formatValue(105, props), short: formatValue(15, props) }));
""")
        self.assertEqual(result["premiumEnd"], "251.95", "the quoted figure prints as the copy quotes it")
        self.assertEqual(result["premiumStart"], "142.00", "its own series is recorded to two places and prints at them")
        self.assertEqual(result["standard"], "105", "a series kept in whole numbers is not given two places it never had")
        self.assertEqual(result["short"], "15")

    def test_the_drawn_end_labels_follow_the_same_rule(self):
        result = run_node(r"""
import { REGISTRY } from './skills/professional-slides/runtime/registry.mjs';
""" + self.PROPS + r"""
const nodes = REGISTRY.get('chart.line').render({ id: 'l', frame: { x: 60, y: 160, width: 900, height: 380 }, props }).nodes;
console.log(JSON.stringify(nodes.filter((n) => n.role === 'data-label').map((n) => n.text)));
""")
        joined = " | ".join(result)
        self.assertNotIn("105.00", joined)
        self.assertNotIn("15.00", joined)
        self.assertIn("251.95", joined)

    def test_a_value_two_series_share_prints_to_the_places_of_the_series_it_labels(self):
        # Both series hold 100. Read by the value alone, the whole-number series' 100 took the quoted series' two places
        # and printed "100.00" beside its own "105".
        result = run_node(r"""
import { formatValue } from './skills/professional-slides/runtime/value-format.mjs';
import { REGISTRY } from './skills/professional-slides/runtime/registry.mjs';
const props = { categories: ['A', 'B'], series: [{ name: 'Quoted', values: [100, 251.95] }, { name: 'Whole', values: [100, 105] }],
  quotedFigures: [{ value: 251.95, decimals: 2 }], dataLabels: true };
const nodes = REGISTRY.get('chart.column').render({ id: 'c', frame: { x: 60, y: 160, width: 900, height: 380 }, props }).nodes;
console.log(JSON.stringify({ quoted: formatValue(100, props, 'Quoted'), whole: formatValue(100, props, 'Whole'),
  drawn: nodes.filter((n) => n.role === 'data-label' && n.data?.series === 'Whole').map((n) => n.text) }));
""")
        self.assertEqual(result["quoted"], "100.00")
        self.assertEqual(result["whole"], "100")
        self.assertEqual(result["drawn"], ["100", "105"])

    def test_one_series_still_takes_the_quoted_places_throughout(self):
        result = run_node(r"""
import { formatValue } from './skills/professional-slides/runtime/value-format.mjs';
const props = { categories: ['A', 'B', 'C'], series: [{ name: 'Rate', values: [1.58, 1.6, 2.1] }], quotedFigures: [{ value: 1.58, decimals: 2 }] };
console.log(JSON.stringify([1.58, 1.6, 2.1].map((v) => formatValue(v, props))));
""")
        self.assertEqual(result, ["1.58", "1.60", "2.10"], "one measure reads to one precision")


class TableColumnPrecisionTests(unittest.TestCase):
    """A table column of figures is one measure, printed to the places its most precise figure is recorded to."""

    def test_a_column_of_figures_shares_one_number_of_decimals(self):
        result = run_node(r"""
import { styleTable } from './skills/professional-slides/runtime/compose-tables.mjs';
const rows = [['North', 4.18, 93], ['South', 1.5, 95], ['East', 1.1, { text: '41.5', value: 41.5, highlight: true }], ['West', 0.3, 100]];
const out = styleTable({ type: 'table', columns: ['Market', { label: 'Passengers', unit: 'm', bar: true }, { label: 'Share', unit: '%', bar: true }], rows });
const label = (cell) => (cell && cell.type === 'bars' ? cell.labels[0] : String(cell?.text ?? cell));
console.log(JSON.stringify(out.rows.map((row) => (Array.isArray(row) ? row : row.cells).slice(1).map(label))));
""")
        self.assertEqual([row[0] for row in result], ["4.18", "1.50", "1.10", "0.30"])
        self.assertEqual([row[1] for row in result], ["93.0", "95.0", "41.5", "100.0"])

    def test_a_plain_column_is_printed_to_its_own_precision_and_never_past_what_it_records(self):
        result = run_node(r"""
import { styleTable } from './skills/professional-slides/runtime/compose-tables.mjs';
const rows = [['Y1', 142, 71, 13], ['Y2', 244, 102, 15], ['Y3', 251.95, 105.33, 15.49]];
const whole = [['Y1', 142, 71], ['Y2', 244, 102]];
const text = (out) => out.rows.map((row) => (Array.isArray(row) ? row : row.cells).slice(1).map((cell) => String(cell?.text ?? cell)));
console.log(JSON.stringify({ rates: text(styleTable({ type: 'table', columns: ['Year', 'Premium', 'Standard', 'Short'], rows })),
  whole: text(styleTable({ type: 'table', columns: ['Year', 'Premium', 'Standard'], rows: whole })) }));
""")
        self.assertEqual(result["rates"], [["142.00", "71.00", "13.00"], ["244.00", "102.00", "15.00"], ["251.95", "105.33", "15.49"]],
                         "a column recorded to the penny prints every row to the penny")
        self.assertEqual(result["whole"], [["142", "71"], ["244", "102"]], "a column of whole numbers gains no decimals")

    def test_a_year_column_and_a_column_of_words_are_left_alone(self):
        result = run_node(r"""
import { styleTable } from './skills/professional-slides/runtime/compose-tables.mjs';
const rows = [['2019', 'Rose', 1.5], ['2024', 'Fell', 2.25]];
const out = styleTable({ type: 'table', columns: ['Year', 'Direction', 'Rate'], rows });
console.log(JSON.stringify(out.rows.map((row) => (Array.isArray(row) ? row : row.cells).map((cell) => String(cell?.text ?? cell)))));
""")
        self.assertEqual(result, [["2019", "Rose", "1.50"], ["2024", "Fell", "2.25"]])


class FigureBoxTests(unittest.TestCase):
    """A large figure's box leaves the font engine its reserve, so the renderer never breaks off its unit."""

    def test_a_statistic_is_boxed_wider_than_its_measured_ink(self):
        result = run_node(r"""
import { statListNodes } from './skills/professional-slides/runtime/figures.mjs';
import { ENGINE_RESERVE } from './skills/professional-slides/runtime/text-layout.mjs';
const items = [{ value: '10.9%', text: 'the group margin over the half, as costs rose' }, { value: '11.9%', text: 'the main unit margin over the same half' },
  { value: '2.9%', text: 'the nearest rival over the same six months' }, { value: '-1.1%', text: 'the second rival, an operating loss' }];
const nodes = statListNodes({ id: 's', frame: { x: 60, y: 160, width: 752, height: 420 }, props: { items } });
console.log(JSON.stringify({ reserve: ENGINE_RESERVE, values: nodes.filter((n) => n.role === 'stat-value').map((n) => ({ width: n.frame.width, ink: n.data.textLayout.width, right: n.frame.x + n.frame.width })) }));
""")
        for value in result["values"]:
            self.assertGreaterEqual(value["width"] * result["reserve"], value["ink"] - 0.01, value)
        self.assertEqual(len({round(v["right"], 3) for v in result["values"]}), 1, "the figures still end on one edge")


class SmallerScaleTests(unittest.TestCase):
    """A figure under one of its scale is written in the scale below: 40k, not 0.04m."""

    def test_a_compact_label_under_one_of_its_unit_takes_the_smaller_unit(self):
        result = run_node(r"""
import { formatValue, inSmallerScale } from './skills/professional-slides/runtime/value-format.mjs';
const m = { valueFormat: { compactUnit: 'm', decimals: 2 } }, bn = { valueFormat: { compactUnit: 'bn', decimals: 1, prefix: '$' } };
console.log(JSON.stringify({ small: formatValue(40000, m), large: formatValue(20800000, m), bn: formatValue(450000000, bn), zero: formatValue(0, m),
  figures: ['0.04m', '£0.5bn', '-0.25m', '20.8m', '0.9k', '0.04', '15%'].map(inSmallerScale) }));
""")
        self.assertEqual(result["small"], "40k")
        self.assertEqual(result["large"], "20.80m")
        self.assertEqual(result["bn"], "$450m")
        self.assertEqual(result["zero"], "0.00m", "zero has no smaller scale to take")
        self.assertEqual(result["figures"], ["40k", "£500m", "-250k", "20.8m", "900", "0.04", "15%"])

    def test_a_statistic_under_one_of_its_scale_is_drawn_in_the_smaller_one(self):
        result = run_node(r"""
import { statListNodes } from './skills/professional-slides/runtime/figures.mjs';
const items = [{ value: '20.8m', text: 'passengers over the year on the main route' }, { value: '0.04m', text: 'the lead of the larger hub over the next' }];
const nodes = statListNodes({ id: 's', frame: { x: 60, y: 160, width: 752, height: 300 }, props: { items } });
console.log(JSON.stringify(nodes.filter((n) => n.role === 'stat-value').map((n) => n.text)));
""")
        self.assertEqual(result, ["20.8m", "40k"])

    def test_a_kpi_under_one_of_its_scale_is_drawn_in_the_smaller_one(self):
        result = run_node(r"""
import { REGISTRY } from './skills/professional-slides/runtime/registry.mjs';
const nodes = REGISTRY.get('metric').render({ id: 'k', frame: { x: 0, y: 0, width: 240, height: 140 }, props: { value: '0.04m', label: 'Passenger lead' } }).nodes;
console.log(JSON.stringify(nodes.filter((n) => n.role === 'metric-value').map((n) => n.text)));
""")
        self.assertEqual(result, ["40k"])


class FigureLineBreakTests(unittest.TestCase):
    """A line does not end on a figure when the word after it can go with it."""

    def test_a_count_keeps_what_it_counts_on_its_line(self):
        result = run_node(r"""
import { measureText, measureTextRuns } from './skills/professional-slides/runtime/text-layout.mjs';
const text = 'A supplier order announced in September covers up to 75 787 widebodies, with up to 150 737 units under negotiation';
const plain = measureText(text, 340, { fontFamily: 'Arial', fontSize: 12 });
const runs = measureTextRuns([{ text: 'A supplier order announced in September covers up to 75 787 widebodies, with up to ', bold: false }, { text: '150 737 units', bold: true }, { text: ' under negotiation', bold: false }], 340, { fontFamily: 'Arial', fontSize: 12 });
const loose = measureText('the margin widened by 12 pts over the year', 110, { fontFamily: 'Arial', fontSize: 12 });
console.log(JSON.stringify({ plain: plain.lines, runs: runs.lines, loose: loose.lines }));
""")
        for lines in (result["plain"], result["runs"]):
            self.assertEqual(len(lines), 3, lines)
            for line, following in zip(lines, lines[1:]):
                self.assertFalse(line.split()[-1].isdigit() and following[:1].isdigit(), lines)
        for line in result["loose"][1:]:
            self.assertFalse(line.startswith("pts"), result["loose"])

    def test_the_rule_never_costs_a_line(self):
        result = run_node(r"""
import { measureText } from './skills/professional-slides/runtime/text-layout.mjs';
const font = { fontFamily: 'Arial', fontSize: 12 };
const wide = (s) => measureText(s, 4000, font).width;
// The plain greedy wrap, word by word, as the setter would break with no regard for figures.
const greedy = (text, width) => { let lines = 1, line = ''; for (const word of text.split(' ')) { const next = line ? `${line} ${word}` : word; if (line && wide(next) > width) { lines += 1; line = word; } else line = next; } return lines; };
const out = [];
for (let width = 80; width <= 260; width += 7) for (const text of ['Revenue rose 12% to 4.5bn in the year', 'Up to 40 units of 300 shipped by 2027 across 12 markets', 'from 13 to 0.04 over six years, then 9 more']) {
  const set = measureText(text, width, font);
  out.push({ width, text, lines: set.lines.length, greedy: greedy(text, width), max: Math.max(...set.lines.map(wide)), joined: set.lines.join(' ') === text });
}
console.log(JSON.stringify(out));
""")
        for item in result:
            self.assertLessEqual(item["lines"], item["greedy"], item)
            self.assertLessEqual(item["max"], item["width"] + 0.01, item)
            self.assertTrue(item["joined"], item)



class SplitTableTests(unittest.TestCase):
    def test_a_table_cut_across_pages_prints_each_column_to_one_precision(self):
        # Cut before its columns were read, each page worked out its own places: "4.18" over "1.50" on the first and
        # "0.3" on the second, one measure printed two ways.
        result = run_node(r"""
import { paginateTable } from './evals/support/compose.mjs';
const rows = Array.from({ length: 60 }, (_, i) => [`Row ${i + 1}`, i === 0 ? 4.18 : 0.3 + i / 10]);
const pages = paginateTable({ id: 'long', title: 'Many rows', exhibit: { type: 'table', columns: ['Name', 'Rate'], rows }, points: ['p'] });
const text = (cell) => typeof cell === 'object' ? cell.text ?? String(cell.value) : String(cell);
console.log(JSON.stringify({ pages: pages.length, last: text(pages.at(-1).exhibit.rows.at(-1)[1]) }));
""")
        self.assertGreaterEqual(result["pages"], 2)
        self.assertEqual(result["last"], "6.20")


if __name__ == "__main__":
    unittest.main()
