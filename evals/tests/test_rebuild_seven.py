"""What a seventh look at a sales deck met, fixed where it stands.

A wall of logos boxed every mark and fitted each to its cell, so the marks outshouted the claim; a column of process
steps stood against the left of its area beside its commentary; a quotation in a bubble started 70px under a mark 25px
tall and left its attribution at the foot; a bar chart in a row of column charts took their bracket's band and drew in
the lower half of its panel; points beside a photograph started at its top; a labelled row's figure carried a third
line; and a gauge under "4.8/5" drew the figure again as a bar.
"""
from __future__ import annotations

import unittest

from node_probe import run_node

# A PNG's signature and header are all mediaNode reads of a bitmap: a w x h image without pixels.
PNG = r"""
const png = (w, h) => { const b = Buffer.alloc(33); Buffer.from('89504e470d0a1a0a', 'hex').copy(b, 0); b.writeUInt32BE(13, 8); b.write('IHDR', 12, 'ascii');
  b.writeUInt32BE(w, 16); b.writeUInt32BE(h, 20); return { dataUri: `data:image/png;base64,${b.toString('base64')}`, width: w, height: h, alt: 'Mark', authorization: 'test' }; };
"""


class LogoWallTests(unittest.TestCase):
    def test_marks_are_bare_at_one_visual_area_and_spread_in_a_taller_frame(self):
        result = run_node(PNG + r"""
import { REGISTRY } from './skills/professional-slides/runtime/registry.mjs';
const logos = REGISTRY.get('logos');
const items = [[300, 100], [100, 100], [500, 100], [200, 100], [240, 120], [100, 100]].map(([w, h], i) => ({ name: `M${i}`, caption: 'Contact center', image: png(w, h) }));
const frame = { x: 60, y: 152, width: 1160, height: 400 };
const nodes = logos.render({ id: 'l', frame, props: { items } }).nodes;
const marks = nodes.filter((n) => n.role === 'logo-image').map((n) => n.frame);
const natural = logos.measureContent({ frame, props: { items } }).height, ceiling = logos.measureCeiling({ frame, props: { items } });
console.log(JSON.stringify({ boxes: nodes.filter((n) => n.type === 'rect').length, areas: marks.map((f) => Math.round(f.width * f.height)),
  widest: Math.max(...marks.map((f) => f.width)), cell: (1160 - 3 * 16) / 4, tallest: Math.max(...marks.map((f) => f.height)),
  top: Math.min(...marks.map((f) => f.y)) - frame.y, natural, ceiling }));
""")
        self.assertEqual(result["boxes"], 0, "no box round a mark")
        squares = [a for a in result["areas"] if a < 3200]
        self.assertTrue(all(abs(a - result["areas"][0]) / result["areas"][0] < 0.05 for a in result["areas"] if a not in squares),
                        "every wordmark that fits takes one area")
        self.assertLess(result["widest"], result["cell"] * 0.7, "a mark is not fitted to its cell's width")
        self.assertLessEqual(result["tallest"], 56.5)
        self.assertGreater(result["ceiling"], result["natural"], "the wall may take air above, between and below its rows")
        self.assertGreater(result["top"], 20, "a taller frame spreads the rows rather than starting at the top")


class ProcessColumnTests(unittest.TestCase):
    def test_a_column_of_steps_stands_in_the_middle_of_its_area(self):
        result = run_node(r"""
import { REGISTRY } from './skills/professional-slides/runtime/registry.mjs';
const items = ['Caller identified', 'Appointment found', 'Moved to Friday', 'Confirmation sent', 'Fallback ready'].map((label) => ({ label, detail: 'A short detail line' }));
const frame = { x: 466, y: 152, width: 754, height: 496 };
const nodes = REGISTRY.get('process').render({ id: 'p', frame, props: { items } }).nodes;
const markers = nodes.filter((n) => n.role === 'process-marker').map((n) => n.frame), texts = nodes.filter((n) => n.role?.startsWith('process-') && n.type === 'text' && n.role !== 'process-number');
const left = Math.min(...markers.map((f) => f.x)) - frame.x;
const right = frame.x + frame.width - Math.max(...texts.map((n) => n.frame.x + (n.data?.textLayout?.width ?? 0)));
console.log(JSON.stringify({ left, right, inside: texts.every((n) => n.frame.x + n.frame.width <= frame.x + frame.width + 0.5) }));
""")
        self.assertGreater(result["left"], 100, "the column is not set against its area's left edge")
        self.assertAlmostEqual(result["left"], result["right"], delta=24)
        self.assertTrue(result["inside"])


class QuoteRhythmTests(unittest.TestCase):
    def test_the_quotation_starts_under_the_marks_ink_and_the_group_is_centred(self):
        result = run_node(r"""
import { REGISTRY } from './skills/professional-slides/runtime/registry.mjs';
import { inkBox } from './skills/professional-slides/runtime/validate-overlap.mjs';
const q = REGISTRY.get('quote-cluster');
const props = { quotes: [{ quote: 'We looked at every voice AI platform on the market and chose the one our own team could build on.', attribution: 'Chief Transformation Officer' }], treatment: 'speech-bubble' };
const frame = { x: 647, y: 152, width: 572, height: 433 };
const nodes = q.render({ id: 'q', frame, props }).nodes;
const mark = nodes.find((n) => n.role === 'quote-mark'), body = nodes.find((n) => n.role === 'quote-body'), by = nodes.find((n) => n.role === 'quote-attribution');
const ink = inkBox(mark);
console.log(JSON.stringify({ markTop: mark.frame.y - frame.y, under: frame.y + frame.height - (by.frame.y + by.frame.height),
  gap: body.frame.y - mark.frame.y, markHeight: mark.frame.height, inkClear: ink.y + ink.height <= body.frame.y, toName: by.frame.y - (body.frame.y + body.frame.height) }));
""")
        self.assertLess(result["gap"], result["markHeight"], "the quotation starts under the mark's ink, not its line's foot")
        self.assertTrue(result["inkClear"])
        self.assertAlmostEqual(result["markTop"], result["under"], delta=40, msg="the group is centred in a taller bubble")
        self.assertLess(result["toName"], 40, "the attribution follows its quotation")


class RowBandTests(unittest.TestCase):
    def test_a_bar_chart_beside_columns_keeps_its_own_top_band(self):
        result = run_node(r"""
import {composeSlide} from './evals/support/compose.mjs';
const find=(items,pred)=>{for(const it of items){if(pred(it))return it;const r=it.items?find(it.items,pred):null;if(r)return r;}return null;};
const bar={type:'chart.bar',heading:'Contacts by channel',unit:'% of contacts',categories:['Voice','Email','Chat'],series:[{name:'s',values:[71,19,8]}]};
const col=(h)=>({type:'chart.column',heading:h,unit:'seconds',categories:['2012','2024'],series:[{name:'s',values:[31,99]}],dataLabels:true,changeAnnotations:[{start:'2012',end:'2024',style:'bracket',text:'3.2x'}]});
const page=composeSlide({title:'T',layout:'two-up',exhibits:[bar,col('Wait')]},0);
const b=find(page.items,i=>i.component==='chart.bar'), c=find(page.items,i=>i.component==='chart.column');
console.log(JSON.stringify({bar:b.props.plotTopInset??0,column:c.props.plotTopInset??0}));
""")
        self.assertLess(result["bar"], result["column"], "the bar chart is not handed the columns' bracket band")


class BesideTests(unittest.TestCase):
    def test_points_centre_beside_a_photograph_and_start_level_with_a_stack(self):
        result = run_node(r"""
import {composeSlide} from './evals/support/compose.mjs';
import {MEDIA_SAMPLE} from './skills/professional-slides/runtime/media.mjs';
const find=(items,pred)=>{for(const it of items){if(pred(it))return it;const r=it.items?find(it.items,pred):null;if(r)return r;}return null;};
const chart={type:'chart.column',categories:['a','b','c'],series:[{name:'s',values:[1,2,3]}]};
const table={type:'table',columns:['Measure','Value'],rows:[['Cash','54.9'],['Debt','56.2']]};
const photo={...MEDIA_SAMPLE};
const picture=composeSlide({title:'T',layout:'picture-hero',photo,points:['One short point','And a second']},0);
const top=composeSlide({title:'T',layout:'picture-hero',photo,pointsAlign:'top',points:['One short point','And a second']},0);
const stack=composeSlide({title:'T',layout:'stack',exhibits:[chart,table],points:['One short point','And a second']},0);
const side=(page)=>find(page.items,i=>i.id==='s01-side')?.leftover??null;
console.log(JSON.stringify({picture:side(picture),top:side(top),stack:side(stack)}));
""")
        self.assertEqual(result["picture"], "spread-center")
        self.assertNotEqual(result["top"], "spread-center")
        self.assertEqual(result["stack"], "spread", "beside a stack of exhibits the column starts on their top line")


class TwoLineFigureTests(unittest.TestCase):
    def test_a_rows_metric_and_a_redundant_gauge_are_refused(self):
        result = run_node(r"""
import { compilePage } from './skills/professional-slides/runtime/page-types.mjs';
import { REGISTRY } from './skills/professional-slides/runtime/registry.mjs';
const block = (metric) => ({ label: 'Why now', points: ['Callers wait 99 seconds, three times 2012.'], metric });
const page = (metric) => ({ id: 'x', type: 'parallel', form: 'labelled-rows', commentary: 'in-exhibit', title: 'A claim', blocks: [block(metric), block({ value: '55', label: 'languages' })] });
const out = {};
try { compilePage(page({ value: '99 sec', label: 'average wait, 2024', delta: '31 sec in 2012' })); out.delta = 'accepted'; } catch (e) { out.delta = e.message; }
try { compilePage(page({ value: '99 sec', label: 'average wait, 2024' })); out.plain = 'accepted'; } catch (e) { out.plain = e.message; }
const grid = REGISTRY.get('fact-grid'), frame = { x: 0, y: 0, width: 800, height: 480 };
const items = (value, gauge) => [{ value, label: 'rating', gauge }, { value: '100M', label: 'calls' }, { value: 'SOC 2', label: 'Type II' }];
try { grid.render({ id: 'g', frame, props: { items: items('4.8/5', 0.96) } }); out.score = 'accepted'; } catch (e) { out.score = e.message; }
try { grid.render({ id: 'g', frame, props: { items: items('47%', 0.47) } }); out.share = 'accepted'; } catch (e) { out.share = e.message; }
try { grid.render({ id: 'g', frame, props: { items: items('32.5m', 0.72) } }); out.count = 'accepted'; } catch (e) { out.count = e.message; }
console.log(JSON.stringify(out));
""")
        self.assertIn("two lines", result["delta"])
        self.assertEqual(result["plain"], "accepted")
        self.assertIn("already states its share", result["score"])
        self.assertIn("already states its share", result["share"])
        self.assertEqual(result["count"], "accepted", "a gauge under a count draws its share of a capacity")


class PortraitTests(unittest.TestCase):
    def test_a_quotes_portrait_is_read_from_its_path_and_cropped_into_its_circle(self):
        result = run_node(PNG + r"""
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { resolveMediaRefs } from './skills/professional-slides/runtime/compose-pictures.mjs';
import { REGISTRY } from './skills/professional-slides/runtime/registry.mjs';
const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'portrait-'));
fs.writeFileSync(path.join(dir, 'face.png'), Buffer.from(png(300, 560).dataUri.split(',')[1], 'base64'));
const props = resolveMediaRefs({ avatar: true, avatarSize: 56, treatment: 'speech-bubble',
  quotes: [{ quote: 'We chose the one our own team could build on.', attribution: 'Chief Transformation Officer', portrait: { path: 'face.png', alt: 'The speaker', credit: 'Supplied' } }] }, dir);
const node = REGISTRY.get('quote-cluster').render({ id: 'q', frame: { x: 0, y: 0, width: 560, height: 360 }, props }).nodes.find((n) => n.role === 'quote-avatar');
console.log(JSON.stringify({ circular: node.data.circular, fit: node.data.fit, square: node.frame.width === node.frame.height }));
""")
        self.assertEqual(result, {"circular": True, "fit": "cover", "square": True})


if __name__ == "__main__":
    unittest.main()
