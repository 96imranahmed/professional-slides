"""What a third rebuild of a sales deck met, fixed where it stands.

An author followed SKILL.md from the notes alone and reported each place the skill refused a good page, told it
something untrue, or had no field for what it asked: a divider titled "Why now" refused because the tracker's label
read back as "Whynow"; a storyline allowed to plan a placement its form then refused; card bullets and a quote not
counted as words, so a pre-read page was padded to its floor; `speech` recommended and unknown to `--schema`; a
floating chevron row told to take an orientation it has no field for; a spreadsheet format printing "#,##9300"; and a
milestone label set grey across a navy bar.
"""
from __future__ import annotations

import unittest

from node_probe import run_node


class ReadbackTests(unittest.TestCase):
    def test_a_runtime_label_read_back_without_its_space_is_still_the_runtimes(self):
        result = run_node("""
import { subtractAll } from './skills/professional-slides/runtime/text-contract.mjs';
const slide = { nodes: [{ type: 'text', role: 'tracker-label', text: 'Why now' }] };
const { rest, lost } = subtractAll('Whynow 1 Why now Platform', [{ id: 't', text: 'Why now' }, { id: 'p', text: 'Platform' }, { id: 'n', text: '1' }], slide, { slides: [] });
console.log(JSON.stringify({ rest: rest.trim(), lost: lost.length }));
""")
        self.assertEqual(result, {"rest": "", "lost": 0})


class StorylinePlacementTests(unittest.TestCase):
    def test_a_storyline_page_may_plan_only_a_placement_its_form_draws(self):
        result = run_node("""
import { storylineProblems } from './skills/professional-slides/runtime/public/storyline.mjs';
const page = (id, type, commentary) => ({ id, title: 't', type, commentary, says: { shape: 'none' } });
const story = { question: 'q', answer: 'a', alternative: 'x', reader: { audience: 'a', readerKnows: 'k', decision: 'd', density: 'pre-read' },
  sections: [{ claim: 'c', pages: [page('dash', 'panels/dashboard', 'below'), page('row', 'panels/row', 'captions'), page('bar', 'ranking/bar', 'so-what-bar')] }] };
console.log(JSON.stringify(storylineProblems(story).filter((p) => p.includes('`commentary`'))));
""")
        self.assertEqual(len(result), 1)
        self.assertIn('panels/dashboard page takes `commentary` none, rail, so-what-bar, not "below"', result[0])


class CopyCountTests(unittest.TestCase):
    def test_card_bullets_and_what_a_customer_said_count_as_words(self):
        result = run_node("""
import { pageCommentary } from './skills/professional-slides/runtime/copy-floor.mjs';
const cards = { exhibit: { items: [{ title: 'Voice', text: 'The channel that still carries seven contacts', points: ['Inbound, outbound and batch calls', 'IVR navigation'] }] } };
const quoted = { exhibits: [{ type: 'quote-cluster', quotes: [{ quote: 'At our volume we lose them to the next firm', name: 'A buyer' }] }, { type: 'speech', items: [{ speaker: 'B', quote: 'Every change waited on the vendor' }] }] };
console.log(JSON.stringify({ cards: pageCommentary(cards).words, quoted: pageCommentary(quoted).words }));
""")
        self.assertEqual(result["cards"], 7 + 5)  # the label-length bullet ("IVR navigation") is not a sentence
        self.assertEqual(result["quoted"], 10 + 6)


class SchemaTests(unittest.TestCase):
    def test_a_strip_with_no_form_of_its_own_prints_its_fields(self):
        result = run_node("""
import { kindFields } from './skills/professional-slides/runtime/form-fields.mjs';
const speech = kindFields('speech');
console.log(JSON.stringify({ type: speech.exhibit.type, keys: Object.keys(speech.exhibit.items[0]), journey: Boolean(kindFields('journey')) }));
""")
        self.assertEqual(result, {"type": "speech", "keys": ["speaker", "quote"], "journey": True})

    def test_a_spreadsheet_thousands_pattern_prints_its_number(self):
        result = run_node("""
import { readFormat, renderValue } from './skills/professional-slides/runtime/bind.mjs';
console.log(JSON.stringify({ grouped: renderValue(9300, readFormat('#,##0')), money: renderValue(1234.56, readFormat('$#,##0.0m')), stray: typeof readFormat('##0') }));
""")
        self.assertEqual(result, {"grouped": "9,300", "money": "$1,234.6m", "stray": "string"})


class DrawingTests(unittest.TestCase):
    def test_a_milestone_label_is_never_set_grey_across_its_own_bar(self):
        result = run_node("""
import { REGISTRY } from './skills/professional-slides/runtime/registry.mjs';
const out = REGISTRY.get('gantt').render({ id: 'g', frame: { x: 0, y: 0, width: 1100, height: 400 }, props: { periods: ['W1', 'W2', 'W3', 'W4', 'W5', 'W6'],
  rows: [{ label: 'Build', from: 0, to: 5, milestones: [{ at: 3, label: 'Go live' }] }, { label: 'Care', from: 3, to: 4, milestones: [{ at: 4, label: 'Done' }] }] } });
const labels = out.nodes.filter((n) => n.role === 'gantt-milestone-label');
const bars = out.nodes.filter((n) => n.role === 'gantt-bar');
console.log(JSON.stringify(labels.map((label, row) => { const bar = bars[row].frame;
  const across = label.frame.x < bar.x + bar.width && label.frame.x + 40 > bar.x;
  return { text: label.text, across, grey: label.style.color.tokenId === 'color.textSecondary' }; })));
""")
        for label in result:
            self.assertFalse(label["across"] and label["grey"], label)

    def test_a_floating_chevron_row_is_not_told_to_take_an_orientation(self):
        result = run_node("""
import { readFileSync } from 'node:fs';
const source = readFileSync('./skills/professional-slides/runtime/author-deck.mjs', 'utf8');
const runs = source.slice(source.indexOf('const RUNS_DOWN'), source.indexOf('function floatingStrips'));
console.log(JSON.stringify({ chevron: runs.includes('"chevron-process"'), timeline: runs.includes('timeline:') }));
""")
        self.assertEqual(result, {"chevron": False, "timeline": True})


class WeakPageTests(unittest.TestCase):
    """The three weakest pages of the rebuild: a stat list and a card row floating mid-page under a band of air, two
    unordered findings numbered 1 and 2, and a notch cut from a table's header band under its stub column."""

    def test_a_short_body_starts_under_the_title(self):
        result = run_node("""
import { toDeckPlan } from './evals/support/compose.mjs';
import { planDeck } from './skills/professional-slides/runtime/planner.mjs';
const items = ['Voice', 'Chat', 'SMS'].map((title) => ({ icon: 'phone', title, text: 'One agent and one set of instructions on this channel.' }));
const slide = planDeck(toDeckPlan({ schema: 'professional-slides.deck/v3', id: 'd', slides: [{ id: 's', title: 'One agent runs on every channel', layout: 'exhibit-full', exhibit: { type: 'cards', items } }] })).deck.slides[0];
const cards = slide.componentInstances.find((i) => i.component === 'cards').frame;
console.log(JSON.stringify({ top: cards.y - slide.contentFrame.y, foot: slide.contentFrame.y + slide.contentFrame.height - (cards.y + cards.height) }));
""")
        self.assertLess(result["top"], 2)
        self.assertGreater(result["foot"], 0)

    def test_unordered_findings_are_not_numbered_unasked(self):
        result = run_node("""
import { resolvePointsStyle } from './skills/professional-slides/runtime/compose-points.mjs';
const led = [{ lead: 'Proven at scale', text: 'It carries the volume.' }, { lead: 'Chosen by users', text: 'They rate it highly.' }];
const seen = new Set(); let recent = [];
for (let at = 0; at < 12; at += 1) { const style = resolvePointsStyle({}, led, { recentStyles: recent }); seen.add(style); recent = [style, ...recent]; }
const plain = new Set(); recent = [];
for (let at = 0; at < 12; at += 1) { const style = resolvePointsStyle({}, ['One', 'Two'], { recentStyles: recent }); plain.add(style); recent = [style, ...recent]; }
console.log(JSON.stringify({ led: [...seen].sort(), plain: [...plain].sort(), asked: resolvePointsStyle({ pointsStyle: 'numbered' }, led) }));
""")
        self.assertNotIn("numbered", result["led"])
        self.assertNotIn("numbered", result["plain"])
        self.assertEqual(result["asked"], "numbered")

    def test_a_header_band_filled_end_to_end_has_no_light_rule_along_its_foot(self):
        result = run_node("""
import { REGISTRY } from './skills/professional-slides/runtime/registry.mjs';
const out = REGISTRY.get('table').render({ id: 't', frame: { x: 60, y: 150, width: 1150, height: 380 }, props: {
  columns: ['', 'Asbury', 'Sunrun', { label: 'What it shows', implication: true }],
  rows: [['Who built', 'Own engineers', 'Own engineers', 'Your engineers can build'], ['Volume', '60,000 a month', '100K minutes', 'Production, not pilots']] } });
const cells = out.nodes.filter((n) => n.role === 'table-header-cell');
const rules = out.nodes.filter((n) => String(n.id).includes(':header-rule:'));
console.log(JSON.stringify({ cells: cells.map((c) => c.style.fill.tokenId), rules: rules.map((r) => r.style.stroke.tokenId) }));
""")
        band = set(result["cells"])
        self.assertEqual(len(band), 1)
        for stroke in result["rules"]:
            self.assertIn(stroke, band)


if __name__ == "__main__":
    unittest.main()
