"""Every presentation option a page takes is printed where an author looks for it.

A column beside an exhibit could be centred on it with `pointsAlign`, and no schema said so: an option the compiler
acts on and no catalogue prints is one no author finds. A form's schema now prints the presentation keys its
placements add, `catalog --type page` prints those every analytical page takes, a chart declares each decoration it
draws, and keys that did nothing (`subject`) or drew nothing (`evidenceStatus`) are retired or drawn.
"""
from __future__ import annotations

import unittest

from node_probe import run_node


class SchemaTests(unittest.TestCase):
    def test_a_form_with_a_column_beside_prints_its_presentation_keys(self):
        result = run_node("""
import { formFields } from './skills/professional-slides/runtime/form-fields.mjs';
const beside = formFields('trend', 'line');
console.log(JSON.stringify(Object.keys(beside.presentation ?? {})));
""")
        for key in ("pointsAlign", "pointsStyle", "pointsTone", "implication"):
            self.assertIn(key, result)

    def test_page_wide_keys_print_once_with_their_descriptions(self):
        result = run_node("""
import { pageWideFields } from './skills/professional-slides/runtime/form-fields.mjs';
import { SLIDE_KEYS } from './skills/professional-slides/runtime/compose-page.mjs';
const { presentation } = pageWideFields();
console.log(JSON.stringify({ keys: Object.keys(presentation), described: Object.entries(presentation).every(([k, v]) => v === SLIDE_KEYS[k] && v) }));
""")
        self.assertTrue(result["described"])
        for key in ("tag", "evidenceStatus", "titlePlacement", "choices", "grid"):
            self.assertIn(key, result["keys"])

    def test_every_presentation_key_printed_is_a_page_key(self):
        result = run_node("""
import { PAGE_TYPES } from './skills/professional-slides/runtime/page-types.mjs';
import { formFields } from './skills/professional-slides/runtime/form-fields.mjs';
import { SLIDE_KEYS } from './skills/professional-slides/runtime/compose-page.mjs';
const stray = [];
for (const [type, entry] of Object.entries(PAGE_TYPES)) for (const form of Object.keys(entry.forms))
  for (const key of Object.keys(formFields(type, form).presentation ?? {})) if (!SLIDE_KEYS[key]) stray.push(`${type}/${form}:${key}`);
console.log(JSON.stringify(stray));
""")
        self.assertEqual(result, [])


class RetiredKeyTests(unittest.TestCase):
    PROBE = """
import { composeSlide } from './evals/support/compose.mjs';
const out = {};
out.drawn = JSON.stringify(composeSlide({ title: 'A', points: ['one point here', 'two point here'], evidenceStatus: 'Illustrative' }, 0)).includes('Illustrative');
for (const [name, extra] of [['both', { evidenceStatus: 'Illustrative', tag: 'Draft' }], ['subject', { subject: 'thing' }]])
  try { composeSlide({ title: 'A', points: ['one point here', 'two point here'], ...extra }, 0); out[name] = 'accepted'; } catch (e) { out[name] = e.message; }
console.log(JSON.stringify(out));
"""

    def test_evidence_status_is_drawn_and_dead_keys_are_refused(self):
        result = run_node(self.PROBE)
        self.assertTrue(result["drawn"], "evidenceStatus is drawn as the page's badge")
        self.assertIn("keep one", result["both"])
        self.assertIn("unknown slide key `subject`", result["subject"])


class DecorationTests(unittest.TestCase):
    def test_column_charts_declare_time_spacing(self):
        result = run_node("""
import { CHART_DECORATIONS } from './skills/professional-slides/runtime/chart-decorations.mjs';
console.log(JSON.stringify(Boolean(CHART_DECORATIONS.timeSpaced)));
""")
        self.assertTrue(result)


if __name__ == "__main__":
    unittest.main()
