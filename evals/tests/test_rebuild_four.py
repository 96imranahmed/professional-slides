"""What a fourth rebuild of a sales deck met, fixed where it stands.

With every page starting on one top line, a page short of content shows an empty foot: five stages of a process
beside their commentary stopped two-thirds of the way down, held to a strip's height; a three-row table left 40% of
its page empty with nothing said. The census counted a Gantt chart and a wall of partner logos as diagrams, and an
insight batch named from the deck's folder was not found.
"""
from __future__ import annotations

import json
import os
import sys
import tempfile
import unittest

from node_probe import RUNTIME, run_node

sys.path.insert(0, str(RUNTIME / "gates"))
import deck_census  # noqa: E402


class ProcessDownTests(unittest.TestCase):
    def test_a_process_down_a_column_grows_as_far_as_the_loosest_gap(self):
        result = run_node("""
import { REGISTRY } from './skills/professional-slides/runtime/registry.mjs';
const process = REGISTRY.get('process'), props = { items: ['Caller identified', 'Appointment found', 'Moved to Friday', 'Confirmation sent', 'Fallback ready'].map((label) => ({ label, detail: 'One line of what happens here' })) };
const column = { x: 0, y: 0, width: 754, height: 496 }, strip = { x: 0, y: 0, width: 1160, height: 496 };
console.log(JSON.stringify({ column: process.measureCeiling({ frame: column, props }), strip: process.measureCeiling({ frame: strip, props }) }));
""")
        # Down a column the stages may open apart: five stages reach most of a 496px body, as five points would.
        self.assertGreater(result["column"], 440)
        self.assertGreater(result["column"], result["strip"])


class EmptyFootTests(unittest.TestCase):
    def test_a_page_whose_content_stops_a_third_short_is_advised(self):
        result = run_node("""
import { emptyFeet } from './skills/professional-slides/runtime/author-deck.mjs';
const body = { x: 60, y: 152, width: 1160, height: 496 };
const page = (id, bottom) => ({ id, contentFrame: body, pageTemplate: { rules: 'none' }, nodes: [{ id: id + ':t', role: 'table-cell', frame: { x: 60, y: 152, width: 600, height: bottom - 152 } }] });
const scene = { slides: [page('short', 452), page('full', 600), { id: 'divider', contentFrame: body, nodes: [{ id: 'd', role: 'divider-number', frame: { x: 60, y: 152, width: 100, height: 100 } }] }] };
console.log(JSON.stringify(emptyFeet(scene).map((f) => [f.code, f.id, f.severity])));
""")
        self.assertEqual(result, [["PAGE_FOOT_EMPTY", "short", "advisory"]])


class BatchPathTests(unittest.TestCase):
    def test_a_batch_named_from_the_decks_folder_is_found(self):
        with tempfile.TemporaryDirectory() as root:
            os.makedirs(os.path.join(root, "insights"))
            with open(os.path.join(root, "insights", "b.json"), "w", encoding="utf-8") as handle:
                json.dump({"nope": True}, handle)
            result = run_node(f"""
import {{ addInsights }} from './skills/professional-slides/runtime/public/insights.mjs';
const results = {{ blocked: (code, message) => ({{ code, message }}), complete: (x) => ({{ code: 'complete' }}) }};
const work = {{ root: {json.dumps(root)}, doc: {{ deck: {{ id: 'd' }} }} }};
const found = await addInsights(work, 'insights/b.json', results), missing = await addInsights(work, 'insights/none.json', results);
console.log(JSON.stringify({{ found: found.code, missing: missing.code, said: missing.message.includes('looked in') }}));
""")
        # Found (and refused for its shape, which is the next check), where it was "no such file" from the shell's folder.
        self.assertEqual(result, {"found": "INSIGHTS_BATCH_INVALID", "missing": "INSIGHTS_BATCH_MISSING", "said": True})


class CensusKindTests(unittest.TestCase):
    def test_a_gantt_is_a_chart_and_a_logo_wall_pictures(self):
        self.assertEqual(deck_census.kind("gantt"), "chart")
        self.assertEqual(deck_census.kind("logos"), "picture")
        self.assertEqual(deck_census.kind("flow"), "diagram")


if __name__ == "__main__":
    unittest.main()
