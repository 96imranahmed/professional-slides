import fs from "node:fs/promises";
import path from "node:path";
import crypto from "node:crypto";
import { fileURLToPath } from "node:url";
import { readJson, writeJsonWhole, pythonBin } from "../cli.mjs";
import { runProcess } from "../process.mjs";
import { authorDeck, compileDeck, readInsights, loggedSources, openComposeCache } from "../author-deck.mjs";
import { readPagesFile, readPagesFileSync, compiledFrom, pagesOf, pageIn, partsOf } from "../pages-file.mjs";
import { buildDeck } from "../build-deck.mjs";
import { REFERENCE_SCHEMA, validateReference } from "../reference-page.mjs";
import { readPreferences, deckKeys, applyToDeck, reuseLine, askLine } from "../preferences.mjs";
import { storylineNeed, storylineDrift, storylineHold } from "./storyline.mjs";
import { assertOutputDirectory } from "../output-path.mjs";

export const runtime = fileURLToPath(new URL("../", import.meta.url));
export const packageRoot = fileURLToPath(new URL("../../../../", import.meta.url));
export const digest = value => crypto.createHash("sha256").update(typeof value === "string" || Buffer.isBuffer(value) ? value : JSON.stringify(value)).digest("hex");
export const complete = (more = {}) => ({ schema: "professional-slides.result/v1", status: "complete", artifacts: [], findings: [], requiredInputs: [], ...more });
export const blocked = (code, message, more = {}) => complete({ status: "blocked", findings: [{ code, message }], ...more });
export const needed = (inputs, more = {}) => complete({ status: "needs-input", requiredInputs: inputs, ...more });
export async function python(script, args = []) {
  if(!process.env.RUNTIME_PYTHON){
    const {diagnose}=await import("../doctor.mjs");
    const report=await diagnose({render:false});
    if(!report.python.chosen)throw new Error(`Python dependencies are missing. ${report.install.join("; ")}`);
    process.env.RUNTIME_PYTHON=report.python.chosen;
  }
  return runProcess(pythonBin(), [path.join(runtime, script), ...args], { expect: [0, 2] });
}
export async function newWorkspace(dir, doc = null, { argument = null } = {}) {
  // Where a build may write is where a workspace may live: the check `build` makes, made here, so a task folder the
  // build would refuse is refused before any work goes into it (the A350F run built in `outputs/` until the build said no).
  const root = await assertOutputDirectory(path.resolve(dir));
  await fs.mkdir(root, { recursive: true });
  if (await readJson(path.join(root, "project.json"), { optional: true })) throw new Error(`Workspace already exists: ${root}`);
  const pages = "deck.pages.json";
  // Never overwrite an unrelated file in a nonempty task folder.
  await fs.writeFile(path.join(root, pages), JSON.stringify(doc || { deck: { schema: "professional-slides.deck/v3", id: "deck" }, pages: [] }, null, 2) + "\n", { flag: "wx" });
  // A workspace `init` starts is a new argument: its pages wait for an approved storyline (storyline.mjs).
  await writeJsonWhole(path.join(root, "project.json"), { schema: "professional-slides.project/v1", pages, ...(argument ? { argument } : {}) });
  // The insight log the research fills, so the first `check` reads it rather than finding nothing (SKILL.md step 4).
  if (argument === "new") await fs.writeFile(path.join(root, "deck.insights.json"), JSON.stringify({ schema: "professional-slides.insights/v1", insights: [] }, null, 2) + "\n", { flag: "wx" }).catch((e) => { if (e.code !== "EEXIST") throw e; });
  return openWorkspace(root);
}
/** The user's stored design answers, written into a new deck's keys it does not set; the stored file is only read. */
export async function applyStoredPreferences(work, { designFile = null } = {}) {
  let prefs;
  try { prefs = readPreferences(); } catch (e) { return { line: `Stored preferences were not applied: ${e.message}`, set: [] }; }
  const { document, set } = applyToDeck(work.doc, deckKeys(prefs));
  if (set.length) { work.doc = document; await writeJsonWhole(work.file, work.doc); }
  // Beside a design file, only what the stored answers added is theirs to report: the rest the file set.
  if (designFile) return { line: set.length ? `Stored preferences filled what ${designFile} leaves unset: ${set.join(", ")}.` : `Stored preferences added nothing: ${designFile} sets every key they answer.`, set };
  return { line: [reuseLine(prefs), askLine(prefs)].filter(Boolean).join("\n"), set };
}
export async function openWorkspace(dir) {
  if (!dir) throw new Error("A workspace path is required");
  const root = await fs.realpath(path.resolve(dir));
  const project = await readJson(path.join(root, "project.json"));
  if (project.schema !== "professional-slides.project/v1" || project.pages !== "deck.pages.json") throw new Error("Unsupported workspace manifest");
  const file = path.join(root, project.pages), doc = await readJson(file);
  if(!/^[A-Za-z0-9][A-Za-z0-9_-]*$/.test(doc.deck?.id||""))throw new Error("Deck id must be a filename-safe identifier");
  return { root, file, project, doc };
}
/**
 * The workspace's pages as the deck is built from them: the pages file with every part its includes name spliced in.
 * The workspace's own `doc` is the file as written, which is what edits write back to; reading a page goes through this.
 */
export const expanded = (work) => readPagesFileSync(work.file);

/**
 * Write each page edit in `edits` (`{ <page id>: (page) => page }`) to the file that holds the page - the pages file, or
 * the part it was included from - leaving the includes as they are written. `deck`, where given, replaces the pages
 * file's deck, and `added` pages go at the end of the pages file's own pages. Returns the files written.
 */
export async function rewritePages(work, edits, { deck, added = [] } = {}) {
  const whole = expanded(work), parts = partsOf(whole), owners = new Map(deck || added.length ? [[work.file, []]] : []);
  for (const id of Object.keys(edits)) {
    if (!pageIn(whole, id)) throw new Error(`No page ${id} in ${work.file} or the parts it includes`);
    const owner = parts.has(id) ? path.join(path.dirname(work.file), parts.get(id)) : work.file;
    owners.set(owner, [...(owners.get(owner) ?? []), id]);
  }
  for (const [owner, ids] of owners) {
    // A part is { pages } or the bare list; the pages file holds the body's pages, the appendix and the deck.
    const written = await readJson(owner), doc = Array.isArray(written) ? { pages: written } : written;
    for (const list of ["pages", "appendix"]) if (Array.isArray(doc[list])) doc[list] = doc[list].map((page) => (page && ids.includes(String(page.id)) ? edits[String(page.id)](page) : page));
    if (deck && owner === work.file) doc.deck = deck;
    if (added.length && owner === work.file) doc.pages = [...(doc.pages ?? []), ...added];
    await writeJsonWhole(owner, Array.isArray(written) ? doc.pages : doc);
  }
  return [...owners.keys()];
}

export async function fingerprint(work) {
  const files = new Set([work.file]);
  for (const v of [work.doc.deck.inventory, work.doc.deck.template]) if (v) files.add(path.resolve(work.root, v));
  // Every file the pages were read from counts - a part edited is the deck edited - and every source a page names.
  const whole = expanded(work);
  for (const file of Object.keys(compiledFrom(whole)?.files ?? {})) files.add(path.resolve(path.dirname(work.file), file));
  for(const page of pagesOf(whole))for(const v of [page.reference,...(page.nodes||[]).filter(n=>n.kind==="image").map(n=>n.src)])if(v)files.add(path.resolve(work.root,v));
  if (work.doc.deck.inventory) {
    const inv = await readJson(path.resolve(work.root, work.doc.deck.inventory));
    if (inv.source?.copy) files.add(path.resolve(work.root, inv.source.copy));
  }
  // All workspace source assets and insight records count; derived builds never do.
  async function walk(dir) {
    for (const e of await fs.readdir(dir, { withFileTypes: true }).catch(() => [])) {
      const f = path.join(dir, e.name);
      if (e.isDirectory()) await walk(f); else if (e.isFile()) files.add(f);
    }
  }
  for (const dir of ["assets", "sources"]) await walk(path.join(work.root, dir));
  for (const e of await fs.readdir(work.root)) if (e.endsWith(".insights.json")) files.add(path.join(work.root, e));
  return digest(await Promise.all([...files].sort().map(async f => [path.relative(work.root, f), digest(await fs.readFile(f))])));
}
export async function runtimeFingerprint() {
  const files=[];
  async function walk(dir){for(const e of await fs.readdir(dir,{withFileTypes:true})){const f=path.join(dir,e.name);if(e.isDirectory()&&e.name!=="__pycache__")await walk(f);else if(e.isFile()&&/\.(mjs|py|json)$/.test(e.name))files.push(f);}}
  await walk(runtime);
  return digest(await Promise.all(files.sort().map(async f=>[path.relative(runtime,f),digest(await fs.readFile(f))])));
}
/** A page by its id or its place (1-based) among all the deck's pages - the body's, then the appendix's, parts spliced in. */
export function selectPage(doc, selector) {
  const list = pagesOf(doc);
  let index = list.findIndex(p => String(p.id) === String(selector));
  if (index < 0 && /^\d+$/.test(String(selector))) index = Number(selector) - 1;
  if (index < 0 || index >= list.length) throw new Error(`Unknown slide ${selector}`);
  return { page: list[index], index };
}
export function authoringInputs(work, selected = pagesOf(expanded(work))) {
  return selected.flatMap(page => {
    if (page.type === "reference" && !page.nodes?.length) return [{ kind: "reference-page", page: page.id, source: path.resolve(work.root, page.reference), schema: REFERENCE_SCHEMA, target: work.file }];
    if (page.carry) return [];
    if (!page.type && !page.kind) return [{ kind: "page", page: page.id, evidence: page.draft || null, target: work.file, discover: "catalog --schema" }];
    return [];
  });
}
export async function inspectWorkspace(work, selector) {
  const whole = expanded(work), selected = selector ? [selectPage(whole, selector).page] : pagesOf(whole);
  const need = storylineNeed(work);
  const requiredInputs = [...(need ? [need] : []), ...authoringInputs(work, selected)];
  return complete({ status: requiredInputs.length ? "needs-input" : "complete", workspace: work.root, pagesFile: work.file,
    sourceHash: await fingerprint(work), deck: work.doc.deck, pages: selected, requiredInputs,
    ...(work.doc.deck.inventory ? { inventory: await readJson(path.resolve(work.root, work.doc.deck.inventory)) } : {}) });
}
export async function importSource(source, dir) {
  const file = path.resolve(source), ext = path.extname(file).toLowerCase();
  await fs.access(file);
  if (ext === ".pptx") {
    const root = path.resolve(dir);
    await fs.mkdir(root, { recursive: true });
    const existing = await fs.readdir(root);
    if (existing.length) throw new Error("Import destination must be empty");
    // The folder was empty: a failed import empties it again, so the same command can be run again.
    const undo = async () => { for (const e of await fs.readdir(root)) await fs.rm(path.join(root, e), { recursive: true, force: true }); };
    const result = await python("import-deck.py", [file, root, "--id", "deck", "--carry"]).catch(async (e) => { await undo(); throw e; });
    if (result.code) { await undo(); return blocked("IMPORT_FAILED", result.stderr || result.stdout); }
    await writeJsonWhole(path.join(root, "project.json"), { schema: "professional-slides.project/v1", pages: "deck.pages.json" });
    const work=await openWorkspace(root);
    // The house style is read for pages redrawn later; the carried slides do not need it, so a deck whose style
    // cannot be read is still imported, and says so.
    const style=await python("import-template.py",[file,"--out",path.join(root,"source.house.json")]);
    if(style.code){
      const inspected=await inspectWorkspace(work);
      return {...inspected,advisories:[{code:"STYLE_IMPORT_FAILED",severity:"advisory",repair:`The deck's slides were imported; its house style could not be read, so a redrawn page takes the default design until \`deck.template\` names a profile (\`style import\`). ${(style.stderr||style.stdout||"").trim()}`}]};
    }
    work.doc.deck.template="source.house.json";
    await writeJsonWhole(work.file,work.doc);
    return inspectWorkspace(work);
  }
  if (![".png", ".jpg", ".jpeg", ".pdf"].includes(ext)) throw new Error("Import accepts PPTX, PDF, PNG and JPEG");
  const work = await newWorkspace(dir);
  await fs.mkdir(path.join(work.root, "sources"));
  const saved = path.join(work.root, "sources", `reference${ext}`);
  await fs.copyFile(file, saved);
  let images;
  if (ext === ".pdf") {
    await runProcess("pdftoppm", ["-scale-to-x", "1280", "-scale-to-y", "-1", "-png", saved, path.join(work.root, "sources", "page")]);
    images = (await fs.readdir(path.join(work.root, "sources"))).filter(p => /^page-.*\.png$/.test(p)).sort((a,b) => a.localeCompare(b, undefined, { numeric: true }));
  } else images = [path.basename(saved)];
  work.doc.pages = images.map((p, i) => ({ id: `reference-${i + 1}`, type: "reference", title: "", reference: `sources/${p}`, nodes: [], uncertainties: [] }));
  await writeJsonWhole(work.file, work.doc);
  return inspectWorkspace(work);
}

// Design-only edits compare semantic payloads, not layout field names. Unknown
// fields are preserved in the comparison, so a new capability cannot silently
// acquire permission to rewrite content.
const PRESENTATION = new Set(["form", "commentary", "tone", "pointsStyle", "pointsTone", "pointsAlign", "titlePlacement", "implication", "choices", "grid", "variant", "layout", "frame", "style"]);
// They are read past only on the page and its exhibits: inside the data, a cell's `tone` (positive against negative)
// or an item's `variant` is meaning, and a design edit that changes it changes the content.
const FRAME = /^(?:|exhibit|exhibits\[\d+\])$/;
export function contentSignature(value) {
  const clean = (x,at="") => Array.isArray(x) ? x.map((v,i)=>clean(v,`${at}[${i}]`)) : x && typeof x === "object"
    ? Object.fromEntries(Object.entries(x).filter(([k]) => !(FRAME.test(at) && (PRESENTATION.has(k) || k === "limits" || (k === "type" && at !== ""))))
      .sort(([a],[b]) => a.localeCompare(b)).map(([k,v]) => [k, clean(v,at?`${at}.${k}`:k)])) : x;
  return digest(clean(value));
}
/** The pages' compile errors by page id, and what each page sets aside (PAGE_ADJUSTED), without laying anything out. */
function compiledPages(doc, insights) {
  const compiled = compileDeck(doc, { insights, partial: true });
  const errors = new Map(), adjusted = new Map();
  for (const f of compiled.failed.filter((f) => !f.unbound)) errors.set(String(f.id), [...(errors.get(String(f.id)) ?? []), f.message]);
  for (const slide of [...(compiled.spec.slides || []), ...(compiled.spec.appendix || [])]) if (slide?.pageType?.advisories?.length) adjusted.set(String(slide.id), slide.pageType.advisories);
  return { errors, adjusted };
}
export async function editWorkspace(work, patch) {
  if (!patch || !["content", "design"].includes(patch.scope) || !Array.isArray(patch.edits) || !patch.edits.length) throw new Error("Patch is { scope: content|design, edits: [{ page, value }] }; value replaces that complete page, or page='deck' replaces deck settings");
  // An edit is read and checked against the deck as it is built (parts spliced in, the appendix after the body), and
  // written back to the file that holds each page (rewritePages): a page in a part or in the appendix is edited where
  // it lives, and the includes stay as written.
  const whole = expanded(work), next = structuredClone(whole);
  const replaced = {}, added = [];
  let deck = null;
  for (const edit of patch.edits) {
    if (!edit.value || typeof edit.value !== "object" || Array.isArray(edit.value)) throw new Error("Every edit needs an object value");
    if (edit.page === "deck") {
      if (patch.scope === "design") {
        const allowed = new Set(["design", "palette", "typography", "chrome", "pageTemplate", "template", "fill", "tone", "variation", "tracker"]);
        for (const key of new Set([...Object.keys(next.deck), ...Object.keys(edit.value)])) if (!allowed.has(key) && JSON.stringify(next.deck[key]) !== JSON.stringify(edit.value[key])) throw new Error(`Design edit changes deck content: ${key}`);
      }
      next.deck = deck = edit.value;
    } else {
      if (edit.page === "new") {
        if (patch.scope !== "content" || !edit.value.id || pageIn(next, edit.value.id)) throw new Error("Adding a page requires content scope and a unique id");
        const need = storylineNeed(work);
        if (need) return needed([need], { message: "No page is written before the user approves the storyline." });
        next.pages = [...(next.pages ?? []), edit.value];
        added.push(edit.value);
        continue;
      }
      const { page } = selectPage(next, String(edit.page));
      if (edit.value.id !== page.id) throw new Error("An edit must retain the page id");
      if (patch.scope === "design" && contentSignature(page) !== contentSignature(edit.value)) throw new Error(`Design edit changes content on ${page.id}`);
      if (page.sourceSlide && edit.value.sourceSlide !== page.sourceSlide) throw new Error("A revision edit must retain sourceSlide");
      for (const list of ["pages", "appendix"]) if (Array.isArray(next[list])) next[list] = next[list].map((p) => (p === page ? edit.value : p));
      replaced[String(page.id)] = edit.value;
    }
  }
  if(!/^[A-Za-z0-9][A-Za-z0-9_-]*$/.test(next.deck?.id||""))throw new Error("Deck id must be a filename-safe identifier");
  for (const page of pagesOf(next)) if (page.type === "reference" && page.nodes?.length) validateReference(page);
  // Partially authored work is allowed: an edit is refused for what it breaks, not for pages still waiting to be written
  // (an unfilled reference page of an imported PDF, a scaffolded page). A deck edit can break any page, so it is read
  // against the pages as they were.
  const insights = await readInsights(work.root, next.deck.id);
  const after = compiledPages(next, insights);
  const deckEdited = patch.edits.some((e) => e.page === "deck");
  const before = deckEdited || patch.scope === "design" ? compiledPages(whole, insights) : null;
  const touched = new Set(patch.edits.filter((e) => e.page !== "deck").map((e) => String(e.value.id)));
  const broken = [...after.errors].filter(([id, list]) => touched.has(id) || (deckEdited && list.join() !== (before.errors.get(id) ?? []).join()));
  if (broken.length) return blocked("EDIT_INVALID", broken.flatMap(([, list]) => list).join("\n"));
  // A design edit keeps every word: one that leaves a page's text set aside by its new placement drops it.
  if (patch.scope === "design") {
    const dropped = [...after.adjusted].filter(([id, notes]) => notes.join() !== (before.adjusted.get(id) ?? []).join());
    if (dropped.length) return blocked("DESIGN_DROPS_CONTENT", dropped.map(([id, notes]) => `${id}: ${notes.join("; ")}`).join("\n"));
  }
  await rewritePages(work, Object.fromEntries(Object.entries(replaced).map(([id, value]) => [id, () => value])), { ...(deck ? { deck } : {}), added });
  const advisories = [...after.adjusted].filter(([id]) => touched.has(id)).map(([id, notes]) => ({ code: "PAGE_ADJUSTED", id, severity: "advisory", repair: notes.join("; ") }));
  return { ...await inspectWorkspace(await openWorkspace(work.root)), ...(advisories.length ? { advisories } : {}) };
}
// Findings the compile raises on one page before any render, which the build stops on instead of rendering a deck it
// will redo: a design edit that set a page's points aside (PAGE_ADJUSTED) dropped them without a word.
const STOP_BEFORE_RENDER = new Set(["PAGE_ADJUSTED"]);

/**
 * The advisories in the order they matter: what the user must hear (a title changed since they approved it), what may be
 * wrong (one figure given two values), then the rest; typed numbers that match no recorded value are one line with the
 * pages, not one a page - on the A350F deck the one finding that mattered, NUMBERS_DISAGREE, sat among 30 of them.
 */
const ADVISORY_ORDER = ["STORYLINE_TITLE_CHANGED", "NUMBERS_DISAGREE", "NUMBER_STALE", "WORDING_STALE", "DECK_CENSUS_SHORT", "STORYLINE_SHORT_PAGE"];
export function rankedAdvisories(list) {
  const untraced = list.filter((f) => f.code === "NUMBER_UNTRACED");
  const rest = list.filter((f) => f.code !== "NUMBER_UNTRACED");
  const rank = (f) => { const at = ADVISORY_ORDER.indexOf(f.code); return at < 0 ? ADVISORY_ORDER.length : at; };
  const ranked = rest.map((f, i) => ({ f, i })).sort((a, b) => rank(a.f) - rank(b.f) || a.i - b.i).map(({ f }) => f);
  if (!untraced.length) return ranked;
  const pages = [...new Set(untraced.map((f) => String(f.id ?? "").split(",")[0]).filter(Boolean))];
  return [...ranked, { code: "NUMBER_UNTRACED", severity: "advisory", pages, details: untraced,
    repair: `${untraced.length} page${untraced.length === 1 ? "" : "s"} type numbers that match no recorded value (${pages.slice(0, 12).join(", ")}${pages.length > 12 ? ", ..." : ""}): record each in the insight log and print it by reference, or leave it where it is an estimate the page says is one; \`details\` lists them` }];
}

/** A new argument's pages against its approved storyline: held when one is unapproved, or pages were added or dropped since. */
function argumentHeld(work) {
  const hold = storylineHold(work);
  if (hold?.need) return { held: needed([hold.need]) };
  if (work.project?.argument !== "new" && work.doc.storyline === undefined) return { advisories: [] };
  const drift = hold?.drift ?? storylineDrift(work);
  if (hold?.drift) return { held: needed([{ kind: "storyline-approval", code: "STORYLINE_PAGES_CHANGED", missing: drift.missing, added: drift.added,
    message: `The pages differ from the storyline the user approved${drift.added.length ? `; added: ${drift.added.join(", ")}` : ""}${drift.missing.length ? `; not written: ${drift.missing.join(", ")}` : ""}.`,
    ask: "Write the pages the user approved, or change the storyline to the pages the deck needs and show them the new version (`storyline WORK`)." }]) };
  return { advisories: drift.retitled.map((id) => ({ code: "STORYLINE_TITLE_CHANGED", id, severity: "advisory", approved: drift.titles[id].approved, now: drift.titles[id].now,
    repair: `${id}: approved as "${drift.titles[id].approved}", now "${drift.titles[id].now}"; tell the user when you deliver` })) };
}

/**
 * Compile and lay out every page, with the page gates, and render nothing: `held` is the result to return when it stops.
 * The pages file is read as `author-deck` reads it - its parts spliced in, the research's sources registry where it has
 * none of its own, the compose cache beside it; `doc` compiles a document that is not on disk (an option).
 */
export async function compileWorkspace(work, { python: py = pythonBin(), doc = null } = {}) {
  const source = doc ?? await readPagesFile(work.file);
  const argument = argumentHeld({ ...work, doc: source });
  if (argument.held) return argument;
  const inputs = authoringInputs({ ...work, doc: source });
  if (inputs.length) return { held: needed(inputs) };
  if (!source.pages.length) return { held: needed([{ kind: "pages", target: work.file, discover: "catalog --example" }]) };
  if (source.sources === undefined) {
    const logged = await loggedSources(source, work.root, source.deck.id);
    if (logged?.problems.length) return { held: blocked("SOURCES_UNREADABLE", `The insight log's sources cannot be read as the deck's registry:\n- ${logged.problems.join("\n- ")}`) };
    if (logged) source.sources = logged.registry;
  }
  const cache = doc ? null : await openComposeCache(path.join(work.root, `${source.deck.id}.compose-cache.json`), { doc: source, baseDir: work.root });
  const authored = await authorDeck(source, { baseDir: work.root, insights: await readInsights(work.root, source.deck.id), python: py, composeCache: cache });
  await cache?.save();
  const stops = authored.advisories.filter((f) => STOP_BEFORE_RENDER.has(f.code));
  const advisories = rankedAdvisories([...argument.advisories, ...authored.advisories.filter((f) => !STOP_BEFORE_RENDER.has(f.code))]);
  if (authored.blocking.length || stops.length) return { held: complete({ status: "blocked", stage: "compile",
    message: "Stopped before the render: fix these pages in the pages file, then build again.", findings: [...authored.blocking, ...stops], advisories }) };
  return { authored, advisories, source };
}

/**
 * The deck census in a few lines for the result: what carries the pages, and each measure held to a bar with the deck's
 * value, the bar and the well-made decks' figure. The advisories name the pages; this is the deck at a glance.
 */
export function censusSummary(census) {
  const held = Object.entries(census.measures).filter(([, m]) => m.applies || m.drift);
  const show = (m, v) => (m.unit === "share" && typeof v === "number" ? `${Math.round(v * 100)}%` : v);
  return { contentPages: census.contentPages, carriedBy: census.families,
    short: census.short, drift: census.drift,
    measures: Object.fromEntries(held.map(([key, m]) => [key, `${show(m, m.value)}${m.target != null ? ` (bar ${m.op === "min" ? ">=" : "<="} ${show(m, m.target)})` : ""}${m.reference != null ? ` · well-made ${show(m, m.reference)}` : ""}${m.meets === false ? " · SHORT" : m.drift ? " · DRIFT" : ""}`])) };
}

/** `check WORK`: the compile and the page gates, without emitting or rendering anything. */
export async function checkWorkspace(work) {
  const compiled = await compileWorkspace(work);
  if (compiled.held) return compiled.held;
  return complete({ stage: "compile", message: "Every page composes and passes its layout checks; nothing was rendered.", advisories: compiled.advisories,
    ...(compiled.authored.census ? { census: censusSummary(compiled.authored.census) } : {}) });
}

/** The rendered image of a page: by its place in the scene the build laid out, where a cover, a contents page or a
 * continued table moves it from its place in the pages file. */
export function renderedSlide(out, scene, pageId) {
  const i = scene.slides.findIndex((p) => String(p.sourceSlideId ?? p.id) === String(pageId));
  return i < 0 ? null : path.join(path.resolve(out), "rendered", `slide-${i + 1}.png`);
}
/**
 * Build the PowerPoint and render it. `doc` and `authored` build an option already compiled (candidates.mjs); `only`
 * emits and renders those pages alone; `specPath` keeps an option's compiled deck out of the workspace's own.
 */
export async function buildWorkspace(work, out, { python: py = pythonBin(), doc = null, authored: given = null, only = null, specPath = null, fetch = true, formats = ["pptx"] } = {}) {
  const compiled = given ? { authored: given, advisories: given.advisories, source: doc } : await compileWorkspace(work, { python: py, doc });
  if (compiled.held) return compiled.held;
  const { authored, advisories } = compiled;
  const spec = specPath ?? path.join(work.root, `${authored.spec.id ?? work.doc.deck.id}.deck.json`);
  // The pages file and parts the deck was compiled from, by hash, as `author-deck` stamps it: a later build of this
  // deck.json from older pages is refused (DECK_OLDER_THAN_PAGES).
  await writeJsonWhole(spec, { ...authored.spec, ...(doc ? {} : { compiledFrom: compiledFrom(compiled.source) }) });
  // `fetch: false` (`--no-fetch`) looks nothing up: no logo, photograph, flag or place leaves the machine's own files.
  await buildDeck(spec, path.resolve(out), { python: py, render: true, fetchLogos: fetch, source: { spec: authored.spec, baseDir: work.root }, formats, ...(only ? { only } : {}) });
  const result = await readJson(path.join(path.resolve(out), "build-result.json"));
  const status = result.status === "built" ? "complete" : "blocked";
  // An HTML build delivers the page and its photographs; it has no saved PowerPoint to read back.
  if (!result.pptxPath && result.htmlPath) return complete({ status: result.status === "built-unrendered" && !(result.blockers || []).length ? "complete" : status, sourceHash: await fingerprint(work),
    artifacts: [result.htmlPath, ...(result.html?.render?.renders ?? [])], findings: result.blockers || [], advisories,
    ...(result.html?.renderSkipped ? { message: result.html.renderSkipped } : {}),
    checks: { mechanical: (result.blockers || []).length ? "failed" : "passed", rendering: result.html?.render ? "ran" : "missing", visual: "pending" }, result: path.join(path.resolve(out), "build-result.json") });
  if (!result.pptxPath) return complete({ status: "blocked", findings: result.blockers || [], advisories, result: path.join(path.resolve(out), "build-result.json") });
  // What this build wrote, not every file the folder holds: the deck, its PDF and the page images - the HTML output's
  // photographs too where both were built, as an HTML build returns them: they are what its gates read, and a caller
  // given only the PowerPoint's images could not look at the HTML it is handed.
  const files = [result.pptxPath, result.htmlPath, result.render?.pdf, ...(result.render?.renders ?? []), ...(result.html?.render?.renders ?? [])].filter(Boolean);
  const scene=await readJson(path.join(path.resolve(out),"scene.json"));
  const readback=await readJson(path.join(path.resolve(out),"readback.json"),{optional:true});
  const editability={schema:"professional-slides.editability/v1",scope:"composed pages",basis:"scene with saved-PPTX readback",
    pptxHash:digest(await fs.readFile(result.pptxPath)),
    readbackAccepted:readback?.accepted??null,textObjectsChecked:readback?.stats?.text_checked??0,nativeChartsChecked:readback?.stats?.charts_checked??0,
    pages:scene.slides.map(p=>({id:p.id,text:p.nodes.filter(n=>n.type==="text").length,images:p.nodes.filter(n=>n.type==="image").length,
      shapes:p.nodes.filter(n=>!["text","image"].includes(n.type)).length}))};
  const editabilityFile=path.join(path.resolve(out),"editability.json");
  await writeJsonWhole(editabilityFile,editability);
  files.push(editabilityFile);
  const comparisons=[];
  const built = pagesOf(expanded(work));
  for(const page of built.filter(p=>p.type==="reference")){
    const render=renderedSlide(out,scene,page.id);
    if(render&&await fs.access(render).then(()=>true,()=>false))comparisons.push({label:page.id,note:"Source and editable PowerPoint",images:[{path:path.resolve(work.root,page.reference)},{path:render}]});
  }
  if(comparisons.length){
    const layout=path.join(path.resolve(out),"reconstruction-comparison.json"),image=path.join(path.resolve(out),"reconstruction-comparison.png");
    await writeJsonWhole(layout,{out:image,title:"Reference and reconstructed PowerPoint",header:false,tiles:comparisons});
    await runProcess(py,[path.join(runtime,"emit/contact_sheet.py"),layout]);
    files.push(image);
  }
  const uncertainties = built.flatMap(p => (p.uncertainties || []).map(message => ({ page: p.id, message })));
  // The findings are the build's blockers, the HTML output's gates among them where it was built (build-deck.mjs
  // buildOutcome); a browser that could not photograph the HTML is said, as an HTML build says it.
  const message = [status === "blocked" ? `The files were written for review, not for delivery: the build is blocked on ${(result.blockers || []).length} finding${(result.blockers || []).length === 1 ? "" : "s"}; fix them and build again.` : null, result.html?.renderSkipped].filter(Boolean).join(" ");
  return complete({ status, sourceHash: await fingerprint(work), artifacts: files, findings: result.blockers || [], advisories,
    ...(message ? { message } : {}), ...(authored.census ? { census: censusSummary(authored.census) } : {}),
    checks: { mechanical: status === "complete" ? "passed" : "failed", rendering: result.status === "built-unrendered" ? "missing" : "ran", visual: "pending" },
    editability, uncertainties, result: path.join(path.resolve(out), "build-result.json") });
}
