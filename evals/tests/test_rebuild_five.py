"""What a fifth rebuild of a sales deck met, fixed where it stands.

The census read bold-led points as unemphasised and held three of eight charts short of a 35% ceiling over a fraction
of a page. A comparison whose points were planned below it set them in a column beside it; a photograph planned on a
chart page was dropped without a word; a strip with its words already under it was told to put them there. A table
grouped by category was refused without saying how to type the column, and a donut could not mark the part the page
is about.
"""
from __future__ import annotations

import sys
import unittest

from node_probe import RUNTIME, run_node

sys.path.insert(0, str(RUNTIME / "gates"))
import deck_census  # noqa: E402


def instance(ident, component, x, y, w, h):
    return {"id": ident, "component": component, "frame": {"x": x, "y": y, "width": w, "height": h}}


class CensusTests(unittest.TestCase):
    def test_a_bold_lead_is_emphasis(self):
        lead = {"id": "l", "role": "bullet-lead", "type": "text", "style": {"bold": True}, "runs": [{"text": "Proven at scale"}]}
        body = {"id": "b", "role": "bullet-body", "type": "text", "runs": [{"text": "It carries the volume."}]}
        slides = [{"id": "led", "componentInstances": [instance("p", "bullet-list", 60, 150, 600, 300)], "nodes": [lead, body]},
                  {"id": "flat", "componentInstances": [instance("p", "bullet-list", 60, 150, 600, 300)], "nodes": [body]}]
        result = deck_census.census({"slides": slides})
        self.assertEqual(result["measures"]["highlightedPhrase"]["pages"], ["flat"])

    def test_a_share_is_met_to_the_nearest_whole_page(self):
        ceiling = {"unit": "share", "op": "max", "target": 0.35}
        floor = {"unit": "share", "op": "min", "target": 0.70}
        self.assertTrue(deck_census.meets_bar(ceiling, 3 / 8, 8), "2.8 pages: three is the nearest whole page")
        self.assertFalse(deck_census.meets_bar(ceiling, 4 / 8, 8))
        self.assertFalse(deck_census.meets_bar(floor, 5 / 8, 8), "5.6 pages: five is more than half a page short")
        self.assertTrue(deck_census.meets_bar(floor, 6 / 8, 8))
        self.assertTrue(deck_census.meets_bar({"unit": "count", "op": "min", "target": 3}, 3, 10))


class ComparePlacementTests(unittest.TestCase):
    def test_a_comparisons_points_go_where_the_page_planned_them(self):
        result = run_node("""
import { compilePage } from './skills/professional-slides/runtime/page-types.mjs';
const S = { kind: 'comparison', what: 'Role descriptions' };
const page = (commentary) => compilePage({ id: 'roles', type: 'options', form: 'compare', commentary, takeaway: false, why: 'Two roles side by side', settles: S,
  adds: 'The points name what changes for each role', title: 'Agents take the routine calls and people keep the hard ones',
  points: ['Routine calls move to the agent within a quarter of launch.', 'People handle escalations, exceptions and the calls that need judgement.'],
  exhibit: { left: { heading: 'Agent', points: ['Scheduling', 'Reminders'] }, right: { heading: 'People', points: ['Escalations', 'Exceptions'] } } }, 0);
console.log(JSON.stringify({ below: page('below').layout, inside: page('in-exhibit').layout }));
""")
        # Points below take the below arrangement; set in the exhibit, the page leaves the arrangement to the engine.
        self.assertEqual(result["below"], "exhibit-top")
        self.assertNotEqual(result["below"], result.get("inside"))


class PicturePlanningTests(unittest.TestCase):
    def test_a_photograph_is_planned_only_where_a_page_draws_one(self):
        result = run_node("""
import { storylineProblems } from './skills/professional-slides/runtime/public/storyline.mjs';
const page = (id, type) => ({ id, title: 't', type, commentary: 'auto', picture: 'A contact centre floor' });
const story = { question: 'q', answer: 'a', alternative: 'x', reader: { audience: 'a', readerKnows: 'k', decision: 'd', density: 'pre-read' },
  sections: [{ claim: 'c', pages: [page('bar', 'ranking/bar'), page('hero', 'picture/picture-hero'), page('row', 'panels/row')] }] };
console.log(JSON.stringify(storylineProblems(story).filter((p) => p.includes('plans a photograph'))));
""")
        self.assertEqual(len(result), 1)
        self.assertIn('"bar"', result[0])
        self.assertIn("picture-hero", result[0])


class StripAdviceTests(unittest.TestCase):
    def test_a_strip_with_its_words_under_it_is_not_told_to_put_them_there(self):
        result = run_node("""
import { floatingStrips } from './skills/professional-slides/runtime/author-deck.mjs';
const strip = { id: 'j', component: 'journey', frame: { x: 60, y: 150, width: 1160, height: 300 } };
const marks = [{ id: 'j:step:0', frame: { x: 60, y: 260, width: 200, height: 80 } }];
const page = (id, extra) => ({ id, componentInstances: [strip, ...extra], nodes: marks });
const scene = { slides: [page('under', [{ id: 'p', component: 'bullet-list', frame: { x: 60, y: 460, width: 1160, height: 180 } }]), page('alone', [])] };
console.log(JSON.stringify(Object.fromEntries(floatingStrips(scene).map((f) => [f.id, f.repair.includes('set its words under it')]))));
""")
        self.assertEqual(result, {"under": False, "alone": True})


class CategoryTableTests(unittest.TestCase):
    def test_a_category_table_without_its_column_says_how_to_type_it(self):
        result = run_node("""
import { REGISTRY } from './skills/professional-slides/runtime/registry.mjs';
let said = null;
try { REGISTRY.get('table').render({ id: 't', frame: { x: 60, y: 150, width: 1150, height: 380 }, props: { treatment: 'categories',
  columns: ['Group', 'Item', 'Value'], rows: [['A', 'One', '1'], ['A', 'Two', '2']] } }); } catch (error) { said = error.message; }
console.log(JSON.stringify(said));
""")
        self.assertIn('type: "category"', result)
        self.assertIn("rowSpan", result)


class DonutFocusTests(unittest.TestCase):
    PROBE = """
import { REGISTRY } from './skills/professional-slides/runtime/registry.mjs';
import { focusFromTitle } from './skills/professional-slides/runtime/compose-charts.mjs';
const props = (variant) => ({ labels: ['Retell agents', 'Specialists', 'Vendors'], values: [40, 45, 15], focus: ['Retell agents'], variant });
const draw = (variant) => REGISTRY.get('chart.donut').render({ id: 'd', frame: { x: 0, y: 0, width: 600, height: 420 }, props: props(variant) }).nodes;
const fill = (n) => n.style?.fill?.tokenId ?? n.style?.fill;
const refused = (ex) => { try { focusFromTitle(ex, 't'); return null; } catch (error) { return error.message; } };
const nodes = draw('legend-top-right');
console.log(JSON.stringify({
  slices: nodes.filter((n) => n.data?.categoryKey && n.role !== 'legend-swatch' && n.data?.plotFrame).map((n) => [n.data.label, fill(n), n.data.highlighted ?? false]),
  swatches: nodes.filter((n) => n.role === 'legend-swatch').map((n) => [n.data.categoryKey, fill(n)]),
  unknown: refused({ type: 'chart.donut', labels: ['A', 'B'], values: [1, 2], focus: 'C' }),
  every: refused({ type: 'chart.donut', labels: ['A', 'B'], values: [1, 2], focus: ['A', 'B'] }),
}));
"""

    def test_a_focused_part_is_the_subject_and_its_key_matches(self):
        result = run_node(self.PROBE)
        slices = {label: (color, marked) for label, color, marked in result["slices"]}
        self.assertEqual(slices["Retell agents"], ("color.chartSubject", True))
        self.assertEqual({color for label, (color, _) in slices.items() if label != "Retell agents"}, {"color.chartComparator"})
        swatches = dict(result["swatches"])
        for label, (color, _) in slices.items():
            key = next((k for k in swatches if k.startswith(label)), None)
            self.assertIsNotNone(key, label)
            self.assertEqual(swatches[key], color, f"the key for {label} matches its slice")
        self.assertIn('"C"', result["unknown"])
        self.assertIn("marks none", result["every"])


class FlowStepTests(unittest.TestCase):
    def test_a_flows_steps_are_one_height_and_it_stops_at_its_ceiling(self):
        result = run_node("""
import { REGISTRY } from './skills/professional-slides/runtime/registry.mjs';
const flow = REGISTRY.get('flow');
const props = { nodes: [{ id: 'a', label: 'Your CX team', text: 'Knows the exceptions, workflows and moments that matter' }, { id: 'b', label: 'Change request', text: 'Every fix becomes a ticket' },
  { id: 'c', label: 'Vendor queue', text: 'Scoped and billed by someone else' }, { id: 'd', label: 'AI agent', text: 'Updated weeks later' }],
  edges: [{ from: 'a', to: 'b' }, { from: 'b', to: 'c' }, { from: 'c', to: 'd' }] };
const frame = { x: 60, y: 152, width: 1160, height: 332 };
const steps = flow.render({ id: 'f', frame, props }).nodes.filter((n) => n.role === 'flow-step');
console.log(JSON.stringify({ heights: [...new Set(steps.map((n) => Math.round(n.frame.height)))], ceiling: flow.measureCeiling({ frame, props }) }));
""")
        self.assertEqual(len(result["heights"]), 1, "a step with a longer description is not taller than its peers")
        self.assertLess(result["ceiling"], 332, "a frame taller than the flow can grow is not taken whole")
        self.assertAlmostEqual(result["ceiling"], result["heights"][0], delta=1)


class StairTests(unittest.TestCase):
    def test_stepped_horizons_are_one_stair_and_name_each_horizon(self):
        result = run_node("""
import { REGISTRY } from './skills/professional-slides/runtime/registry.mjs';
const owner = REGISTRY.get('chart.horizons');
const horizons = ['Automate', 'Resolve', 'Redesign'].map((title, at) => ({ id: 'h' + at, label: 'Horizon ' + (at + 1), title, description: 'Who leads it and what it measures' }));
const nodes = owner.render({ id: 'h', frame: { x: 60, y: 152, width: 754, height: 496 }, props: { variant: 'stepped', horizons } }).nodes;
const step = (order) => nodes.find((n) => n.role === 'horizon-step-line' && n.data.order === order).data;
const risers = nodes.filter((n) => n.role === 'horizon-riser' && n.data.x1 === n.data.x2).map((n) => n.data);
console.log(JSON.stringify({ labels: nodes.filter((n) => n.role === 'horizon-label').map((n) => n.text),
  joined: risers.map((r) => [Math.round(r.y1) === Math.round(step(r.order - 1).y1), Math.round(r.y2) === Math.round(step(r.order).y1), Math.round(r.x1) === Math.round(step(r.order).x1)]) }));
""")
        self.assertEqual(result["labels"], ["Horizon 1", "Horizon 2", "Horizon 3"])
        self.assertEqual(result["joined"], [[True, True, True], [True, True, True]])


if __name__ == "__main__":
    unittest.main()
