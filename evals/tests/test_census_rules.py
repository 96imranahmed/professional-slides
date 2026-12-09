"""The storyline and the census read a deck by one rule, and the chart pages a deck read alone may carry on their notes
are granted once.

The storyline (public/storyline.mjs) advises a planned deck against the bars the census (gates/deck_census.py) holds
the built deck to. The two had drifted: the storyline compared raw fractions where the census rounds to whole pages,
so nine pages with four of evidence were told they were thin and then passed; a gantt was a chart to the census and a
diagram to the storyline; and the census counted the appendix as content where the storyline left it out. And the
copy floor's allowance of pages carried on their charts' notes was counted twice, by the compile and the advisory
pass, each in its own order - so a page refused for another reason held a place in one count and not the other.
"""
from __future__ import annotations

import sys
import unittest

from node_probe import RUNTIME, run_node

sys.path.insert(0, str(RUNTIME / "gates"))
import deck_census  # noqa: E402

TARGETS = deck_census.TARGETS


def instance(ident, component, x=60, y=150, w=1160, h=480):
    return {"id": ident, "component": component, "frame": {"x": x, "y": y, "width": w, "height": h}}


def slide(ident, component, **extra):
    return {"id": ident, "componentInstances": [instance("chrome", "slide-chrome", 0, 0, 1280, 720), instance(f"{ident}-x", component)],
            "nodes": [], **extra}


STORY = """
import { thinEvidence, plannedFamily, contentPlanned } from './skills/professional-slides/runtime/public/storyline.mjs';
const story = (types, extra = {}) => ({ sections: [{ claim: 'c', pages: types.map((type, at) => ({ id: `p${at}`, title: 't', type, ...extra[at] })) }] });
"""


class OneRuleTests(unittest.TestCase):
    """For every deck length and count the storyline advises exactly where the census finds the deck short."""

    def test_the_storyline_advises_where_the_census_is_short_and_nowhere_else(self):
        result = run_node(STORY + """
const out = [];
for (let n = 6; n <= 24; n += 1) for (let k = 0; k <= n; k += 1) {
  const evidence = thinEvidence(story([...Array(k).fill('trend/line'), ...Array(n - k).fill('argument/memo')])).map((f) => f.code);
  const diagrams = thinEvidence(story([...Array(k).fill('mechanism/flow'), ...Array(n - k).fill('trend/line')])).map((f) => f.code);
  out.push([n, k, evidence.includes('STORYLINE_EVIDENCE_THIN'), diagrams.includes('STORYLINE_DIAGRAMS_MANY')]);
}
console.log(JSON.stringify(out));
""")
        for n, k, evidence_thin, diagrams_many in result:
            with self.subTest(pages=n, count=k):
                held = n >= max(deck_census.MINIMUM_PAGES, TARGETS["evidenceShare"]["from"])
                self.assertEqual(evidence_thin, held and not deck_census.meets_bar(TARGETS["evidenceShare"], k / n, n))
                held = n >= max(deck_census.MINIMUM_PAGES, TARGETS["diagramShare"]["from"])
                self.assertEqual(diagrams_many, held and not deck_census.meets_bar(TARGETS["diagramShare"], k / n, n))

    def test_the_cases_that_disagreed_now_pass_both(self):
        # Four evidence pages of nine against a 45% floor of 4.05 pages; two diagrams of eight against a 20% ceiling of 1.6.
        result = run_node(STORY + """
console.log(JSON.stringify({
  nine: thinEvidence(story([...Array(4).fill('trend/line'), ...Array(5).fill('argument/memo')])),
  eight: thinEvidence(story([...Array(2).fill('mechanism/flow'), ...Array(6).fill('trend/line')])),
}));
""")
        self.assertEqual(result, {"nine": [], "eight": []})
        nine = [slide(f"e{i}", "chart.line") for i in range(4)] + [slide(f"t{i}", "paragraph") for i in range(5)]
        eight = [slide(f"d{i}", "flow") for i in range(2)] + [slide(f"c{i}", "chart.line") for i in range(6)]
        self.assertTrue(deck_census.census({"slides": nine})["measures"]["evidenceShare"]["meets"])
        self.assertTrue(deck_census.census({"slides": eight})["measures"]["diagramShare"]["meets"])


class OneFamilyTests(unittest.TestCase):
    def test_a_gantt_is_a_chart_to_both(self):
        self.assertEqual(deck_census.page_family(slide("g", "gantt")), "chart")
        self.assertEqual(run_node(STORY + "console.log(JSON.stringify(plannedFamily('schedule/gantt')));"), "chart")

    def test_a_storyline_of_gantts_is_not_told_it_draws_diagrams(self):
        result = run_node(STORY + "console.log(JSON.stringify(thinEvidence(story([...Array(4).fill('schedule/gantt'), ...Array(4).fill('trend/line')]))));")
        self.assertEqual(result, [])


class OnePageSetTests(unittest.TestCase):
    def test_the_appendix_is_not_content_to_either(self):
        body = [slide(f"c{i}", "chart.line") for i in range(8)]
        appendix = [slide(f"a{i}", "flow", density="appendix") for i in range(4)]
        result = deck_census.census({"slides": body + appendix})
        self.assertEqual((result["pages"], result["contentPages"]), (12, 8))
        self.assertEqual(result["measures"]["diagramShare"]["value"], 0.0)
        planned = run_node("""
import { contentPlanned } from './skills/professional-slides/runtime/public/storyline.mjs';
const page = (id, type) => ({ id, title: 't', type });
console.log(JSON.stringify(contentPlanned({ sections: [{ claim: 'c', pages: [page('c0', 'trend/line')] }, { role: 'appendix', pages: [page('a0', 'mechanism/flow')] }] }).map((p) => p.id)));
""")
        self.assertEqual(planned, ["c0"])

    def test_navigation_is_read_alike_from_what_the_page_draws(self):
        # What each form draws, composed, against whether the storyline counts it: the agenda, the takeaways and a
        # statement are navigation to both; a page of quotes is words to both.
        result = run_node("""
import { execFileSync } from 'node:child_process';
import { compileDeck, composeForAuthoring } from './skills/professional-slides/runtime/author-deck.mjs';
import { contentPlanned, plannedFamily } from './skills/professional-slides/runtime/public/storyline.mjs';
const forms = ['summary/agenda', 'summary/takeaways', 'statement/statement', 'statement/quotes', 'schedule/gantt', 'argument/memo'];
const example = (type) => JSON.parse(execFileSync(process.execPath, ['./skills/professional-slides/runtime/command.mjs', 'catalog', '--type', type, '--example']).toString().replace(/^[^{]*/, '')).examples[0];
const pages = forms.map((type, at) => ({ ...example(type), id: `x${at}` }));
const { spec, failed } = compileDeck({ deck: { schema: 'professional-slides.deck/v3', id: 'd', assets: { fetch: 'none', reason: 't' } }, pages }, { partial: true });
if (failed.length) throw new Error(failed.map((f) => f.message).join('; '));
const composed = await composeForAuthoring(spec, './skills/professional-slides/examples');
if (composed.error) throw new Error(composed.error);
const planned = new Set(contentPlanned({ sections: [{ claim: 'c', pages: forms.map((type, at) => ({ id: `x${at}`, title: 't', type })) }] }).map((p) => p.id));
console.log(JSON.stringify({ slides: composed.deck.slides.map((s) => ({ id: s.id, componentInstances: s.componentInstances, nodes: [] })),
  planned: forms.map((type, at) => [`x${at}`, planned.has(`x${at}`), plannedFamily(type)]) }));
""")
        # The census reads a deck's first slide with no chrome as its cover; the probe deck has none, so it reads each
        # page as it would sit mid-deck.
        slides = {s["id"]: s for s in result["slides"]}
        self.assertEqual([counted for _, counted, _ in result["planned"]], [False, False, False, True, True, True])
        for ident, counted, family in result["planned"]:
            with self.subTest(page=ident):
                self.assertEqual(not deck_census.is_structural(slides[ident], 1), counted)
                if counted:
                    self.assertEqual(deck_census.page_family(slides[ident]), family)


ALLOWANCE = """
import { carriedAllowance, carriedPages, copyAdvisories, copyProblem } from './skills/professional-slides/runtime/copy-floor.mjs';
const note = (category) => ({ category, text: 'A second region opened in the spring and took the calls the first could not answer at the peak of the season, which is when most of the year falls each year' });
const chart = { heading: 'Calls handled', unit: 'thousands', categories: ['2022', '2023', '2024'], series: [{ name: 'Calls', values: [10, 20, 40] }],
  annotations: [note('2023'), note('2024')] };
const page = (at) => ({ id: `n${at}`, type: 'trend', form: 'column', commentary: 'on-exhibit', title: `Calls doubled, page ${at}`, exhibit: chart });
const doc = { deck: { density: 'pre-read' }, pages: Array.from({ length: 6 }, (_, at) => page(at)) };
"""


class GrantedOnceTests(unittest.TestCase):
    def test_the_grant_is_the_same_however_often_and_in_whatever_order_it_is_asked(self):
        result = run_node(ALLOWANCE + """
const allowance = carriedAllowance(doc);
// The compile asks only of the pages that compiled - here not the first - and the advisory pass of every page.
const compiled = doc.pages.slice(1).map((p) => [p.id, allowance.take(p)]);
const again = doc.pages.map((p) => [p.id, allowance.take(p)]);
console.log(JSON.stringify({ granted: [...carriedPages(doc).pages], compiled, again }));
""")
        self.assertEqual(result["granted"], ["id:n0", "id:n1"], "two of six (35%, rounded down), in page order")
        self.assertEqual(result["compiled"], [["n1", True], ["n2", False], ["n3", False], ["n4", False], ["n5", False]])
        self.assertEqual(result["again"], [["n0", True], ["n1", True], ["n2", False], ["n3", False], ["n4", False], ["n5", False]])

    def test_a_page_granted_at_the_compile_is_not_advised_for_its_place(self):
        result = run_node(ALLOWANCE + """
const allowance = carriedAllowance(doc);
const refused = doc.pages.slice(1).filter((p) => copyProblem(p, 'pre-read', { carried: allowance })).map((p) => p.id);
const granted = doc.pages.filter((p) => allowance.take(p)).map((p) => p.id);
console.log(JSON.stringify({ refused, granted, advised: copyAdvisories(doc).map((f) => f.id), handed: copyAdvisories(doc, { carried: allowance }).map((f) => f.id) }));
""")
        self.assertEqual(result["refused"], [], "near the floor, a page is advised, not refused")
        self.assertEqual(result["granted"], ["n0", "n1"])
        self.assertEqual(result["advised"], ["n2", "n3", "n4", "n5"])
        self.assertEqual(result["handed"], result["advised"])
        self.assertFalse(set(result["granted"]) & set(result["advised"]))

    def test_a_page_that_fails_to_compile_keeps_its_place_so_mending_it_moves_no_refusal(self):
        result = run_node("""
import { compileDeck } from './skills/professional-slides/runtime/author-deck.mjs';
const chart = { heading: 'Calls handled', unit: 'thousands', categories: ['2022', '2023', '2024'], series: [{ name: 'Calls', values: [10, 20, 40] }],
  annotations: [{ category: '2023', text: 'A second region opened in the spring' }, { category: '2024', text: 'Outbound campaigns went live in March' }] };
const noted = (at) => ({ id: `n${at}`, type: 'trend', form: 'column', commentary: 'on-exhibit', title: `Calls doubled each year, page ${at}`, exhibit: chart });
const thin = (pages) => compileDeck({ deck: { schema: 'professional-slides.deck/v3', id: 'd', density: 'pre-read', assets: { fetch: 'none', reason: 't' } }, pages }, { partial: true })
  .failed.filter((f) => f.code === 'COPY_THIN').map((f) => f.id);
const pages = Array.from({ length: 6 }, (_, at) => noted(at));
console.log(JSON.stringify({ broken: thin([{ ...pages[0], form: 'no-such-form' }, ...pages.slice(1)]), mended: thin(pages) }));
""")
        self.assertEqual(result["mended"], ["n2", "n3", "n4", "n5"])
        self.assertEqual(result["broken"], result["mended"])


if __name__ == "__main__":
    unittest.main()
