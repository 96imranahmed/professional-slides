# Storylining

A storyline is the order in which one reader needs to hear an argument. Write it for the person who will read the deck, starting from what they already know, and settle it with the user before any page is drawn.

## Start from the reader

Ask before writing a title:

- **Who reads it, and how.** A board walked through it in twenty minutes, a team reading it alone, a room watching it presented. This sets how many pages and how much a page carries: its `density` is `live-pitch` for a room, `executive` for a deck presented or sent ahead, `pre-read` for one read alone (a reference deck's import may set it instead).
- **What they already know.** Their source, its terms, the method, the players. A benchmark summary for people who have never seen the benchmark first says what was measured and how it was scored; for the benchmark's own team it goes straight to the findings.
- **What it is for.** A decision, a recommendation, an update, an explanation.

Unless the request says, ask these three in one message, each with a recommended default. Do not guess the reader. The answers go in the storyline's `reader` (`audience`, `readerKnows`, `decision`, `density`), which `--scaffold` copies onto `deck`.

## The shape of a storyline

1. **The setup the reader needs.** Only what this reader lacks: what the subject is, how the evidence was gathered, what the terms mean. One to three pages for a reader new to the source; none for one who knows it. It opens on what is true and agreed (the situation), then what changed and why now (the complication): an answer to a question the reader has not been shown is a claim without a reason.
2. **The answer.** One sentence that answers the question, sharp enough to be wrong, and sized in the reader's terms - money, units or share, with a range; "considerable" is not yet an answer. It opens the deck as the executive summary's title, or the first finding's.
3. **The findings that prove it.** Three to five sections, each a claim that holds part of the answer up. Together they leave nothing needed to accept it; no two say the same thing. For a comparison, one section per criterion that decides it; for a recommendation, one per condition the choice depends on.
4. **Pages under each finding.** Each page title proves part of its section's claim. A page whose title does not prove its section's claim is in the wrong section, or the section is missing a claim.
5. **What follows.** The implication, the recommendation, the limits of the evidence and what would change the answer. Limits the source states itself take a page, not a footnote. The deck ends on the implication: its last page says what the reader should take away or do, not only what comes next.

Read the titles down the deck alone, as the reader in `readerKnows`: they should tell the whole argument, each following from the ones before. A term, actor or mechanism the reader first meets in a finding - "replacement" before anything says what is replaced, by when and why - is a missing setup page or a missing clause. Read each level across: the sections should not overlap and together should be enough.

## How many pages

The approval message counts the pages the build adds too - the cover, a contents page and a divider a named section where the deck draws one, an appendix divider, a credits page where a photograph is used - so the total it states is the deck's. Count the argument's from the storyline: the executive summary; the setup this reader lacks; one page per distinct analysis each section's claim needs, usually two to four (a one-page section is a claim with one piece of evidence; a six-page section is two sections); one or two closing pages; and an appendix for method, sources and full tables. Then hold the count to the occasion - eight to fifteen body pages presented live, fifteen to thirty for a pre-read, thirty or more for a reference or diligence deck. A tree longer than the occasion moves detail to the appendix; a shorter one is missing analyses, not pages. When the user names a length, plan the analyses that fill it and say where it would pad. Never split one table or chart to make pages. The approval message states the count, its breakdown and one alternative length with what it drops or adds.

Every page earns its place with something no other page carries: new evidence, an insight, a step of reasoning or a decision. Two pages that make one argument are one page; evidence the argument can do without goes to the appendix. A conclusion is stated where it is proved, and restated only in the executive summary, a section's synthesis and the recommendations. Know which deck this is: a decision deck carries the analyses the decision turns on; a fact pack or reference deck carries the record. Settle which with the user at the storyline; it sets the count as much as the occasion does.

## Plan each page's words

Each storyline page says what its words will be (`says`): their `shape`, how many there are (`count`) and what each one is (`of`) - `{ "shape": "rows", "count": 5, "of": "risks" }`. The count is what the content has - five risks, two sides, four steps - never a house number: strong decks set two groups on a quarter of their text pages, three on a quarter, four on a fifth and five or more on a quarter. The shape follows what the words carry:

| The content | `shape` | Drawn as |
| --- | --- | --- |
| the number the title rests on | `callouts` | `annotations` or `changeAnnotations` on the chart, `commentary: "on-exhibit"` |
| a finding carried by one phrase | `highlighted` | a statement with that phrase highlighted: `{ text, highlight }`, `pointsStyle: "prose"` - the plainest point and the commonest |
| a claim with several facts under it | `lead-bullets` | a statement over two to four dash bullets: `{ lead, points: [...] }`, each bullet a string or `{ lead, text }` |
| reasons or mechanisms, each with its evidence | `lead-text` | a title over its sentence: points `{ lead, text }`; under an exhibit, a row-header table (`pointsStyle: "ledger"`) |
| points that each read one mark of the chart | `lead-text` or `highlighted` | each point names its mark (`mark: "2024"`): its number is set on the mark and the points are numbered to match |
| findings scanned by a label | `lead-inline` | a bullet whose bold lead runs into its sentence after a colon: `pointsStyle: "inline"` - rare in well-made decks, under one page in thirty |
| parallel items scanned by name - risks, options, segments | `rows` | `parallel/labelled-rows`, or a table with an implication column |
| two sides - facts and implications, benefits and risks, now and next | `columns` | `options/compare`, or two exhibits in a `panels` `row` |
| a sequence | `steps` | `mechanism/steps`, or points with `pointsStyle: "numbered"` |
| what people said | `quotes` | a `quote-cluster` beside the evidence in a `panels` `row` (one to three quotes), or a page of up to five (`statement/quotes`); a `speech` is an exchange of two to four turns |
| an argument read in full | `paragraphs` | `argument/memo` or `argument/sidebar` |
| headline numbers | `figures` | `numbers/fact-grid` or `numbers/hero-number` |
| nothing the chart does not say | `none` | the exhibit carries the page |

The point styles are the statement with its phrase highlighted, the statement over its bullets, the title over its sentence and the bold lead run in; a deck varies them page by page - and within a page, a title's bullets can carry their own bold lead. Well-made decks write most points as plain statements with the key phrase marked, develop them with dash bullets, and keep a bold label before a colon for the rare list scanned by its labels: a deck that leads every point with a bold title reads as one form filled in many times. Strong decks set no one shape on more than a sixth of their text pages. Choose each page's style here, at the storyline: the approval message tallies shapes and counts in one line, and a storyline that plans one style or one count on more than half its pages is advised (`STORYLINE_WORDS_UNIFORM`) before a page is written. Words follow the page's job and how the deck is read. A pre-read's evidence page is read with no one to explain it: plan it 80 words or more of commentary beyond its chart's labels - a callout alone is planned as `callouts` and advised at the storyline (`STORYLINE_COPY_THIN`), then refused at the check (`COPY_THIN`); an executive deck is advised at 50. Words follow the page's job, not a deck-wide size. An evidence page carries its exhibit and what explains it, often under 150 words; an argument page - the summary, a section's case, the risks, the recommendation - carries 200 to 300 words in rows, columns or a table of text. Strong decks run from about 65 to 275 words a page.

## Find the data first

The titles a deck can prove depend on the data it has. Before writing them, name for each section's claim the analyses that would convince a sceptic: **size** it in the reader's units; **split** it by segment, type, customer or region; **compare** it with every alternative the reader would name, not one; **trend** it, history and forecast; **explain** it - the drivers, as a bridge, a tree or a process. A deck for a decision adds what the decision turns on: the unit economics, the size of the prize, the scenarios and the answer's sensitivity to its weakest assumption, and what happens if the reader does nothing. Where the data does not support one of these, say what is unknown rather than estimating it. A claim with one analysis behind it is a hypothesis: give it a second cut, or narrow it. A chart of the deck's own arithmetic - one input times assumed rates - is a sensitivity, not evidence.

Read the source fully and collect what it measures: series over time, the whole set of members compared, shares, the steps of a change. With no source, research is the source, in two batches: one scan before the storyline, enough to form the answer and know what data exists; after approval, the datasets the approved analyses need, searched for together in a few parallel rounds, never page by page. Prefer the whole set - every type, every customer, every year - to a headline figure, and two independent sources for the figures the answer rests on. An analysis whose data cannot be found is dropped, and its claim narrows. Write each batch as one file - `{ "sources": { key: { name, short, url, status } }, "insights": [...] }`, a value nobody found left out, never guessed - and file it with `insights WORK --add <batch.json>`: it checks every measure, renames a measure name the log refuses (`300F` is `m300F`) and says so, sets the batch's sources beside it (`catalog --type sources --schema`) and adds it to the log. Record each set of numbers in `<id>.insights.json` as a measure, and give every measure its `unit`, the `population` it describes and the `period` it is for (a series lists its `periods`); the compile refuses a measure without them:

```json
{ "schema": "professional-slides.insights/v1", "insights": [
  { "id": "i-scores", "finding": "Agent A scored highest on every task family",
    "measures": { "score": { "unit": "points", "population": "seven agents", "period": "pilot run",
      "members": ["A", "B", "C"], "values": [71, 64, 58] } }, "cite": ["benchmark"] } ] }
```

A page then prints the numbers by reference - an exhibit's `series: [{ "measure": "i-scores/score", "name": "Score" }]`, or `{{i-scores/score@A | 0}}` in any text - and the runtime writes them, so a number is typed once. A number typed on a page that matches no recorded value is advised (`NUMBER_UNTRACED`). A figure in percentage points ("widened from 5.7 to 10.2 points", "3pp") is a gap between two percentages, so it traces only a measure recorded in points, never a level that happens to share its digits: record the gap as its own measure. A rating's level (a harvey ball's 0 to 4) is not a measurement and is not traced. Cite each source once in the pages file's `sources` registry and name it on the page by key (`source: ["benchmark"]`); the runtime writes the footer line from it, at the fullest form that fits.

## Carry each claim with its evidence

A well-made deck proves its claims on the page: about three pages in five are carried by a chart, a table or measured figures, one in ten by a diagram, and the rest by words, with an exhibit or a picture beside them where the reader needs to see the subject. A deck that asserts its claims draws them instead, as boxes and arrows, cards and icon rows, and reads as plain however much its layouts vary. The approval message counts what will carry each planned page (`Evidence:`), and a storyline under the bar is advised (`STORYLINE_EVIDENCE_THIN`, `STORYLINE_DIAGRAMS_MANY`) before a page is written.

For each page, ask what a sceptic would need to see to believe its title, and draw that:

| The claim | Its evidence |
| --- | --- |
| A result: faster, cheaper, more converted | The measure before and after, or against the alternative: two columns with the change bracketed, a line with the change marked, a bridge of what moved it |
| A capability, or an option better than the others | A scorecard of every option the reader would name against the criteria that decide it, the subject's column highlighted |
| A claim about customers or a market: many, growing, concentrated | The counts or shares behind it: ranked bars, a trend, a stacked composition |
| A case or a reference | Its figures - the volume, the result, the time it took - beside the chart or table that proves them |
| A plan or a commitment | A timeline or roadmap whose milestones carry their dates and measures |
| How a system works, what happens when | A diagram: here the structure is the claim |

Words alone are right where the claim is an argument - the summary, the case for a choice, the risks - and a diagram where the structure itself is what the reader must learn. A diagram that lists the parts of an offer or the steps of a pitch is a claim without its evidence: find the measure of what each part delivers and set it as figures or a scored table. Where no measure exists, say so in the storyline (`data: { status: "to-find" }`), narrow the title to what can be shown, or keep the page as an argument; never draw an assertion as if it were a finding.

## Claim what the evidence shows

A deck is believed as far as its weakest claim. Keep each statement the kind it is, and let its wording say which: an observed fact (*was*, *is*); a figure derived from facts (*works out at*, its calculation in the log); an interpretation (*points to*, *suggests*); a hypothesis (*would*, with what would confirm it); a forecast (*will reach*, with the assumption it rests on); a recommendation (an imperative). An interpretation set as a fact is the commonest overclaim.

- **No cause the analysis does not isolate.** Two measures that move together are a correlation. Attribute an outcome to a driver only where the analysis separates it - a bridge, a like-for-like comparison, a control - or a credible source has; otherwise state both facts, qualify the link, or name the analysis that would settle it.
- **Compare like with like.** One entity, definition, denominator, period and accounting basis on both sides of a comparison; where the sources differ, say how on the page. A group's figures are not evidence about one of its businesses unless the page shows the link. A past trend carried into the present or the future states the assumption that carries it.
- **Test the answer before the reader does.** For the answer and each section's claim, ask what else would explain the evidence, what evidence points the other way, which assumptions it rests on, what result would make it wrong, and whether the uncertainty is large enough to change the decision. Ask at the storyline and again once the research is in; where the evidence turns, revise the storyline rather than defend it. What survives is the deck's limits ([the shape](#the-shape-of-a-storyline), step 5).
- **Every material figure traces** to a source - the document, its date, its page - or to a calculation recorded in the log. An estimate, a company's guidance, a secondary source and an assumption are labelled as what they are. A footnote supports the claim it sits under, not only its topic. A figure stated on two pages - a rank, a share, a total - is one measure printed by reference on both: seventh on one page and eighth on another is a number typed twice.

## Titles

Each title states the finding, not the topic: the subject, what it did, and by how much or against what - in two lines at most, about ten words as the norm. The period, population and unit go in the exhibit's heading or its column heads. A page takes a `subtitle` only where the deck the user gave as the style to follow sets a line under its titles; otherwise it has none.

| Instead of | Write |
| --- | --- |
| Financial performance, 2015-2022 | Costs grew 9% a year against revenue's 5%, turning profit into loss by 2022 |
| Agent results | Agent A completed four tasks in five; the next best completed three |
| Runtime and score | The fastest agents scored no lower than the slowest |

A title states the strongest conclusion its exhibit defends, not the most striking one. It reads alone, to someone who has not seen the page, in plain words: no slogan to decode, no cause the analysis did not isolate ([Claim what the evidence shows](#claim-what-the-evidence-shows)), and the qualification in the title where it changes what the reader would do.

| Instead of | Write | Because |
| --- | --- | --- |
| Bank the lead, discount the level | The group's margin lead is structural, but last year's profit was lifted by cheaper fuel | a slogan hides both findings |
| Earnings that do not fly | Loyalty adds an earnings stream that does not move with capacity | a pun is not a claim |
| Record profit on 4% less flying: price, not volume | Operating profit is 16% above 2019 on 4% less capacity | the figures do not separate price from volume |
| Reliability no longer costs it | Punctuality has recovered, but cancellations remain above peers' | the half that still hurts was left out |
| Press four advantages and defend four flanks | Prioritise premium long-haul, loyalty and fleet renewal | a recommendation names the choices |

A title written before its data is found is a hypothesis: give it the claim's direction and the figure you expect, and know that the message marks it `*` - on one deck a dozen such titles were reversed by the research ("wins about half" was 39%). Rewrite it to the evidence; delivery lists every change. Match the verb to the evidence: a measured result *is*, a sensitivity *could reach*, an approved plan *will*. Where the evidence is thinner than the wording, narrow the claim - a segment, a period, a softer verb - and keep its direction; the limitation goes in a note (or the subtitle, where the deck uses them), not in place of the finding. Hedges (*may*, *potentially*, *various*, *considerations*) mark a finding not yet written: replace each with the measured fact.

Structural pages keep their fixed heading: a contents page, a section divider, `Executive summary` or `Executive summary: <answer>`. A section divider (`kind: "section"`) is its title and numeral beside the deck's contents, with no paragraph; `--scaffold` writes one for each named section whenever the deck lists or tracks its sections (`contents: false` still tracks, so it still gets them), and the tracker numbers the sections off them; a `summary` is printed only as the section's detail on the contents page. `--scaffold` writes one before each named section's first page - `{ "kind": "section", "id": "why-now", "title": "Why now", "summary": "..." }`, the title without its number - wherever the deck draws a contents page: from two named sections, unless the deck sets `contents: false`. A deck that sets `contents: false` after scaffolding has no dividers either: delete the ones written, and the tracker names each page's section (`DIVIDERS_WITHOUT_CONTENTS` advises the ones left). A section earns its divider and its tracker entry when the reader stays in it: three pages at the least and about four on average, counting every page up to the next divider. Six sections of two or three pages put a divider between every pair and a tracker entry the reader leaves on the next page; merge sections that make one argument into fewer, longer ones, each titled with the claim it proves rather than a task ("Most calls end resolved", not "Resolve the work"), or drop the dividers and set `tracker: false` (`SECTIONS_THIN`). Within a section, the page that frames the others comes before them: the overview before its details (every channel the agent serves before one call it handles), the whole before a part.

## The executive summary

A summary carries the answer and the case for it, in four to six developed statements: each a claim, the evidence for it, and what follows. The first states the situation and the question; the rest answer it, one per section, with the material limitation and what would change the answer. Read alone, it should let the reader explain the answer and the strongest case against it. Choose its form by what each statement carries. Statements of two or three lines, each read in turn as part of one argument, are `summary` form `executive-summary`. Statements that each have a short handle - a section, a criterion, a finding in four words - with two or three supporting points, or a figure, beside it are `parallel` form `labelled-rows`: the reader scans the labels, then reads the row that matters to them. A row's figure reads in two lines, the figure and what it counts; a comparison (31 sec in 2012, 0 spare) goes in the row's points, not a third line under it. Short statements set as developed points leave the foot of the page empty; labelled rows give each its own band. Labelled rows hold five: where the deck has more sections than that, a row states one support for the answer, not one section, and two sections that make the same case share a row - the summary follows the argument's supports, and the contents page lists the sections.

## Recommendations

A recommendation is a decision the reader can take, and it follows from a finding the deck has proved. Each states the action and the alternatives considered; its impact, what it needs, and its risks and trade-offs; and, where the evidence allows, its timing, its owner and the measure that shows it working. Quantify and rank recommendations as far as the analysis does and no further: a target no analysis set is not one to invent. Themes to "press" or "defend" are not yet recommendations.

## Body copy

- **A page says one thing.** The title is the claim; the exhibit is the evidence; the commentary says what the exhibit cannot - the mechanism, the cause, the consequence. It does not read the chart back or say the title again: a takeaway or a point that restates the title is cut.
- **Say it plainly.** A figure over an adjective, a specific consequence over general commentary, a direct statement over a figure of speech. Cut the devices that make copy sound written: a metaphor or a slogan for a finding ("the next chapter", "the real prize"), the "not X, but Y" reflex, a contrast forced where nothing is contrasted, alliteration, symmetry imposed on points of unequal weight, a sentence that announces the next one, and a "what it means" point that could sit under any chart.
- **Points are sentences**, each a claim with its evidence: "Agent A finished in half the time on the long tasks, where the others timed out" rather than "Agent A: faster".
- **Every block is signposted and developed**, in one of four styles varied across the deck: a statement whose key phrase is highlighted (`{ "text": "...", "highlight": "..." }`) - the plainest, and the one most points take; a statement over two to four bullets (`{ "lead": "...", "points": ["...", { "lead": "...", "text": "..." }] }`); a title over its sentence (`{ "lead": "Timing is the real exposure", "text": "..." }`); or, rarely, a bold lead running into its sentence after a colon (`pointsStyle: "inline"`). A block carries 20 to 40 words; a lead over a twelve-word sentence reads as a caption.
- **Numbers are exact and consistent.** One figure has one value on every page, at one precision. Say the unit once, in the exhibit's heading.
- **Notes carry method and caveats**, in `note` or a footnote, not in the title or the points.
- **Labels are short**: a chart's heading names the measure and the population; an axis names its unit; a table's header names what its column holds.

## Approve the storyline

The `storyline` block of the pages file holds the argument (`catalog --type storyline --schema`); `storyline WORK` prints it as the approval message - the count and its breakdown, the reader, the tally of planned words, the tree, each page's comparison, candidate charts, data and words. Show it to the user and wait: they can reorder, cut, merge or add pages there, where it is cheap. A chart page's candidates are the charts that draw its claim, best first ([Drawing](drawing.md#pick-the-obvious-chart)); where the deck needs variety, take a page's next candidate, not a chart that draws its claim less directly.

Two more fields settle a page where the plan already knows its answer. `commentary` is where its words sit, one of the placements its type and form draw - `beside`, `beside-left`, `below`, `on-exhibit` (notes on the marks they explain), `in-exhibit` (a table's own implication column), and the others `catalog` lists - checked when the storyline is shown; `--scaffold` writes it onto the page. Plan it from what the words do, not one placement for every page: a storyline that sets most of its exhibit pages one way is advised (`STORYLINE_PLACEMENT_UNIFORM`). `picture` says, in a sentence, what the page's photograph shows; only a `picture` page or a `panels` `row` draws one, and a picture planned on any other form is refused at the storyline rather than dropped when the page is written.

The approval message also counts what will carry the pages - charts, tables, figures, diagrams, pictures, words - against the deck census's bars (`gates/deck-targets.json`), read by the census's own rule: a share is a count of pages, met to the nearest whole page. The appendix, statement pages, the closing takeaways and the agenda are not counted, as the census does not count them in the built deck. A storyline short of the evidence bar, or over the diagram bar, is advised with its pages (`STORYLINE_EVIDENCE_THIN`, `STORYLINE_DIAGRAMS_MANY`).

A request to make a deck is not approval: approval is the user's reply to the storyline, or their explicit words that they do not want to see it, recorded verbatim with `--approve`. Once approved, write each page once; change a title afterwards only when the evidence changes. A page added or dropped is a new storyline to approve.

## Review the deck whole

A clean build is not a finished deck. Before delivery, review it as an engagement manager reviews a team's work, not as the analyst who wants the effort seen: what counts is the decision-relevant insight a page carries, not the number of pages, charts, words or sources behind it. Cut what does not move the argument forward, and challenge every conclusion that goes further than its evidence.

Give the review to a fresh reader - a subagent that did not write the deck - with the whole of it: `storyline.md`, the pages file, the insights log and the rendered pages. Ask for one pass at a time, each problem reported with its page and its fix:

1. **Storyline.** The titles read alone tell the argument for this reader and this decision; every page earns its place; no two pages make one argument.
2. **Rigour.** Each exhibit proves its title; each conclusion is in proportion to its evidence; facts, interpretations and forecasts are kept apart; no cause is claimed that the analysis does not isolate; the obvious alternative explanation is answered.
3. **Numbers across pages.** Every figure, rank, percentage, currency, period and definition is the same wherever it appears, and parts add to their totals.
4. **Economy.** Which sentence, takeaway, panel or page could go without loss? A conclusion is repeated only in the summary, a section's synthesis and the recommendations.
5. **Value.** Could the reader take the decision from this deck? The recommendations are decisions, and the limits that could change them are stated.
6. **Visual quality.** Each page at presentation size, and the deck as a sheet of thumbnails ([Drawing](drawing.md#look-at-the-result)).

Fix what it finds in the pages file, run `check` and `build` again, and look again at every page a fix touched. A page the review would cut or merge changes the approved storyline: show the user the new version, as for any page added or dropped.

## Revising a deck

A change to an existing deck keeps everything the user did not ask to change. When a figure changes, every page that states it changes with it: the compile names the other pages that still state the old value (`NUMBER_STALE`) or the old words (`WORDING_STALE`). When the user's request reopens the argument - a new finding, a different answer - go back to the storyline, show the new titles, and only then redraw the pages.
