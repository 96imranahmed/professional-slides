"""Points that look different page to page, points keyed to the marks they read, and a bracket read as one mark.

A rebuilt deck's commentary columns looked alike: of the five ways the rotation set led points, `ruled` drew nothing
(it read as prose) and `bulleted` drew numbered discs (it read as numbered). A point that explains one bar had no way
to say which, so the column beside the chart read as a separate document. And a change bracket set its bubble over
the span rather than on it, and where its end mark stood above the span the end's drop ran up instead of down.
"""
from __future__ import annotations

import unittest

from node_probe import run_node

COMPOSE = """
import { compileDeck, composeForAuthoring } from './skills/professional-slides/runtime/author-deck.mjs';
const dir = './skills/professional-slides/examples';
const compose = async (pages) => {
  const { spec, failed } = compileDeck({ deck: { schema: 'professional-slides.deck/v3', id: 'd', design: 'consulting', assets: { fetch: 'none', reason: 'test' } }, pages }, { partial: true });
  if (failed.length) throw new Error(failed.map((f) => f.message).join('; '));
  const composed = await composeForAuthoring(spec, dir);
  if (composed.error || composed.pageErrors?.length) throw new Error(composed.error ?? composed.pageErrors.join('; '));
  return composed.deck;
};
const sentence = 'Cited almost as often as data and technology, which a better model does not fix on its own.';
const chart = { heading: 'Obstacles cited', unit: '% of leaders', categories: ['Data', 'Technology', 'People', 'Process', 'Regulation'], series: [{ name: 'Citing', values: [43, 41, 35, 30, 22] }] };
const page = (points, extra = {}) => ({ id: 'p', type: 'ranking', form: 'bar', commentary: 'beside', title: 'Change is half the problem', exhibit: chart, points, ...extra });
"""


class PointStyleTests(unittest.TestCase):
    def test_ruled_points_draw_their_rules_and_bulleted_points_their_bullets(self):
        result = run_node("""
import { REGISTRY } from './skills/professional-slides/runtime/registry.mjs';
import { pointsItem } from './skills/professional-slides/runtime/compose-points.mjs';
const pts = [{ lead: 'Usage drives it', text: 'Usage revenue rose.' }, { lead: 'Seats add a floor', text: 'Seats grew.' }];
const roles = (style) => { const item = pointsItem(pts, 'x', 'open', null, style);
  return REGISTRY.get('bullet-list').render({ id: 'x', frame: { x: 0, y: 0, width: 300, height: 200 }, props: item.props }).nodes.map((n) => n.role); };
const count = (list, role) => list.filter((r) => r === role).length;
const out = {};
for (const style of ['ruled', 'bulleted', 'prose', 'numbered']) { const r = roles(style); out[style] = { rules: count(r, 'list-rule'), markers: count(r, 'list-marker'), numerals: count(r, 'list-marker-label') }; }
console.log(JSON.stringify(out));
""")
        self.assertEqual(result["ruled"], {"rules": 2, "markers": 0, "numerals": 0})
        self.assertEqual(result["bulleted"]["numerals"], 0, "a bulleted list of led points is not numbered")
        self.assertEqual(result["bulleted"]["markers"], 2)
        self.assertEqual(result["prose"], {"rules": 0, "markers": 0, "numerals": 0})
        self.assertEqual(result["numbered"]["numerals"], 2)


class KeyedPointTests(unittest.TestCase):
    def test_a_point_naming_its_mark_sets_its_number_on_that_mark(self):
        result = run_node(COMPOSE + """
const deck = await compose([page([{ lead: 'Data leads', text: sentence, mark: 'Data' }, { lead: 'Change is half', text: sentence, mark: 'People' }, { lead: 'Partner', text: sentence }])]);
const slide = deck.slides.find((s) => s.id === 'p');
const keys = slide.nodes.filter((n) => n.role === 'annotation-text' && /^\\d$/.test(n.text)).map((n) => n.text);
const listed = slide.nodes.filter((n) => n.role === 'list-marker-label').map((n) => n.text);
console.log(JSON.stringify({ keys, listed }));
""")
        self.assertEqual(sorted(result["keys"]), ["1", "2"])
        self.assertEqual(result["listed"], ["1", "2", "3"])

    def test_keyed_points_are_refused_where_they_cannot_be_matched(self):
        result = run_node("""
import { compileDeck } from './skills/professional-slides/runtime/author-deck.mjs';
const chart = { heading: 'H', categories: ['a', 'b'], series: [{ name: 'S', values: [1, 2] }] };
const base = { id: 'p', type: 'ranking', form: 'bar', title: 'T', exhibit: chart };
const fail = (page) => compileDeck({ deck: { schema: 'professional-slides.deck/v3', id: 'd', assets: { fetch: 'none', reason: 't' } }, pages: [page] }, { partial: true }).failed.map((f) => f.message).join(' ');
const pts = [{ text: 'x', mark: 'a' }, { text: 'y' }];
console.log(JSON.stringify({
  styled: fail({ ...base, commentary: 'beside', pointsStyle: 'prose', points: pts }),
  bad: fail({ ...base, commentary: 'beside', points: [{ text: 'x', mark: { category: 'a', colour: 'red' } }, { text: 'y' }] }),
}));
""")
        self.assertIn("numbered", result["styled"])
        self.assertIn("does not take `colour`", result["bad"])


class BracketTests(unittest.TestCase):
    def test_a_bracket_bubble_sits_on_its_span_and_both_drops_run_down(self):
        result = run_node(COMPOSE + """
const columns = { heading: 'Callers who hang up', unit: '% of callers', categories: ['2012', '2024'], series: [{ name: 'Abandoned', values: [5.4, 8.9] }],
  changeAnnotations: [{ start: '2012', end: '2024', text: '+3.5 pts', style: 'bracket' }] };
const deck = await compose([{ id: 'b', type: 'trend', form: 'column', commentary: 'on-exhibit', title: 'More callers hang up', exhibit: columns }]);
const nodes = deck.slides.find((s) => s.id === 'b').nodes;
const part = (name) => nodes.find((n) => n.data?.annotationPart === name);
const span = part('span'), surface = nodes.find((n) => n.role === 'annotation-surface' && String(n.id).includes('change-label-surface'));
console.log(JSON.stringify({ spanY: span.data.y1, bubbleMid: surface.frame.y + surface.frame.height / 2,
  drops: ['start-drop', 'end-drop'].map((p) => part(p).data.y2 - part(p).data.y1) }));
""")
        self.assertAlmostEqual(result["bubbleMid"], result["spanY"], delta=1)
        for drop in result["drops"]:
            self.assertGreater(drop, 0, "each drop runs down from the span to its mark")


class LedgerTests(unittest.TestCase):
    def test_led_findings_under_an_exhibit_set_as_rows_with_side_heads(self):
        result = run_node(COMPOSE + """
const pts = [{ lead: 'Data leads', text: sentence }, { lead: 'Change is half', text: sentence }, { lead: 'Partner', text: sentence }];
const deck = await compose([page(pts, { commentary: 'below', pointsStyle: 'ledger' })]);
const slide = deck.slides.find((s) => s.id === 'p');
const heads = slide.componentInstances.filter((c) => /-ledger-\\d+-head$/.test(c.id)).map((c) => c.frame);
const texts = slide.componentInstances.filter((c) => /-ledger-\\d+-text$/.test(c.id)).map((c) => c.frame);
const exhibit = slide.componentInstances.find((c) => c.id === 'p-exhibit').frame;
console.log(JSON.stringify({ rows: heads.length, beside: heads.every((h, i) => texts[i].x > h.x + h.width), under: heads.every((h) => h.y > exhibit.y + exhibit.height) }));
""")
        self.assertEqual(result, {"rows": 3, "beside": True, "under": True})


class CarriedOnChartTests(unittest.TestCase):
    def test_a_pre_read_may_carry_its_on_exhibit_share_of_evidence_pages_on_notes_on_their_charts(self):
        result = run_node("""
import { compileDeck } from './skills/professional-slides/runtime/author-deck.mjs';
const chart = { heading: 'Calls handled', unit: 'thousands', categories: ['2022', '2023', '2024'], series: [{ name: 'Calls', values: [10, 20, 40] }],
  annotations: [{ category: '2023', text: 'A second region opened in the spring' }, { category: '2024', text: 'Outbound campaigns went live in March' }] };
const noted = (at) => ({ id: `n${at}`, type: 'trend', form: 'column', commentary: 'on-exhibit', title: `Calls doubled each year, page ${at}`, exhibit: chart });
const pages = Array.from({ length: 6 }, (_, at) => noted(at));
const { failed } = compileDeck({ deck: { schema: 'professional-slides.deck/v3', id: 'd', density: 'pre-read', assets: { fetch: 'none', reason: 't' } }, pages }, { partial: true });
const thin = failed.filter((f) => f.code === 'COPY_THIN');
console.log(JSON.stringify({ ids: thin.map((f) => f.id), says: thin[0].message.includes('on up to 35% of the deck') }));
""")
        # Six evidence pages: two may stand on their notes (35%, rounded down); the other four are held to the floor,
        # and the refusal says the share the bar is.
        self.assertEqual(result, {"ids": ["n2", "n3", "n4", "n5"], "says": True})


class PlacementTests(unittest.TestCase):
    def test_a_storyline_planning_one_placement_on_most_exhibit_pages_is_advised(self):
        result = run_node("""
import { uniformPlacements } from './skills/professional-slides/runtime/public/storyline.mjs';
const page = (id, commentary) => ({ id, title: 't', type: 'trend/column', commentary });
const story = (placements) => ({ sections: [{ claim: 'c', pages: placements.map((p, at) => page(`p${at}`, p)) }] });
const besides = Array(6).fill('beside');
console.log(JSON.stringify({
  uniform: uniformPlacements(story([...besides, 'below', 'on-exhibit'])).map((f) => f.code),
  mixed: uniformPlacements(story(['beside', 'beside', 'beside', 'below', 'below', 'on-exhibit', 'on-exhibit', 'in-exhibit'])),
  few: uniformPlacements(story(besides)),
}));
""")
        self.assertEqual(result["uniform"], ["STORYLINE_PLACEMENT_UNIFORM"])
        self.assertEqual(result["mixed"], [])
        self.assertEqual(result["few"], [])

    def test_the_census_reads_exhibit_pages_alone_and_with_a_column_beside(self):
        import sys
        from node_probe import RUNTIME
        sys.path.insert(0, str(RUNTIME / "gates"))
        import deck_census
        part = lambda ident, component, x, y, w, h: {"id": ident, "component": component, "frame": {"x": x, "y": y, "width": w, "height": h}}
        chrome = part("chrome", "slide-chrome", 0, 0, 1280, 720)
        alone = lambda ident: {"id": ident, "componentInstances": [chrome, part(f"{ident}-x", "chart.bar", 60, 150, 1160, 480)], "nodes": []}
        beside = lambda ident: {"id": ident, "componentInstances": [chrome, part(f"{ident}-x", "chart.bar", 60, 150, 700, 480),
                                                                    part(f"{ident}-p", "bullet-list", 800, 150, 420, 480)], "nodes": []}
        under = lambda ident: {"id": ident, "componentInstances": [chrome, part(f"{ident}-x", "chart.bar", 60, 150, 1160, 300),
                                                                   part(f"{ident}-p", "bullet-list", 60, 480, 1160, 150)], "nodes": []}
        words = {"id": "w", "componentInstances": [chrome, part("w-p", "paragraph", 60, 150, 1160, 480)], "nodes": []}
        # Eight exhibit pages - three alone, three with a column beside, two with words under - and a page of words,
        # which is not an exhibit page and is not counted in either share.
        slides = [alone("a1"), beside("b1"), under("u1"), alone("a2"), beside("b2"), words, alone("a3"), beside("b3"), under("u2")]
        measures = deck_census.census({"slides": slides})["measures"]
        self.assertEqual((measures["exhibitAloneShare"]["value"], measures["exhibitAloneShare"]["of"]), (0.375, 8))
        self.assertEqual((measures["columnBesideShare"]["value"], measures["columnBesideShare"]["of"]), (0.375, 8))
        self.assertIsNone(measures["exhibitAloneShare"]["meets"], "reported against its reference, never held to a bar")

if __name__ == "__main__":
    unittest.main()
