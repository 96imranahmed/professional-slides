"""A section divider's title read back from the saved PDF.

A divider prints its title twice: the planned display title and the generated
contents line. A tightly tracked display title reads back with its spaces gone
("TheNorthwinddifference"). The planned title takes the spaced copy, so the
generated contents item has to be allowed the loose match the planned blocks
get, or the space-less copy is left over and reported TEXT_EXPORT_UNPLANNED.
"""

from __future__ import annotations

import json
import os
import sys
import unittest
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent))
from node_probe import run_node  # noqa: E402

PROBE = """
import {subtractAll, normalizeText} from './skills/professional-slides/runtime/text-contract.mjs';
const cases = JSON.parse(process.env.DIVIDER_CASES);
console.log(JSON.stringify(cases.map(({text, blocks, generated}) => {
  const slide = {nodes: generated.map(([role, t]) => ({type: 'text', role, text: t}))};
  const {rest, lost} = subtractAll(normalizeText(text), blocks, slide, {slides: []});
  return {rest: rest.trim(), lost: lost.map((b) => b.id)};
})));
"""

TITLE = "The Northwind difference"


def case(text, generated):
    return {
        "text": text,
        "blocks": [{"id": "title", "role": "title", "text": TITLE}],
        "generated": generated,
    }


class DividerReadBackTests(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cases = [
            # The display title lost its spaces; the contents line kept them.
            case(f"02 TheNorthwinddifference {TITLE}",
                 [["divider-number", "02"], ["divider-contents", TITLE]]),
            # Both copies kept their spaces: the exact path, unchanged.
            case(f"02 {TITLE} {TITLE}",
                 [["divider-number", "02"], ["divider-contents", TITLE]]),
            # Text the plan never wrote is still reported.
            case(f"02 TheNorthwinddifference {TITLE} Draft",
                 [["divider-number", "02"], ["divider-contents", TITLE]]),
        ]
        os.environ["DIVIDER_CASES"] = json.dumps(cases)
        cls.out = run_node(PROBE)

    def test_a_space_less_display_title_is_not_unplanned(self):
        self.assertEqual(self.out[0], {"rest": "", "lost": []})

    def test_spaced_copies_still_subtract(self):
        self.assertEqual(self.out[1], {"rest": "", "lost": []})

    def test_unplanned_text_is_still_left_over(self):
        self.assertEqual(self.out[2]["rest"], "Draft")
        self.assertEqual(self.out[2]["lost"], [])


if __name__ == "__main__":
    unittest.main()
