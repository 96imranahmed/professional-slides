# Drawing

Each page draws its evidence once, in the form a reader expects for the claim. The catalogue of page types, their forms and the fields each reads comes from the CLI (`runtime/command.mjs`, as in SKILL.md), not from this guide:

```bash
catalog                                   # every type, its forms, what each holds
catalog --type ranking/bar --example      # a worked page
catalog --type trend/line --schema        # every field the form reads
catalog --type page --schema              # the title, badge, ground and notes every page takes
node runtime/author-deck.mjs --scaffold composition   # a page that compiles, to fill in
node runtime/author-deck.mjs --icons                  # the icon names a page can use
```

A page names its `type`; its `form` defaults to the type's first and its `commentary` to the placement its own text asks for. Set either when the default is not what the page needs. A form's schema ends with its `presentation` keys - how its points are marked and toned, where a column beside sits, the mark joining evidence to meaning - each with what it does; a key no schema prints is not one to write.

## Pick the obvious chart

Choose the chart a reader of this kind of document expects for this kind of claim. The obvious one is usually right: one scatter of runtime against score, one table of every category's scores, one waterfall for a change between two totals.

A comparison draws every member the reader would ask about - every type, every customer, every year - not a pair. For each page, name its candidates first: the charts below that draw its claim's comparison, best first. Take the best. Variety across the deck is settled among those candidates - a page takes its second candidate where the first would repeat its neighbour's - and never by a chart that is not one of them. Series compared over the same periods share one axis: "the Atlantic earned more than the Pacific every year" is two lines, or a line a region for each airline, not six panels of columns.

| The reader's question | Draw | Type, form |
| --- | --- | --- |
| Which is larger, and by how much? | Sorted bars (the runtime sorts them, largest first; `order: "given"` keeps yours) | `ranking`, `bar` |
| How did a measure move over time? | A line; columns for a few periods. A trend runs over periods only: members measured at one time are refused (`TREND_NOT_TIME`) | `trend`, `line` or `column` |
| Did one group stay ahead of another over time? | Lines on one axis, a line a group | `trend`, `line` |
| How did members of different sizes move against their own starting point? | Indexed lines, the base period at 100 | `trend`, `indexed` |
| How does a total divide into parts, and how does the mix differ? | Stacked bars | `composition`, `stacked-bar` |
| What makes up the change between two totals? | Waterfall | `bridge`, `waterfall` |
| How do two measures move together? | Scatter; bubble for a third measure | `relationship`, `scatter` or `bubble` |
| Exact values a reader looks up and compares | A table | `lookup`, `table` or `measure-table` |
| Options judged against criteria | A scorecard | `scorecard`, `harvey`, `rag`, `check` |
| Which of many series moved, too many to share an axis? | Small multiples | `panels`, `small-multiples`; `trend`, `sparklines` |
| How a system works: stages, flows, causes - where the structure is itself the claim | A diagram | `mechanism`, `flow`, `process`, `tree` |
| What happens when | A timeline or roadmap | `schedule`, `timeline`, `roadmap`, `gantt` |
| A few numbers that carry the claim | Figures, with the exhibit that proves them | `numbers`, `hero-number`, `metric-strip`, `fact-grid` |
| Several cuts of one question side by side | Panels | `panels`, `row` or `grid` |
| An argument in prose | A memo with its conclusion beside it | `argument`, `memo` |

Keep one table whole: a table of every category's scores reads better as one table than as three. Do not split a chart to make pages, and do not add a chart where a sentence says it.

## Show a comparison

A chart earns its page by showing a comparison the reader can see. Name it before drawing - what against what - and draw that comparison, not the data around it. These compare nothing, and `author-deck` refuses them (`runtime/chart-sense.mjs`):

- **A run that barely moves** (`SERIES_FLAT`): every series moves less than a tenth of the axis it is drawn on - often because a zero baseline or a second series at another level blew the axis out. The chart reads as a level. Say the level in the title or as figures; set the latest period's values side by side as bars where the point is how they compare; or plot what moves - the change on the period before, each series indexed to its first period, or a line whose axis starts near its values. A level set against a target line or band is exempt: it compares.
- **One comparison drawn as a long series** (`ONE_COMPARISON`): six periods or more whose only number marks are one change between the same two periods, while the periods between stay within those two and close to the straight line between them. Draw the two periods (two columns, or a `slope`) with the change on them, or give the periods between a mark of their own (a callout, an event, a band) where what happens there is the point.

One value drawn as a chart, or one period on a chart that joins periods, compares nothing either (`NO_COMPARISON`). Two values in one series hold half a page, not a page: set the chart beside its insight column (`commentary: "beside"`) or as one of two panels, label the bars rather than drawing an axis, and bracket the change between them with its label (`changeAnnotations`, `style: "bracket"`). Across the full width they stand only with that change drawn; with nothing marked and nothing beside them they read as an empty page and are refused. Two entities with one value each read better among their peers with the subject highlighted, or as two figures with the difference stated; two values that barely differ are one number.

## Draw it honestly

- **Every position encodes a measure.** A scatter's axes are two measured quantities with their units; categories sit at fixed positions as labels. Do not jitter or offset marks to separate them; label them instead.
- **Bars and areas start at zero.** A line may start above zero when the change is the point; say so in the axis.
- **Show what was measured, no more.** Only a start and an end known: two bars or a slope, not a line with invented points. A rate repeated over years is a scenario, not a trend.
- **A scenario shows its drivers.** Market × share × price → volume and revenue, as a table of scenarios or a bridge, not one input times three assumed rates.
- **Keep kinds apart.** Actuals, estimates, forecasts and targets look different (`forecastFrom`, `assumedFrom`, `targets`); say the basis of each in the heading or a note.
- **Skipped periods are marked, not spaced out.** Columns over uneven dates - 2013, 2014, 2015 and 2025, or Aug 2024 to Nov 2026 at whatever dates the record has - keep one slot each, and the runtime draws a "//" on the axis after every long gap, as a consulting deck does; a line keeps elapsed time, since its slope is a rate, and leaves a missing period undrawn. Set `timeSpaced: true` only where the spacing itself is the point. One period far larger than the rest (2025's $5.1B beside 2015's $167M) takes a cut in the value axis, `valueBreak: { from, to }`, so the early columns keep their height.
- **Round for display, not before.** Compute from unrounded inputs; a total that disagrees with its parts as published keeps the published figures and a note.
- **Totals are the runtime's.** A waterfall bound to the log (`bridge: { from, steps, to }`, each `{ measure }`, or one measure whose members run from the opening total to the closing one) marks its first and last members as totals; stacked charts print each stack's total unless `stackTotals: false`.

## Mark what matters

- **Highlight the subject.** `highlights: [{ category }]` lights the bar or point the page is about; `focusSeries` the line or the slope's line. The subject takes the palette's accent - the contrasting colour strong decks draw it in - on every chart; its peers keep the series colour where the subject stands out from it, and otherwise go to a neutral grey, lighter or darker than the subject so it is found without seeing hue. Other lines and points go grey.
- **Put the number on the chart** where it carries the claim: a growth rate (`cagr`), a change bracketed (`changeAnnotations`), a target line (`referenceLines`), a band (`bands`). A sentence callout (`annotations`) explains a mechanism at a mark; a chart holds three.
- **Treat a table's columns by what they hold.** A column of one kind of figure the rows are compared on - a CAGR, a margin, a growth rate - sits in matching bubbles (`columns[].bubble: true`); a column of amounts takes bars in its cells (`bar: true`); a grid of scores takes heat (`heat`); a closing "what it means" column is `implication: true`. `--schema lookup/table` lists every column treatment.
- **Colour means something.** Status red, amber and green mark a state or a verdict - on track, behind, met, missed - in a pill, a light, a check or a cross. Never colour a chart series, a player or a surface by status. A delta and a trend arrow are coloured by whether the move is good news: set `better: "down"` for a cost, churn or a wait.
- **Players carry their marks.** Declare the companies, places or products the deck compares in `players` on `deck`; a table cell naming one is drawn as its logo, outline or photograph - a row-label column too, where every label in it is a player (a `Customer` column of the customers themselves), the name beside a mark that does not spell it - and bars or columns whose categories are all players carry their marks on the category axis - a wordmark in place of the name (`categoryIcons: false` keeps the names alone). A table whose first column is headed by organisations - customers, competitors, vendors, partners - and lists two or more names that are not declared is advised to declare them (`PLAYERS_UNMARKED`), with `compared: false` where the deck does not choose between them; a deck built offline supplies their files under `logo: { path, credit }`. A table column of figures the rows are compared on is advised its bubble or bar where it is left plain (`TABLE_FIGURES_PLAIN`). Decide the cover's marks from what the deck is about, and say so: a deck that declares `players` names the logos its cover shows in `cover.marks` - the two or three companies compared head to head, the parties to a deal - or sets `cover.marks: false` where it is about one company or a market and its players are marked on the pages; the check refuses a cover that does not say (`COVER_MARKS_UNCHOSEN`).

## Where the words go

`commentary` places the explanation:

| `commentary` | Draws |
| --- | --- |
| `beside`, `beside-left` | a column of points beside the exhibit |
| `below` | points in a band under the exhibit |
| `rail` | one claim in a filled side panel (`rail`) |
| `on-exhibit` | the chart's own number marks and callouts |
| `in-exhibit` | the explanation in the exhibit's cells |
| `captions` | a finding under each panel (`caption` on each exhibit) |
| `so-what-bar` | one implication in a filled bar under the exhibit (`bar`) |
| `none` | the exhibit carries the page (types that hold one; `--types` lists each type's placements) |

**Vary where the words sit by what they do.** Well-made decks set about a third of their exhibit pages with a column beside the exhibit, about a third carried by the exhibit alone - the title, the exhibit's heading and notes on its marks - and the rest under it, to its left, or across two exhibits paired, each with a one-line heading that carries its finding. Outside a run of parallel pages built alike on purpose (one page per region, per case), no one placement takes much over two in five, and the storyline is advised where one does (`STORYLINE_PLACEMENT_UNIFORM`). Choose each page's from its words: notes on the marks they explain (`on-exhibit`); points that each read one mark, keyed to it (`mark` on the point, the number set on the mark); a lead-in the reader takes before the exhibit (`beside-left`); findings the whole exhibit supports (`below`, as columns or a row-header table, `pointsStyle: "ledger"`). A column beside the exhibit holds what the exhibit cannot show, and it need not be a list: figures (`metrics` beside the exhibit), a quote, a second exhibit (`panels`), or a heading sentence that continues the title (`pointsHeading`) over two or three statements. The deck census reports both shares (`exhibitAloneShare`, `columnBesideShare`).

**Every page starts on one top line.** The body begins under the title at the same height on every page; height the content does not take is a margin at the foot, never a band between title and content. A column of points beside an exhibit, a photograph or a stack of exhibits is read against it, so it stands as one group centred on that height - topped out level with a taller neighbour it leaves its lower half empty - and `pointsAlign: "top"` keeps it level with the exhibit's top where its first point keys to the exhibit's first row. A figure narrower than its area stands in the middle of it, not against one edge: a column of steps beside its commentary, a wall of logos, a quotation and its attribution in a bubble taller than they are. Charts in a row of panels fill their panels' height; they share a band over their plots only where the plots meet on one line - columns on their baseline, bars on their rows - so a bar chart beside columns is not shortened by the columns' change bracket. A page whose foot stands empty for a third of the body is short of content or set too small: give the exhibit the room (a larger chart, more rows, the points under it rather than beside it) rather than looking for a way to centre the whole page; the build advises such a page (`PAGE_FOOT_EMPTY`). A strip - steps, a timeline, a chevron run - given a frame far taller than its one row floats mid-band; the build advises turning it down the page beside its commentary, or setting its words under it so it takes the width (`STRIP_FLOATS`). Points are numbered only where they run in order or key to marks on the exhibit (`mark`); unordered findings take a lead, a hairline or the house bullet.

**The point goes on the exhibit - and in a deck read alone, beside it too.** Strong decks presented to a room annotate four chart pages in five and set a column of points beside under one in five: the title states the finding, and the mark it rests on carries a callout (`annotations`), a change mark (`changeAnnotations`, `cagr`) or a labelled reference line, with `commentary: "on-exhibit"`; a table carries it in an implication column (`in-exhibit`). A deck read without a presenter (`density: "pre-read"`) cannot stop at the callout: each evidence page also says what its evidence means - the mechanism, the cause, the consequence for the reader's decision - in about 80 words of points, a rail, a takeaway or a table's implication column. The number is how much such a page usually takes, not a quota: the check refuses a page well short of it (under 60 words, `COPY_THIN`), advises one a little under (60 to 71 words; within a tenth of 80 it is of typical length), and a page that says what the exhibit shows, why and what follows is complete at whatever length - never pad it to the number. Exempt is a chart page set `on-exhibit` whose two notes or more on its marks say why, on up to a third of the deck's evidence pages; a page of figures says what they add up to (`INSIGHT_MISSING`). An executive deck is advised the same at 50 words. Points over a chart or a table go where the page says - `beside` or `below` - and a page that writes them without saying is refused (`COMMENTARY_UNCHOSEN`): ask for the column where the page needs one, for instance the mechanisms the chart cannot show, as many as there are.

**A table carries its explanation in a column of the table, not a band under it.** Strong decks set nothing under a table but its notes: what a row means goes in a closing column (`implication: true`, with `commentary: "in-exhibit"`) or a description column, and a claim the whole table supports goes in its title, or in points beside the table (`beside`) where it needs more than the title holds. The implication column is for rows that each lead somewhere different, not every table's device: a table that turns on one row or option accents it (`highlightRow`, `recommended`), one that judges codes its cells (harvey, rag, check, trend), and a voice, a company or a product sits in its cell as a quote, a logo or a photograph. An untreated table's header, label column and rows vary page by page on their own; name a `treatment` only where the table needs that one.

A page closes on its exhibit unless it has a `takeaway` (one sentence, two lines at most). Most pages do not need one: the title carries the message. A filled bar under the exhibit (`so-what-bar`) is rarer still - one strong page in ten - and belongs to the page whose implication its title cannot hold, such as the deck's last.

## What a page holds

The frame sets hard limits - a chart's three callouts, a rail's eight lines, a pie's five parts, a labelled-rows page's five rows - and `--types` and `--limits <type>/<form>` print them. A page that does not fit is refused with what to change; a table past the rows a page holds continues on the next page with its header repeated (`PAGE_SPLITS`, advised). Text that overlaps, a heading that wraps where it should fit, type too small for its role or set where it cannot be read is refused at the build with the page and the element. A figure and the sentence beside it are one group, closer to each other than to the next row or block: the runtime sets figures right-aligned against their sentences, and a figure that drifts further from its own words than from its neighbours is refused (`FIGURE_ADRIFT`).

**Pair charts that prove one claim.** A deck of single charts, each beside its column of points, reads as one page turned over however its charts vary; the storyline is advised where under a quarter of its chart pages carry two exhibits or more (`STORYLINE_PAIRS_FEW`, naming neighbours that could share a page) and where three pages in a row are set the same way (`STORYLINE_PAGES_ALIKE`). **A short chart takes a partner.** A chart of three or four members in one series, set across the page, reads thin; about three chart pages in ten in strong decks carry two to four exhibits. Pair it with a second exhibit for the same claim - another cut of the same data, the table behind it, the figures it rests on - as a `panels` `row`, the second taken from the page's candidates. A second chart that does not bear on the title is padding.

A page that looks half empty is yours to see on the render, not a finding. On cards, tiles and small multiples the first lever is the count a row, `exhibit.columns`: fewer a row stand taller and take the height, more a row take the width. Elsewhere, give the exhibit the height, move the commentary beside it, or leave the arrangement to the engine (`commentary: "auto"`).

**Components without a page form.** Seven components are strips or bands that cannot fill a page; each reaches one as an exhibit of a `panels` page: `journey` (stages and their touchpoints) and `highlight-strip` (numbered findings) across a short row of a dashboard; `icon-trends`, `speech` and `status-list` beside the exhibit they explain; `logo-collage` naming a set's members in a dashboard cell; and `worksheet`, blank by design, beside its worked example in a `panels` row.

## Pictures and maps

A recognisable subject - a product, a place, a company - carries its pictures: `picture` pages, a photograph behind a statement, logos in tables. A wall of logos (`profiles/logos`) sets each mark bare, with no box round it, and every mark at one visual area, so a wide wordmark runs long and low and a square mark stands to the row's height; a mark is recognised at a wordmark's size and outshouts the claim at a cell's width. The build fetches the logos and photographs a deck plans, with their credits, unless the deck says `assets: { fetch: "none", reason }`; a frame left empty is refused (`UNSOURCED_PICTURE`). A picture is `{ search, alt }` for the build to fetch, or `{ path, alt, credit }`, never a bare path. Its `search` names what the file must show - the model or registration it is filed under ("Qatar Airways A7-ANI Airbus A350-1041"), not only the type - since a file is taken only where it names those; where no library has one (a type first flown last month), show what it is built on and say so in the label. Look at `pictures WORK --candidates` before the build, and `pick` one. `place` form `map` draws a footprint, a network or a regional pattern; [Geography](geography.md) covers maps of regions the runtime does not ship.

## Look at the result

The checks catch what a program can count. They do not see a chart that answers the wrong question, a page that repeats the last one, or a label that reads oddly. Open every rendered page in `out/rendered/` and read it as the reader would.
