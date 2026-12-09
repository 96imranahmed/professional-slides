<div align="center">

<img src="assets/icon.png" alt="Professional Slides" width="96" />

# Professional Slides

**Consulting-grade, fully editable PowerPoint decks, built by the coding agent you already use.**

Give Claude Code or Codex your brief and your evidence. You get back a storyline to approve, then a checked, rendered `.pptx` whose every chart, table and line of text you can still edit.

[![npm](https://img.shields.io/npm/v/professional-slides?color=2e54dc&label=npm)](https://www.npmjs.com/package/professional-slides)
[![Claude Code](https://img.shields.io/badge/Claude%20Code-skill-d97757)](#-get-started-in-three-steps)
[![Codex](https://img.shields.io/badge/Codex-skill-10a37f)](#-get-started-in-three-steps)
[![Output](https://img.shields.io/badge/output-editable%20PPTX%20%7C%20HTML-c43e1c)](#-rendering-editability-and-verification)
[![Renderer](https://img.shields.io/badge/renders%20with-PowerPoint%20%7C%20LibreOffice-021b41)](#-what-you-need-installed)

[**Explore the gallery**](https://shiphappens.xyz/slides) · [**Download a sample deck**](https://shiphappens.xyz/professional-slides/decks/british-airways-europe.pptx)

<img src="assets/readme-hero.png" alt="Six pages of an illustrative growth plan built by Professional Slides: an executive summary table with its reasoning, a journeys bridge with callouts, a chart set over a photograph, four lever cards with owners and risks, a three-panel capital and payback page, and a programme gantt with its critical path" width="100%" />

</div>

---

## ✨ Why Professional Slides

| | What you get | Why it matters |
| :---: | --- | --- |
| 🧭 | **A storyline before any slide.** The question, the answer, the sections and each page's claim, with a page count, shown to you for approval. | You fix the argument while it is cheap to change, not after forty slides are drawn. |
| 📊 | **The right exhibit for each claim.** Over 100 page forms and 27 chart types, from waterfalls and gantts to maps, scorecards and bubble charts. The subject is highlighted and the point is annotated on the chart. | Pages read like a strategy firm's: the title states the finding, and the exhibit proves it. |
| 🔢 | **Every number traced.** Figures are bound to an insight log with their sources, and the source line is written for you. | A number typed in the wrong place, or with no source, is flagged before the deck ships. |
| ✏️ | **Genuinely editable output.** Native text, tables and charts with embedded data, never a picture of a slide. | Your team keeps working in PowerPoint, Keynote or Google Slides. |
| 🌐 | **HTML export too.** The same deck as one self-contained HTML page, laid out from the same scene as the PowerPoint and checked the same way, with no Office install needed. | Drop it into Claude Design, an artifact or a web page, or share a link instead of a file. |
| ✅ | **Checked before you see it.** The saved file is rendered by real PowerPoint or LibreOffice, read back and checked for overlaps, overflow, contrast and missing sources. | You review the content, not misaligned boxes. |
| 🎨 | **Your house style.** Import a reference deck, website or brand assets into a named profile with template slides. | Every deck looks like yours, not like a generic theme. |

## 🚀 Get started in three steps

**1. Install the prerequisites** (see [What you need installed](#-what-you-need-installed)). On macOS:

```bash
brew install node python poppler
brew install --cask libreoffice
```

**2. Run setup for your agent:**

```bash
npx professional-slides@latest setup --agent claude
```

Use `--agent codex` for Codex, or `--agent both` for both. Setup makes a persistent runtime installation, prepares Python, verifies a real Office export and registers the skill. A temporary `npx` download can be removed later without breaking it. It never installs Office or changes an unrelated skill installation. User scope is the default; add `--scope project` to install for the current project instead.

**3. Ask for what you want.** In Claude Code, use `/professional-slides`; in Codex, use `$professional-slides`. Attach your source files and describe the outcome. You do not need to describe the pipeline or run each CLI command yourself. If the skill does not appear, restart the agent. Plugin installations keep their namespaced Claude command, `/professional-slides:professional-slides`.

You receive previews to inspect, then an editable PPTX with a PDF and slide images. Ask for HTML and you get the deck as one self-contained web page as well ([`--format html`](#-cli-and-result-contract)). For alternatives, you pick the displayed option before it is applied.

## 🧩 Choose the work you want

| Your goal | Give the agent | You receive |
| --- | --- | --- |
| 🆕 **Create a new deck** | Brief, audience, decision and evidence | A storyline with its page count to approve, then editable slides checked before they render |
| 🔀 **See alternatives for one slide** | Deck or workspace and slide number | Labelled comparison image, individual previews and editable candidates |
| 💼 **Redesign or "consultingify" a slide** | Existing deck, target slide and desired style | Before/after previews and a revised PPTX; carried slides stay as they were |
| 🖼️ **Convert an image to editable PowerPoint** | Slide screenshot, scan or PDF | Editable reconstruction, source/output comparison and explicit uncertainty |
| 🎨 **Develop a business stylesheet/template** | Reference deck, website or brand assets | Named house profile, editable style guide and reusable template slides |

### 🆕 Create a new deck

```text
$professional-slides Create a 12-slide board deck from the attached analysis.
The decision is which retention initiative to prioritise next quarter.
Use the supplied evidence and our reference deck's house style.
Propose the storyline and slide titles before building.
```

The agent asks who reads the deck, what they already know and what it is for, then shows you the storyline - the page count and its breakdown, the argument section by section, and the comparison and data behind each page - and waits for your reply before drawing any page. Asking for a deck is not approving its storyline. Design preferences you have stored are reused. Missing evidence is stated rather than invented.

<details>
<summary><b>Manual CLI equivalent</b></summary>

Start a workspace, write the `storyline` block in `deck.pages.json`, show it for approval, then write the approved pages and build:

```bash
npx professional-slides init ./board-work
npx professional-slides catalog --type storyline --schema --json
npx professional-slides storyline ./board-work                 # the approval message
npx professional-slides storyline ./board-work --approve "Approved as proposed"
npx professional-slides storyline ./board-work --scaffold      # the approved pages
npx professional-slides catalog --type trend/line --example --json
npx professional-slides check ./board-work                     # compile and layout checks, no render
npx professional-slides build ./board-work --out ./board-output
```

`init` creates an empty document whose pages wait for an approved storyline; `build` refuses pages added or dropped since. `check` and `build` stop before rendering on a page with an empty band or content its layout sets aside. The CLI does not invent your argument or data; your agent supplies them.

</details>

### 🔀 Show variant images for a particular slide

```text
$professional-slides Show me three different layouts for slide 7 of this deck.
Keep all its wording, data and sources. Let me choose before changing it.
```

The variants use **that slide's actual content**, not sample slides or just different colours. The agent shows a labelled comparison image and full-size previews. Only compatible, distinct candidates that pass the shared build checks are returned; if fewer than requested pass, the result explains that.

<details>
<summary><b>Manual CLI equivalent</b></summary>

```bash
npx professional-slides import ./original.pptx --out ./revision-work
npx professional-slides inspect ./revision-work --slide 7 --json
# The agent maps the selected carried slide to a supported page type first.
npx professional-slides options ./revision-work --slide 7 --count 3 --json
npx professional-slides apply ./revision-work --candidate <returned-candidate-id>
npx professional-slides build ./revision-work --out ./revised-output
```

Import initially carries existing slides unchanged and infers a source house profile for pages you later redraw. Mapping is an authoring task for the agent, using the imported text, tables, chart data and image assets. The CLI reports the required input; it does not pretend to understand an arbitrary drawing automatically. Selection uses a saved candidate ID and rejects stale or modified candidate records. Applying one changes that slide and nothing else.

</details>

### 💼 Generate an alternate design: "consultingify"

```text
$professional-slides Consultingify slide 7 in the attached presentation.
Keep its exact content and show three options. Leave the other slides alone.
```

The same candidate mechanism handles `consulting`, `editorial`, `journal` and `keynote`, or `--style ./acme.house.json`. A design or style is the deck's: applying one restyles every page the deck composes, keeping their words and numbers, while slides carried from an imported deck stay byte for byte as they were. Consultingifying one slide of an imported deck therefore leaves the others alone; the result names any other page it restyles.

Design scope preserves wording, numbers and citations. If you want a shorter title or different argument too, say so: that is a content revision. The source presentation is never overwritten.

<details>
<summary><b>Manual CLI equivalent</b></summary>

```bash
npx professional-slides options ./revision-work --slide 7 --design consulting --count 3 --json
npx professional-slides apply ./revision-work --candidate <returned-candidate-id>
npx professional-slides build ./revision-work --out ./consulting-output
```

</details>

### 🖼️ Transform an image into editable PowerPoint

```text
$professional-slides Turn this slide image into an editable PowerPoint slide.
Match its layout. Recreate text and shapes as editable elements, keep photos
as pictures, and flag anything you cannot read accurately.
```

PNG, JPEG and PDF are supported; PDF pages become separate reference pages. This is **agent-assisted reconstruction**, not a deterministic OCR service. The agent compares the final render with the reference, and the source image cannot be inserted whole as a substitute for editable reconstruction. Unreadable content and estimated values stay in the result's `uncertainties` and speaker notes. To redesign instead of match the source, ask the agent to map its evidence to a catalogue page type.

<details>
<summary><b>Manual CLI equivalent and the reference format</b></summary>

```bash
npx professional-slides import ./slide.png --out ./image-work
npx professional-slides catalog --type reference --schema --json
npx professional-slides inspect ./image-work --json
# The agent reads the source and supplies native reference nodes.
npx professional-slides edit ./image-work --file ./reconstruction.json
npx professional-slides build ./image-work --out ./image-output
```

Coordinates are on the shared **1280 × 720** canvas; the agent scales the source layout to it. A patch replaces a page in full:

```json
{
  "scope": "content",
  "edits": [{
    "page": "reference-1",
    "value": {
      "id": "reference-1",
      "type": "reference",
      "title": "The source's title",
      "reference": "sources/reference.png",
      "nodes": [{
        "id": "title",
        "kind": "text",
        "text": "The source's title",
        "frame": { "x": 64, "y": 54, "width": 1152, "height": 70 },
        "style": { "fontSize": 28, "bold": true, "color": "#183D36" }
      }],
      "uncertainties": []
    }
  }]
}
```

Native reference nodes support text, rectangles, ellipses, lines and cropped photographs. Tables and diagrams can be reconstructed from editable text, cells and connectors. A chart reconstructed as editable shapes does not automatically acquire an embedded data workbook; use a supported chart page type with supplied data when that is required. Never infer invisible values as facts.

</details>

### 🎨 Develop a brand stylesheet and template slides

```text
$professional-slides Develop a reusable house style for Acme from this deck
and our website. Show the visual stylesheet and create editable template
slides for charts, tables and narrative pages. Save it as an Acme profile.
```

Outputs include `brand.house.json`, editable `brand-template.pptx` and `brand-style-guide.pptx`, PDFs and preview images. These are **template slides, not a `.potx` file with PowerPoint masters**. Multiple business profiles can coexist without overwriting personal preferences. To use one for a new deck, set `deck.template` to its house JSON path; explicit deck settings take precedence.

<details>
<summary><b>Manual CLI equivalent</b></summary>

```bash
npx professional-slides style import ./brand-reference.pptx --out ./acme.house.json
# Website, PDF, PNG, JPEG and existing house JSON are also accepted.
npx professional-slides catalog --type house --schema --json
npx professional-slides style build ./acme.house.json --out ./acme-brand
```

A PPTX/POTX provides structure and theme evidence. A website supplies observed colours and typography; a screenshot supplies only properties that can be read from pixels. Missing design choices are returned as `needs-input`, not silently invented. The agent completes the named profile and removes resolved entries from `unresolved` before building it. The examples contain illustrative data.

</details>

## 🛠️ What you need installed

> [!IMPORTANT]
> **You must install Microsoft PowerPoint or LibreOffice locally.** Professional Slides uses the installed application to export the saved PPTX for visual inspection. **Installing the npm package does not install PowerPoint or LibreOffice. PowerPoint for the web is not a local renderer.**

| Requirement | Notes |
| --- | --- |
| 🖥️ **PowerPoint or LibreOffice** | Desktop PowerPoint must be activated, with Automation access allowed when macOS asks. Linux uses LibreOffice (`libreoffice-impress`). |
| 🟩 **Node.js 20.9 or newer** | Runs the runtime and CLI. |
| 🐍 **Python 3** | With the packages in [requirements.txt](requirements.txt). Setup prepares an isolated environment and installs missing packages there. |
| 📄 **Poppler** | Both `pdftoppm` and `pdftotext`, on `PATH` (`poppler-utils` on Linux). |
| 🤖 **Codex or Claude Code** | Signed in under your own account. The package uses the agent you already run; it has no model subscription, server or API key of its own. |

If you already use desktop PowerPoint, install Node, Python and Poppler, open and activate PowerPoint, then allow its Automation access when macOS asks. Setup tests an actual export. Windows supports activated desktop PowerPoint or LibreOffice with Poppler on `PATH`.

Automatic selection prefers PowerPoint on macOS and Windows, with LibreOffice as fallback. `--renderer powerpoint` or `--renderer libreoffice` pins the choice and does not silently fall back. An unrendered development build does **not** satisfy the normal workflow.

<details>
<summary><b>Install from an unpublished checkout, or diagnose an installation</b></summary>

The `npx` commands above target a **published release**. Preparing a tarball does not publish it. To use an unpublished checkout:

```bash
git clone https://github.com/96imranahmed/professional-slides.git
cd professional-slides
npm ci
npm pack --pack-destination /tmp
npm exec --package /tmp/professional-slides-0.0.2.tgz -- professional-slides setup --agent codex
```

To diagnose an installation without changing it:

```bash
npx professional-slides doctor --probe --json
```

A `blocked` result includes the missing pieces or export failure. Install or repair those, then rerun setup. Successful dependency discovery alone is not proof that Office can export a presentation.

</details>

## 🔍 Rendering, editability and verification

```text
 brief + evidence ──▶ storyline ──▶ you approve ──▶ pages composed ──▶ PPTX saved
                                                                          │
      you review ◀── findings + previews ◀── checks ◀── read back ◀── rendered by Office
```

The **saved PPTX** is exported by local PowerPoint or LibreOffice, converted to numbered PNGs and PDF text by Poppler, read back and checked against the composed scene. The agent inspects changed pages and repairs the source document. Optional independent review is available when requested.

Text, tables and diagrams remain editable PowerPoint objects. Eligible charts carry native charts with embedded workbooks; richer custom treatments use editable grouped shapes. Photographs stay images. Google Slides can import the PPTX, but fonts, wrapping, crops and charts need a separate check there.

<p align="center">
  <img src="assets/sample-comparison.png" alt="A three-panel comparison page with synthetic data" width="49%" />
  <img src="assets/sample-trend.png" alt="Example trend chart with synthetic data" width="49%" />
</p>

## ⚙️ CLI and result contract

Run `npx professional-slides --help` for the current command list and `<command> --help` for exact flags. All commands support `--json`; stdout then contains one structured result. The agent can also run the persistent bundled CLI directly, so ordinary work does not need repeated npm downloads.

`build WORK --out OUT --format html` writes the deck as one self-contained HTML page from the same composed scene the PowerPoint is written from, photographs each slide in a headless browser and runs the same page checks on those images. It needs no PowerPoint or LibreOffice (the photographs need Playwright's Chromium; without it the page is still written and the result says the pages were not photographed). `--format both` writes the HTML and the PowerPoint side by side; building the PowerPoint later from the same workspace emits the same pages.

| Status | Exit | Meaning |
| --- | ---: | --- |
| 🟢 `complete` | 0 | This command completed |
| 🔴 `error` | 1 | Invalid invocation or unexpected failure |
| 🟠 `blocked` | 2 | Dependencies or validation findings prevent completion |
| 🔵 `needs-input` | 3 | Structured authoring or interpretation is needed |

Results expose `artifacts`, `findings` and `requiredInputs`. `complete` is not a claim that a human or agent visually inspected the file: mechanical checks, rendering and visual judgment are reported separately. A `needs-input` result often asks the agent for authoring, not the user for another answer.

`edit` accepts `{ "scope": "content" | "design", "edits": [{ "page": "<id>" | "new" | "deck", "value": {} }] }`. The value is the complete replacement page or deck settings. `new` adds a uniquely identified page in content scope. Design scope refuses changes to text and data. Workspaces contain `project.json`, the authoritative `deck.pages.json`, supplied sources/assets and derived candidates/builds. Preserve source and candidate dependencies when moving a workspace.

The CLI has no free-text `--prompt`, external model server or separate generation engine. New page types extend the runtime catalogue; agents discover their schemas and examples. All flows use the shared editable PowerPoint emitter and saved-file checks.

## Development and packaging

```bash
npm ci
npm run check
npm run test:cli:render  # requires working local Office and Poppler
npm run package:plugin
npm pack --pack-destination /tmp
npm run package:submission
```

The layout engine is [Taffy](https://github.com/DioxusLabs/taffy), a CSS grid and flexbox engine, vendored as the `taffy-layout` 4.0.0 WebAssembly build under `skills/professional-slides/runtime/vendor/taffy-layout` (MIT; version and checksums in its `VERSION.json`), so neither install path needs `npm install`. Where a page leaves its arrangement to the engine, every candidate is laid out and scored, and `judge <work>` puts each such choice to the calling agent as a rendered sheet of its best candidates; its choices are recorded in the pages file and held by later builds.

npm and plugin distributions share [distribution.json](distribution.json), versioned manifests and the same runtime. The npm tarball contains runtime files, policies, instructions and assets; evaluation tooling, private workspaces and developer dependencies are excluded. The public submission ZIP remains a separate validated artifact; building it does not publish to npm or a plugin directory.

[Runtime reference](skills/professional-slides/runtime/README.md) · [Evaluation guide](https://github.com/96imranahmed/professional-slides/blob/main/evals/README.md) · [Submission packaging](https://github.com/96imranahmed/professional-slides/blob/main/submission/README-DISTRIBUTION.md)

## Support and policies

[Report an issue](https://github.com/96imranahmed/professional-slides/issues) · [Privacy](PRIVACY.md) · [Terms](TERMS.md) · [Licence](LICENSE)

Package policies cover Professional Slides and its local runtime. They do not cover the separate gallery website.

Contributors: [Patrick O'Brien](https://github.com/psobrien).
