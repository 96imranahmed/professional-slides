"""What the Spacebar benchmark (October 2026) found the skill's deck doing worse than plain Claude's, held where it was fixed.

Read beside the deck plain Claude made from the same request, four of the skill's pages were weaker: its highlighted bar sat
navy among louder rust peers; its heat table, treemap and capsules filled whole cells and pillars near-black; a treemap of
six near-equal weights compared nothing; and a strip of app screenshots, like the cover's thumbnails of them, could not be
read. The storyline also stopped at its findings, with no limits and no close.
"""
import base64
import io
import json
import shutil
import subprocess
import sys
import tempfile
import unittest
from pathlib import Path

from PIL import Image, ImageDraw

from node_probe import NODE, ROOT, RUNTIME, run_node

sys.path.insert(0, str(ROOT / "skills" / "professional-slides" / "runtime" / "gates"))
import page_gates  # noqa: E402

SKILL = ROOT / "skills" / "professional-slides"
PRELUDE = """
import { resolvePalette, PALETTES } from './skills/professional-slides/runtime/palettes.mjs';
import { TOKENS, THEME_SLOT_TOKENS, resolveStyle } from './skills/professional-slides/runtime/core.mjs';
import { contrastRatio } from './skills/professional-slides/runtime/color.mjs';
import { REGISTRY } from './skills/professional-slides/runtime/registry.mjs';
import { withDesignTokens } from './skills/professional-slides/runtime/design-context.mjs';
const SPACEBAR = { base: 'midnight', colors: { 'color.ink': '#051C2C', 'color.componentPrimary': '#111A2E', 'color.accent': '#111A2E', 'color.chartSeries1': '#A8543A', 'color.chartSeries2': '#919192', 'color.chartSeries3': '#B8BAC0' } };
const BA = { base: 'midnight', colors: { 'color.ink': '#021B41', 'color.componentPrimary': '#021B41', 'color.accent': '#3468AD', 'color.chartSeries1': '#021B41', 'color.chartSeries2': '#3468AD', 'color.chartSeries3': '#9EB7D8', 'color.chartSeries4': '#234776', 'color.chartSeries5': '#989CAE', 'color.chartSeries6': '#BECFE5' } };
const tokensOf = (palette) => resolvePalette(palette, TOKENS, THEME_SLOT_TOKENS).tokens;
const draw = (kind, props, palette = 'midnight', frame = { x: 60, y: 160, width: 760, height: 420 }) => { const tokens = tokensOf(palette);
  return { tokens, nodes: withDesignTokens(tokens, () => REGISTRY.get(kind).render({ id: 'c', frame, props }).nodes) }; };
const refusal = (fn) => { try { fn(); return null; } catch (e) { return e.message; } };
"""


class StorylineTests(unittest.TestCase):
    def test_the_storyline_step_ends_on_the_limits_and_the_implication(self):
        # The process listed the setup and the findings and stopped; the re-authored deck ended on "next tests".
        skill = (SKILL / "SKILL.md").read_text()
        guide = (SKILL / "references" / "storylining.md").read_text()
        self.assertIn("references/storylining.md", skill)
        self.assertIn("Limits the source states itself take a page", guide)
        self.assertIn("The deck ends on the implication", guide)
        # Asking for a deck is not approval: the storyline is shown before any page.
        self.assertIn("A request to make a deck is not approval", skill)
        self.assertIn("A request to make a deck is not approval", guide)
        self.assertNotIn("Commands do not ask questions", skill)


class OrnamentTests(unittest.TestCase):
    def test_a_label_panel_carries_its_icon_or_nothing_and_subtitles_are_left_out_by_default(self):
        # A short accent bar over every label made a page of labelled rows a stack of ornaments (user, 2026-10-15).
        result = run_node(PRELUDE + """
import { sideStatementNodes } from './skills/professional-slides/runtime/figures.mjs';
const frame = { x: 60, y: 160, width: 228, height: 150 };
const roles = (props) => sideStatementNodes({ id: 's', frame, props: { tone: 'primary', ...props } }).map((n) => n.role);
console.log(JSON.stringify({ plain: roles({ text: 'One narrow workflow' }), icon: roles({ text: 'One narrow workflow', icon: 'flag' }) }));
""")
        self.assertNotIn("side-panel-bar", result["plain"] + result["icon"])
        self.assertEqual([r for r in result["plain"] if r != "side-panel"], ["side-panel-text"])
        self.assertIn("side-panel-icon-glyph", result["icon"])
        guide = (SKILL / "references" / "storylining.md").read_text()
        self.assertIn("A page takes a `subtitle` only where the deck the user gave as the style to follow sets a line under its titles", guide)
        self.assertNotIn("The period, population and unit go in the `subtitle`", guide)


class CommentaryTests(unittest.TestCase):
    def test_points_over_a_chart_are_placed_by_the_page_and_the_point_goes_on_the_chart(self):
        # Strong decks set a column beside under one chart or table page in five and annotate four chart pages in five; the
        # skill had set one on three of four, by default.
        result = run_node(PRELUDE + """
import { compileDeck } from './skills/professional-slides/runtime/author-deck.mjs';
const page = (more) => ({ id: 'p1', type: 'ranking', form: 'bar', title: 'Sol scored 90 of 100, 13 points ahead of Opus', takeaway: false,
  exhibit: { heading: 'Audit score', unit: 'points', categories: ['Sol', 'Opus'], series: [{ name: 'Score', values: [90, 77] }] }, ...more });
const doc = (more) => ({ deck: { schema: 'professional-slides.deck/v3', id: 't', cover: { title: 'T' } }, pages: [page(more)] });
const failed = (more) => compileDeck(doc(more), { partial: true }).failed.map((f) => f.code ?? 'COMPILE');
console.log(JSON.stringify({ unchosen: failed({ points: ['Sol led on research'] }), asked: failed({ points: ['Sol led on research'], commentary: 'beside' }),
  onChart: failed({ commentary: 'on-exhibit', exhibit: { heading: 'Audit score', unit: 'points', categories: ['Sol', 'Opus'], series: [{ name: 'Score', values: [90, 77] }], annotations: [{ category: 'Sol', text: 'Led on research, memo and consistency' }] } }) }));
""")
        self.assertEqual(result, {"unchosen": ["COMMENTARY_UNCHOSEN"], "asked": [], "onChart": []})


class RunSnagTests(unittest.TestCase):
    """What the 03c272f run's author met: a callout through a bid line, six variants for one example, a date printed
    twice in every footer, and an empty-band repair telling it to do what the page already did."""

    def test_a_reference_line_across_the_rows_gives_way_to_a_callout(self):
        result = run_node(PRELUDE + """
import { sceneDesignFindings } from './skills/professional-slides/runtime/validate-overlap.mjs';
const props = { categories: ['Discounted cash flow', 'Trading multiples', 'Precedent awards', 'Bid ladder', 'Asset base'], low: [410, 380, 350, 420, 300], high: [520, 470, 500, 480, 360],
  referenceLines: [{ value: 440, label: 'Our bid £440m' }], annotations: [{ category: 'Asset base', text: 'The walk-away floor: fleet and depots alone' }] };
const { nodes } = draw('chart.range', props);
const resolved = nodes.map((n) => ({ ...n, style: resolveStyle(n.style || {}) }));
console.log(JSON.stringify({ findings: sceneDesignFindings({ slides: [{ id: 's', nodes: resolved }] }).filter((f) => f.severity === 'blocker').map((f) => f.code),
  runs: nodes.filter((n) => n.role === 'chart-reference-line').length }));
""")
        self.assertEqual(result["findings"], [])
        self.assertGreaterEqual(result["runs"], 1)

    def test_one_example_a_form_and_a_footer_dated_once(self):
        printed = subprocess.run([NODE, str(RUNTIME / "author-deck.mjs"), "--example", "lookup/table"], capture_output=True, text=True)
        self.assertEqual(json.loads(printed.stdout)["id"], "f-lookup-table")  # one page, not six
        self.assertIn("--example <id>", printed.stderr)
        result = run_node(PRELUDE + """
import { citationForms } from './skills/professional-slides/runtime/page-types.mjs';
const reg = { a: { name: 'Spacebar benchmark (Oct 2026)', date: '2026-10-14' }, b: { name: 'IAG results (Oct 2025)', date: '2026-10-14' } };
console.log(JSON.stringify({ a: citationForms(['a'], reg)[0], b: citationForms(['b'], reg)[0] }));
""")
        self.assertEqual(result["a"], "Source: Spacebar benchmark (Oct 2026)")
        self.assertEqual(result["b"], "Source: IAG results (Oct 2025), 14 Oct 2026")


class PeerColourTests(unittest.TestCase):
    def test_a_highlighted_bar_stands_out_from_its_peers_on_every_palette(self):
        result = run_node(PRELUDE + """
const out = {};
for (const [name, palette] of [...Object.keys(PALETTES).map((id) => [id, id]), ['spacebar', SPACEBAR], ['ba', BA]]) {
  const t = tokensOf(palette), v = (key) => t[key].value;
  out[name] = { subject: v('color.chartSubject'), peer: v('color.chartPeer'), lead: v('color.chartSeries1'), apart: contrastRatio(v('color.chartSubject'), v('color.chartPeer')) };
}
const { tokens, nodes } = draw('chart.bar', { categories: ['A', 'B', 'C'], series: [{ name: 'm', values: [9, 7, 5] }], highlights: [{ category: 'B' }] }, SPACEBAR);
const plain = draw('chart.bar', { categories: ['A', 'B', 'C'], series: [{ name: 'm', values: [9, 7, 5] }] }, SPACEBAR);
const fills = (list) => list.filter((n) => n.role === 'chart-mark').map((n) => n.style.fill.tokenId);
console.log(JSON.stringify({ out, lit: fills(nodes), plain: fills(plain.nodes) }));
""")
        out = result["out"]
        # The subject takes the accent, as strong decks draw it, and its peers a neutral tone (palettes.mjs subjectOf, peerOf).
        self.assertEqual((out["spacebar"]["subject"], out["spacebar"]["peer"]), ("#A8543A", "#919192"))  # rust among grey
        self.assertEqual(out["midnight"]["subject"], "#2251FF")
        self.assertEqual(out["ba"]["subject"], "#3468AD")
        self.assertEqual(out["crimson"]["peer"], out["crimson"]["lead"])  # red among its own grey
        for name, palette in out.items():
            self.assertGreaterEqual(palette["apart"], 1.5, name)  # apart in lightness too, for a reader who cannot see hue
        self.assertEqual(result["lit"], ["color.chartPeer", "color.chartSubject", "color.chartPeer"])
        self.assertEqual(result["plain"], ["color.chartSeries1"] * 3)  # no subject, no peers: the lead colour as before


class DarkFillTests(unittest.TestCase):
    def test_heat_scales_capsules_and_tiles_take_mid_colours(self):
        result = run_node(PRELUDE + """
import { capsulesNodes } from './skills/professional-slides/runtime/figures.mjs';
const t = tokensOf(SPACEBAR), crimson = tokensOf('crimson');
const capsules = withDesignTokens(t, () => capsulesNodes({ id: 'k', frame: { x: 60, y: 160, width: 1160, height: 460 }, props: { items: [{ title: 'Spatial tasks', text: 'Notes on artifacts' }, { title: 'People', text: 'Concurrent edits' }] } }));
const body = capsules.find((n) => n.role === 'capsule-body'), title = capsules.find((n) => n.role === 'capsule-title');
const value = (style) => t[style?.tokenId]?.value ?? style?.value ?? style;
const tiles = draw('chart.treemap', { items: [10, 9, 8, 6, 5, 4, 3, 2].map((v, i) => ({ label: 'T' + i, value: v * 10 })) }, BA);
const dark = tiles.nodes.filter((n) => n.role === 'chart-mark').filter((n) => contrastRatio(tiles.tokens[n.style.fill.tokenId].value, '#FFFFFF') >= 10).length;
console.log(JSON.stringify({ heatTop: t['color.heat.theme-sequential.10'].value, lead: t['color.chartSeries1'].value, crimsonTop: crimson['color.heat.theme-sequential.10'].value,
  crimsonPrimary: crimson['color.componentPrimary'].value, capsule: body.style.fill.tokenId, capsuleType: contrastRatio(value(resolveStyle(body.style).fill), value(resolveStyle(title.style).color)), dark }));
""")
        self.assertEqual(result["heatTop"], result["lead"])  # the darkest cell is the mid colour, not the near-black primary
        self.assertEqual(result["crimsonTop"], result["crimsonPrimary"])  # a grey lead runs to the house's own colour
        self.assertEqual(result["capsule"], "color.chartSeries1")
        self.assertGreaterEqual(result["capsuleType"], 4.5)
        self.assertEqual(result["dark"], 0)  # no tile near-black unless it is the subject


class FormFitTests(unittest.TestCase):
    def test_a_treemap_of_near_equal_parts_is_refused_and_rare_forms_are_listed_last(self):
        result = run_node(PRELUDE + """
import { describeTypes } from './skills/professional-slides/runtime/page-types.mjs';
const rubric = refusal(() => draw('chart.treemap', { items: [['Research', 15], ['Spreadsheet', 25], ['App', 15], ['Memo', 15], ['Consistency', 15], ['Reliability', 15]].map(([label, value]) => ({ label, value })) }));
const regions = refusal(() => draw('chart.treemap', { items: [['North Atlantic', 30], ['Europe', 26], ['Latin America', 20], ['Africa', 12], ['Domestic', 8], ['Asia', 4]].map(([label, value]) => ({ label, value })) }));
const types = describeTypes();
const composition = types.slice(types.indexOf('## composition')).split('## ')[1];
console.log(JSON.stringify({ rubric, regions, composition }));
""")
        self.assertIn("NO_COMPARISON", result["rubric"])
        self.assertIsNone(result["regions"])
        self.assertIn("- form: stacked-bar | stacked-column | donut | pie", result["composition"])
        self.assertIn("- use sparingly: ", result["composition"])
        self.assertIn("treemap - six or more parts whose sizes differ several-fold", result["composition"])

    def test_a_screenshot_too_small_to_read_is_refused_and_a_photograph_is_not(self):
        def uri(image):
            buffer = io.BytesIO()
            image.save(buffer, format="PNG")
            return "data:image/png;base64," + base64.b64encode(buffer.getvalue()).decode()

        screen = Image.new("RGB", (2400, 1500), "#FFFFFF")
        draw = ImageDraw.Draw(screen)
        draw.rectangle([0, 0, 2400, 120], fill="#1E2A44")
        for row in range(10):
            draw.rectangle([80, 200 + row * 120, 1500, 260 + row * 120], fill="#EEF1F6")
        photo = Image.effect_noise((2400, 1500), 64).convert("RGB")
        node = lambda image, width, height: {"type": "image", "id": "p", "role": "image", "frame": {"x": 60, "y": 140, "width": width, "height": height}, "style": {}, "data": {"dataUri": uri(image)}}
        found = []
        for picture in (node(screen, 379, 237), node(photo, 379, 237), node(screen, 960, 600)):
            page_gates.gate_picture_unreadable(2, {"id": "p", "nodes": [picture]}, found)
        self.assertEqual([f["code"] for f in found], ["PICTURE_UNREADABLE"])  # the capture at 16%; not the photo, not at 40%
        self.assertEqual(found[0]["measured"]["drawn"][0], 379)

    def test_a_cover_shows_logos_but_never_photographs_of_its_players(self):
        tmp = Path(tempfile.mkdtemp(prefix="cover-marks-"))
        self.addCleanup(shutil.rmtree, tmp, True)
        (tmp / "assets").mkdir()
        for name in ("a", "b"):
            Image.new("RGB", (1600, 1000), "#E0E4EA").save(tmp / "assets" / f"{name}.png")
            Image.new("RGB", (400, 120), "#C8102E").save(tmp / "assets" / f"{name}-logo.png")
        result = run_node(f"""
import {{ composeDeck }} from './skills/professional-slides/runtime/compose-deck.mjs';
const deck = (players) => composeDeck({{ schema: 'professional-slides.deck/v3', id: 't', cover: {{ title: 'A title', marks: ['A', 'B'] }}, players, slides: [] }}, {json.dumps(str(tmp))});
const cover = (plan) => (plan.slides ?? plan.deckPlan?.slides ?? []).find((s) => s.id === 'cover' || s.kind === 'cover');
const photos = deck([{{ name: 'A', mark: 'image', image: {{ path: 'assets/a.png', alt: 'A app' }} }}, {{ name: 'B', mark: 'image', image: {{ path: 'assets/b.png', alt: 'B app' }} }}]);
const logos = deck([{{ name: 'A', logo: {{ path: 'assets/a-logo.png' }} }}, {{ name: 'B', logo: {{ path: 'assets/b-logo.png' }} }}]);
console.log(JSON.stringify({{ photos: (cover(photos)?.marks ?? []).length, logos: (cover(logos)?.marks ?? []).length }}));
""")
        self.assertEqual(result, {"photos": 0, "logos": 2})

    def test_a_cover_shows_only_the_logos_it_names(self):
        # A 50-page IPO deck declared nine players for its charts' axes and opened on four logo tiles, read as a
        # four-way comparison. A cover's logos are the author's choice: none unless cover.marks names them.
        tmp = Path(tempfile.mkdtemp(prefix="cover-named-"))
        self.addCleanup(shutil.rmtree, tmp, True)
        (tmp / "assets").mkdir()
        for name in ("a", "b", "c"):
            Image.new("RGB", (400, 120), "#C8102E").save(tmp / "assets" / f"{name}-logo.png")
        result = run_node(f"""
import {{ composeDeck }} from './skills/professional-slides/runtime/compose-deck.mjs';
const players = [{{ name: 'Anthropic', logo: {{ path: 'assets/a-logo.png' }} }}, {{ name: 'OpenAI', short: 'OAI', logo: {{ path: 'assets/b-logo.png' }} }}, {{ name: 'Google', logo: {{ path: 'assets/c-logo.png' }} }}];
const cover = (marks) => {{
  const plan = composeDeck({{ schema: 'professional-slides.deck/v3', id: 't', cover: {{ title: 'A title', ...(marks === undefined ? {{}} : {{ marks }}) }}, players, slides: [] }}, {json.dumps(str(tmp))});
  return (plan.slides ?? plan.deckPlan?.slides ?? []).find((s) => s.id === 'cover' || s.kind === 'cover');
}};
const alts = (marks) => (cover(marks)?.marks ?? []).map((m) => m.alt);
const refusal = (marks) => {{ try {{ cover(marks); return ''; }} catch (error) {{ return error.message; }} }};
console.log(JSON.stringify({{ unasked: alts(undefined), none: alts(false), one: alts('Anthropic'), pair: alts(['oai', 'Anthropic']), unknown: refusal(['Meta']), many: refusal(['Anthropic', 'OpenAI', 'Google', 'Anthropic', 'OpenAI']) }}));
""")
        self.assertEqual(result["unasked"], [])
        self.assertEqual(result["none"], [])
        self.assertEqual(result["one"], ["Anthropic logo"])
        self.assertEqual(result["pair"], ["OpenAI logo", "Anthropic logo"])
        self.assertIn('cover.marks names "Meta"', result["unknown"])
        self.assertIn("4 at most", result["many"])


class PointsSplitIntoColumnsTests(unittest.TestCase):
    """A 50-page IPO deck's commentary read 1, 1, 1 and asked-for boxes never drew: both where points are split apart."""

    def test_points_set_as_blocks_or_panel_columns_keep_their_place_in_the_set(self):
        # `bulleted` (the house marker) draws numbered discs for led points; split one point to a list, every list began at 1.
        result = run_node("""
import { pointWays } from './skills/professional-slides/runtime/compose-points.mjs';
import { pointsUnderPanels } from './skills/professional-slides/runtime/compose-arrangements.mjs';
import { REGISTRY } from './skills/professional-slides/runtime/registry.mjs';
const pts = [{ lead: 'Usage drives it', text: 'Usage revenue rose.' }, { lead: 'Seats add a floor', text: 'Seats grew.' }, { lead: 'A blind spot', text: 'No product split.' }];
const labels = (list) => REGISTRY.get('bullet-list').render({ id: list.id, frame: { x: 0, y: 0, width: 300, height: 120 }, props: list.props }).nodes.filter((n) => n.role === 'list-marker-label').map((n) => n.text);
const out = {};
for (const style of ['bulleted', 'numbered', 'lettered']) {
  const blocks = pointWays(pts, { id: 'p', tone: 'open', fill: null, style }, REGISTRY).find((w) => w.label === 'blocks');
  out[style] = blocks.items.flatMap(labels);
}
const panels = [{ size: { width: { fr: 1 } } }, { size: { width: { fr: 1 } } }];
const under = pointsUnderPanels(pts.slice(0, 2), { id: 'q', slide: {}, layout: 'two-up', panels, fill: null, pointsStyle: 'bulleted' });
out.panels = under.items.flatMap((column) => labels(column.items[0]));
const authored = pointWays([{ ...pts[0], number: 4 }, { ...pts[1], number: 7 }], { id: 'r', tone: 'open', fill: null, style: 'numbered' }, REGISTRY).find((w) => w.label === 'blocks');
out.authored = authored.items.flatMap(labels);
console.log(JSON.stringify(out));
""")
        self.assertEqual(result["bulleted"], ["1", "2", "3"])
        self.assertEqual(result["numbered"], ["1", "2", "3"])
        self.assertEqual(result["lettered"], ["A", "B", "C"])
        self.assertEqual(result["panels"], ["1", "2"])
        self.assertEqual(result["authored"], ["4", "7"])

    def test_boxed_points_under_panels_are_tinted_panels_headed_by_their_leads(self):
        # Under a single exhibit `boxed` set each point in a tinted panel; under a row of panels it reached the list as a
        # hairline marker, and the page drew plain text with no finding.
        result = run_node("""
import { pointsUnderPanels } from './skills/professional-slides/runtime/compose-arrangements.mjs';
const pts = [{ lead: 'A second source', text: 'Card data agrees.' }, { lead: 'Spend follows', text: 'Token spend leads.' }];
const panels = [{ size: { width: { fr: 1 } } }, { size: { width: { fr: 1 } } }];
const boxed = pointsUnderPanels(pts, { id: 'q', slide: {}, layout: 'two-up', panels, fill: null, pointsStyle: 'boxed' });
const one = pointsUnderPanels([pts[0]], { id: 'o', slide: {}, layout: 'two-up', panels, fill: null, pointsStyle: 'boxed' });
const plain = pointsUnderPanels(pts, { id: 'p', slide: {}, layout: 'two-up', panels, fill: null, pointsStyle: 'prose' });
const cols = (node) => node.items ?? node.rows?.flatMap((row) => row.items) ?? [];
console.log(JSON.stringify({ treatments: boxed.items.map((c) => c.treatment ?? null), headings: boxed.items.map((c) => c.heading ?? null),
  one: JSON.stringify(one).includes('"treatment":"tint"'), plain: plain.items.map((c) => c.treatment ?? null) }));
""")
        self.assertEqual(result["treatments"], ["tint", "tint"])
        self.assertEqual(result["headings"], ["A second source", "Spend follows"])
        self.assertTrue(result["one"])
        self.assertEqual(result["plain"], [None, None])


class SpacebarRunSnagTests(unittest.TestCase):
    """The snags a from-scratch Spacebar run on 6e7056b met, each fixed where it starts."""

    COMPOSE = """
import fs from 'node:fs';
import { compileDeck, composeForAuthoring } from './skills/professional-slides/runtime/author-deck.mjs';
const dir = './skills/professional-slides/examples';
const example = JSON.parse(fs.readFileSync(dir + '/page-forms.pages.json', 'utf8'));
const table = example.pages.find((p) => p.id === 'f-lookup-table');
const compose = async (exhibit) => {
  const { spec } = compileDeck({ deck: { ...example.deck, workflow: undefined, rulesVersion: undefined }, pages: [{ ...table, id: 't1', highlight: undefined, exhibit }] });
  const composed = await composeForAuthoring(spec, dir);
  if (composed.error || composed.pageErrors?.length) throw new Error(composed.error ?? composed.pageErrors.join('; '));
  return composed.deck.slides.find((s) => s.id === 't1').nodes;
};
"""

    def test_a_list_item_is_drawn_in_the_lines_it_was_measured_to(self):
        # Estimated from a character count and wrapped again by the renderer, a 30-character detail took two lines' room
        # and was drawn on one.
        result = run_node(PRELUDE + """
const items = ['Scope', 'Research', 'Build', 'Review'].map((label) => ({ heading: label, label, details: ['Draft memo from research notes', 'Check figures'] }));
const nodes = draw('chevron-process', { items }, 'midnight', { x: 60, y: 160, width: 1160, height: 420 }).nodes.filter((n) => n.role === 'process-detail-item');
console.log(JSON.stringify(nodes.map((n) => ({ wrap: n.style.wrap, drawn: n.text === n.data.textLayout.text, room: n.frame.height === n.data.textLayout.height && n.data.textLayout.height === n.data.textLayout.lines.length * n.data.textLayout.lineHeight }))));
""")
        self.assertTrue(result)
        for item in result:
            self.assertEqual(item, {"wrap": False, "drawn": True, "room": True})

    def test_a_chevron_label_runs_into_its_point_and_steps_down_before_it_is_refused(self):
        result = run_node(PRELUDE + """
const steps = (labels) => labels.map((label, i) => ({ heading: `Phase ${i + 1}`, label, details: ['One detail'] }));
const sizes = (width, labels) => draw('chevron-process', { items: steps(labels) }, 'midnight', { x: 60, y: 160, width, height: 420 }).nodes.filter((n) => n.role === 'process-label').map((n) => n.style.fontSize.tokenId);
const five = ['Scope', 'Research', 'Build', 'Recommend', 'Review'];
console.log(JSON.stringify({ beside: sizes(760, five), narrower: sizes(700, five),
  refused: refusal(() => sizes(600, [...five, 'Procurement'])) }));
""")
        self.assertEqual(set(result["beside"]), {"type.heading"})   # "Recommend" fits five steps beside commentary
        self.assertEqual(set(result["narrower"]), {"type.body"})    # one size down for every step, not just one
        self.assertIn('does not fit its chevron', result["refused"])
        self.assertIn('`commentary: "below"`', result["refused"])  # a key the page can set, not "widen its box"

    def test_a_leading_range_is_a_label_not_a_numbered_disc_and_two_heat_ramps_name_their_columns(self):
        result = run_node(self.COMPOSE + """
const ranged = await compose({ columns: ['Weeks', 'What happened', 'Result'], rows: [['1-2: Research', 'Read the brief', 'A memo'], ['3-4: Build', 'Built the model', 'A workbook'], ['5-6: Review', 'Checked every total', 'Sign-off']] });
const heat = await compose({ columns: ['Model', { label: 'Research (of 15)', heat: true, domain: [0, 15] }, { label: 'Memo (of 15)', heat: true, domain: [0, 15] }, { label: 'Spreadsheet (of 25)', heat: true, domain: [0, 25] }],
  rows: [['Sol', 13, 14, 23], ['Opus', 9, 10, 22], ['Grok', 10, 8, 17]] });
const one = await compose({ columns: ['Model', { label: 'Research (of 15)', heat: true, domain: [0, 15] }, { label: 'Memo (of 15)', heat: true, domain: [0, 15] }], rows: [['Sol', 13, 14], ['Opus', 9, 10], ['Grok', 10, 8]] });
const texts = (nodes) => nodes.filter((n) => n.type === 'text').map((n) => n.text);
console.log(JSON.stringify({ discs: ranged.filter((n) => n.data?.sectionNumber !== undefined).length, labels: texts(ranged).filter((t) => /^\\d-\\d: /.test(t)),
  names: heat.filter((n) => n.id.includes('legend-name')).map((n) => n.text), single: one.filter((n) => n.id.includes('legend-name')).length }));
""")
        self.assertEqual(result["discs"], 0)
        self.assertEqual(result["labels"], ["1-2: Research", "3-4: Build", "5-6: Review"])
        self.assertEqual(result["names"], ["Research, Memo (of 15):", "Spreadsheet (of 25):"])
        self.assertEqual(result["single"], 0)  # one ramp is the table's only shading: it needs no name


    def test_a_stored_density_is_shown_as_not_applied_and_example_notes_follow_the_page(self):
        tmp = Path(tempfile.mkdtemp(prefix="prefs-"))
        self.addCleanup(shutil.rmtree, tmp, True)
        env = {**__import__("os").environ, "HOME": str(tmp), "XDG_CONFIG_HOME": str(tmp / "config")}
        subprocess.run([NODE, str(RUNTIME / "preferences.mjs"), "set", "density=executive"], capture_output=True, text=True, env=env, cwd=tmp, check=True)
        shown = json.loads(subprocess.run([NODE, str(RUNTIME / "preferences.mjs"), "show"], capture_output=True, text=True, env=env, cwd=tmp, check=True).stdout)
        self.assertIn("not applied", shown["notApplied"]["density"])
        merged = subprocess.run(f'"{NODE}" "{RUNTIME / "author-deck.mjs"}" --example ranking/bar 2>&1', shell=True, capture_output=True, text=True).stdout
        self.assertTrue(merged.lstrip().startswith("{"))
        self.assertLess(merged.index('"id"'), merged.index("Other worked pages"))


if __name__ == "__main__":
    unittest.main()
