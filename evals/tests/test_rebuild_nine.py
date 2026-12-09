"""What a ninth review of the runtime met, fixed where it stands.

A stepped horizon's name over its step was held to one 20px line and refused
the page when it wrapped; a milestone's label touching its bar took the bar's
colour and weight though most of it lay on the white grid, and was fitted by
its lighter width; the quotation under a quote mark started where a hand-picked
share of the mark's frame said, while the overlap check read the mark's ink by
the face's metrics, so a theme that changed the mark's size moved one and not
the other; and `pointsAlign` took any value and read it as the default.
"""
from __future__ import annotations

import unittest

from node_probe import run_node


class SteppedHorizonLabelTests(unittest.TestCase):
    def test_a_label_that_wraps_takes_the_height_it_sets_at(self):
        result = run_node(r"""
import { REGISTRY } from './skills/professional-slides/runtime/registry.mjs';
const owner = REGISTRY.get('chart.horizons');
const labels = ['Horizon 1: defend and extend the profitable core business', 'Horizon 2: build the emerging businesses into scale', 'Horizon 3: create viable options for the long term'];
const horizons = labels.map((label, i) => ({ id: `h${i + 1}`, label, title: ['Core', 'Emerging', 'Options'][i], description: 'A sentence on what the horizon asks of the business.' }));
const frame = { x: 60, y: 150, width: 1160, height: 460 };
const out = {};
for (const variant of ['stepped', 'stepped-minimal']) {
  const nodes = owner.render({ id: variant, frame, props: { variant, horizons } }).nodes;
  const rows = horizons.map((h) => {
    const label = nodes.find((n) => n.role === 'horizon-label' && n.data.horizonId === h.id);
    const title = nodes.find((n) => n.role === 'horizon-title' && n.data.horizonId === h.id);
    return { lines: label.data.textLayout.lines.length, holds: label.frame.height >= label.data.textLayout.height - 0.01, clear: label.frame.y + label.frame.height <= title.frame.y + 0.01 };
  });
  out[variant] = { rows, inFrame: nodes.every((n) => !n.frame || n.frame.y + n.frame.height <= frame.y + frame.height + 0.5) };
}
console.log(JSON.stringify(out));
""")
        for variant, found in result.items():
            self.assertTrue(any(row["lines"] > 1 for row in found["rows"]), f"{variant}: the probe's labels wrap in their columns")
            self.assertTrue(all(row["holds"] and row["clear"] for row in found["rows"]), f"{variant}: each label's frame holds its lines, over its title")
            self.assertTrue(found["inFrame"], variant)


class GanttMilestoneLabelTests(unittest.TestCase):
    def test_a_label_is_on_its_bar_only_where_the_whole_of_it_lies_inside(self):
        result = run_node(r"""
import { ganttNodes } from './skills/professional-slides/runtime/gantt.mjs';
import { measureAt } from './skills/professional-slides/runtime/draw.mjs';
const frame = { x: 60, y: 140, width: 1160, height: 420 };
const periods = ['Q1', 'Q2', 'Q3', 'Q4', 'Q5', 'Q6', 'Q7', 'Q8'];
// One label longer than the bar it would sit on, one that fits inside its bar, one with the grid clear after its diamond.
const rows = [
  { label: 'Long label on a short bar', from: 2, to: 4, milestones: [{ at: 3, label: 'Steering committee approval' }] },
  { label: 'Fits inside its bar', from: 0, to: 8, milestones: [{ at: 4, label: 'Pilot' }] },
  { label: 'Clear after', from: 0, to: 3, milestones: [{ at: 3, label: 'Launch' }] }
];
const nodes = ganttNodes({ id: 'g', frame, props: { periods, rows } });
const out = rows.map((row, r) => {
  const bar = nodes.find((n) => n.role === 'gantt-bar' && n.data.row === r).frame;
  const label = nodes.find((n) => n.role === 'gantt-milestone-label' && n.data.row === r);
  const words = label.data.textLayout.width, align = label.style.align;
  const left = align === 'right' ? label.frame.x + label.frame.width - words : label.frame.x, right = left + words;
  const inside = left >= bar.x && right <= bar.x + bar.width, clear = right <= bar.x || left >= bar.x + bar.width;
  const drawnWidth = measureAt(row.milestones[0].label, 100000, { size: 'type.label', bold: label.style.bold === true }).width;
  return { bold: label.style.bold === true, onFill: label.style.color.tokenId !== 'color.textSecondary', across: label.data.across, inside, clear, measuredAsDrawn: Math.abs(drawnWidth - words) < 0.5 };
});
console.log(JSON.stringify(out));
""")
        long, fits, after = result
        self.assertFalse(long["across"] or long["bold"] or long["onFill"], "a label that would hang off its bar is set in grey beside it")
        self.assertTrue(long["clear"], "and none of it lies on the bar")
        self.assertTrue(fits["across"] and fits["bold"] and fits["onFill"] and fits["inside"], "a label the bar holds is set on it in the bar's ink")
        self.assertFalse(after["across"])
        self.assertTrue(after["clear"])
        self.assertTrue(all(row["measuredAsDrawn"] for row in result), "each label is fitted by the width of the weight it is drawn in")


class QuoteMarkInkTests(unittest.TestCase):
    def test_layout_and_overlap_check_read_the_marks_ink_by_one_rule(self):
        result = run_node(r"""
import { REGISTRY } from './skills/professional-slides/runtime/registry.mjs';
import { TOKENS } from './skills/professional-slides/runtime/core.mjs';
import { withDesignTokens } from './skills/professional-slides/runtime/design-context.mjs';
import { inkBox, quoteMarkInkBottom } from './skills/professional-slides/runtime/validate-overlap.mjs';
const q = REGISTRY.get('quote-cluster');
const frame = { x: 150, y: 150, width: 980, height: 440 };
const quote = { quote: 'We looked at every platform on the market and chose the one our own team could build on.', attribution: 'Chief Operating Officer' };
const probe = (size) => {
  const tokens = size ? { ...TOKENS, 'type.quoteMarkHero': { ...TOKENS['type.quoteMarkHero'], value: size } } : TOKENS;
  return withDesignTokens(tokens, () => {
    const nodes = q.render({ id: 'q', frame, props: { quotes: [quote] } }).nodes;
    const mark = nodes.find((n) => n.id.endsWith('mark-open')), body = nodes.find((n) => n.role === 'quote-body');
    const ink = inkBox(mark), pt = mark.style.fontSize.value;
    return { pt, inkBottom: ink.y + ink.height - mark.frame.y, rule: quoteMarkInkBottom(pt, mark.data.textLayout.lineHeight), gap: body.frame.y - (ink.y + ink.height) };
  });
};
console.log(JSON.stringify({ base: probe(), larger: probe(120), smaller: probe(54) }));
""")
        for name, found in result.items():
            self.assertAlmostEqual(found["inkBottom"], found["rule"], delta=0.01, msg=f"{name}: the check reads the mark's ink by the shared rule")
        self.assertEqual(result["larger"]["pt"], 120)
        self.assertEqual(result["smaller"]["pt"], 54)
        gaps = [found["gap"] for found in result.values()]
        self.assertTrue(all(gap > 0 for gap in gaps), "the quotation clears the mark's ink at every size")
        self.assertLess(max(gaps) - min(gaps), 1.01, "and starts the same step under it whatever the mark's size")


class PointsAlignTests(unittest.TestCase):
    def test_points_align_takes_top_or_middle_and_names_them_otherwise(self):
        result = run_node(r"""
import { toDeckPlan } from './evals/support/compose.mjs';
import { planDeck } from './skills/professional-slides/runtime/planner.mjs';
const slide = (pointsAlign) => ({ id: 's', title: 'Moving the model could cut total spend by 8% to 30%', pointsAlign,
  exhibit: { type: 'chart.column', heading: 'Spend', unit: '%', categories: ['A', 'B', 'C'], series: [{ name: 'Share', values: [23, 22, 18] }] },
  points: [{ lead: 'Faster', text: 'Answers in about 150 ms.' }, { lead: 'Cheaper', text: 'Lower cost per call.' }] });
const plan = (pointsAlign) => { try { planDeck(toDeckPlan({ schema: 'professional-slides.deck/v3', id: 'align', slides: [slide(pointsAlign)] })); return null; } catch (error) { return error.message; } };
console.log(JSON.stringify({ top: plan('top'), middle: plan('middle'), unset: plan(undefined), bottom: plan('bottom') }));
""")
        self.assertIsNone(result["top"])
        self.assertIsNone(result["middle"])
        self.assertIsNone(result["unset"])
        self.assertIn("pointsAlign", result["bottom"])
        self.assertIn('"top" or "middle"', result["bottom"])
        self.assertIn('"bottom"', result["bottom"])


if __name__ == "__main__":
    unittest.main()
