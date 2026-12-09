"""Table layout as drawn (runtime/tables.mjs), read off the rendered nodes: where a
total's figure sits, which way a header and its figures align, how the header band
holds its text and lines up with the columns under it, where the implication
gutter's one marker stands, and that a chart drawn as labelled rows is not striped.
"""
import unittest

from node_probe import run_node

TABLE = r"""
import assert from 'node:assert/strict';
import {REGISTRY} from './skills/professional-slides/runtime/registry.mjs';
import {styleTable} from './skills/professional-slides/runtime/compose-tables.mjs';
const frame={x:60,y:100,width:900,height:520};
const draw=(props,at=frame)=>REGISTRY.get('table').render({id:'t',frame:at,props}).nodes;
const right=n=>n.frame.x+n.frame.width;
const near=(a,b,tol=0.75)=>Math.abs(a-b)<=tol;
"""


class TotalFigureTests(unittest.TestCase):
    def test_a_total_under_bars_sits_where_the_bar_figures_do(self):
        """A total row's figure under a column of in-cell bars was set as left-aligned text at the
        bar's origin, while every figure above it stood right-aligned at the column's far edge."""
        run_node(TABLE + r'''
const ex={columns:['Item',{label:'Count',unit:'units',bar:true},{label:'Later',unit:'units',bar:true}],
  rows:[['One','38','40'],['Two','24','22'],['Three','21','30'],['Four','8','9']],total:true};
const nodes=draw(styleTable(ex));
for (const c of [1,2]) {
  const figures=nodes.filter(n=>n.role==='table-cell-text'&&n.data?.column===c&&n.data?.cellType==='bars');
  assert.equal(figures.length,4);
  const total=nodes.find(n=>n.role==='table-cell-text'&&n.data?.column===c&&n.data?.row===4);
  assert.ok(total,'the total row prints its sum');
  assert.equal(total.style.align,'right',`the total in column ${c} takes its column's figure alignment`);
  assert.ok(figures.every(f=>near(right(f),right(total))),`the total's right edge (${right(total)}) is the bar figures' (${figures.map(right)})`);
}
console.log('{}');
''')

    def test_a_total_under_plain_figures_aligns_with_them(self):
        """A total under a column of figures set as text takes the figures' right edge, not the label's left one."""
        run_node(TABLE + r'''
const ex={columns:['Item',{label:'Count',unit:'units'}],rows:[['One','38'],['Two','24'],['Three','21'],['Four','8']],total:true};
const nodes=draw(styleTable(ex));
const cells=nodes.filter(n=>n.role==='table-cell-text'&&n.data?.column===1);
assert.equal(cells.length,5);
assert.ok(cells.every(n=>n.style.align==='right'),`every figure, the total's included, is right-aligned (${cells.map(n=>n.style.align)})`);
assert.ok(cells.every(n=>near(right(n),right(cells[0]))));
console.log('{}');
''')


class HeaderAlignmentTests(unittest.TestCase):
    def test_a_header_takes_its_columns_content_alignment(self):
        """A header over a column of centred pills or bubbles was set flush left, so the label stood off to one side of
        everything under it; a header over right-aligned figures stood at the other edge from them."""
        run_node(TABLE + r'''
const tag=(text)=>({text,tone:'accent'});
const bubble=(text)=>({type:'highlight',surface:'bubble',text});
const props={treatment:'standard',columns:['Name',{label:'Kind',type:'tag'},{label:'Rank',type:'highlight'},{label:'Amount',unit:'units'},'Note'],
  rows:[['One',tag('Wide'),bubble('1'),'38','First note'],['Two',tag('Narrow'),bubble('12'),'24','Second'],['Three',tag('Wide'),bubble('7'),'21','Third note']]};
const nodes=draw(props);
const header=c=>nodes.filter(n=>n.role==='table-header-text').find(n=>n.text===(typeof props.columns[c]==='string'?props.columns[c]:props.columns[c].label));
assert.equal(header(0).style.align,'left','a label column keeps its header flush left');
assert.equal(header(1).style.align,'center','over centred pills the header is centred');
assert.equal(header(2).style.align,'center','over centred bubbles the header is centred');
assert.equal(header(3).style.align,'right','over right-aligned figures the header is right-aligned');
assert.equal(header(4).style.align,'left','over words the header is flush left');
const unit=nodes.find(n=>n.role==='table-header-unit');
assert.equal(unit.style.align,'right','the unit line stands under its label');
console.log('{}');
''')


class HeaderBandTests(unittest.TestCase):
    def test_a_band_taller_than_its_labels_centres_them(self):
        """A table set a density smaller than its peers measured it at kept the peers' tall band, and its labels sat
        at the top of the band over an empty strip: the band holds its labels in its middle."""
        run_node(TABLE + r'''
const props={treatment:'standard',columns:['Market',{label:'Passengers',unit:'m'},'Share'],rows:[['One','4.1','93'],['Two','1.5','95'],['Three','1.1','97']]};
const natural=draw(props).filter(n=>n.role==='table-header-cell');
const tall=draw({...props,headerBandHeight:96});
const band=tall.find(n=>n.role==='table-header-cell');
assert.ok(band.frame.height>natural[0].frame.height+20,'the shared band is taller than the table needs');
const texts=tall.filter(n=>['table-header-text','table-header-unit'].includes(n.role));
const top=Math.min(...texts.map(n=>n.frame.y)), foot=Math.max(...texts.map(n=>n.frame.y+n.frame.height));
const above=top-band.frame.y, below=band.frame.y+band.frame.height-foot;
assert.ok(Math.abs(above-below)<=1,`the labels are centred in the band (${above.toFixed(1)} above, ${below.toFixed(1)} below)`);
const labels=tall.filter(n=>n.role==='table-header-text');
assert.ok(labels.every(n=>near(n.frame.y,labels[0].frame.y)),'every label starts on one line');
console.log('{}');
''')

    def test_a_filled_band_has_no_light_rule_broken_at_its_gutters(self):
        """A filled header over a run of plain row categories drew a light rule per column along its foot, stopped short
        at each gutter, which read as notches cut into the band."""
        run_node(TABLE + r'''
const props={treatment:'categories',variant:'plain',columns:[{label:'Threat',type:'category'},'Evidence','What it hits','What follows'],
  rows:[['Taxes','The charge rose','The core','Make the case'],['Demand','Traffic fell','The joint business','Plan for slow growth']]};
const nodes=draw(props);
const cells=nodes.filter(n=>n.role==='table-header-cell');
assert.equal(cells.length,4,'the header is a filled band');
const ink=(paint)=>paint?.tokenId??paint?.value??paint;
const fill=ink(cells[0].style.fill);
const rules=nodes.filter(n=>n.role==='table-rule'&&String(n.id).includes('header-rule'));
assert.ok(rules.every(r=>ink(r.style.stroke)===fill),'a rule along a filled band takes the band ink');
assert.ok(rules.length<=1,`one rule along the band at most, not one per column (${rules.length})`);
console.log('{}');
''')

    def test_a_highlighted_header_lines_up_with_its_column_band(self):
        """The recommended column's accent header ran a gutter further than the tinted band under it, so the header's
        split and the body's split stood apart."""
        run_node(TABLE + r'''
const props={treatment:'standard',highlightColumn:0,columns:['Press the lead','Grow volume'],rows:[['Margin: earns more','Margin: not disclosed'],['Capital: grows without aircraft','Capital: needs new aircraft']]};
const nodes=draw(props);
const head=nodes.find(n=>n.role==='table-header-cell'&&n.data?.highlightColumn);
const band=nodes.find(n=>n.role==='table-column-band');
assert.ok(near(head.frame.x,band.frame.x)&&near(right(head),right(band),0.5),`the header (${head.frame.x}-${right(head)}) spans its column band (${band.frame.x}-${right(band)})`);
const cells=nodes.filter(n=>n.role==='table-header-cell').map(n=>[n.frame.x,right(n)]).sort((a,b)=>a[0]-b[0]);
for (let i=1;i<cells.length;i++) assert.ok(cells[i][0]<=cells[i-1][1]+0.01,'the band runs on without a gap beside the highlighted header');
console.log('{}');
''')


class ImplicationMarkerTests(unittest.TestCase):
    def test_the_gutter_marker_stands_in_the_header_not_on_a_row_boundary(self):
        """The one chevron of an implication gutter was set on the row boundary nearest the middle of the evidence,
        where it sat on the dashed divider attached to nothing. It belongs to the whole table, so it stands in the
        header between the evidence and the verdict, and the divider runs unbroken down the rows."""
        run_node(TABLE + r'''
const columns=['Year',{label:'Charge',unit:'units'},{label:'',type:'implication',width:{px:52},divider:true},'What it means'];
const blank={type:'implication',relation:'implies',draw:false};
for (const count of [4,5,9]) for (const treatment of ['standard','open']) {
  const rows=Array.from({length:count},(_,i)=>[`${2020+i}`,`${30+i}`,blank,'A consequence for the reader']);
  const nodes=draw({treatment,columns,rows});
  const marks=nodes.filter(n=>n.role==='table-implication');
  const disc=marks.find(n=>n.type==='ellipse');
  assert.ok(disc,'one marker for the gutter');
  const headerFoot=Math.min(...nodes.filter(n=>n.role==='table-cell-text').map(n=>n.frame.y));
  const centre=disc.frame.y+disc.frame.height/2;
  assert.ok(centre>frame.y&&centre<headerFoot,`${treatment}, ${count} rows: the marker (${centre}) stands in the header, above the first row (${headerFoot})`);
  const rules=marks.filter(n=>n.type==='line'&&n.style.dash==='dash');
  assert.equal(rules.length,1,'the divider runs down the rows unbroken');
  assert.ok(rules[0].frame.y>=centre,'the divider starts under the marker');
}
console.log('{}');
''')


class ChartStripeTests(unittest.TestCase):
    def test_a_chart_drawn_as_labelled_rows_is_not_striped(self):
        """Alternate rows of a dot-to-dot chart lay on a muted band, so the first row - often the subject - read as
        highlighted. A chart's rows are read by their marks, not by stripes."""
        run_node(r'''
import assert from 'node:assert/strict';
import {REGISTRY} from './skills/professional-slides/runtime/registry.mjs';
const props={categories:['First','Second','Third','Fourth'],series:[{name:'Before',values:[119,40,30,0]},{name:'After',values:[286,120,30,0]}],highlights:[{category:'First'}]};
const nodes=REGISTRY.get('chart.dumbbell').render({id:'d',frame:{x:60,y:160,width:760,height:420},props}).nodes;
assert.equal(nodes.filter(n=>n.role==='chart-row-band').length,0,'no row of the chart sits on a band');
// Two dots a row, but one where both ends are equal (30 and 30, 0 and 0): two stacked dots read as one.
assert.equal(nodes.filter(n=>n.role==='chart-mark').length,6,'the marks are all drawn');
console.log('{}');
''')


class FigureAlignmentTests(unittest.TestCase):
    def test_a_heat_tables_figures_align_right_like_every_other_figure(self):
        """A heat table centred its figures, so a column whose cells took the lightest shade read as right-aligned
        beside the filled columns; figures in a table align one way, on the right."""
        run_node(TABLE + r'''
const col=(label)=>({label,unit:'units',heat:true,domain:[13,252]});
const cell=(v)=>({text:v.toFixed(2),value:v});
const ex={columns:['Year',col('Premium'),col('Economy'),col('Short')],
  rows:[['2016',cell(142),cell(71),cell(13)],['2017',cell(146),cell(73),cell(13)],['2018',cell(150),cell(75),cell(13)]]};
const props=styleTable(ex);
assert.ok(props.rows.flatMap(r=>Array.isArray(r)?r:r.cells).some(c=>c?.type==='heatmap'),'the columns are heat columns');
const nodes=draw(props);
for (const c of [1,2,3]) {
  const figures=nodes.filter(n=>n.role==='table-cell-text'&&n.data?.column===c);
  assert.equal(figures.length,3);
  assert.ok(figures.every(n=>n.style.align==='right'),`heat figures in column ${c} are right-aligned (${figures.map(n=>n.style.align)})`);
  const header=nodes.find(n=>n.role==='table-header-text'&&n.text===props.columns[c].label);
  assert.equal(header.style.align,'right','and their header with them');
}
console.log('{}');
''')

    def test_a_column_of_figures_set_as_text_aligns_right(self):
        """Figures typed as plain text stood flush left under their header, unlike the same figures in a number column."""
        run_node(TABLE + r'''
const props={columns:['Name','Revenue','Note'],rows:[['Alpha','12.5','Grew'],['Beta','8.1','Held'],['Gamma','3.2','Fell']]};
const nodes=draw(props);
const figures=nodes.filter(n=>n.role==='table-cell-text'&&n.data?.column===1);
assert.ok(figures.every(n=>n.style.align==='right'),`figures align right (${figures.map(n=>n.style.align)})`);
assert.equal(nodes.find(n=>n.role==='table-header-text'&&n.text==='Revenue').style.align,'right');
assert.ok(nodes.filter(n=>n.role==='table-cell-text'&&n.data?.column===0).every(n=>n.style.align==='left'),'labels stay flush left');
assert.ok(nodes.filter(n=>n.role==='table-cell-text'&&n.data?.column===2).every(n=>n.style.align==='left'),'words stay flush left');
// A column of years is a column of labels, not of amounts.
const years=draw({columns:['Name','Founded'],rows:[['Alpha','1998'],['Beta','2004'],['Gamma','2011']]});
assert.ok(years.filter(n=>n.role==='table-cell-text'&&n.data?.column===1).every(n=>n.style.align==='left'),'years stay flush left');
console.log('{}');
''')


if __name__ == "__main__":
    unittest.main()
