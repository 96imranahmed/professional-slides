"""What an author met rebuilding a sales deck from its notes with the skill, fixed where it stands.

The rebuild followed SKILL.md from a fresh start and reported where the skill pushed it toward a worse page or told it
something untrue: a five-step walkthrough floating in a band three times its height, the presenting company's logo file
printed on the cover as its path, the judge's recorded layout read as typed numbers on every page it chose, a hint to
run `--schema row` (which knows no "row"), a deck census that advised a two-page deck on its mix and talked a second
rebuild into adding a pill column to raise a count of devices, and storyline advice the storyline had no field to take.
"""
from __future__ import annotations

import json
import sys
import unittest

from node_probe import RUNTIME, run_node

sys.path.insert(0, str(RUNTIME / "gates"))
import deck_census  # noqa: E402

COMPOSE = """
import { compileDeck, composeForAuthoring } from './skills/professional-slides/runtime/author-deck.mjs';
const dir = './skills/professional-slides/examples';
const compose = async (deck, pages) => {
  const { spec, failed } = compileDeck({ deck: { schema: 'professional-slides.deck/v3', id: 'd', design: 'consulting', assets: { fetch: 'none', reason: 'test' }, ...deck }, pages }, { partial: true });
  if (failed.length) throw new Error(failed.map((f) => f.message).join('; '));
  const composed = await composeForAuthoring(spec, dir);
  if (composed.error || composed.pageErrors?.length) throw new Error(composed.error ?? composed.pageErrors.join('; '));
  return composed.deck;
};
const sentence = 'The request is finished in one conversation, with every system updated, which moves cost per contact and satisfaction together.';
const walk = { id: 'walk', type: 'mechanism', form: 'process', commentary: 'beside', title: 'One call handled end to end, without a person',
  exhibit: { items: ['Caller identified', 'Appointment found', 'Moved to Friday', 'Confirmation sent', 'Fallback ready'].map((label) => ({ label, detail: 'One short line of detail' })) },
  points: [{ lead: 'Work completed', text: sentence }, { lead: 'Deterministic where it must be', text: sentence }, { lead: 'The same agent runs the rest', text: sentence }] };
"""


class LayoutTests(unittest.TestCase):
    def test_a_short_process_beside_its_commentary_runs_down_its_column(self):
        result = run_node(COMPOSE + """
const deck = await compose({}, [walk]);
const slide = deck.slides.find((s) => s.id === 'walk');
const frame = slide.componentInstances.find((c) => c.id === 'walk-exhibit').frame;
const rail = slide.nodes.find((n) => n.role === 'process-rail');
const drawn = slide.nodes.filter((n) => String(n.id).includes('walk-exhibit:'));
const top = Math.min(...drawn.map((n) => n.frame.y)), bottom = Math.max(...drawn.map((n) => n.frame.y + n.frame.height));
console.log(JSON.stringify({ rail: rail.frame, fill: (bottom - top) / frame.height }));
""")
        self.assertEqual(round(result["rail"]["width"]), 0, "the rail runs down the column")
        self.assertGreater(result["fill"], 0.6)


class CoverLogoTests(unittest.TestCase):
    def test_the_presenting_organisations_logo_file_is_drawn_and_a_wordmark_still_printed(self):
        result = run_node(COMPOSE + """
const page = { ...walk, id: 'p' };
const filed = await compose({ cover: { title: 'Northvale Rail', logo: { path: 'assets/logos/northvale-rail.png', alt: 'Northvale Rail' } } }, [page]);
const worded = await compose({ cover: { title: 'Northvale Rail', logo: 'Northvale' } }, [page]);
const logoOf = (deck) => deck.slides[0].nodes.find((n) => n.role === 'cover-logo');
console.log(JSON.stringify({ filed: logoOf(filed).type, text: logoOf(worded).text ?? null }));
""")
        self.assertEqual(result["filed"], "image")
        self.assertEqual(result["text"], "Northvale")


class AuthoringMessageTests(unittest.TestCase):
    def test_the_judges_recorded_layout_is_no_typed_number(self):
        result = run_node("""
import { typedNumbers } from './skills/professional-slides/runtime/page-numbers.mjs';
const page = { id: 'p', title: 'Booking leads the library', choices: { 'p-row-tracks': 'column / p-row=2fr 0.75fr' }, grid: { columns: '1fr 2fr' } };
console.log(JSON.stringify(typedNumbers(page).map((t) => t.field)));
""")
        self.assertEqual(result, [])

    def test_an_unread_key_points_at_a_schema_the_cli_knows(self):
        result = run_node("""
import { authorDeck } from './skills/professional-slides/runtime/author-deck.mjs';
const chart = { type: 'chart.column', heading: 'H', categories: ['a', 'b', 'c'], series: [{ name: 'S', values: [1, 2, 3] }] };
const page = { id: 'p', type: 'panels', form: 'row', title: 'T', exhibit: { bogus: 1 }, exhibits: [chart, { ...chart, nope: 2 }] };
const out = await authorDeck({ deck: { id: 'd', schema: 'professional-slides.deck/v3', assets: { fetch: 'none', reason: 't' } }, pages: [page] }, { baseDir: './skills/professional-slides/examples' });
console.log(JSON.stringify(out.blocking.filter((f) => f.code === 'EXHIBIT_KEY_UNREAD').map((f) => f.repair)));
""")
        self.assertEqual(len(result), 2)
        self.assertIn("--schema panels/row` lists every field panels/row reads", result[0])
        self.assertIn("--schema chart.column` lists every field chart.column reads", result[1])


class StorylineFieldTests(unittest.TestCase):
    def test_a_short_chart_planned_beside_its_commentary_is_not_advised_and_the_plan_is_kept(self):
        result = run_node("""
import { shortPages, storylineProblems } from './skills/professional-slides/runtime/public/storyline.mjs';
const page = (extra) => ({ id: 'm', title: 'Minutes grew 278% in a month', type: 'trend/column', compares: 'two months', members: 2,
  candidates: ['trend/column'], data: { status: 'found', what: 'minutes' }, says: { shape: 'lead-text', count: 2, of: 'reasons' }, ...extra });
const story = (extra) => ({ question: 'q', answer: 'a', alternative: 'x', reader: { audience: 'a', readerKnows: 'k', decision: 'd', density: 'executive' },
  sections: [{ claim: 'c', pages: [page(extra)] }] });
console.log(JSON.stringify({
  bare: shortPages(story({})).map((f) => f.code),
  beside: shortPages(story({ commentary: 'beside' })),
  valid: storylineProblems(story({ commentary: 'beside', picture: 'The intake team at work' })),
  wrong: storylineProblems(story({ commentary: 'sideways' })),
}));
""")
        self.assertEqual(result["bare"], ["STORYLINE_SHORT_PAGE"])
        self.assertEqual(result["beside"], [])
        self.assertEqual(result["valid"], [])
        self.assertEqual(len(result["wrong"]), 1)
        self.assertIn("`commentary` is one of beside", result["wrong"][0])


class CensusFloorTests(unittest.TestCase):
    def test_a_count_of_devices_is_reported_and_never_advised(self):
        chrome = {"id": "chrome", "component": "slide-chrome", "frame": {"x": 0, "y": 0, "width": 1280, "height": 720}}
        slides = [{"id": f"p{n}", "componentInstances": [chrome, {"id": f"p{n}-exhibit", "component": "chart.bar", "frame": {"x": 60, "y": 150, "width": 1160, "height": 480}}], "nodes": []}
                  for n in range(12)]
        result = run_node(f"""
import {{ deckCensus }} from './skills/professional-slides/runtime/author-deck.mjs';
const out = deckCensus({json.dumps({"slides": slides})});
console.log(JSON.stringify({{ short: out.census.short, advised: out.findings.map((f) => f.measure) }}));
""")
        self.assertIn("deviceFamilies", result["short"])
        self.assertNotIn("deviceFamilies", result["advised"])
        self.assertNotIn("marksPerPage", result["advised"])

    def test_a_deck_of_a_few_pages_is_held_to_no_deck_bar(self):
        chrome = {"id": "chrome", "component": "slide-chrome", "frame": {"x": 0, "y": 0, "width": 1280, "height": 720}}
        page = lambda n: {"id": f"p{n}", "componentInstances": [chrome, {"id": f"p{n}-exhibit", "component": "flow", "frame": {"x": 60, "y": 150, "width": 1160, "height": 480}}], "nodes": []}
        short = deck_census.census({"slides": [page(n) for n in range(2)]})
        full = deck_census.census({"slides": [page(n) for n in range(deck_census.MINIMUM_PAGES)]})
        self.assertEqual((short["short"], short["drift"]), ([], []))
        self.assertIn("evidenceShare", full["short"])


if __name__ == "__main__":
    unittest.main()
