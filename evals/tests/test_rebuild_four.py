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


class JudgeTests(unittest.TestCase):
    def test_a_judge_says_what_a_score_is_and_when_the_scores_do_not_choose(self):
        result = run_node("""
import { scoreNote, telling } from './skills/professional-slides/runtime/public/judge.mjs';
const same = [{ label: 'a', score: 0, measures: { whitespace: 0, balance: 0 } }, { label: 'b', score: 0, measures: { whitespace: 0, balance: 0 } }];
const apart = [{ label: 'a', score: 0.03, measures: { whitespace: 0.03, balance: 0 } }, { label: 'b', score: 0.63, measures: { whitespace: 0.5, balance: 0 } }];
console.log(JSON.stringify({ same: scoreNote(same)(same[0]), apart: scoreNote(apart)(apart[1]), kept: Object.keys(telling(apart)[0].measures), none: Object.keys(telling(same)[0].measures) }));
""")
        self.assertIn("no measured difference", result["same"])
        self.assertIn("lower is better", result["apart"])
        self.assertEqual(result["kept"], ["whitespace"])
        self.assertEqual(result["none"], [])


class PlanningTests(unittest.TestCase):
    def test_the_placement_advice_gives_the_bar_as_counts_and_the_mix(self):
        result = run_node("""
import { uniformPlacements } from './skills/professional-slides/runtime/public/storyline.mjs';
const pages = ['below', 'below', 'below', 'below', 'below', 'below', 'below', 'beside', 'beside', 'on-exhibit'].map((commentary, at) => ({ id: 'p' + at, title: 't', type: 'trend/column', commentary }));
const [finding] = uniformPlacements({ sections: [{ claim: 'c', pages }] });
console.log(JSON.stringify({ measured: finding.measured, repair: finding.repair }));
""")
        self.assertEqual(result["measured"]["most"], 4)
        self.assertIn("no one placement should take more than 4", result["repair"])
        self.assertIn("below 7, beside 2, on-exhibit 1", result["repair"])
        self.assertIn("not all to one", result["repair"])

    def test_quotes_are_planned_only_where_a_page_draws_them(self):
        result = run_node("""
import { storylineProblems } from './skills/professional-slides/runtime/public/storyline.mjs';
const page = (id, type) => ({ id, title: 't', type, commentary: 'auto', says: { shape: 'quotes', count: 1 } });
const story = { question: 'q', answer: 'a', alternative: 'x', reader: { audience: 'a', readerKnows: 'k', decision: 'd', density: 'pre-read' },
  sections: [{ claim: 'c', pages: [page('bar', 'ranking/bar'), page('row', 'panels/row'), page('wall', 'statement/quotes')] }] };
console.log(JSON.stringify(storylineProblems(story).filter((p) => p.includes('quotes are drawn'))));
""")
        self.assertEqual(len(result), 1)
        self.assertIn('"bar"', result[0])


class CopyFloorTests(unittest.TestCase):
    def test_a_pre_read_page_a_little_short_is_advised_and_one_far_short_refused(self):
        result = run_node("""
import { copyProblem, copyAdvisories } from './skills/professional-slides/runtime/copy-floor.mjs';
const sentence = (n) => Array.from({ length: n }, (_, at) => 'word' + at).join(' ');
const page = (id, n) => ({ id, type: 'trend', form: 'column', commentary: 'below', exhibit: { categories: ['a', 'b'], series: [{ name: 's', values: [1, 2] }] }, points: [sentence(n)] });
const near = page('near', 70), far = page('far', 40);
const doc = { deck: { density: 'pre-read' }, pages: [near, far] };
console.log(JSON.stringify({ near: copyProblem(near, 'pre-read'), far: copyProblem(far, 'pre-read')?.code, advised: copyAdvisories(doc).map((f) => [f.id, f.severity, f.repair.includes('never add words')]) }));
""")
        self.assertIsNone(result["near"])
        self.assertEqual(result["far"], "COPY_THIN")
        self.assertEqual(result["advised"], [["near", "advisory", True]])


class DesignFileTests(unittest.TestCase):
    def test_init_sets_a_supplied_design_ahead_of_the_stored_preferences(self):
        with tempfile.TemporaryDirectory() as root:
            design = os.path.join(root, "design.json")
            with open(design, "w", encoding="utf-8") as handle:
                json.dump({"design": "consulting", "tracker": "label", "footer": "Overview, Dec 2026"}, handle)
            bad = os.path.join(root, "bad.json")
            with open(bad, "w", encoding="utf-8") as handle:
                json.dump({"trackr": "label"}, handle)
            result = run_node(f"""
import {{ spawnSync }} from 'node:child_process';
import {{ readFileSync }} from 'node:fs';
const run = (...args) => spawnSync(process.execPath, ['./skills/professional-slides/runtime/command.mjs', ...args, '--json'], {{ encoding: 'utf8', env: {{ ...process.env, PROFESSIONAL_SLIDES_HOME: {json.dumps(root)} }} }});
const good = run('init', {json.dumps(os.path.join(root, 'work'))}, '--design', {json.dumps(design)});
const deck = JSON.parse(readFileSync({json.dumps(os.path.join(root, 'work', 'deck.pages.json'))}, 'utf8'));
const refused = run('init', {json.dumps(os.path.join(root, 'other'))}, '--design', {json.dumps(bad)});
const schema = JSON.parse(run('catalog', '--type', 'deck').stdout);
console.log(JSON.stringify({{ tracker: deck.deck.tracker, footer: deck.deck.footer, keys: Object.keys(deck), refused: refused.status !== 0 || refused.stdout.includes('trackr'), schema: Boolean(schema.schemaDefinition.properties.tracker) }}));
""")
        self.assertEqual(result, {"tracker": "label", "footer": "Overview, Dec 2026", "keys": ["deck", "pages"], "refused": True, "schema": True})


if __name__ == "__main__":
    unittest.main()
