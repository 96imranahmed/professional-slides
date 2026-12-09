"""A ground either organises a page or means something on it, and the two never share a colour.

A brand palette set a table's stripes, its label column, its highlighted row and its pale category pills in one family
of the brand's blue: the stripes ran into the label column, so every second row read as highlighted, and a pale pill
read as a highlight of its own. Its chart series stepped two mid greys a shade apart, so two series of one stacked bar
could not be told apart.
"""
import json
import sys
import unittest
from pathlib import Path

from node_probe import run_node

RUNTIME = Path(__file__).resolve().parents[2] / 'skills/professional-slides/runtime'
sys.path.insert(0, str(RUNTIME / 'gates'))
from scene_gates import gate_table_grounds_alike  # noqa: E402
from scene_ink import delta_e, lab_of  # noqa: E402

BRANDS = [{'primary': '#00122E', 'accent': '#3E6AEF'}, {'primary': '#C8102E'}, {'primary': '#0B6E4F', 'accent': '#F2A900'},
          {'primary': '#4B2E83', 'accent': '#B7A57A'}]


def identity(brand):
    return run_node(f"""
import {{ identityColors }} from './skills/professional-slides/runtime/design-systems.mjs';
console.log(JSON.stringify(identityColors({json.dumps(brand)}, '#FFFFFF', '#1F1F1F')));
""")


class BrandGroundTests(unittest.TestCase):
    def test_the_grounds_that_organise_are_neutral_and_apart_from_the_ones_that_mean(self):
        for brand in BRANDS:
            c = identity(brand)
            stripe, label = c['color.surfaceMuted'], c['color.surfaceTint']
            for ground in (stripe, label):
                _, a, b = lab_of(ground)
                self.assertLess((a * a + b * b) ** 0.5, 4, f'{brand}: {ground} organises rows and carries no hue')
            grounds = {'stripe': stripe, 'label column': label, 'highlight': c['color.accentTint'], 'pill': c['color.componentPrimaryTint']}
            names = list(grounds)
            for i, a in enumerate(names):
                for b in names[i + 1:]:
                    self.assertGreaterEqual(delta_e(grounds[a], grounds[b]), 5, f'{brand}: {a} {grounds[a]} and {b} {grounds[b]}')

    def test_no_two_series_are_one_grey(self):
        for brand in BRANDS:
            c = identity(brand)
            series = [c[f'color.chartSeries{i}'] for i in range(1, 7)]
            for i in range(6):
                for j in range(i + 1, 6):
                    self.assertGreaterEqual(delta_e(series[i], series[j]), 10, f'{brand}: series {i + 1} {series[i]} and {j + 1} {series[j]}')


def ground(role, fill, table='s:t', **data):
    return {'type': 'rect', 'role': role, 'frame': {'x': 0, 'y': 0, 'width': 10, 'height': 10}, 'style': {'fill': fill},
            'data': {'componentInstance': table, **data}}


class TableGroundGateTests(unittest.TestCase):
    def found(self, nodes):
        found = []
        gate_table_grounds_alike(1, {'nodes': nodes}, found)
        return found

    def test_a_stripe_the_colour_of_the_label_column_is_refused(self):
        found = self.found([ground('table-zebra-band', '#D8E1FC'), ground('table-label-column', '#D8E1FC')])
        self.assertEqual([f['code'] for f in found], ['TABLE_GROUNDS_ALIKE'])
        self.assertIn('label column', found[0]['repair'])

    def test_a_pill_the_colour_of_the_highlighted_row_is_refused(self):
        found = self.found([ground('table-row-band', '#C0CFFA', rowStyle='accented'), ground('table-status-pill', '#C0CFFA')])
        self.assertEqual([f['code'] for f in found], ['TABLE_GROUNDS_ALIKE'])

    def test_grounds_set_apart_or_in_different_tables_pass(self):
        self.assertEqual(self.found([ground('table-zebra-band', '#EFF0F1'), ground('table-label-column', '#DFE2E4'),
                                     ground('table-row-band', '#C0CFFA', rowStyle='accented'), ground('table-status-pill', '#CCD0D5')]), [])
        self.assertEqual(self.found([ground('table-zebra-band', '#D8E1FC', table='s:a'), ground('table-label-column', '#D8E1FC', table='s:b')]), [])

    def test_the_steps_of_one_scale_and_the_page_white_are_not_grounds_to_compare(self):
        self.assertEqual(self.found([ground('table-cell', '#C5D2FA', cellType='heatmap'), ground('table-cell', '#C6D3FA', cellType='heatmap'),
                                     ground('table-zebra-band', '#FFFFFF'), ground('table-label-column', '#FFFFFF')]), [])


if __name__ == '__main__':
    unittest.main()
